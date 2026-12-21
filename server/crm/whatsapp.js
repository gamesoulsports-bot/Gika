// CRM Grupo G3 — WhatsApp Business Platform (API oficial da Meta, Cloud API).
// Cada número (conector) é de uma empresa; outra empresa pode usar o mesmo número (shares_with).
//
// Nada aqui é simulado: o status "conectado" só aparece depois que a própria Meta responde à validação
// com o Phone Number ID e o Access Token informados. Mensagens só entram no sistema pelo webhook
// assinado pela Meta (X-Hub-Signature-256) ou quando a Meta aceita o envio.
// Tokens e chaves do app ficam criptografados (AES-256-GCM, chave fora do banco) e nunca voltam para a tela.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, audit, UPLOAD_DIR } from '../db.js';
import { encrypt, decrypt } from '../vault.js';
import { HttpError } from '../errors.js';
import { legacyWhatsAppConfig } from '../messaging.js';
import { CRM_BUSINESSES } from '../../shared/crm.js';
import { assertBiz, scopeOf, bizFilter, normalizeWa, prettyPhone, logActivity, crmEvents, localToday } from './service.js';

export const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || 'v24.0';
const graphUrl = (p) => `https://graph.facebook.com/${GRAPH_VERSION}/${p}`;
let fetchImpl = (...a) => fetch(...a);
export const _setFetch = (f) => { fetchImpl = f || ((...a) => fetch(...a)); };
const MEDIA_DIR = () => {
  const d = path.join(UPLOAD_DIR, 'crm-whatsapp');
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const utcNow = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const inList = (arr) => `(${arr.map(() => '?').join(',')})`;
const parseJson = (s, def) => { try { return s ? JSON.parse(s) : def; } catch { return def; } };
const safeDecrypt = (v) => { try { return v ? decrypt(v) : null; } catch { return null; } };

// ---------- Configuração das contas ----------
const accountRow = (b) => db.prepare('SELECT * FROM crm_wa_accounts WHERE business = ?').get(b);
/** Empresa dona do número que esta empresa usa (ela mesma, se tiver número próprio). */
export const ownerOf = (b) => accountRow(b)?.shares_with || b;
/** Dados do número usado pela empresa: o próprio ou o da empresa com quem ela compartilha. */
const numberOf = (b) => accountRow(ownerOf(b));
/** Empresas atendidas por um número (dona primeiro). */
const groupOf = (owner) => [owner, ...db.prepare('SELECT business FROM crm_wa_accounts WHERE shares_with = ? ORDER BY business').all(owner).map((r) => r.business)];

export function publicAccount(own, { admin = false, webhookUrl = null } = {}) {
  const row = own.shares_with ? { ...accountRow(own.shares_with), business: own.business } : own;
  return {
    business: row.business,
    shares_with: own.shares_with || null,
    shared_by: own.shares_with ? [] : groupOf(own.business).slice(1),
    status: row.status,
    enabled: !!row.enabled,
    auto_lead: !!row.auto_lead,
    display_phone: row.display_phone,
    verified_name: row.verified_name,
    quality_rating: row.quality_rating,
    phone_number_id: row.phone_number_id,
    waba_id: row.waba_id,
    has_token: !!row.token_enc,
    has_app_secret: !!row.app_secret_enc,
    last_error: row.last_error,
    last_validated_at: row.last_validated_at,
    last_webhook_at: row.last_webhook_at,
    webhook_subscribed_at: row.webhook_subscribed_at,
    webhook_url: webhookUrl,
    verify_token: admin ? row.verify_token : null,
    templates: db.prepare('SELECT COUNT(*) n FROM crm_wa_templates WHERE business = ?').get(ownerOf(row.business)).n,
  };
}
export function listAccounts(user, opts) {
  return scopeOf(user).map((b) => publicAccount(accountRow(b), opts));
}

/** Salva os dados do número. Campos de segredo em branco mantêm o valor salvo. Qualquer mudança exige nova validação. */
export function saveAccount(user, business, body) {
  assertBiz(user, business);
  if (body.shares_with !== undefined) return setSharing(user, business, body.shares_with);
  const before = accountRow(business);
  if (before.shares_with) throw new HttpError(400, `Esta empresa usa o número da ${before.shares_with}. Configure lá, ou separe para usar um número próprio.`);
  const str = (v) => (v === undefined || v === null ? undefined : String(v).trim());
  const phoneId = str(body.phone_number_id);
  const wabaId = str(body.waba_id);
  if (phoneId && !/^\d{6,25}$/.test(phoneId)) throw new HttpError(400, 'O Phone Number ID tem só números.', { phone_number_id: 'Somente números.' });
  if (wabaId && !/^\d{6,25}$/.test(wabaId)) throw new HttpError(400, 'O ID da conta WhatsApp Business (WABA) tem só números.', { waba_id: 'Somente números.' });
  if (phoneId && db.prepare('SELECT 1 FROM crm_wa_accounts WHERE phone_number_id = ? AND business <> ?').get(phoneId, business)) {
    throw new HttpError(400, 'Este Phone Number ID já está ligado a outra empresa.', { phone_number_id: 'Já usado por outra empresa.' });
  }
  const token = str(body.token);
  const secret = str(body.app_secret);
  const next = {
    phone_number_id: phoneId === undefined ? before.phone_number_id : phoneId || null,
    waba_id: wabaId === undefined ? before.waba_id : wabaId || null,
    display_phone: str(body.display_phone) === undefined ? before.display_phone : str(body.display_phone) || null,
    token_enc: token ? encrypt(token) : before.token_enc,
    app_secret_enc: secret ? encrypt(secret) : before.app_secret_enc,
    auto_lead: body.auto_lead === undefined ? before.auto_lead : body.auto_lead ? 1 : 0,
  };
  const credsChanged = next.phone_number_id !== before.phone_number_id || next.waba_id !== before.waba_id || !!token || !!secret;
  const complete = next.phone_number_id && next.token_enc;
  const status = !complete ? 'nao_configurado' : credsChanged || before.status === 'nao_configurado' ? 'pendente_validacao' : before.status;
  db.prepare(`UPDATE crm_wa_accounts SET phone_number_id = ?, waba_id = ?, display_phone = ?, token_enc = ?, app_secret_enc = ?, auto_lead = ?, status = ?,
      enabled = CASE WHEN ? = 'conectado' THEN enabled ELSE 0 END, last_error = CASE WHEN ? THEN NULL ELSE last_error END, updated_at = datetime('now') WHERE business = ?`)
    .run(next.phone_number_id, next.waba_id, next.display_phone, next.token_enc, next.app_secret_enc, next.auto_lead, status, status, credsChanged ? 1 : 0, business);
  audit({ user, entity: 'crm_wa_accounts', action: 'update', summary: `WhatsApp ${business}: configuração salva${token ? ' (novo token)' : ''}${secret ? ' (nova chave do app)' : ''}` });
  return accountRow(business);
}

/** Liga a empresa ao número de outra (owner) ou volta a ter número próprio (owner vazio). */
export function setSharing(user, business, owner) {
  assertBiz(user, business);
  owner = owner ? String(owner) : null;
  if (owner) {
    assertBiz(user, owner);
    if (owner === business) throw new HttpError(400, 'Escolha outra empresa.');
    if (accountRow(owner)?.shares_with) throw new HttpError(400, 'Essa empresa também usa o número de outra. Escolha a empresa dona do número.');
    if (groupOf(business).length > 1) throw new HttpError(400, 'Outras empresas usam o número desta. Separe-as antes.');
    const own = accountRow(business);
    if (own.phone_number_id || own.token_enc) throw new HttpError(400, 'Esta empresa tem um número próprio configurado. Desconecte e apague as credenciais dele antes de compartilhar.');
  }
  db.prepare(`UPDATE crm_wa_accounts SET shares_with = ?, status = CASE WHEN ? IS NULL THEN 'nao_configurado' ELSE status END, enabled = 0, updated_at = datetime('now') WHERE business = ?`).run(owner, owner, business);
  audit({ user, entity: 'crm_wa_accounts', action: 'update', summary: owner ? `WhatsApp ${business}: passa a usar o número da ${owner}` : `WhatsApp ${business}: volta a usar número próprio` });
  return accountRow(business);
}

/** Copia para a Gika as credenciais já salvas em Comunicação → Integrações (o número que a Gika já usa). */
export function importLegacy(user) {
  assertBiz(user, 'gika');
  const w = legacyWhatsAppConfig();
  if (!w.token || !w.phoneId) throw new HttpError(400, 'Não há WhatsApp configurado em Comunicação → Integrações para copiar.');
  saveAccount(user, 'gika', { token: w.token, phone_number_id: w.phoneId, app_secret: w.appSecret || undefined, display_phone: w.displayPhone || undefined });
  audit({ user, entity: 'crm_wa_accounts', action: 'update', summary: 'WhatsApp Gika: credenciais copiadas de Comunicação → Integrações' });
  return accountRow('gika');
}

const WA_ERRORS = {
  190: 'Token inválido ou expirado. Gere um token permanente (usuário do sistema no Meta Business Manager) e salve de novo.',
  100: 'Parâmetro recusado pela Meta. Confira o Phone Number ID / WABA ID.',
  10: 'O token não tem permissão para este número. Dê as permissões whatsapp_business_messaging e whatsapp_business_management ao usuário do sistema.',
  200: 'O token não tem permissão para esta operação.',
  131047: 'Já se passaram mais de 24 horas desde a última mensagem do cliente. Pelas regras do WhatsApp, só é possível falar com ele usando um modelo aprovado pela Meta.',
  131026: 'Este número não tem WhatsApp ou não pode receber mensagens.',
  131030: 'Número fora da lista de teste. No modo de teste da Meta, cadastre o destinatário no painel do app.',
  131031: 'A conta do WhatsApp Business está bloqueada ou restrita pela Meta.',
  132001: 'O modelo não existe ou não está aprovado neste idioma.',
  133010: 'O número ainda não foi registrado na Cloud API.',
};

async function graph(acc, p, { method = 'GET', json, form, raw = false } = {}) {
  const token = safeDecrypt(acc.token_enc);
  if (!token) throw new HttpError(400, 'Token da Meta não configurado para este número.');
  let res;
  try {
    res = await fetchImpl(p.startsWith('https://') ? p : graphUrl(p), {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) },
      body: json ? JSON.stringify(json) : form,
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new HttpError(502, 'Não foi possível falar com a Meta (graph.facebook.com) agora. Tente de novo.');
  }
  if (raw && res.ok) return res;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = body?.error?.code;
    const err = new HttpError(400, WA_ERRORS[code] || `A Meta recusou a operação: ${body?.error?.message || `HTTP ${res.status}`}`);
    err.metaCode = code;
    throw err;
  }
  return body;
}

/** Validação real: consulta o número na Meta com o token salvo. Só aqui o status vira "conectado". */
export async function validateAccount(user, business) {
  assertBiz(user, business);
  business = ownerOf(business);
  assertBiz(user, business);
  const acc = accountRow(business);
  if (!acc.phone_number_id || !acc.token_enc) throw new HttpError(400, 'Preencha o Phone Number ID e o Access Token antes de validar.');
  try {
    const info = await graph(acc, `${acc.phone_number_id}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`);
    if (acc.waba_id) {
      const list = await graph(acc, `${acc.waba_id}/phone_numbers?fields=id`);
      if (!(list?.data || []).some((x) => String(x.id) === String(acc.phone_number_id))) throw new HttpError(400, 'Este Phone Number ID não pertence à conta WhatsApp Business (WABA) informada.');
    }
    db.prepare(`UPDATE crm_wa_accounts SET status = 'conectado', enabled = 1, verified_name = ?, display_phone = COALESCE(?, display_phone), quality_rating = ?, last_error = NULL,
      last_validated_at = datetime('now'), updated_at = datetime('now') WHERE business = ?`).run(info.verified_name || null, info.display_phone_number || null, info.quality_rating || null, business);
    audit({ user, entity: 'crm_wa_accounts', action: 'validate', summary: `WhatsApp ${business} validado na Meta (${info.display_phone_number || acc.phone_number_id})` });
  } catch (e) {
    db.prepare(`UPDATE crm_wa_accounts SET status = 'erro', enabled = 0, last_error = ?, last_validated_at = datetime('now'), updated_at = datetime('now') WHERE business = ?`).run(e.message, business);
    audit({ user, entity: 'crm_wa_accounts', action: 'validate', summary: `WhatsApp ${business}: validação falhou` });
    throw e;
  }
  return accountRow(business);
}

/** Inscreve o app nos webhooks da WABA (sem isso a Meta não entrega as mensagens recebidas). */
export async function subscribeWebhooks(user, business) {
  assertBiz(user, business);
  business = ownerOf(business);
  assertBiz(user, business);
  const acc = accountRow(business);
  if (!acc.waba_id) throw new HttpError(400, 'Informe o ID da conta WhatsApp Business (WABA) para inscrever os webhooks.');
  const r = await graph(acc, `${acc.waba_id}/subscribed_apps`, { method: 'POST' });
  if (!r?.success) throw new HttpError(400, 'A Meta não confirmou a inscrição dos webhooks.');
  db.prepare(`UPDATE crm_wa_accounts SET webhook_subscribed_at = datetime('now') WHERE business = ?`).run(business);
  audit({ user, entity: 'crm_wa_accounts', action: 'update', summary: `WhatsApp ${business}: app inscrito nos webhooks da WABA` });
  return accountRow(business);
}

/** Desconecta o número (para de enviar e de aceitar webhooks). Com wipe, apaga também as credenciais. */
export function disconnect(user, business, { wipe = false } = {}) {
  assertBiz(user, business);
  if (accountRow(business).shares_with) throw new HttpError(400, 'Esta empresa usa o número de outra. Para parar, separe-a ou desconecte o número na empresa dona.');
  if (wipe) {
    db.prepare(`UPDATE crm_wa_accounts SET token_enc = NULL, app_secret_enc = NULL, phone_number_id = NULL, waba_id = NULL, status = 'nao_configurado', enabled = 0,
      verified_name = NULL, quality_rating = NULL, last_error = NULL, verify_token = lower(hex(randomblob(18))), updated_at = datetime('now') WHERE business = ?`).run(business);
    db.prepare('DELETE FROM crm_wa_templates WHERE business = ?').run(business);
  } else {
    db.prepare(`UPDATE crm_wa_accounts SET status = CASE WHEN token_enc IS NULL THEN 'nao_configurado' ELSE 'desconectado' END, enabled = 0, updated_at = datetime('now') WHERE business = ?`).run(business);
  }
  audit({ user, entity: 'crm_wa_accounts', action: 'update', summary: `WhatsApp ${business} desconectado${wipe ? ' e credenciais apagadas' : ''}` });
  return accountRow(business);
}

/** Busca na Meta os modelos de mensagem da WABA (somente os aprovados podem ser enviados). */
export async function syncTemplates(user, business) {
  assertBiz(user, business);
  business = ownerOf(business);
  assertBiz(user, business);
  const acc = accountRow(business);
  if (!acc.waba_id) throw new HttpError(400, 'Informe o ID da conta WhatsApp Business (WABA) para buscar os modelos.');
  let next = `${acc.waba_id}/message_templates?fields=name,language,status,category,components&limit=100`;
  const all = [];
  for (let i = 0; next && i < 20; i++) {
    const page = await graph(acc, next);
    all.push(...(page?.data || []));
    next = page?.paging?.next || null;
  }
  db.transaction(() => {
    db.prepare('DELETE FROM crm_wa_templates WHERE business = ?').run(business);
    const ins = db.prepare('INSERT OR REPLACE INTO crm_wa_templates (business, name, language, category, status, components) VALUES (?, ?, ?, ?, ?, ?)');
    for (const t of all) ins.run(business, t.name, t.language, t.category || null, t.status || null, JSON.stringify(t.components || []));
  })();
  audit({ user, entity: 'crm_wa_templates', action: 'sync', summary: `WhatsApp ${business}: ${all.length} modelo(s) sincronizado(s) da Meta` });
  return listTemplates(user, business);
}
export function listTemplates(user, business) {
  assertBiz(user, business);
  return db.prepare('SELECT * FROM crm_wa_templates WHERE business = ? ORDER BY status, name').all(ownerOf(business)).map((t) => {
    const components = parseJson(t.components, []);
    const bodyText = components.find((c) => c.type === 'BODY')?.text || '';
    return { ...t, components, body_text: bodyText, params: (bodyText.match(/\{\{\d+\}\}/g) || []).length };
  });
}

// ---------- Respostas rápidas ----------
export function listQuickReplies(user, business) {
  assertBiz(user, business);
  return db.prepare('SELECT * FROM crm_quick_replies WHERE business = ? ORDER BY shortcut').all(business);
}
export function saveQuickReply(user, business, body, id = null) {
  assertBiz(user, business);
  const shortcut = String(body.shortcut || '').trim().replace(/^\//, '').toLowerCase().slice(0, 30);
  const text = String(body.body || '').trim().slice(0, 4000);
  if (!/^[a-z0-9_-]{2,30}$/.test(shortcut)) throw new HttpError(400, 'Atalho: 2 a 30 letras minúsculas, números, - ou _.', { shortcut: 'Atalho inválido.' });
  if (!text) throw new HttpError(400, 'Escreva o texto da resposta.', { body: 'Obrigatório.' });
  try {
    if (id) {
      if (!db.prepare('UPDATE crm_quick_replies SET shortcut = ?, body = ? WHERE id = ? AND business = ?').run(shortcut, text, Number(id), business).changes) throw new HttpError(404, 'Resposta não encontrada.');
    } else db.prepare('INSERT INTO crm_quick_replies (business, shortcut, body) VALUES (?, ?, ?)').run(business, shortcut, text);
  } catch (e) {
    if (String(e.code).startsWith('SQLITE_CONSTRAINT')) throw new HttpError(400, 'Já existe uma resposta com esse atalho.', { shortcut: 'Atalho já usado.' });
    throw e;
  }
  return listQuickReplies(user, business);
}
export function deleteQuickReply(user, business, id) {
  assertBiz(user, business);
  db.prepare('DELETE FROM crm_quick_replies WHERE id = ? AND business = ?').run(Number(id), business);
  return listQuickReplies(user, business);
}

// ---------- Conversas ----------
const windowOpen = (conv) => !!conv.last_inbound_at && Date.now() - new Date(conv.last_inbound_at.replace(' ', 'T') + 'Z').getTime() < 24 * 3600e3;

export function listConversations(user, q = {}) {
  const biz = bizFilter(user, q.business);
  const where = [`v.business IN ${inList(biz)}`];
  const p = [...biz];
  if (q.status && q.status !== 'todas') { where.push('v.status = ?'); p.push(String(q.status)); }
  else if (!q.status) where.push("v.status <> 'resolvida'");
  if (q.assignee === 'eu') { where.push('v.assignee_id = ?'); p.push(user.id); }
  else if (q.assignee === 'ninguem') where.push('v.assignee_id IS NULL');
  else if (q.assignee) { where.push('v.assignee_id = ?'); p.push(Number(q.assignee)); }
  if (q.unread) where.push('v.unread > 0');
  if (q.tag) { where.push('EXISTS (SELECT 1 FROM json_each(v.tags) WHERE value = ?)'); p.push(String(q.tag).toLowerCase()); }
  if (q.q) { where.push('(c.full_name LIKE ? OR v.wa_id LIKE ? OR v.profile_name LIKE ?)'); p.push(`%${q.q}%`, `%${String(q.q).replace(/\D/g, '') || q.q}%`, `%${q.q}%`); }
  return db.prepare(`SELECT v.*, c.full_name contact_name, u.name assignee_name FROM crm_wa_conversations v LEFT JOIN crm_contacts c ON c.id = v.contact_id LEFT JOIN users u ON u.id = v.assignee_id
    WHERE ${where.join(' AND ')} ORDER BY v.last_message_at DESC LIMIT 500`).all(...p).map((v) => ({ ...v, tags: parseJson(v.tags, []), wa_pretty: prettyPhone(v.wa_id), window_open: windowOpen(v) }));
}

function getConv(user, id) {
  const v = db.prepare('SELECT * FROM crm_wa_conversations WHERE id = ?').get(Number(id));
  if (!v || !scopeOf(user).includes(v.business)) throw new HttpError(404, 'Conversa não encontrada.');
  return v;
}
export function conversationDetail(user, id, { markRead = true } = {}) {
  const v = getConv(user, id);
  if (markRead && v.unread) db.prepare('UPDATE crm_wa_conversations SET unread = 0 WHERE id = ?').run(v.id);
  const messages = db.prepare(`SELECT m.id, m.direction, m.type, m.body, m.media_mime, m.media_name, m.media_id IS NOT NULL OR m.media_file IS NOT NULL has_media, m.template_name, m.status, m.error, m.at, u.name user_name
    FROM crm_wa_messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ? ORDER BY m.id DESC LIMIT 400`).all(v.id).reverse();
  const contact = v.contact_id ? db.prepare('SELECT id, full_name, email, whatsapp, consent_whatsapp FROM crm_contacts WHERE id = ?').get(v.contact_id) : null;
  const acc = numberOf(v.business);
  const group = groupOf(ownerOf(v.business));
  return {
    ...v, move_to: group.filter((b) => b !== v.business && scopeOf(user).includes(b)), tags: parseJson(v.tags, []), wa_pretty: prettyPhone(v.wa_id), window_open: windowOpen(v), messages, contact,
    account: { status: acc.status, display_phone: acc.display_phone, verified_name: acc.verified_name },
    deals: contact ? db.prepare("SELECT id, title, status, value FROM crm_deals WHERE contact_id = ? AND business = ? ORDER BY id DESC LIMIT 10").all(contact.id, v.business) : [],
  };
}

export function updateConversation(user, id, body) {
  const v = getConv(user, id);
  const sets = [];
  const p = [];
  if (body.status !== undefined) {
    if (!['aberta', 'pendente', 'resolvida'].includes(body.status)) throw new HttpError(400, 'Status inválido.');
    sets.push('status = ?'); p.push(body.status);
  }
  if (body.assignee_id !== undefined) {
    const a = body.assignee_id ? Number(body.assignee_id) : null;
    if (a && !db.prepare('SELECT 1 FROM users WHERE id = ? AND active = 1').get(a)) throw new HttpError(400, 'Responsável inválido.');
    sets.push('assignee_id = ?'); p.push(a);
  }
  if (body.tags !== undefined) {
    const arr = (Array.isArray(body.tags) ? body.tags : String(body.tags).split(',')).map((t) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean);
    sets.push('tags = ?'); p.push(JSON.stringify([...new Set(arr)].slice(0, 15)));
  }
  if (body.contact_id !== undefined) {
    const cid = body.contact_id ? Number(body.contact_id) : null;
    if (cid && !db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(cid, v.business)) throw new HttpError(400, 'Esse contato não tem relacionamento com esta empresa.');
    sets.push('contact_id = ?'); p.push(cid);
  }
  if (sets.length) db.prepare(`UPDATE crm_wa_conversations SET ${sets.join(', ')} WHERE id = ?`).run(...p, v.id);
  if (body.business !== undefined && body.business !== v.business) moveConversation(user, v, String(body.business));
  if (body.status && body.status !== v.status && v.contact_id) logActivity({ business: v.business, contact_id: v.contact_id, type: 'whatsapp', summary: `Atendimento no WhatsApp: ${body.status === 'resolvida' ? 'resolvido' : body.status === 'pendente' ? 'aguardando cliente' : 'reaberto'}`, user });
  return conversationDetail(user, v.id, { markRead: false });
}

/** Passa a conversa para outra empresa que usa o mesmo número (ex.: cliente da GFIT que escreveu no número da Game Soul). */
function moveConversation(user, v, target) {
  assertBiz(user, target);
  if (!groupOf(ownerOf(v.business)).includes(target)) throw new HttpError(400, 'Só é possível transferir para uma empresa que usa o mesmo número de WhatsApp.');
  if (db.prepare('SELECT 1 FROM crm_wa_conversations WHERE business = ? AND wa_id = ?').get(target, v.wa_id)) throw new HttpError(400, 'Já existe uma conversa com este cliente na outra empresa.');
  db.transaction(() => {
    let contactId = v.contact_id;
    if (contactId && !db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contactId, target)) {
      db.prepare(`INSERT INTO crm_contact_links (contact_id, business, status, source, entry_date, next_activity, next_activity_date) VALUES (?, ?, 'lead', 'whatsapp', ?, 'Responder a mensagem do WhatsApp', ?)`).run(contactId, target, localToday(), localToday());
    }
    db.prepare('UPDATE crm_wa_conversations SET business = ? WHERE id = ?').run(target, v.id);
    db.prepare('UPDATE crm_wa_messages SET business = ? WHERE conversation_id = ?').run(target, v.id);
    if (contactId) {
      logActivity({ business: target, contact_id: contactId, type: 'whatsapp', summary: `Conversa do WhatsApp transferida da ${v.business} para esta empresa`, user });
      // Lead criado automaticamente na empresa errada, sem nenhum histórico além da mensagem: some de lá.
      const src = db.prepare("SELECT * FROM crm_contact_links WHERE contact_id = ? AND business = ? AND source = 'whatsapp' AND status = 'lead'").get(contactId, v.business);
      const busy = db.prepare('SELECT (SELECT COUNT(*) FROM crm_deals WHERE contact_id = ? AND business = ?) + (SELECT COUNT(*) FROM crm_tasks WHERE contact_id = ? AND business = ?) n').get(contactId, v.business, contactId, v.business).n;
      if (src && !busy && db.prepare("SELECT COUNT(*) n FROM crm_activities WHERE contact_id = ? AND business = ? AND type <> 'whatsapp'").get(contactId, v.business).n === 0) {
        db.prepare('DELETE FROM crm_contact_links WHERE contact_id = ? AND business = ?').run(contactId, v.business);
      }
    }
  })();
  audit({ user, entity: 'crm_wa_conversations', action: 'update', summary: `Conversa ${v.id} transferida de ${v.business} para ${target}` });
}

function upsertConversation(business, wa, { contactId = null, profileName = null } = {}) {
  db.prepare(`INSERT INTO crm_wa_conversations (business, wa_id, contact_id, profile_name) VALUES (?, ?, ?, ?)
    ON CONFLICT(business, wa_id) DO UPDATE SET contact_id = COALESCE(crm_wa_conversations.contact_id, excluded.contact_id), profile_name = COALESCE(excluded.profile_name, crm_wa_conversations.profile_name)`)
    .run(business, wa, contactId, profileName);
  return db.prepare('SELECT * FROM crm_wa_conversations WHERE business = ? AND wa_id = ?').get(business, wa);
}

/** Abre (ou reaproveita) a conversa com um contato do CRM. */
export function startConversation(user, { business, contact_id }) {
  assertBiz(user, business);
  const c = db.prepare('SELECT * FROM crm_contacts WHERE id = ?').get(Number(contact_id));
  if (!c || !db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(c.id, business)) throw new HttpError(404, 'Contato não encontrado nesta empresa.');
  if (!c.whatsapp) throw new HttpError(400, 'Este contato não tem WhatsApp cadastrado.');
  const v = upsertConversation(business, c.whatsapp, { contactId: c.id });
  return conversationDetail(user, v.id, { markRead: false });
}

function requireConnected(business) {
  const acc = numberOf(business);
  if (acc.status !== 'conectado' || !acc.enabled) throw new HttpError(400, 'O WhatsApp desta empresa não está conectado. Configure e valide em CRM › Configurações › WhatsApp.');
  return acc;
}

function recordOut(v, { type, body, template_name = null, media = null, wa_message_id = null, status, error = null, user }) {
  const id = Number(db.prepare(`INSERT INTO crm_wa_messages (conversation_id, business, direction, type, body, template_name, media_id, media_mime, media_name, media_file, wa_message_id, status, error, user_id)
    VALUES (?, ?, 'out', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(v.id, v.business, type, body, template_name, media?.id ?? null, media?.mime ?? null, media?.name ?? null, media?.file ?? null, wa_message_id, status, error, user?.id ?? null).lastInsertRowid);
  if (status !== 'erro') {
    db.prepare(`UPDATE crm_wa_conversations SET last_outbound_at = datetime('now'), last_message_at = datetime('now'), last_preview = ?,
      status = CASE WHEN status = 'resolvida' THEN 'aberta' ELSE status END, assignee_id = COALESCE(assignee_id, ?) WHERE id = ?`).run(String(body || `[${type}]`).slice(0, 120), user?.id ?? null, v.id);
  }
  return id;
}

/**
 * Envia uma mensagem pela Cloud API. Texto livre e mídia só dentro da janela de 24 h aberta pelo cliente;
 * fora dela, só modelo aprovado pela Meta. Falhas ficam registradas no histórico com o motivo.
 */
export async function sendMessage(user, conversationId, { text, template, file }) {
  const v = getConv(user, conversationId);
  const acc = requireConnected(v.business);
  let payload;
  let rec;
  if (template?.name) {
    const t = db.prepare("SELECT * FROM crm_wa_templates WHERE business = ? AND name = ? AND language = ?").get(ownerOf(v.business), String(template.name), String(template.language || 'pt_BR'));
    if (!t) throw new HttpError(400, 'Modelo não encontrado. Sincronize os modelos da Meta em Configurações › WhatsApp.');
    if (t.status !== 'APPROVED') throw new HttpError(400, 'Só modelos aprovados pela Meta podem ser enviados.');
    const params = (Array.isArray(template.params) ? template.params : []).map((x) => String(x ?? '').slice(0, 1000));
    const bodyText = parseJson(t.components, []).find((c) => c.type === 'BODY')?.text || '';
    const needed = (bodyText.match(/\{\{\d+\}\}/g) || []).length;
    if (params.length < needed || params.slice(0, needed).some((x) => !x.trim())) throw new HttpError(400, `Este modelo precisa de ${needed} variável(is) preenchida(s).`);
    payload = { type: 'template', template: { name: t.name, language: { code: t.language }, ...(needed ? { components: [{ type: 'body', parameters: params.slice(0, needed).map((x) => ({ type: 'text', text: x })) }] } : {}) } };
    rec = { type: 'template', template_name: t.name, body: bodyText.replace(/\{\{(\d+)\}\}/g, (m, n) => params[Number(n) - 1] ?? m) || `[modelo ${t.name}]` };
  } else {
    if (!windowOpen(v)) throw new HttpError(400, 'Fora da janela de 24 horas: pelas regras do WhatsApp, só é possível iniciar ou retomar a conversa com um modelo aprovado pela Meta.');
    if (file) {
      const kind = file.mimetype.startsWith('image/') ? 'image' : file.mimetype.startsWith('video/') ? 'video' : file.mimetype.startsWith('audio/') ? 'audio' : 'document';
      const max = { image: 5, video: 16, audio: 16, document: 16 }[kind] * 1024 * 1024;
      if (file.size > max) throw new HttpError(400, `Arquivo grande demais para o WhatsApp (máximo ${max / 1024 / 1024} MB para ${kind === 'image' ? 'imagem' : kind === 'video' ? 'vídeo' : kind === 'audio' ? 'áudio' : 'documento'}).`);
      const form = new FormData();
      form.append('messaging_product', 'whatsapp');
      form.append('type', file.mimetype);
      form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
      const up = await graph(acc, `${acc.phone_number_id}/media`, { method: 'POST', form });
      const caption = String(text || '').trim().slice(0, 1024);
      const stored = `${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).slice(0, 10)}`;
      fs.writeFileSync(path.join(MEDIA_DIR(), stored), file.buffer, { mode: 0o600 });
      payload = { type: kind, [kind]: { id: up.id, ...(caption && kind !== 'audio' ? { caption } : {}), ...(kind === 'document' ? { filename: file.originalname.slice(0, 200) } : {}) } };
      rec = { type: kind, body: caption || null, media: { id: up.id, mime: file.mimetype, name: file.originalname.slice(0, 200), file: stored } };
    } else {
      const t = String(text || '').trim();
      if (!t) throw new HttpError(400, 'Escreva a mensagem.');
      payload = { type: 'text', text: { body: t.slice(0, 4096), preview_url: true } };
      rec = { type: 'text', body: t.slice(0, 4096) };
    }
  }
  try {
    const r = await graph(acc, `${acc.phone_number_id}/messages`, { method: 'POST', json: { messaging_product: 'whatsapp', recipient_type: 'individual', to: v.wa_id, ...payload } });
    const id = recordOut(v, { ...rec, wa_message_id: r?.messages?.[0]?.id ?? null, status: 'enviado', user });
    if (user?.id) db.prepare('UPDATE crm_wa_conversations SET bot_state = NULL, bot_tries = 0 WHERE id = ?').run(v.id); // atendente assumiu
    if (v.contact_id && !db.prepare("SELECT 1 FROM crm_wa_messages WHERE conversation_id = ? AND direction = 'out' AND id <> ? AND status <> 'erro'").get(v.id, id)) {
      logActivity({ business: v.business, contact_id: v.contact_id, type: 'whatsapp', summary: 'Primeira mensagem enviada pelo WhatsApp', user });
    }
    return conversationDetail(user, v.id, { markRead: false });
  } catch (e) {
    recordOut(v, { ...rec, status: 'erro', error: e.message, user });
    throw e;
  }
}

/** Envio de modelo aprovado feito por automação (somente para quem deu consentimento). */
export async function sendTemplateAuto(business, contactId, templateName) {
  const acc = numberOf(business);
  if (acc.status !== 'conectado' || !acc.enabled) return { skipped: 'WhatsApp não conectado' };
  const c = db.prepare('SELECT * FROM crm_contacts WHERE id = ?').get(contactId);
  if (!c?.whatsapp) return { skipped: 'sem WhatsApp' };
  if (!c.consent_whatsapp) return { skipped: 'sem consentimento' };
  const t = db.prepare("SELECT * FROM crm_wa_templates WHERE business = ? AND name = ? AND status = 'APPROVED'").get(ownerOf(business), templateName);
  if (!t) return { skipped: 'modelo não aprovado' };
  const needed = ((parseJson(t.components, []).find((x) => x.type === 'BODY')?.text || '').match(/\{\{\d+\}\}/g) || []).length;
  if (needed > 1) return { skipped: 'modelo com mais de uma variável' };
  const v = upsertConversation(business, c.whatsapp, { contactId: c.id });
  const system = { id: null, name: 'Automação' };
  return sendMessage({ ...system, businesses: null }, v.id, { template: { name: t.name, language: t.language, params: needed ? [String(c.full_name).split(' ')[0]] : [] } })
    .then(() => ({ sent: true })).catch((e) => ({ skipped: e.message }));
}

/** Resposta automática de boas-vindas (só dentro da janela aberta pelo próprio cliente). */
export async function sendAutoText(business, conversationId, text) {
  const system = { id: null, name: 'Automação', businesses: null };
  return sendMessage(system, conversationId, { text }).then(() => true).catch(() => false);
}

// ---------- Mídia recebida/enviada ----------
export async function getMedia(user, messageId) {
  const m = db.prepare('SELECT * FROM crm_wa_messages WHERE id = ?').get(Number(messageId));
  if (!m || !scopeOf(user).includes(m.business)) throw new HttpError(404, 'Arquivo não encontrado.');
  if (m.media_file && fs.existsSync(path.join(MEDIA_DIR(), m.media_file))) return { file: path.join(MEDIA_DIR(), m.media_file), mime: m.media_mime, name: m.media_name };
  if (!m.media_id) throw new HttpError(404, 'Arquivo não disponível.');
  const acc = numberOf(m.business);
  const meta = await graph(acc, m.media_id);
  if (!meta?.url) throw new HttpError(404, 'A Meta não devolveu o arquivo (mídias ficam disponíveis por até 30 dias).');
  const res = await graph(acc, meta.url, { raw: true });
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 100 * 1024 * 1024) throw new HttpError(400, 'Arquivo grande demais.');
  const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'video/mp4': '.mp4', 'audio/ogg': '.ogg', 'application/pdf': '.pdf' }[(meta.mime_type || '').split(';')[0]] || '';
  const stored = `${crypto.randomBytes(16).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR(), stored), buf, { mode: 0o600 });
  db.prepare('UPDATE crm_wa_messages SET media_file = ?, media_mime = COALESCE(media_mime, ?) WHERE id = ?').run(stored, meta.mime_type || null, m.id);
  return { file: path.join(MEDIA_DIR(), stored), mime: meta.mime_type || m.media_mime, name: m.media_name };
}
export function deleteMediaFiles(files) {
  for (const f of files) if (f) fs.rmSync(path.join(MEDIA_DIR(), path.basename(f)), { force: true });
}

// ---------- Webhook (chamado pela Meta) ----------
export function verifyWebhook(query) {
  if (query['hub.mode'] !== 'subscribe' || !query['hub.verify_token']) return null;
  const ok = db.prepare('SELECT 1 FROM crm_wa_accounts WHERE verify_token = ?').get(String(query['hub.verify_token']));
  return ok ? String(query['hub.challenge'] || '') : null;
}

/** Confere a assinatura com a chave secreta de cada app configurado (os números podem estar em apps diferentes). */
export function validSignature(rawBody, header) {
  if (!rawBody || !header?.startsWith('sha256=')) return false;
  const got = Buffer.from(header.slice(7));
  for (const r of db.prepare('SELECT app_secret_enc FROM crm_wa_accounts WHERE app_secret_enc IS NOT NULL').all()) {
    const secret = safeDecrypt(r.app_secret_enc);
    if (!secret) continue;
    const exp = Buffer.from(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
    if (exp.length === got.length && crypto.timingSafeEqual(exp, got)) return true;
  }
  return false;
}

const OPT_OUT = /^\s*(sair|parar|stop|cancelar|descadastrar|não quero receber|nao quero receber)\s*[.!]*\s*$/i;

function messageContent(m) {
  const media = ['image', 'video', 'audio', 'document', 'sticker'].includes(m.type) ? m[m.type] : null;
  let body;
  switch (m.type) {
    case 'text': body = m.text?.body; break;
    case 'button': body = m.button?.text; break;
    case 'interactive': body = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title; break;
    case 'location': body = `Localização: ${m.location?.name ? m.location.name + ' — ' : ''}${m.location?.latitude}, ${m.location?.longitude}`; break;
    case 'reaction': body = `[reação ${m.reaction?.emoji || ''}]`; break;
    case 'contacts': body = `[contato compartilhado: ${m.contacts?.[0]?.name?.formatted_name || ''}]`; break;
    default: body = media ? media.caption || null : `[${m.type || 'mensagem'} não suportada]`;
  }
  return { body: body ? String(body).slice(0, 4096) : null, media: media ? { id: media.id, mime: media.mime_type || null, name: media.filename || null } : null };
}

/** Processa o conteúdo já autenticado do webhook. Devolve quantas mensagens novas entraram. */
export function processWebhook(payload) {
  let received = 0;
  const pending = [];
  const botJobs = [];
  for (const entry of payload?.entry || []) {
    for (const ch of entry.changes || []) {
      if (ch.field && ch.field !== 'messages') continue;
      const v = ch.value || {};
      const phoneId = String(v.metadata?.phone_number_id || '');
      const acc = phoneId && db.prepare('SELECT * FROM crm_wa_accounts WHERE phone_number_id = ?').get(phoneId);
      if (!acc || !acc.enabled || acc.shares_with) continue; // número desconectado: o sistema não aceita mensagens dele
      db.prepare(`UPDATE crm_wa_accounts SET last_webhook_at = datetime('now') WHERE business = ?`).run(acc.business);
      const group = groupOf(acc.business);
      const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of v.messages || []) {
        if (m.id && db.prepare('SELECT 1 FROM crm_wa_messages WHERE wa_message_id = ?').get(m.id)) continue;
        const wa = normalizeWa(m.from) || String(m.from || '').replace(/\D/g, '');
        if (!wa) continue;
        const r = db.transaction(() => inbound({ ...acc, business: routeInbound(group, wa) }, wa, names[m.from] || null, m))();
        if (r) { received++; if (r.newLead) pending.push(r); botJobs.push(r); }
      }
      for (const s of v.statuses || []) {
        const label = { sent: 'enviado', delivered: 'entregue', read: 'lido', failed: 'erro' }[s.status];
        if (!label || !s.id) continue;
        const err = s.errors?.[0] ? `${s.errors[0].title || ''}${s.errors[0].error_data?.details ? ' — ' + s.errors[0].error_data.details : ''}`.trim() : null;
        // A Meta pode entregar os status fora de ordem: "lido" nunca volta para "entregue".
        db.prepare(`UPDATE crm_wa_messages SET status = ?, error = COALESCE(?, error) WHERE wa_message_id = ? AND direction = 'out'
          AND NOT (status = 'lido' AND ? IN ('entregue','enviado')) AND NOT (status = 'entregue' AND ? = 'enviado')`).run(label, err, s.id, label, label);
      }
    }
  }
  for (const r of pending) crmEvents.emit('lead', r);
  // O robô responde em seguida, em ordem, sem segurar a resposta do webhook para a Meta.
  if (botJobs.length) botQueue = botQueue.then(async () => { for (const j of botJobs) await runBot(j).catch((e) => console.error('Robô WhatsApp', e)); });
  return received;
}

/**
 * Número compartilhado: a mensagem vai para a empresa que já conversa com o cliente (a conversa mais recente);
 * senão para a empresa em que ele já é cliente/lead; senão para a dona do número (quem atende pode transferir).
 */
function routeInbound(group, wa) {
  if (group.length === 1) return group[0];
  const conv = db.prepare(`SELECT business FROM crm_wa_conversations WHERE wa_id = ? AND business IN ${inList(group)} ORDER BY last_message_at DESC LIMIT 1`).get(wa, ...group);
  if (conv) return conv.business;
  const link = db.prepare(`SELECT l.business FROM crm_contact_links l JOIN crm_contacts c ON c.id = l.contact_id WHERE c.whatsapp = ? AND l.business IN ${inList(group)} ORDER BY l.last_interaction_at DESC, l.id DESC LIMIT 1`).get(wa, ...group);
  return link ? link.business : group[0];
}

function inbound(acc, wa, profileName, m) {
  const business = acc.business;
  let contact = db.prepare('SELECT * FROM crm_contacts WHERE whatsapp = ?').get(wa);
  let newLead = false;
  if (!contact) {
    const id = Number(db.prepare('INSERT INTO crm_contacts (full_name, whatsapp, phone) VALUES (?, ?, ?)').run(String(profileName || prettyPhone(wa)).slice(0, 160), wa, prettyPhone(wa)).lastInsertRowid);
    contact = db.prepare('SELECT * FROM crm_contacts WHERE id = ?').get(id);
  }
  const hasLink = db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contact.id, business);
  if (!hasLink && acc.auto_lead) {
    db.prepare(`INSERT INTO crm_contact_links (contact_id, business, status, source, entry_date, next_activity, next_activity_date) VALUES (?, ?, 'lead', 'whatsapp', ?, 'Responder a mensagem do WhatsApp', ?)`).run(contact.id, business, localToday(), localToday());
    logActivity({ business, contact_id: contact.id, type: 'whatsapp', summary: 'Novo lead recebido pelo WhatsApp (cadastro automático)' });
    newLead = true;
  }
  const linked = hasLink || newLead;
  const conv = upsertConversation(business, wa, { contactId: linked ? contact.id : null, profileName });
  const idleHours = Number(botConfig(acc.business).idle_hours) || 12;
  const fresh = !conv.last_message_at || Date.now() - new Date(conv.last_message_at.replace(' ', 'T') + 'Z').getTime() >= idleHours * 3600e3;
  const { body, media } = messageContent(m);
  const at = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString().slice(0, 19).replace('T', ' ') : utcNow();
  db.prepare(`INSERT INTO crm_wa_messages (conversation_id, business, direction, type, body, media_id, media_mime, media_name, wa_message_id, status, at)
    VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?, 'recebido', ?)`).run(conv.id, business, m.type || 'text', body, media?.id ?? null, media?.mime ?? null, media?.name ?? null, m.id || null, at);
  db.prepare(`UPDATE crm_wa_conversations SET last_inbound_at = ?, last_message_at = ?, unread = unread + 1, last_preview = ?, status = 'aberta' WHERE id = ?`)
    .run(at, at, String(body || `[${m.type}]`).slice(0, 120), conv.id);
  if (linked) db.prepare(`UPDATE crm_contact_links SET last_interaction_at = datetime('now') WHERE contact_id = ? AND business = ?`).run(contact.id, business);
  // Pedido de descadastro: o consentimento para mensagens ativas é revogado na hora.
  if (m.type === 'text' && OPT_OUT.test(body || '') && contact.consent_whatsapp) {
    db.prepare(`UPDATE crm_contacts SET consent_whatsapp = 0, consent_whatsapp_at = datetime('now'), consent_source = 'Pedido do cliente pelo WhatsApp' WHERE id = ?`).run(contact.id);
    if (linked) logActivity({ business, contact_id: contact.id, type: 'consentimento', summary: `Cliente pediu para não receber mais mensagens ("${body}"). Consentimento revogado.` });
  }
  return { business, contact_id: contact.id, conversation_id: conv.id, newLead, via: 'whatsapp', fresh, owner: acc.business, text: m.type === 'text' ? body : m.type === 'interactive' || m.type === 'button' ? body : null, optOut: m.type === 'text' && OPT_OUT.test(body || '') };
}

// ---------- Robô de primeiro atendimento ----------
// Responde só a quem escreveu (dentro da janela de 24 h aberta pelo cliente), com texto livre: não usa modelo
// nem faz disparo ativo. Desliga sozinho quando um atendente responde ou quando o cliente escolhe uma opção.
const BOT = { id: null, name: 'Robô de atendimento', businesses: null };
let botQueue = Promise.resolve();
export const _botIdle = () => botQueue;

const BOT_DEFAULTS = {
  gika: {
    greeting: 'Olá{{nome}}! Aqui é a equipe da Gika Treinadora. Como podemos te ajudar? Responda com o número da opção:',
    options: [
      { key: '1', label: 'Personal presencial', reply: 'Ótimo! Em instantes alguém da equipe vai te chamar para entender seu objetivo e sua rotina.', tag: 'presencial' },
      { key: '2', label: 'Consultoria online', reply: 'Perfeito! Já vamos te explicar como funciona a consultoria online.', tag: 'online' },
      { key: '3', label: 'Avaliação física e funcional', reply: 'Certo! Vamos te passar os horários disponíveis para a avaliação.', tag: 'avaliação' },
      { key: '4', label: 'Já sou aluno(a)', reply: 'Que bom falar com você! Já vamos te responder.', tag: 'aluno' },
      { key: '5', label: 'Falar com uma pessoa', reply: '', tag: '' },
    ],
  },
  gamesoul: {
    greeting: 'Olá{{nome}}! Você está falando com a Game Soul Sports e a GFIT Trainer. Responda com o número da opção:',
    options: [
      { key: '1', label: 'Produtos Game Soul Sports', reply: 'Show! Já vamos te ajudar com os produtos.', business: 'gamesoul', tag: 'produtos' },
      { key: '2', label: 'Pedido, troca ou reclamação', reply: 'Certo! Se tiver, mande o número do pedido. Já vamos te atender.', business: 'gamesoul', tag: 'pós-venda' },
      { key: '3', label: 'App GFIT Trainer para personal trainers', reply: 'Que legal! Já vamos te apresentar o app GFIT Trainer.', business: 'gfit', tag: 'demonstração' },
      { key: '4', label: 'Suporte do app GFIT', reply: 'Certo! Conte o que está acontecendo que o suporte da GFIT já te responde.', business: 'gfit', tag: 'suporte' },
      { key: '5', label: 'Falar com uma pessoa', reply: '', tag: '' },
    ],
  },
};
const botBase = (b) => ({
  enabled: false, idle_hours: 12,
  fallback: 'Obrigado! Um atendente vai te responder em breve.',
  invalid: 'Não entendi. Responda só com o número de uma das opções:',
  ...(BOT_DEFAULTS[b] || { greeting: 'Olá{{nome}}! Como podemos te ajudar? Responda com o número da opção:', options: [{ key: '1', label: 'Falar com uma pessoa', reply: '', tag: '' }] }),
});
export function botConfig(business) {
  const own = ownerOf(business);
  return { ...botBase(own), ...parseJson(accountRow(own)?.bot, {}) };
}
export function getBot(user, business) {
  assertBiz(user, business);
  const own = ownerOf(business);
  return { business: own, group: groupOf(own), ...botConfig(own) };
}
export function saveBot(user, business, body) {
  assertBiz(user, business);
  const own = ownerOf(business);
  assertBiz(user, own);
  const group = groupOf(own);
  const txt = (v, max) => String(v ?? '').trim().slice(0, max);
  const options = (Array.isArray(body.options) ? body.options : []).slice(0, 9).map((o, i) => ({
    key: String(i + 1), label: txt(o.label, 60), reply: txt(o.reply, 1000), tag: txt(o.tag, 30).toLowerCase(),
    ...(group.length > 1 ? { business: group.includes(o.business) ? o.business : own } : {}),
  })).filter((o) => o.label);
  const cfg = {
    enabled: !!body.enabled, idle_hours: Math.min(168, Math.max(1, Number(body.idle_hours) || 12)),
    greeting: txt(body.greeting, 1000), fallback: txt(body.fallback, 1000), invalid: txt(body.invalid, 500), options,
  };
  if (cfg.enabled && (!cfg.greeting || !options.length)) throw new HttpError(400, 'Escreva a saudação e pelo menos uma opção antes de ligar o robô.');
  db.prepare("UPDATE crm_wa_accounts SET bot = ?, updated_at = datetime('now') WHERE business = ?").run(JSON.stringify(cfg), own);
  audit({ user, entity: 'crm_wa_accounts', action: 'update', summary: `Robô de atendimento do número da ${own} ${cfg.enabled ? 'ligado' : 'desligado'} (${options.length} opção(ões))` });
  return getBot(user, own);
}
export const botActive = (business) => { const a = numberOf(business); return !!(a?.enabled && a.status === 'conectado' && botConfig(business).enabled); };

const menuText = (cfg, head) => `${head}\n\n${cfg.options.map((o) => `${o.key} - ${o.label}`).join('\n')}`;
function pickOption(cfg, text) {
  const t = String(text || '').trim().toLowerCase().replace(/[.)!-]+$/, '').trim();
  if (!t) return null;
  return cfg.options.find((o) => o.key === t || t === `opção ${o.key}` || t === `opcao ${o.key}` || o.label.toLowerCase() === t) || null;
}

async function runBot(j) {
  if (j.optOut || !botActive(j.owner)) return;
  const cfg = botConfig(j.owner);
  const conv = db.prepare('SELECT * FROM crm_wa_conversations WHERE id = ?').get(j.conversation_id);
  if (!conv) return;
  const say = (text) => sendMessage(BOT, conv.id, { text });
  if (j.fresh) {
    const name = db.prepare('SELECT full_name FROM crm_contacts WHERE id = ?').get(conv.contact_id)?.full_name?.split(' ')[0];
    db.prepare("UPDATE crm_wa_conversations SET bot_state = 'menu', bot_tries = 0 WHERE id = ?").run(conv.id);
    await say(menuText(cfg, cfg.greeting.replaceAll('{{nome}}', name ? `, ${name}` : '')));
    return;
  }
  if (conv.bot_state !== 'menu') return;
  const opt = pickOption(cfg, j.text);
  if (!opt) {
    if (conv.bot_tries + 1 < 2) {
      db.prepare('UPDATE crm_wa_conversations SET bot_tries = bot_tries + 1 WHERE id = ?').run(conv.id);
      await say(menuText(cfg, cfg.invalid || 'Responda com o número da opção:'));
    } else {
      db.prepare('UPDATE crm_wa_conversations SET bot_state = NULL, bot_tries = 0 WHERE id = ?').run(conv.id);
      if (cfg.fallback) await say(cfg.fallback);
    }
    return;
  }
  db.prepare('UPDATE crm_wa_conversations SET bot_state = NULL, bot_tries = 0 WHERE id = ?').run(conv.id);
  let v = conv;
  if (opt.business && opt.business !== conv.business && groupOf(ownerOf(conv.business)).includes(opt.business)) {
    try { moveConversation(BOT, conv, opt.business); v = db.prepare('SELECT * FROM crm_wa_conversations WHERE id = ?').get(conv.id); } catch (e) { console.error('Robô: transferência', e.message); }
  }
  if (opt.tag) {
    const tags = [...new Set([...parseJson(v.tags, []), opt.tag])].slice(0, 15);
    db.prepare('UPDATE crm_wa_conversations SET tags = ? WHERE id = ?').run(JSON.stringify(tags), v.id);
  }
  if (v.contact_id) logActivity({ business: v.business, contact_id: v.contact_id, type: 'whatsapp', summary: `Robô de atendimento: cliente escolheu "${opt.label}"` });
  const reply = opt.reply || cfg.fallback;
  if (reply) await say(reply);
}

export const unreadByBusiness = (user) => {
  const allowed = scopeOf(user);
  if (!allowed.length) return {};
  return Object.fromEntries(db.prepare(`SELECT business, SUM(unread) n FROM crm_wa_conversations WHERE business IN ${inList(allowed)} GROUP BY business`).all(...allowed).map((r) => [r.business, r.n || 0]));
};
export { CRM_BUSINESSES };

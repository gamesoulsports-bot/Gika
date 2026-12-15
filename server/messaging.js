// Envio e recebimento de mensagens: WhatsApp Business (API oficial da Meta, Cloud API) e e-mail (SMTP).
// As credenciais ficam criptografadas no banco (mesma chave do cofre) e nunca voltam para a tela.
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { db, audit } from './db.js';
import { HttpError } from './errors.js';
import { encrypt, decrypt } from './vault.js';

const GRAPH = 'https://graph.facebook.com/v21.0';

function readConfig() {
  const raw = db.prepare(`SELECT value FROM settings WHERE key = 'msg_config'`).get()?.value;
  if (!raw) return { whatsapp: {}, email: {} };
  try { return { whatsapp: {}, email: {}, ...JSON.parse(decrypt(JSON.parse(raw))) }; } catch { return { whatsapp: {}, email: {} }; }
}
function writeConfig(cfg) {
  db.prepare(`INSERT INTO settings(key, value) VALUES ('msg_config', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(encrypt(JSON.stringify(cfg))));
}

/** Credenciais do WhatsApp já salvas em Comunicação → Integrações (usadas só para copiar para o CRM, no servidor). */
export function legacyWhatsAppConfig() {
  const { whatsapp: w } = readConfig();
  return { token: w.token || null, phoneId: w.phoneId || null, appSecret: w.appSecret || null, displayPhone: w.displayPhone || null };
}

export function status() {
  const { whatsapp: w, email: e } = readConfig();
  return {
    whatsapp: { connected: !!(w.token && w.phoneId), phoneId: w.phoneId || '', displayPhone: w.displayPhone || '', verifyToken: w.verifyToken || '', hasAppSecret: !!w.appSecret, autoLead: w.autoLead !== false },
    email: { connected: !!(e.host && e.user && e.pass), host: e.host || '', port: e.port || 465, user: e.user || '', from: e.from || e.user || '', fromName: e.fromName || '' },
  };
}

// Campos em branco mantêm o valor salvo (o token e a senha não voltam para a tela).
export function saveConfig(body, user) {
  const cfg = readConfig();
  const keep = (v, old) => (v === undefined || v === '' ? old : String(v).trim());
  if (body.whatsapp) {
    const w = body.whatsapp;
    if (w.disconnect) cfg.whatsapp = {};
    else {
      cfg.whatsapp = {
        token: keep(w.token, cfg.whatsapp.token),
        phoneId: keep(w.phoneId, cfg.whatsapp.phoneId),
        appSecret: keep(w.appSecret, cfg.whatsapp.appSecret),
        displayPhone: keep(w.displayPhone, cfg.whatsapp.displayPhone),
        verifyToken: cfg.whatsapp.verifyToken || crypto.randomBytes(18).toString('base64url'),
        autoLead: w.autoLead === undefined ? cfg.whatsapp.autoLead !== false : !!w.autoLead,
      };
      if (cfg.whatsapp.phoneId && !/^\d{6,25}$/.test(cfg.whatsapp.phoneId)) throw new HttpError(400, 'O "ID do número de telefone" tem só números.', { phoneId: 'Somente números.' });
    }
  }
  if (body.email) {
    const e = body.email;
    if (e.disconnect) cfg.email = {};
    else {
      cfg.email = {
        host: keep(e.host, cfg.email.host),
        port: Number(keep(e.port, cfg.email.port)) || 465,
        user: keep(e.user, cfg.email.user),
        pass: keep(e.pass, cfg.email.pass),
        from: keep(e.from, cfg.email.from),
        fromName: keep(e.fromName, cfg.email.fromName),
      };
    }
  }
  writeConfig(cfg);
  audit({ user, entity: 'integracoes', action: 'update', summary: `Integrações de mensagens alteradas (${Object.keys(body).join(', ')})` });
  return status();
}

// ---------- Registro de mensagens (enviadas e recebidas) ----------
export function migrateMessaging() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS message_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (datetime('now')),
      channel TEXT NOT NULL,
      direction TEXT NOT NULL,
      contact TEXT NOT NULL,
      contact_name TEXT,
      subject TEXT,
      body TEXT,
      status TEXT NOT NULL,
      error TEXT,
      external_id TEXT,
      user_id INTEGER,
      student_id INTEGER,
      lead_id INTEGER,
      read INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_message_log_contact ON message_log(channel, contact);
  `);
}
const logMsg = (m) =>
  db.prepare(`INSERT INTO message_log (channel, direction, contact, contact_name, subject, body, status, error, external_id, user_id, student_id, lead_id, read)
    VALUES (@channel, @direction, @contact, @contact_name, @subject, @body, @status, @error, @external_id, @user_id, @student_id, @lead_id, @read)`).run({
    contact_name: null, subject: null, body: null, error: null, external_id: null, user_id: null, student_id: null, lead_id: null, read: 1, ...m,
  }).lastInsertRowid;

// Número brasileiro no formato internacional (somente dígitos).
export function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  if (d.length < 12 || d.length > 15) throw new HttpError(400, 'Telefone inválido. Use DDD + número.', { to: 'Telefone inválido.' });
  return d;
}

let fetchImpl = (...a) => fetch(...a);
let transportFactory = (cfg) => nodemailer.createTransport({ host: cfg.host, port: cfg.port, secure: Number(cfg.port) === 465, auth: { user: cfg.user, pass: cfg.pass } });
export const _setTestDoubles = ({ fetch: f, transport: t }) => { if (f) fetchImpl = f; if (t) transportFactory = t; };

const WA_ERRORS = {
  131047: 'Já se passaram mais de 24 horas desde a última mensagem desta pessoa. Pelas regras do WhatsApp, só é possível iniciar a conversa com um modelo aprovado pela Meta.',
  131026: 'Este número não tem WhatsApp ou não pode receber mensagens.',
  190: 'O token do WhatsApp expirou ou é inválido. Gere um token permanente e salve de novo em Integrações.',
  131030: 'Número fora da lista de teste. No modo de teste da Meta, cadastre o número do destinatário no painel do app.',
};

export async function sendWhatsApp({ to, text, template, user, student_id = null, lead_id = null, name = null }) {
  const { whatsapp: w } = readConfig();
  if (!w.token || !w.phoneId) throw new HttpError(400, 'O WhatsApp Business ainda não está conectado (Comunicação → Integrações).');
  const phone = normalizePhone(to);
  const body = template
    ? { messaging_product: 'whatsapp', to: phone, type: 'template', template: { name: template.name, language: { code: template.language || 'pt_BR' }, ...(template.params?.length ? { components: [{ type: 'body', parameters: template.params.map((t) => ({ type: 'text', text: String(t).slice(0, 1000) })) }] } : {}) } }
    : { messaging_product: 'whatsapp', to: phone, type: 'text', text: { body: String(text || '').slice(0, 4096), preview_url: true } };
  if (!template && !String(text || '').trim()) throw new HttpError(400, 'Escreva a mensagem.');
  let res, json;
  try {
    res = await fetchImpl(`${GRAPH}/${w.phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${w.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    json = await res.json().catch(() => ({}));
  } catch {
    throw new HttpError(502, 'Não foi possível falar com o WhatsApp agora. Tente de novo.');
  }
  const base = { channel: 'whatsapp', direction: 'out', contact: phone, contact_name: name, body: template ? `[modelo ${template.name}]${template.params?.length ? ' ' + template.params.join(' · ') : ''}` : text, user_id: user?.id ?? null, student_id, lead_id };
  if (!res.ok) {
    const code = json?.error?.code;
    const msg = WA_ERRORS[code] || `O WhatsApp recusou o envio: ${json?.error?.message || res.status}`;
    logMsg({ ...base, status: 'erro', error: msg });
    throw new HttpError(400, msg);
  }
  const id = logMsg({ ...base, status: 'enviado', external_id: json?.messages?.[0]?.id ?? null });
  afterSend({ channel: 'whatsapp', text: base.body, student_id, user });
  return { id, status: 'enviado' };
}

export async function sendEmail({ to, subject, text, user, student_id = null, lead_id = null, name = null, logText = null }) {
  const { email: e } = readConfig();
  if (!e.host || !e.user || !e.pass) throw new HttpError(400, 'O e-mail ainda não está conectado (Comunicação → Integrações).');
  const addr = String(to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) throw new HttpError(400, 'E-mail inválido.', { to: 'E-mail inválido.' });
  if (!String(text || '').trim()) throw new HttpError(400, 'Escreva a mensagem.');
  // logText: o que fica salvo no histórico (ex.: convites não guardam o link de acesso).
  const base = { channel: 'email', direction: 'out', contact: addr, contact_name: name, subject: subject || '(sem assunto)', body: logText ?? text, user_id: user?.id ?? null, student_id, lead_id };
  try {
    const info = await transportFactory(e).sendMail({ from: e.fromName ? { name: e.fromName, address: e.from || e.user } : e.from || e.user, to: addr, subject: subject || '(sem assunto)', text });
    const id = logMsg({ ...base, status: 'enviado', external_id: info?.messageId ?? null });
    afterSend({ channel: 'email', text: `${subject ? subject + ': ' : ''}${logText ?? text}`, student_id, user });
    return { id, status: 'enviado' };
  } catch (err) {
    const msg = err?.code === 'EAUTH' ? 'Usuário ou senha do e-mail recusados pelo servidor.' : err?.code === 'ECONNECTION' || err?.code === 'ETIMEDOUT' ? 'Não foi possível conectar ao servidor de e-mail. Confira servidor e porta.' : `Falha ao enviar o e-mail: ${err?.message || 'erro desconhecido'}`;
    logMsg({ ...base, status: 'erro', error: msg });
    throw new HttpError(400, msg);
  }
}

// Mensagem para aluno também entra no histórico de comunicação dele.
function afterSend({ channel, text, student_id, user }) {
  if (!student_id) return;
  db.prepare(`INSERT INTO communications (student_id, date, type, channel, summary, status) VALUES (?, date('now','localtime'), 'mensagem', ?, ?, 'resolvido')`).run(student_id, channel, String(text).slice(0, 4000));
  audit({ user, entity: 'communications', studentId: student_id, action: 'create', summary: `Mensagem enviada por ${channel}` });
}

// ---------- Webhook do WhatsApp (mensagens recebidas e status) ----------
export function verifyWebhook(query) {
  const { whatsapp: w } = readConfig();
  if (query['hub.mode'] === 'subscribe' && w.verifyToken && query['hub.verify_token'] === w.verifyToken) return String(query['hub.challenge'] || '');
  return null;
}
export function validSignature(rawBody, header) {
  const { whatsapp: w } = readConfig();
  if (!w.appSecret) return false; // sem a "chave secreta do app" não há como provar que veio da Meta: recusa
  if (!rawBody || !header?.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', w.appSecret).update(rawBody).digest('hex');
  const got = header.slice(7);
  return got.length === expected.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}
function autoLead(phone, name, firstText) {
  const d = String(phone).replace(/\D/g, '');
  const local = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  const pretty = local.length === 11 ? `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}` : local.length === 10 ? `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}` : `+${d}`;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const id = db.prepare(`INSERT INTO leads (business, name, phone, entry_date, source, stage, notes, next_action, next_contact_date, stage_changed_at, created_at, updated_at)
    VALUES ('gika', ?, ?, ?, 'whatsapp', 'novo', ?, 'Responder a mensagem do WhatsApp', ?, datetime('now'), datetime('now'), datetime('now'))`)
    .run(String(name || pretty).slice(0, 120), pretty, today, `Chegou pelo WhatsApp. Primeira mensagem: "${firstText.slice(0, 500)}"`, today).lastInsertRowid;
  audit({ user: null, entity: 'leads', entityId: Number(id), action: 'create', summary: 'Lead criado automaticamente por mensagem no WhatsApp' });
  return Number(id);
}

/** Conversa de WhatsApp de um lead (pelo vínculo ou pelo telefone). */
export function leadConversation(leadId) {
  const l = db.prepare('SELECT id, phone FROM leads WHERE id = ?').get(leadId);
  if (!l) throw new HttpError(404, 'Lead não encontrado.');
  const tail = String(l.phone || '').replace(/\D/g, '').slice(-8);
  const rows = db.prepare(`SELECT id, direction, body, status, error, at AS created_at, contact FROM message_log
    WHERE channel = 'whatsapp' AND (lead_id = ? ${tail.length === 8 ? 'OR contact LIKE ?' : ''}) ORDER BY id DESC LIMIT 200`).all(...(tail.length === 8 ? [leadId, `%${tail}`] : [leadId])).reverse();
  if (rows.length) db.prepare(`UPDATE message_log SET read = 1 WHERE channel = 'whatsapp' AND direction = 'in' AND (lead_id = ? ${tail.length === 8 ? 'OR contact LIKE ?' : ''})`).run(...(tail.length === 8 ? [leadId, `%${tail}`] : [leadId]));
  const lastIn = [...rows].reverse().find((m) => m.direction === 'in');
  // O WhatsApp só deixa responder com texto livre até 24h depois da última mensagem do cliente.
  const open = !!lastIn && Date.now() - new Date(lastIn.created_at.replace(' ', 'T') + 'Z').getTime() < 24 * 3600e3;
  return { messages: rows, window_open: open, connected: status().whatsapp.connected };
}

export function receiveWebhook(payload) {
  let received = 0;
  for (const entry of payload?.entry || []) {
    for (const ch of entry.changes || []) {
      const v = ch.value || {};
      const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of v.messages || []) {
        if (m.id && db.prepare(`SELECT 1 FROM message_log WHERE external_id = ?`).get(m.id)) continue;
        const text = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? `[${m.type || 'mensagem'}]`;
        const phone = String(m.from || '');
        const lead = db.prepare(`SELECT id FROM leads WHERE replace(replace(replace(replace(phone,' ',''),'-',''),'(',''),')','') LIKE ? LIMIT 1`).get(`%${phone.slice(-8)}`);
        const student = db.prepare(`SELECT id FROM students WHERE replace(replace(replace(replace(phone,' ',''),'-',''),'(',''),')','') LIKE ? LIMIT 1`).get(`%${phone.slice(-8)}`);
        // Número desconhecido (nem aluno nem lead): vira lead novo no CRM da Gika, com origem WhatsApp.
        let leadId = lead?.id ?? null;
        if (!leadId && !student && readConfig().whatsapp.autoLead !== false) leadId = autoLead(phone, names[phone], String(text));
        logMsg({ channel: 'whatsapp', direction: 'in', contact: phone, contact_name: names[phone] || null, body: String(text).slice(0, 4096), status: 'recebido', external_id: m.id || null, read: 0, student_id: student?.id ?? null, lead_id: leadId });
        received++;
      }
      for (const s of v.statuses || []) {
        if (s.id && ['delivered', 'read', 'failed'].includes(s.status)) {
          const label = { delivered: 'entregue', read: 'lido', failed: 'erro' }[s.status];
          db.prepare(`UPDATE message_log SET status = ?, error = COALESCE(?, error) WHERE external_id = ? AND direction = 'out'`).run(label, s.errors?.[0]?.title ?? null, s.id);
        }
      }
    }
  }
  return received;
}

export function inbox({ channel, contact, limit = 200 } = {}) {
  const where = [];
  const p = [];
  if (channel) { where.push('m.channel = ?'); p.push(channel); }
  if (contact) { where.push('m.contact = ?'); p.push(contact); }
  return db.prepare(`SELECT m.*, s.full_name student_name, l.name lead_name FROM message_log m
    LEFT JOIN students s ON s.id = m.student_id LEFT JOIN leads l ON l.id = m.lead_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY m.id DESC LIMIT ?`).all(...p, Math.min(limit, 1000));
}
export const unreadCount = () => db.prepare(`SELECT COUNT(*) c FROM message_log WHERE direction = 'in' AND read = 0`).get().c;
export const markRead = (channel, contact) => db.prepare(`UPDATE message_log SET read = 1 WHERE channel = ? AND contact = ? AND direction = 'in'`).run(channel, contact);

// CRM Grupo G3 — regras de negócio (contatos, vínculos por empresa, funil, tarefas, histórico e painel).
// Toda função recebe o usuário e só enxerga as empresas que ele pode ver (users.businesses).
import { EventEmitter } from 'node:events';
import { db, audit } from '../db.js';
import { HttpError } from '../errors.js';
import { CRM_BUSINESSES, CONTACT_STATUS, CRM_SOURCES, TASK_PRIORITY, ACTIVITY_TYPES, TICKET_TYPES, TICKET_STATUS, STAGE_KINDS, DEAL_FIELDS, LINK_FIELDS, COMPANY_PRODUCTS } from '../../shared/crm.js';

// Eventos internos (ex.: lead novo) usados pelas automações.
export const crmEvents = new EventEmitter();

// Horário de Brasília (sem horário de verão desde 2019). Datas do sistema ficam em UTC no banco.
export const TZ = '-3 hours';
export const localToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
export const localNow = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', 'T').slice(0, 16);
const utcNow = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

// ---------- Escopo por empresa ----------
export function scopeOf(user) {
  if (!user) return [];
  return user.businesses ? CRM_BUSINESSES.filter((b) => user.businesses.includes(b)) : [...CRM_BUSINESSES];
}
export function assertBiz(user, b) {
  if (!CRM_BUSINESSES.includes(b)) throw new HttpError(400, 'Empresa inválida.', { business: 'Escolha a empresa.' });
  if (!scopeOf(user).includes(b)) throw new HttpError(403, 'Você não tem acesso a essa empresa.');
  return b;
}
/** Lista de empresas pedida no filtro (?business=gika,gfit), limitada ao que o usuário pode ver. */
export function bizFilter(user, raw) {
  const allowed = scopeOf(user);
  if (!raw || raw === 'todas') return allowed;
  const asked = String(raw).split(',').filter((b) => allowed.includes(b));
  return asked.length ? asked : ['__nenhuma__'];
}
const inList = (arr) => `(${arr.map(() => '?').join(',')})`;

// ---------- Validação simples ----------
const clean = (v, max = 300) => {
  if (v === undefined || v === null) return null;
  const s = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!s) return null;
  if (s.length > max) throw new HttpError(400, `Texto muito longo (máximo ${max} caracteres).`);
  return s;
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DUE_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;
const cleanDate = (v, field, re = DATE_RE) => {
  const s = clean(v, 20);
  if (s && !re.test(s)) throw new HttpError(400, 'Data inválida.', { [field]: 'Data inválida.' });
  return s;
};
const cleanOpt = (v, options, field) => {
  const s = clean(v, 60);
  if (s && !options.some((o) => o[0] === s)) throw new HttpError(400, 'Opção inválida.', { [field]: 'Opção inválida.' });
  return s;
};
const cleanMoney = (v) => {
  if (v === undefined || v === null || v === '') return 0;
  const str = String(v).trim();
  const n = Number(str.includes(',') ? str.replace(/\./g, '').replace(',', '.') : str);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new HttpError(400, 'Valor inválido.', { value: 'Valor inválido.' });
  return Math.round(n * 100) / 100;
};
const cleanTags = (v) => {
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  return JSON.stringify([...new Set(arr.map((t) => String(t).trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 20));
};
const cleanExtra = (v, fields) => {
  const out = {};
  const src = v && typeof v === 'object' ? v : {};
  for (const f of fields || []) {
    const x = src[f.name];
    if (x === undefined || x === null || x === '') continue;
    if (f.type === 'select' && !f.options.some((o) => o[0] === x)) continue;
    if (f.type === 'number') { const n = Number(x); if (Number.isFinite(n)) out[f.name] = n; continue; }
    if (f.type === 'date' && !DATE_RE.test(String(x))) continue;
    out[f.name] = String(x).slice(0, 200);
  }
  return JSON.stringify(out);
};
const parseJson = (s, def) => { try { return s ? JSON.parse(s) : def; } catch { return def; } };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Número de WhatsApp no formato internacional, só dígitos (Brasil: acrescenta 55). Devolve null se inválido. */
export function normalizeWa(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d.length >= 12 && d.length <= 15 ? d : null;
}
export function prettyPhone(d) {
  if (!d) return '';
  const l = d.startsWith('55') && d.length >= 12 ? d.slice(2) : null;
  if (l?.length === 11) return `(${l.slice(0, 2)}) ${l.slice(2, 7)}-${l.slice(7)}`;
  if (l?.length === 10) return `(${l.slice(0, 2)}) ${l.slice(2, 6)}-${l.slice(6)}`;
  return `+${d}`;
}

function checkOwner(id) {
  if (id === undefined || id === null || id === '') return null;
  const n = Number(id);
  if (!Number.isInteger(n) || !db.prepare('SELECT 1 FROM users WHERE id = ? AND active = 1').get(n)) throw new HttpError(400, 'Responsável inválido.', { owner_id: 'Responsável inválido.' });
  return n;
}

// ---------- Histórico ----------
export function logActivity({ business, contact_id = null, deal_id = null, type = 'nota', summary, user = null }) {
  db.prepare('INSERT INTO crm_activities (business, contact_id, deal_id, type, summary, user_id, user_name) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(business, contact_id, deal_id, type, String(summary).slice(0, 4000), user?.id ?? null, user?.name ?? 'Sistema');
  if (contact_id) db.prepare(`UPDATE crm_contact_links SET last_interaction_at = datetime('now') WHERE contact_id = ? AND business = ?`).run(contact_id, business);
}

// ---------- Empresas ----------
export function companies(user) {
  const allowed = scopeOf(user);
  return db.prepare('SELECT * FROM crm_companies ORDER BY sort').all().filter((c) => allowed.includes(c.key)).map((c) => ({ ...c, colors: parseJson(c.colors, {}), active: !!c.active }));
}
export function updateCompany(user, key, body) {
  assertBiz(user, key);
  const before = db.prepare('SELECT * FROM crm_companies WHERE key = ?').get(key);
  const colors = { ...parseJson(before.colors, {}) };
  for (const k of ['primary', 'accent', 'text']) {
    const v = body.colors?.[k];
    if (v !== undefined) {
      if (!/^#[0-9a-fA-F]{6}$/.test(v)) throw new HttpError(400, 'Cor inválida (use #RRGGBB).');
      colors[k] = v;
    }
  }
  db.prepare(`UPDATE crm_companies SET name = ?, short = ?, segment = ?, goal = ?, colors = ?, updated_at = datetime('now') WHERE key = ?`)
    .run(clean(body.name, 120) || before.name, clean(body.short, 40) || before.short, body.segment !== undefined ? clean(body.segment, 2000) : before.segment, body.goal !== undefined ? clean(body.goal, 2000) : before.goal, JSON.stringify(colors), key);
  audit({ user, entity: 'crm_companies', action: 'update', summary: `Empresa ${key} alterada no CRM` });
  return companies(user).find((c) => c.key === key);
}

// ---------- Usuários (responsáveis) ----------
export function teamFor(user, business) {
  const rows = db.prepare(`SELECT id, name, role, grants, businesses, crm_profile FROM users WHERE active = 1 AND role IN ('admin','profissional') ORDER BY name`).all();
  return rows.filter((u) => {
    if (u.role === 'admin') return true;
    const g = parseJson(u.grants, {});
    if (!Object.keys(g).some((k) => k.startsWith('crm_'))) return false;
    const b = parseJson(u.businesses, null);
    return !business || !Array.isArray(b) || !b.length || b.includes(business);
  }).map((u) => ({ id: u.id, name: u.name, crm_profile: u.crm_profile || (u.role === 'admin' ? 'admin_geral' : null) }));
}

// ---------- Contatos ----------
function contactPayload(body, { partial = false } = {}) {
  const out = {};
  const has = (k) => !partial || Object.prototype.hasOwnProperty.call(body, k);
  if (has('full_name')) {
    out.full_name = clean(body.full_name, 160);
    if (!out.full_name) throw new HttpError(400, 'Informe o nome completo.', { full_name: 'Obrigatório.' });
  }
  if (has('phone')) {
    out.phone = clean(body.phone, 30);
    if (out.phone && !/^[\d\s()+-]{8,20}$/.test(out.phone)) throw new HttpError(400, 'Telefone inválido.', { phone: 'Telefone inválido.' });
  }
  if (has('whatsapp')) {
    const raw = clean(body.whatsapp, 30);
    out.whatsapp = raw ? normalizeWa(raw) : null;
    if (raw && !out.whatsapp) throw new HttpError(400, 'WhatsApp inválido. Use DDD + número.', { whatsapp: 'WhatsApp inválido.' });
  }
  if (has('email')) {
    out.email = clean(body.email, 160)?.toLowerCase() ?? null;
    if (out.email && !EMAIL_RE.test(out.email)) throw new HttpError(400, 'E-mail inválido.', { email: 'E-mail inválido.' });
  }
  for (const k of ['document', 'city']) if (has(k)) out[k] = clean(body[k], 60);
  if (has('birth_date')) out.birth_date = cleanDate(body.birth_date, 'birth_date');
  return out;
}
function linkPayload(business, body, { partial = false } = {}) {
  const out = {};
  const has = (k) => !partial || Object.prototype.hasOwnProperty.call(body, k);
  if (has('status')) out.status = cleanOpt(body.status, CONTACT_STATUS, 'status') || 'lead';
  if (has('source')) out.source = cleanOpt(body.source, CRM_SOURCES, 'source');
  if (has('entry_date')) out.entry_date = cleanDate(body.entry_date, 'entry_date') || localToday();
  if (has('owner_id')) out.owner_id = checkOwner(body.owner_id);
  if (has('tags')) out.tags = cleanTags(body.tags);
  if (has('extra')) out.extra = cleanExtra(body.extra, LINK_FIELDS[business]);
  if (has('notes')) out.notes = clean(body.notes, 20000);
  if (has('next_activity')) out.next_activity = clean(body.next_activity, 300);
  if (has('next_activity_date')) out.next_activity_date = cleanDate(body.next_activity_date, 'next_activity_date');
  return out;
}

function findExisting({ whatsapp, email }) {
  if (whatsapp) {
    const c = db.prepare('SELECT * FROM crm_contacts WHERE whatsapp = ?').get(whatsapp);
    if (c) return c;
  }
  if (email) return db.prepare('SELECT * FROM crm_contacts WHERE email = ? AND anonymized_at IS NULL ORDER BY id LIMIT 1').get(email) || null;
  return null;
}

const visibleLink = (user, contactId) => {
  const allowed = scopeOf(user);
  return allowed.length ? db.prepare(`SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business IN ${inList(allowed)}`).get(contactId, ...allowed) : null;
};
export function assertContact(user, id) {
  const c = db.prepare('SELECT * FROM crm_contacts WHERE id = ?').get(Number(id));
  if (!c || !visibleLink(user, c.id)) throw new HttpError(404, 'Contato não encontrado.');
  return c;
}

/**
 * Cadastra um contato numa empresa. Se a pessoa já existe (mesmo WhatsApp ou e-mail), não duplica:
 * cria só o relacionamento com a empresa e completa os dados que estavam em branco.
 */
export function createContact(user, body, { silentAudit = false } = {}) {
  const business = assertBiz(user, body.business);
  const c = contactPayload(body);
  const l = linkPayload(business, body);
  const result = db.transaction(() => {
    let contact = findExisting(c);
    let merged = false;
    if (contact) {
      if (db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contact.id, business)) {
        throw new HttpError(409, 'Este contato já está cadastrado nesta empresa.', { existing_id: contact.id });
      }
      const fill = Object.entries(c).filter(([k, v]) => v && !contact[k] && k !== 'full_name');
      if (fill.length) db.prepare(`UPDATE crm_contacts SET ${fill.map(([k]) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...fill.map(([, v]) => v), contact.id);
      merged = true;
    } else {
      const cols = Object.keys(c);
      const id = db.prepare(`INSERT INTO crm_contacts (${cols.join(',')}, created_by) VALUES (${cols.map(() => '?').join(',')}, ?)`).run(...cols.map((k) => c[k]), user?.id ?? null).lastInsertRowid;
      contact = { id: Number(id) };
    }
    const lcols = Object.keys(l);
    db.prepare(`INSERT INTO crm_contact_links (contact_id, business, ${lcols.join(',')}) VALUES (?, ?, ${lcols.map(() => '?').join(',')})`).run(contact.id, business, ...lcols.map((k) => l[k]));
    applyConsent(contact.id, business, body, user);
    logActivity({ business, contact_id: contact.id, type: 'sistema', summary: merged ? 'Contato já existente no grupo vinculado a esta empresa' : 'Contato cadastrado', user });
    if (!silentAudit) audit({ user, entity: 'crm_contacts', entityId: contact.id, action: 'create', summary: `Contato ${merged ? 'vinculado' : 'cadastrado'} no CRM (${business})` });
    return { id: contact.id, merged };
  })();
  if (!silentAudit) crmEvents.emit('lead', { business, contact_id: result.id, via: 'manual', user });
  return result;
}

function applyConsent(contactId, business, body, user) {
  if (body.consent_whatsapp === undefined) return;
  const before = db.prepare('SELECT consent_whatsapp FROM crm_contacts WHERE id = ?').get(contactId);
  const on = body.consent_whatsapp === true || body.consent_whatsapp === 1 || body.consent_whatsapp === '1' || body.consent_whatsapp === 'true';
  if (!!before.consent_whatsapp === on) return;
  const source = clean(body.consent_source, 200) || (on ? 'Registrado manualmente' : 'Revogado manualmente');
  db.prepare(`UPDATE crm_contacts SET consent_whatsapp = ?, consent_whatsapp_at = datetime('now'), consent_source = ?, updated_at = datetime('now') WHERE id = ?`).run(on ? 1 : 0, source, contactId);
  logActivity({ business, contact_id: contactId, type: 'consentimento', summary: on ? `Consentimento para mensagens no WhatsApp registrado (${source})` : `Consentimento para WhatsApp revogado (${source})`, user });
}

export function updateContact(user, id, body) {
  const before = assertContact(user, id);
  if (before.anonymized_at) throw new HttpError(400, 'Este contato foi anonimizado (LGPD) e não pode ser editado.');
  const c = contactPayload(body, { partial: true });
  if (c.whatsapp && c.whatsapp !== before.whatsapp && db.prepare('SELECT 1 FROM crm_contacts WHERE whatsapp = ? AND id <> ?').get(c.whatsapp, before.id)) {
    throw new HttpError(409, 'Já existe outro contato com este WhatsApp.', { whatsapp: 'WhatsApp já cadastrado em outro contato.' });
  }
  const cols = Object.keys(c);
  if (cols.length) db.prepare(`UPDATE crm_contacts SET ${cols.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((k) => c[k]), before.id);
  if (body.consent_whatsapp !== undefined) {
    const b = clean(body.business, 20);
    applyConsent(before.id, b && scopeOf(user).includes(b) ? b : scopeOf(user).find((x) => db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(before.id, x)), body, user);
  }
  const changed = cols.filter((k) => String(before[k] ?? '') !== String(c[k] ?? ''));
  if (changed.length) audit({ user, entity: 'crm_contacts', entityId: before.id, action: 'update', summary: `Contato alterado: ${changed.join(', ')}` });
  return getContact(user, before.id);
}

/** Atualiza (ou cria) o relacionamento do contato com uma empresa. */
export function saveLink(user, contactId, business, body) {
  assertBiz(user, business);
  const contact = db.prepare('SELECT * FROM crm_contacts WHERE id = ?').get(Number(contactId));
  if (!contact) throw new HttpError(404, 'Contato não encontrado.');
  const before = db.prepare('SELECT * FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contact.id, business);
  if (!before) {
    if (!visibleLink(user, contact.id)) throw new HttpError(404, 'Contato não encontrado.');
    const l = linkPayload(business, body);
    const cols = Object.keys(l);
    db.prepare(`INSERT INTO crm_contact_links (contact_id, business, ${cols.join(',')}) VALUES (?, ?, ${cols.map(() => '?').join(',')})`).run(contact.id, business, ...cols.map((k) => l[k]));
    logActivity({ business, contact_id: contact.id, type: 'sistema', summary: 'Contato vinculado a esta empresa', user });
    audit({ user, entity: 'crm_contact_links', entityId: contact.id, action: 'create', summary: `Contato vinculado à empresa ${business}` });
    return getContact(user, contact.id);
  }
  const l = linkPayload(business, body, { partial: true });
  if (l.status && l.status !== before.status) {
    if (['inativo', 'perdido'].includes(before.status) && ['cliente', 'em_atendimento'].includes(l.status)) {
      l.reactivated_at = utcNow();
      logActivity({ business, contact_id: contact.id, type: 'reativacao', summary: `Cliente reativado (${before.status} → ${l.status})`, user });
    } else {
      logActivity({ business, contact_id: contact.id, type: 'sistema', summary: `Situação alterada: ${before.status} → ${l.status}`, user });
    }
  }
  const cols = Object.keys(l);
  if (cols.length) db.prepare(`UPDATE crm_contact_links SET ${cols.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((k) => l[k]), before.id);
  audit({ user, entity: 'crm_contact_links', entityId: contact.id, action: 'update', summary: `Relacionamento com ${business} alterado: ${cols.join(', ') || 'sem mudanças'}` });
  return getContact(user, contact.id);
}

/** Desfaz o relacionamento com uma empresa (apaga oportunidades, tarefas e histórico dessa empresa). */
export function removeLink(user, contactId, business) {
  assertBiz(user, business);
  const link = db.prepare('SELECT * FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(Number(contactId), business);
  if (!link) throw new HttpError(404, 'Relacionamento não encontrado.');
  db.transaction(() => {
    for (const t of ['crm_deals', 'crm_tasks', 'crm_activities', 'crm_tickets']) db.prepare(`DELETE FROM ${t} WHERE contact_id = ? AND business = ?`).run(link.contact_id, business);
    db.prepare('UPDATE crm_wa_conversations SET contact_id = NULL WHERE contact_id = ? AND business = ?').run(link.contact_id, business);
    db.prepare('DELETE FROM crm_contact_links WHERE id = ?').run(link.id);
    // Sem nenhum relacionamento, o cadastro central deixa de existir.
    if (!db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ?').get(link.contact_id)) db.prepare('DELETE FROM crm_contacts WHERE id = ?').run(link.contact_id);
  })();
  audit({ user, entity: 'crm_contact_links', entityId: link.contact_id, action: 'delete', summary: `Relacionamento do contato com ${business} excluído` });
}

export function listContacts(user, q = {}) {
  const biz = bizFilter(user, q.business);
  const where = [`l.business IN ${inList(biz)}`];
  const p = [...biz];
  if (q.status) { where.push('l.status = ?'); p.push(String(q.status)); }
  if (q.source) { where.push('l.source = ?'); p.push(String(q.source)); }
  if (q.owner_id) { where.push('l.owner_id = ?'); p.push(Number(q.owner_id)); }
  if (q.tag) { where.push("EXISTS (SELECT 1 FROM json_each(l.tags) WHERE value = ?)"); p.push(String(q.tag).toLowerCase()); }
  if (q.q) {
    const s = `%${String(q.q).trim()}%`;
    const digits = String(q.q).replace(/\D/g, '');
    where.push(`(c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?${digits.length >= 4 ? ' OR c.whatsapp LIKE ?' : ''})`);
    p.push(s, s, s, ...(digits.length >= 4 ? [`%${digits}%`] : []));
  }
  if (q.from) { where.push('l.entry_date >= ?'); p.push(String(q.from)); }
  if (q.to) { where.push('l.entry_date <= ?'); p.push(String(q.to)); }
  const limit = Math.min(Math.max(Number(q.limit) || 300, 1), 2000);
  return db.prepare(`SELECT c.id, c.full_name, c.phone, c.whatsapp, c.email, c.consent_whatsapp, c.anonymized_at,
      l.business, l.status, l.source, l.entry_date, l.owner_id, u.name owner_name, l.tags, l.next_activity, l.next_activity_date, l.last_interaction_at,
      (SELECT COUNT(*) FROM crm_deals d WHERE d.contact_id = c.id AND d.business = l.business AND d.status = 'aberta') open_deals,
      (SELECT COUNT(*) FROM crm_contact_links x WHERE x.contact_id = c.id) companies_count
    FROM crm_contact_links l JOIN crm_contacts c ON c.id = l.contact_id LEFT JOIN users u ON u.id = l.owner_id
    WHERE ${where.join(' AND ')} ORDER BY l.entry_date DESC, l.id DESC LIMIT ${limit}`).all(...p).map((r) => ({ ...r, tags: parseJson(r.tags, []) }));
}

export function getContact(user, id) {
  const c = assertContact(user, id);
  const allowed = scopeOf(user);
  const args = [c.id, ...allowed];
  const links = db.prepare(`SELECT l.*, u.name owner_name FROM crm_contact_links l LEFT JOIN users u ON u.id = l.owner_id WHERE l.contact_id = ? AND l.business IN ${inList(allowed)} ORDER BY l.id`).all(...args)
    .map((l) => ({ ...l, tags: parseJson(l.tags, []), extra: parseJson(l.extra, {}) }));
  // Empresas fora do acesso do usuário: aparece só que existe relacionamento, sem dados.
  const otherCompanies = db.prepare(`SELECT business FROM crm_contact_links WHERE contact_id = ? AND business NOT IN ${inList(allowed)}`).all(...args).map((r) => r.business);
  return {
    ...c,
    whatsapp_pretty: prettyPhone(c.whatsapp),
    links,
    other_companies: otherCompanies.length,
    deals: listDeals(user, { contact_id: c.id, business: 'todas', include_closed: 1 }),
    tasks: listTasks(user, { contact_id: c.id, business: 'todas', status: 'todas' }),
    tickets: db.prepare(`SELECT t.*, u.name owner_name FROM crm_tickets t LEFT JOIN users u ON u.id = t.owner_id WHERE t.contact_id = ? AND t.business IN ${inList(allowed)} ORDER BY t.id DESC`).all(...args),
    activities: db.prepare(`SELECT * FROM crm_activities WHERE contact_id = ? AND business IN ${inList(allowed)} ORDER BY id DESC LIMIT 300`).all(...args),
    conversations: db.prepare(`SELECT id, business, wa_id, status, unread, last_message_at, last_preview FROM crm_wa_conversations WHERE contact_id = ? AND business IN ${inList(allowed)} ORDER BY last_message_at DESC`).all(...args),
  };
}

export function addActivity(user, contactId, body) {
  const business = assertBiz(user, body.business);
  const c = assertContact(user, contactId);
  if (!db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(c.id, business)) throw new HttpError(400, 'O contato não tem relacionamento com esta empresa.');
  const type = cleanOpt(body.type, ACTIVITY_TYPES, 'type') || 'nota';
  const summary = clean(body.summary, 4000);
  if (!summary) throw new HttpError(400, 'Escreva o registro.', { summary: 'Obrigatório.' });
  let dealId = null;
  if (body.deal_id) {
    const d = db.prepare('SELECT id FROM crm_deals WHERE id = ? AND contact_id = ? AND business = ?').get(Number(body.deal_id), c.id, business);
    if (!d) throw new HttpError(400, 'Oportunidade inválida.');
    dealId = d.id;
  }
  logActivity({ business, contact_id: c.id, deal_id: dealId, type, summary, user });
  return { ok: true };
}

// ---------- Etapas do funil ----------
export function listStages(user, business, { all = false } = {}) {
  assertBiz(user, business);
  return db.prepare(`SELECT * FROM crm_stages WHERE business = ? ${all ? '' : 'AND active = 1'} ORDER BY position, id`).all(business).map((s) => ({ ...s, active: !!s.active }));
}
/** Salva a lista inteira de etapas (ordem, nome, tipo, ativa). Etapas com oportunidades não podem sumir: são desativadas. */
export function saveStages(user, business, list) {
  assertBiz(user, business);
  if (!Array.isArray(list) || !list.length) throw new HttpError(400, 'Informe as etapas.');
  const rows = list.map((s, i) => ({ id: s.id ? Number(s.id) : null, name: clean(s.name, 60), kind: cleanOpt(s.kind, STAGE_KINDS, 'kind') || 'aberta', active: s.active === false ? 0 : 1, position: i }));
  if (rows.some((r) => !r.name)) throw new HttpError(400, 'Toda etapa precisa de nome.');
  const act = rows.filter((r) => r.active);
  if (!act.some((r) => r.kind === 'ganho') || !act.some((r) => r.kind === 'perdido')) throw new HttpError(400, 'O funil precisa ter pelo menos uma etapa ativa de "Fechado — ganho" e uma de "Fechado — perdido".');
  if (!act.some((r) => r.kind === 'aberta')) throw new HttpError(400, 'O funil precisa ter pelo menos uma etapa ativa "Em andamento".');
  db.transaction(() => {
    const existing = db.prepare('SELECT id FROM crm_stages WHERE business = ?').all(business).map((r) => r.id);
    const keep = new Set();
    for (const r of rows) {
      if (r.id && existing.includes(r.id)) {
        db.prepare('UPDATE crm_stages SET name = ?, kind = ?, active = ?, position = ? WHERE id = ?').run(r.name, r.kind, r.active, r.position, r.id);
        keep.add(r.id);
      } else {
        keep.add(Number(db.prepare('INSERT INTO crm_stages (business, name, kind, active, position) VALUES (?, ?, ?, ?, ?)').run(business, r.name, r.kind, r.active, r.position).lastInsertRowid));
      }
    }
    for (const id of existing.filter((x) => !keep.has(x))) {
      if (db.prepare('SELECT 1 FROM crm_deals WHERE stage_id = ?').get(id)) db.prepare('UPDATE crm_stages SET active = 0 WHERE id = ?').run(id);
      else db.prepare('DELETE FROM crm_stages WHERE id = ?').run(id);
    }
    // Oportunidades abertas numa etapa desativada voltam para a primeira etapa ativa.
    const first = db.prepare("SELECT id FROM crm_stages WHERE business = ? AND active = 1 AND kind = 'aberta' ORDER BY position LIMIT 1").get(business).id;
    db.prepare(`UPDATE crm_deals SET stage_id = ? WHERE business = ? AND stage_id IN (SELECT id FROM crm_stages WHERE business = ? AND active = 0) AND status = 'aberta'`).run(first, business, business);
  })();
  audit({ user, entity: 'crm_stages', action: 'update', summary: `Etapas do funil (${business}) alteradas` });
  return listStages(user, business, { all: true });
}

// ---------- Oportunidades ----------
const stageOf = (id, business) => {
  const s = db.prepare('SELECT * FROM crm_stages WHERE id = ? AND business = ?').get(Number(id), business);
  if (!s) throw new HttpError(400, 'Etapa inválida.', { stage_id: 'Etapa inválida.' });
  return s;
};

export function listDeals(user, q = {}) {
  const biz = bizFilter(user, q.business);
  const where = [`d.business IN ${inList(biz)}`];
  const p = [...biz];
  if (q.contact_id) { where.push('d.contact_id = ?'); p.push(Number(q.contact_id)); }
  if (q.stage_id) { where.push('d.stage_id = ?'); p.push(Number(q.stage_id)); }
  if (q.owner_id) { where.push('d.owner_id = ?'); p.push(Number(q.owner_id)); }
  if (q.source) { where.push('d.source = ?'); p.push(String(q.source)); }
  if (q.status) { where.push('d.status = ?'); p.push(String(q.status)); }
  else if (!q.include_closed) {
    // No quadro: abertas + fechadas nos últimos 30 dias (para não lotar as colunas de ganho/perdido).
    where.push(`(d.status = 'aberta' OR d.stage_changed_at >= datetime('now', '-30 days') OR s.kind = 'pos_venda')`);
  }
  if (q.q) { where.push('(d.title LIKE ? OR c.full_name LIKE ?)'); p.push(`%${q.q}%`, `%${q.q}%`); }
  return db.prepare(`SELECT d.*, c.full_name contact_name, c.whatsapp contact_whatsapp, s.name stage_name, s.kind stage_kind, u.name owner_name
    FROM crm_deals d JOIN crm_contacts c ON c.id = d.contact_id JOIN crm_stages s ON s.id = d.stage_id LEFT JOIN users u ON u.id = d.owner_id
    WHERE ${where.join(' AND ')} ORDER BY d.updated_at DESC LIMIT 2000`).all(...p).map((d) => ({ ...d, extra: parseJson(d.extra, {}) }));
}

function getDeal(user, id) {
  const d = db.prepare('SELECT * FROM crm_deals WHERE id = ?').get(Number(id));
  if (!d || !scopeOf(user).includes(d.business)) throw new HttpError(404, 'Oportunidade não encontrada.');
  return d;
}
export function dealDetail(user, id) {
  const d = getDeal(user, id);
  return {
    ...listDeals(user, { business: d.business, include_closed: 1 }).find((x) => x.id === d.id),
    activities: db.prepare('SELECT * FROM crm_activities WHERE deal_id = ? ORDER BY id DESC').all(d.id),
    tasks: listTasks(user, { deal_id: d.id, business: d.business, status: 'todas' }),
  };
}

/** Regras de cada tipo de etapa: datas de proposta/ganho/perda e situação do contato. */
function applyStage(before, stage, data, user) {
  const now = utcNow();
  data.stage_id = stage.id;
  if (!before || before.stage_id !== stage.id) data.stage_changed_at = now;
  if (stage.kind === 'perdido') {
    const reason = data.lost_reason ?? before?.lost_reason;
    if (!reason) throw new HttpError(400, 'Informe o motivo da perda.', { lost_reason: 'Obrigatório ao marcar como perdido.' });
    data.status = 'perdida';
    data.lost_at = before?.lost_at && before.status === 'perdida' ? before.lost_at : now;
    data.won_at = null;
  } else if (stage.kind === 'ganho' || stage.kind === 'pos_venda') {
    data.status = 'ganha';
    data.won_at = before?.won_at || now;
    data.lost_at = null;
    data.lost_reason = null;
  } else {
    data.status = 'aberta';
    data.won_at = null;
    data.lost_at = null;
    if (stage.kind === 'proposta' && !before?.proposal_at) data.proposal_at = now;
  }
  return { user };
}

function syncLinkAfterDeal(deal, user) {
  const link = db.prepare('SELECT * FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(deal.contact_id, deal.business);
  if (!link) return;
  let next = null;
  if (deal.status === 'ganha' && link.status !== 'cliente') next = 'cliente';
  else if (deal.status === 'aberta' && link.status === 'lead') next = 'em_atendimento';
  else if (deal.status === 'perdida' && ['lead', 'em_atendimento'].includes(link.status)
    && !db.prepare("SELECT 1 FROM crm_deals WHERE contact_id = ? AND business = ? AND status IN ('aberta','ganha')").get(deal.contact_id, deal.business)) next = 'perdido';
  if (!next) return;
  const react = ['inativo', 'perdido'].includes(link.status) && next === 'cliente';
  db.prepare(`UPDATE crm_contact_links SET status = ?, ${react ? "reactivated_at = datetime('now')," : ''} updated_at = datetime('now') WHERE id = ?`).run(next, link.id);
  if (react) logActivity({ business: deal.business, contact_id: deal.contact_id, deal_id: deal.id, type: 'reativacao', summary: 'Cliente reativado com nova venda', user });
}

function dealPayload(business, body, { partial = false } = {}) {
  const out = {};
  const has = (k) => !partial || Object.prototype.hasOwnProperty.call(body, k);
  if (has('title')) {
    out.title = clean(body.title, 160);
    if (!out.title && partial) throw new HttpError(400, 'Dê um título para a oportunidade.', { title: 'Obrigatório.' });
  }
  if (has('value')) out.value = cleanMoney(body.value);
  if (has('product')) out.product = clean(body.product, 120);
  if (has('source')) out.source = cleanOpt(body.source, CRM_SOURCES, 'source');
  if (has('owner_id')) out.owner_id = checkOwner(body.owner_id);
  for (const k of ['next_contact_date', 'expected_close_date', 'renewal_date']) if (has(k)) out[k] = cleanDate(body[k], k);
  if (has('lost_reason')) out.lost_reason = clean(body.lost_reason, 300);
  if (has('notes')) out.notes = clean(body.notes, 20000);
  if (has('extra')) out.extra = cleanExtra(body.extra, DEAL_FIELDS[business]);
  return out;
}

export function createDeal(user, body) {
  const business = assertBiz(user, body.business);
  const contact = assertContact(user, body.contact_id);
  const data = dealPayload(business, body);
  if (!data.title) data.title = `${COMPANY_PRODUCTS[business]?.includes(data.product) ? data.product : 'Oportunidade'} — ${contact.full_name}`;
  const stage = body.stage_id ? stageOf(body.stage_id, business) : db.prepare("SELECT * FROM crm_stages WHERE business = ? AND active = 1 ORDER BY position LIMIT 1").get(business);
  applyStage(null, stage, data, user);
  return db.transaction(() => {
    if (!db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contact.id, business)) {
      db.prepare('INSERT INTO crm_contact_links (contact_id, business, status, source, entry_date) VALUES (?, ?, ?, ?, ?)').run(contact.id, business, 'lead', data.source, localToday());
    }
    const cols = Object.keys(data);
    const id = Number(db.prepare(`INSERT INTO crm_deals (business, contact_id, created_by, ${cols.join(',')}) VALUES (?, ?, ?, ${cols.map(() => '?').join(',')})`).run(business, contact.id, user?.id ?? null, ...cols.map((k) => data[k])).lastInsertRowid);
    const deal = db.prepare('SELECT * FROM crm_deals WHERE id = ?').get(id);
    logActivity({ business, contact_id: contact.id, deal_id: id, type: 'sistema', summary: `Oportunidade criada: ${deal.title} (${stage.name})`, user });
    syncLinkAfterDeal(deal, user);
    audit({ user, entity: 'crm_deals', entityId: id, action: 'create', summary: `Oportunidade criada (${business})` });
    return dealDetail(user, id);
  })();
}

export function updateDeal(user, id, body) {
  const before = getDeal(user, id);
  const data = dealPayload(before.business, body, { partial: true });
  let stage = null;
  if (body.stage_id && Number(body.stage_id) !== before.stage_id) stage = stageOf(body.stage_id, before.business);
  else if (data.lost_reason !== undefined && before.status === 'perdida' && !data.lost_reason) throw new HttpError(400, 'O motivo da perda é obrigatório.', { lost_reason: 'Obrigatório.' });
  return db.transaction(() => {
    if (stage) applyStage(before, stage, data, user);
    const cols = Object.keys(data);
    if (cols.length) db.prepare(`UPDATE crm_deals SET ${cols.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((k) => data[k]), before.id);
    const after = db.prepare('SELECT * FROM crm_deals WHERE id = ?').get(before.id);
    if (stage) {
      const from = db.prepare('SELECT name FROM crm_stages WHERE id = ?').get(before.stage_id)?.name;
      logActivity({ business: after.business, contact_id: after.contact_id, deal_id: after.id, type: 'etapa', summary: `Etapa: ${from} → ${stage.name}${stage.kind === 'perdido' ? ` (motivo: ${after.lost_reason})` : ''}`, user });
      syncLinkAfterDeal(after, user);
    }
    if (data.value !== undefined && data.value !== before.value) logActivity({ business: after.business, contact_id: after.contact_id, deal_id: after.id, type: 'sistema', summary: `Valor alterado: R$ ${before.value} → R$ ${after.value}`, user });
    const changed = cols.filter((k) => String(before[k] ?? '') !== String(data[k] ?? ''));
    if (changed.length) audit({ user, entity: 'crm_deals', entityId: before.id, action: 'update', summary: `Oportunidade alterada: ${changed.join(', ')}` });
    return dealDetail(user, before.id);
  })();
}

export function deleteDeal(user, id) {
  const d = getDeal(user, id);
  db.prepare('DELETE FROM crm_deals WHERE id = ?').run(d.id);
  logActivity({ business: d.business, contact_id: d.contact_id, type: 'sistema', summary: `Oportunidade excluída: ${d.title}`, user });
  audit({ user, entity: 'crm_deals', entityId: d.id, action: 'delete', summary: `Oportunidade excluída (${d.business})`, before: d });
}

// ---------- Tarefas ----------
const effDue = (due) => (!due ? null : due.length === 10 ? `${due}T23:59` : due);
export const taskState = (t, now = localNow()) => (t.status !== 'concluida' && t.due_at && effDue(t.due_at) < now ? 'atrasada' : t.status);

export function listTasks(user, q = {}) {
  const biz = bizFilter(user, q.business);
  const where = [`t.business IN ${inList(biz)}`];
  const p = [...biz];
  if (q.contact_id) { where.push('t.contact_id = ?'); p.push(Number(q.contact_id)); }
  if (q.deal_id) { where.push('t.deal_id = ?'); p.push(Number(q.deal_id)); }
  if (q.owner_id) { where.push('t.owner_id = ?'); p.push(q.owner_id === 'eu' ? user.id : Number(q.owner_id)); }
  if (q.priority) { where.push('t.priority = ?'); p.push(String(q.priority)); }
  if (!q.status || q.status === 'abertas') where.push("t.status <> 'concluida'");
  else if (['pendente', 'andamento', 'concluida'].includes(q.status)) { where.push('t.status = ?'); p.push(q.status); }
  else if (q.status === 'atrasada') where.push("t.status <> 'concluida'");
  const rows = db.prepare(`SELECT t.*, u.name owner_name, c.full_name contact_name, d.title deal_title FROM crm_tasks t
    LEFT JOIN users u ON u.id = t.owner_id LEFT JOIN crm_contacts c ON c.id = t.contact_id LEFT JOIN crm_deals d ON d.id = t.deal_id
    WHERE ${where.join(' AND ')} ORDER BY CASE WHEN t.status = 'concluida' THEN 1 ELSE 0 END, t.due_at IS NULL, t.due_at, CASE t.priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END LIMIT 2000`).all(...p);
  const now = localNow();
  const out = rows.map((t) => ({ ...t, state: taskState(t, now) }));
  return q.status === 'atrasada' ? out.filter((t) => t.state === 'atrasada') : out;
}

function taskPayload(user, business, body, { partial = false } = {}) {
  const out = {};
  const has = (k) => !partial || Object.prototype.hasOwnProperty.call(body, k);
  if (has('title')) {
    out.title = clean(body.title, 200);
    if (!out.title) throw new HttpError(400, 'Descreva a tarefa.', { title: 'Obrigatório.' });
  }
  if (has('owner_id')) out.owner_id = checkOwner(body.owner_id);
  if (has('due_at')) out.due_at = cleanDate(body.due_at, 'due_at', DUE_RE);
  if (has('priority')) out.priority = cleanOpt(body.priority, TASK_PRIORITY, 'priority') || 'media';
  if (has('status')) {
    out.status = cleanOpt(body.status, [['pendente'], ['andamento'], ['concluida']], 'status') || 'pendente';
  }
  if (has('notes')) out.notes = clean(body.notes, 10000);
  if (has('contact_id')) {
    out.contact_id = body.contact_id ? Number(body.contact_id) : null;
    if (out.contact_id && !db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(out.contact_id, business)) throw new HttpError(400, 'O contato não pertence a esta empresa.', { contact_id: 'Contato inválido.' });
  }
  if (has('deal_id')) {
    out.deal_id = body.deal_id ? Number(body.deal_id) : null;
    if (out.deal_id) {
      const d = db.prepare('SELECT contact_id FROM crm_deals WHERE id = ? AND business = ?').get(out.deal_id, business);
      if (!d) throw new HttpError(400, 'Oportunidade inválida.', { deal_id: 'Oportunidade inválida.' });
      if (!out.contact_id) out.contact_id = d.contact_id;
    }
  }
  return out;
}

export function createTask(user, body, { origin = 'manual', dedupe = null } = {}) {
  const business = assertBiz(user, body.business);
  const data = taskPayload(user, business, body);
  if (data.status === 'concluida') data.completed_at = utcNow();
  if (data.owner_id === null && origin === 'manual') data.owner_id = user?.id ?? null;
  const cols = Object.keys(data);
  const info = db.prepare(`INSERT OR IGNORE INTO crm_tasks (business, origin, dedupe_key, created_by, ${cols.join(',')}) VALUES (?, ?, ?, ?, ${cols.map(() => '?').join(',')})`)
    .run(business, origin, dedupe, user?.id ?? null, ...cols.map((k) => data[k]));
  if (!info.changes) return null;
  const id = Number(info.lastInsertRowid);
  if (data.contact_id) logActivity({ business, contact_id: data.contact_id, deal_id: data.deal_id ?? null, type: 'sistema', summary: `Tarefa criada: ${data.title}`, user });
  if (origin === 'manual') audit({ user, entity: 'crm_tasks', entityId: id, action: 'create', summary: `Tarefa criada (${business})` });
  return listTasks(user, { business, status: 'todas' }).find((t) => t.id === id) || { id };
}

function getTask(user, id) {
  const t = db.prepare('SELECT * FROM crm_tasks WHERE id = ?').get(Number(id));
  if (!t || !scopeOf(user).includes(t.business)) throw new HttpError(404, 'Tarefa não encontrada.');
  return t;
}
export function updateTask(user, id, body) {
  const before = getTask(user, id);
  const data = taskPayload(user, before.business, body, { partial: true });
  if (data.status && data.status !== before.status) data.completed_at = data.status === 'concluida' ? utcNow() : null;
  const cols = Object.keys(data);
  if (cols.length) db.prepare(`UPDATE crm_tasks SET ${cols.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((k) => data[k]), before.id);
  if (data.status === 'concluida' && before.status !== 'concluida' && before.contact_id) logActivity({ business: before.business, contact_id: before.contact_id, deal_id: before.deal_id, type: 'sistema', summary: `Tarefa concluída: ${before.title}`, user });
  audit({ user, entity: 'crm_tasks', entityId: before.id, action: 'update', summary: `Tarefa alterada: ${cols.join(', ')}` });
  return listTasks(user, { business: before.business, status: 'todas' }).find((t) => t.id === before.id);
}
export function deleteTask(user, id) {
  const t = getTask(user, id);
  db.prepare('DELETE FROM crm_tasks WHERE id = ?').run(t.id);
  audit({ user, entity: 'crm_tasks', entityId: t.id, action: 'delete', summary: `Tarefa excluída (${t.business})`, before: t });
}

// ---------- Solicitações / reclamações / suporte ----------
export function listTickets(user, q = {}) {
  const biz = bizFilter(user, q.business);
  const where = [`t.business IN ${inList(biz)}`];
  const p = [...biz];
  if (q.status) { where.push('t.status = ?'); p.push(String(q.status)); }
  if (q.type) { where.push('t.type = ?'); p.push(String(q.type)); }
  return db.prepare(`SELECT t.*, c.full_name contact_name, u.name owner_name FROM crm_tickets t JOIN crm_contacts c ON c.id = t.contact_id LEFT JOIN users u ON u.id = t.owner_id
    WHERE ${where.join(' AND ')} ORDER BY CASE t.status WHEN 'resolvido' THEN 1 ELSE 0 END, t.id DESC LIMIT 1000`).all(...p);
}
export function saveTicket(user, id, body) {
  const before = id ? db.prepare('SELECT * FROM crm_tickets WHERE id = ?').get(Number(id)) : null;
  if (id && (!before || !scopeOf(user).includes(before.business))) throw new HttpError(404, 'Solicitação não encontrada.');
  const business = before?.business || assertBiz(user, body.business);
  const contactId = before?.contact_id || assertContact(user, body.contact_id).id;
  if (!before && !db.prepare('SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contactId, business)) throw new HttpError(400, 'O contato não pertence a esta empresa.');
  const data = {
    type: cleanOpt(body.type ?? before?.type, TICKET_TYPES, 'type') || 'solicitacao',
    status: cleanOpt(body.status ?? before?.status, TICKET_STATUS, 'status') || 'aberto',
    subject: clean(body.subject ?? before?.subject, 200),
    description: body.description !== undefined ? clean(body.description, 10000) : before?.description ?? null,
    owner_id: body.owner_id !== undefined ? checkOwner(body.owner_id) : before?.owner_id ?? null,
  };
  if (!data.subject) throw new HttpError(400, 'Informe o assunto.', { subject: 'Obrigatório.' });
  data.resolved_at = data.status === 'resolvido' ? before?.resolved_at || utcNow() : null;
  if (before) {
    db.prepare(`UPDATE crm_tickets SET type = ?, status = ?, subject = ?, description = ?, owner_id = ?, resolved_at = ?, updated_at = datetime('now') WHERE id = ?`).run(data.type, data.status, data.subject, data.description, data.owner_id, data.resolved_at, before.id);
    if (data.status !== before.status) logActivity({ business, contact_id: contactId, type: 'sistema', summary: `Solicitação "${data.subject}": ${before.status} → ${data.status}`, user });
    return { id: before.id };
  }
  const nid = Number(db.prepare('INSERT INTO crm_tickets (business, contact_id, type, status, subject, description, owner_id, resolved_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(business, contactId, data.type, data.status, data.subject, data.description, data.owner_id, data.resolved_at, user?.id ?? null).lastInsertRowid);
  logActivity({ business, contact_id: contactId, type: 'sistema', summary: `Nova ${data.type === 'reclamacao' ? 'reclamação' : 'solicitação'}: ${data.subject}`, user });
  audit({ user, entity: 'crm_tickets', entityId: nid, action: 'create', summary: `Solicitação registrada (${business})` });
  return { id: nid };
}

// ---------- Busca global ----------
export function search(user, raw) {
  const q = String(raw || '').trim();
  if (q.length < 2) return { contacts: [], deals: [], tasks: [] };
  const allowed = scopeOf(user);
  if (!allowed.length) return { contacts: [], deals: [], tasks: [] };
  const like = `%${q}%`;
  const digits = q.replace(/\D/g, '');
  const contacts = db.prepare(`SELECT DISTINCT c.id, c.full_name, c.whatsapp, c.email, group_concat(l.business) businesses FROM crm_contacts c JOIN crm_contact_links l ON l.contact_id = c.id
    WHERE l.business IN ${inList(allowed)} AND (c.full_name LIKE ? OR c.email LIKE ?${digits.length >= 4 ? ' OR c.whatsapp LIKE ?' : ''}) GROUP BY c.id LIMIT 10`)
    .all(...allowed, like, like, ...(digits.length >= 4 ? [`%${digits}%`] : []));
  const deals = db.prepare(`SELECT d.id, d.title, d.business, d.status, c.full_name contact_name FROM crm_deals d JOIN crm_contacts c ON c.id = d.contact_id WHERE d.business IN ${inList(allowed)} AND (d.title LIKE ? OR c.full_name LIKE ?) ORDER BY d.updated_at DESC LIMIT 8`).all(...allowed, like, like);
  const tasks = db.prepare(`SELECT id, title, business, status, due_at FROM crm_tasks WHERE business IN ${inList(allowed)} AND title LIKE ? AND status <> 'concluida' LIMIT 6`).all(...allowed, like);
  return { contacts, deals, tasks };
}

// ---------- Painel (indicadores separados por empresa) ----------
export function dashboard(user, q = {}) {
  const biz = bizFilter(user, q.business);
  const today = localToday();
  const from = DATE_RE.test(q.from || '') ? q.from : today.slice(0, 8) + '01';
  const to = DATE_RE.test(q.to || '') ? q.to : today;
  const owner = Number.isInteger(Number(q.owner_id)) && Number(q.owner_id) > 0 ? Number(q.owner_id) : null;
  const source = q.source ? String(q.source) : null;
  const stage = q.stage_id ? Number(q.stage_id) : null;
  const inPeriod = (col) => `date(${col}, '${TZ}') BETWEEN ? AND ?`;
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const per = {};
  for (const b of biz.filter((x) => CRM_BUSINESSES.includes(x))) {
    const lw = ['business = ?']; const lp = [b];
    if (owner) { lw.push('owner_id = ?'); lp.push(owner); }
    if (source) { lw.push('source = ?'); lp.push(source); }
    const dw = ['d.business = ?']; const dp = [b];
    if (owner) { dw.push('d.owner_id = ?'); dp.push(owner); }
    if (source) { dw.push('d.source = ?'); dp.push(source); }
    if (stage) { dw.push('d.stage_id = ?'); dp.push(stage); }
    const L = lw.join(' AND ');
    const D = dw.join(' AND ');
    const won = one(`SELECT COUNT(*) n, COALESCE(SUM(value),0) v FROM crm_deals d WHERE ${D} AND d.won_at IS NOT NULL AND ${inPeriod('d.won_at')}`, ...dp, from, to);
    const created = one(`SELECT COUNT(*) n FROM crm_deals d WHERE ${D} AND ${inPeriod('d.created_at')}`, ...dp, from, to).n;
    const convWhere = ["business = ?", "status <> 'resolvida'"]; const cp = [b];
    if (owner) { convWhere.push('assignee_id = ?'); cp.push(owner); }
    per[b] = {
      leads_today: one(`SELECT COUNT(*) n FROM crm_contact_links WHERE ${L} AND entry_date = ?`, ...lp, today).n,
      new_contacts: one(`SELECT COUNT(*) n FROM crm_contact_links WHERE ${L} AND entry_date BETWEEN ? AND ?`, ...lp, from, to).n,
      in_progress: one(`SELECT COUNT(*) n FROM crm_wa_conversations WHERE ${convWhere.join(' AND ')}`, ...cp).n,
      awaiting_reply: one(`SELECT COUNT(*) n FROM crm_wa_conversations WHERE ${convWhere.join(' AND ')} AND last_inbound_at IS NOT NULL AND (last_outbound_at IS NULL OR last_inbound_at > last_outbound_at)`, ...cp).n,
      proposals: one(`SELECT COUNT(*) n FROM crm_deals d WHERE ${D} AND d.proposal_at IS NOT NULL AND ${inPeriod('d.proposal_at')}`, ...dp, from, to).n,
      sales: won.n,
      revenue: won.v,
      deals_created: created,
      conversion: created ? Math.round((won.n / created) * 1000) / 10 : null,
      followups_pending: one(`SELECT COUNT(*) n FROM crm_tasks WHERE business = ? ${owner ? 'AND owner_id = ?' : ''} AND status <> 'concluida' AND due_at IS NOT NULL AND substr(due_at,1,10) <= ?`, b, ...(owner ? [owner] : []), today).n,
      lost: one(`SELECT COUNT(*) n FROM crm_deals d WHERE ${D} AND d.lost_at IS NOT NULL AND ${inPeriod('d.lost_at')}`, ...dp, from, to).n,
      reactivated: one(`SELECT COUNT(*) n FROM crm_contact_links WHERE ${L} AND reactivated_at IS NOT NULL AND ${inPeriod('reactivated_at')}`, ...lp, from, to).n,
      open_pipeline: one(`SELECT COUNT(*) n, COALESCE(SUM(value),0) v FROM crm_deals d WHERE ${D} AND d.status = 'aberta'`, ...dp),
      funnel: db.prepare(`SELECT s.id, s.name, s.kind, COUNT(d.id) n, COALESCE(SUM(d.value),0) v FROM crm_stages s LEFT JOIN crm_deals d ON d.stage_id = s.id AND (d.status = 'aberta' OR ${inPeriod('d.stage_changed_at')})${owner ? ' AND d.owner_id = ' + owner : ''}
        WHERE s.business = ? AND s.active = 1 GROUP BY s.id ORDER BY s.position`).all(from, to, b),
      by_source: db.prepare(`SELECT COALESCE(source,'sem_origem') source, COUNT(*) n FROM crm_contact_links WHERE ${L} AND entry_date BETWEEN ? AND ? GROUP BY 1 ORDER BY n DESC`).all(...lp, from, to),
    };
  }
  const upcoming = listTasks(user, { business: biz.join(','), owner_id: owner || undefined }).slice(0, 12);
  return { from, to, today, businesses: Object.keys(per), per, upcoming };
}

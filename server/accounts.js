// Contas de acesso dos funcionários: criação, convite por e-mail/link, redefinição de senha.
// Os códigos dos links são aleatórios e só o hash deles fica no banco.
import crypto from 'node:crypto';
import { db, audit, getSettings } from './db.js';
import { HttpError } from './errors.js';
import { hashPassword, validatePassword, publicUser, cleanGrants, grantsOf } from './auth.js';
import { CRM_PROFILES } from '../shared/crm.js';
import { ACCESS_LEVELS, SECTORS, BUSINESSES } from '../shared/schema.js';
import { sendEmail, status as msgStatus } from './messaging.js';

const LEVELS = ACCESS_LEVELS.map((l) => l[0]);
const SECTOR_KEYS = SECTORS.map((s) => s[0]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TTL_HOURS = { convite: 7 * 24, senha: 24 };

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const getUser = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

export function adminCount() {
  return db.prepare(`SELECT COUNT(*) n FROM users WHERE role = 'admin' AND active = 1 AND invite_pending = 0`).get().n;
}

/** Valida e normaliza os dados de um usuário de funcionário vindos do Painel administrativo. */
export function cleanAccount(body, { isNew, before } = {}) {
  const out = {};
  const errors = {};
  const has = (k) => isNew || Object.prototype.hasOwnProperty.call(body, k);
  if (has('name')) {
    out.name = String(body.name || '').trim();
    if (!out.name) errors.name = 'Informe o nome.';
  }
  if (has('email')) {
    out.email = String(body.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(out.email)) errors.email = 'E-mail inválido.';
  }
  for (const k of ['phone', 'job_title']) if (has(k)) out[k] = String(body[k] ?? '').trim() || null;
  if (out.phone && !/^[\d\s()+-]{8,20}$/.test(out.phone)) errors.phone = 'Telefone inválido.';
  if (has('sector')) {
    out.sector = body.sector || null;
    if (out.sector && !SECTOR_KEYS.includes(out.sector)) errors.sector = 'Setor inválido.';
  }
  if (has('access_level') || has('role')) {
    // Alunos não têm acesso ao sistema: só existem "admin" e "profissional".
    if (body.role === 'aluno') errors.role = 'Alunos não têm acesso ao sistema.';
    {
      const level = body.access_level || (body.role === 'admin' ? 'admin' : body.role === 'profissional' ? 'personalizado' : before?.access_level || 'colaborador');
      if (!LEVELS.includes(level)) errors.access_level = 'Nível de acesso inválido.';
      out.access_level = level;
      out.role = level === 'admin' ? 'admin' : 'profissional';
    }
  }
  // Compatível com a lista antiga de módulos: cada módulo recebe visualizar, cadastrar, editar e excluir.
  if (!body.grants && Array.isArray(body.permissions)) body = { ...body, grants: Object.fromEntries(body.permissions.map((m) => [m, ['ver', 'cadastrar', 'editar', 'excluir']])) };
  if (has('grants')) {
    const g = (out.role ?? before?.role) === 'profissional' ? cleanGrants(body.grants) : {};
    out.grants = JSON.stringify(g);
    out.permissions = JSON.stringify(Object.keys(g));
  }
  if ('student_id' in body) out.student_id = body.student_id ? Number(body.student_id) : null;
  if ((out.role ?? before?.role) === 'aluno' && !(out.student_id ?? before?.student_id)) errors.student_id = 'Vincule o usuário a um aluno.';
  if ('employee_id' in body) {
    out.employee_id = body.employee_id ? Number(body.employee_id) : null;
    if (out.employee_id && !db.prepare('SELECT 1 FROM employees WHERE id = ?').get(out.employee_id)) errors.employee_id = 'Funcionário não encontrado.';
  }
  if ('active' in body) out.active = body.active ? 1 : 0;
  // Empresas que a pessoa pode ver (vazio = todas). Vale no servidor para todos os cadastros com empresa.
  if ('businesses' in body) {
    const list = Array.isArray(body.businesses) ? [...new Set(body.businesses.map(String))].filter((b) => BUSINESSES.some(([k]) => k === b)) : [];
    out.businesses = list.length && list.length < BUSINESSES.length ? JSON.stringify(list) : null;
  }
  // Perfil do CRM Grupo G3: preenche as permissões dos módulos do CRM (as dos outros módulos continuam como estavam).
  if ('crm_profile' in body) {
    const prof = body.crm_profile || null;
    const preset = CRM_PROFILES.find((p) => p[0] === prof);
    if (prof && !preset) errors.crm_profile = 'Perfil do CRM inválido.';
    else {
      out.crm_profile = prof;
      if (prof === 'admin_geral') {
        out.role = 'admin';
        out.access_level = 'admin';
        out.grants = '{}';
        out.permissions = '[]';
      } else {
        let base = {};
        try { base = out.grants ? JSON.parse(out.grants) : before ? grantsOf(before) : {}; } catch { base = {}; }
        if ((out.role ?? before?.role) === 'admin' && !prof) base = {};
        const merged = Object.fromEntries(Object.entries(base).filter(([k]) => !k.startsWith('crm_')));
        Object.assign(merged, preset?.[3] || {});
        if (prof || (out.role ?? before?.role) !== 'admin') {
          out.role = 'profissional';
          out.access_level = 'personalizado';
          const g = cleanGrants(merged);
          out.grants = JSON.stringify(g);
          out.permissions = JSON.stringify(Object.keys(g));
        }
      }
    }
  }
  if (body.password) {
    const err = validatePassword(body.password);
    if (err) errors.password = err;
    else out.password_hash = hashPassword(body.password);
  }
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  return out;
}

/** Cria um link de convite ou de nova senha. Links antigos ainda não usados deixam de valer. */
export function createLink(userId, kind, baseUrl) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + TTL_HOURS[kind] * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  db.prepare(`UPDATE user_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL`).run(userId);
  db.prepare('INSERT INTO user_tokens (user_id, kind, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(userId, kind, sha(token), expires);
  return { link: `${baseUrl}/convite/${token}`, expires_at: expires, kind };
}

/** Envia o link por e-mail, se o e-mail do sistema estiver conectado. O link não fica salvo no histórico. */
export async function emailLink(user, link, actor) {
  if (!msgStatus().email.connected) return { emailed: false, email_error: 'O e-mail do sistema não está conectado (Comunicação → Integrações). Copie o link e envie pelo WhatsApp ou outro canal.' };
  const biz = getSettings().business_name || 'Ecossistema Gika 360';
  const invite = link.kind === 'convite';
  const subject = invite ? `Convite de acesso — ${biz}` : `Defina sua nova senha — ${biz}`;
  const text = invite
    ? `Olá, ${user.name}!\n\nVocê recebeu acesso ao sistema ${biz}.\nCrie sua senha pelo link abaixo (válido por 7 dias):\n\n${link.link}\n\nSeu login é este e-mail: ${user.email}\n\nSe você não esperava este convite, ignore esta mensagem.`
    : `Olá, ${user.name}!\n\nFoi pedida uma nova senha para o seu acesso ao sistema ${biz}.\nDefina a nova senha pelo link abaixo (válido por 24 horas):\n\n${link.link}\n\nSe você não pediu, avise a administradora.`;
  try {
    await sendEmail({ to: user.email, subject, text, user: actor, name: user.name, logText: invite ? '[Convite de acesso enviado — link omitido]' : '[Link de nova senha enviado — link omitido]' });
    return { emailed: true };
  } catch (e) {
    return { emailed: false, email_error: e.message };
  }
}

/** Confere um código de link. Retorna o usuário e o registro do link. */
export function readLink(token) {
  if (!token || typeof token !== 'string' || token.length < 20) throw new HttpError(400, 'Link inválido.');
  const row = db.prepare('SELECT * FROM user_tokens WHERE token_hash = ?').get(sha(token));
  if (!row || row.used_at) throw new HttpError(400, 'Este link já foi usado ou foi substituído por um mais novo. Peça um novo à administradora.');
  if (row.expires_at < new Date().toISOString().slice(0, 19).replace('T', ' ')) throw new HttpError(400, 'Este link venceu. Peça um novo à administradora.');
  const user = getUser(row.user_id);
  if (!user) throw new HttpError(400, 'Link inválido.');
  if (!user.active) throw new HttpError(403, 'Seu acesso está bloqueado. Fale com a administradora.');
  return { user, row };
}

/** Define a senha pelo link (convite ou nova senha) e encerra sessões antigas. */
export function useLink(token, password) {
  const { user, row } = readLink(token);
  const err = validatePassword(password);
  if (err) throw new HttpError(400, err);
  db.transaction(() => {
    db.prepare(`UPDATE users SET password_hash = ?, invite_pending = 0, token_version = token_version + 1, updated_at = datetime('now') WHERE id = ?`).run(hashPassword(password), user.id);
    db.prepare(`UPDATE user_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
  })();
  const after = getUser(user.id);
  audit({ user: publicUser(after), entity: 'users', entityId: user.id, action: 'update', summary: row.kind === 'convite' ? 'Convite aceito: senha criada' : 'Senha redefinida pelo link' });
  return after;
}

/** Lista de usuários para o painel, com o funcionário vinculado. */
export function listAccounts() {
  return db
    .prepare(`SELECT u.*, s.full_name student_name, e.name employee_name,
      (SELECT MAX(expires_at) FROM user_tokens t WHERE t.user_id = u.id AND t.used_at IS NULL) link_expires_at
      FROM users u LEFT JOIN students s ON s.id = u.student_id LEFT JOIN employees e ON e.id = u.employee_id ORDER BY u.is_owner DESC, u.name`)
    .all()
    .map((u) => ({ ...publicUser(u), student_name: u.student_name, employee_name: u.employee_name, link_expires_at: u.link_expires_at }));
}

export const unusablePassword = () => hashPassword(crypto.randomBytes(24).toString('hex'));

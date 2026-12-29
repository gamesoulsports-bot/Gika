import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR, getSettings } from './db.js';
import { MODULES } from '../shared/schema.js';

// Segredo do JWT: variável de ambiente ou arquivo gerado no primeiro uso (fica fora do repositório).
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(DATA_DIR, '.jwt_secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}
const SECRET = loadSecret();
const COOKIE = 'gika_session';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export const hashPassword = (p) => bcrypt.hashSync(p, 12);
export const checkPassword = (p, h) => bcrypt.compareSync(p, h);

export function validatePassword(p) {
  if (typeof p !== 'string' || p.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'A senha deve conter letras e números.';
  return null;
}

// Ações que podem ser liberadas em cada módulo. "administrar" inclui todas as outras
// e também exportar dados do módulo.
export const ACTIONS = ['ver', 'cadastrar', 'editar', 'excluir', 'administrar'];
const BASIC = ['ver', 'cadastrar', 'editar', 'excluir'];
// Telas que usam a permissão de outro módulo (ex.: Escritório 3D usa a de Agentes de IA).
const ALIAS = Object.fromEntries(MODULES.filter((m) => m.access).map((m) => [m.key, m.access]));
const MODULE_KEYS = new Set(MODULES.map((m) => m.key));

/** Permissões por módulo: { modulo: ['ver','cadastrar',...] }. Usuários antigos (só lista de módulos) mantêm o acesso que tinham. */
export function grantsOf(u) {
  let g = null;
  try { g = u.grants ? JSON.parse(u.grants) : null; } catch { g = null; }
  if (!g || typeof g !== 'object' || Array.isArray(g)) {
    g = {};
    for (const m of JSON.parse(u.permissions || '[]')) g[m] = [...BASIC];
  }
  return g;
}

/** Limpa as permissões recebidas: só módulos e ações conhecidos; quem cadastra/edita/exclui também vê. */
export function cleanGrants(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [mod, acts] of Object.entries(input)) {
    if (!MODULE_KEYS.has(mod) || mod === 'configuracoes' || ALIAS[mod] || !Array.isArray(acts)) continue;
    let list = ACTIONS.filter((a) => acts.includes(a));
    if (list.includes('administrar')) list = [...ACTIONS];
    if (list.length && !list.includes('ver')) list.unshift('ver');
    if (list.length) out[mod] = list;
  }
  return out;
}

/** Empresas que o usuário pode ver (null = todas). Administradores sempre veem todas. */
export function businessesOf(u) {
  if (!u || u.role === 'admin') return null;
  try {
    const b = u.businesses ? JSON.parse(u.businesses) : null;
    return Array.isArray(b) && b.length ? b : null;
  } catch { return null; }
}
export const canSeeBusiness = (user, b) => !user?.businesses || !b || user.businesses.includes(b);

export function publicUser(u) {
  if (!u) return null;
  const grants = u.role === 'profissional' ? grantsOf(u) : {};
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    permissions: Object.keys(grants),
    grants,
    access_level: u.access_level || (u.role === 'admin' ? 'admin' : 'personalizado'),
    phone: u.phone || null,
    job_title: u.job_title || null,
    sector: u.sector || null,
    employee_id: u.employee_id || null,
    invite_pending: !!u.invite_pending,
    is_owner: !!u.is_owner,
    businesses: businessesOf(u),
    student_id: u.student_id,
    active: !!u.active,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
  };
}

// ---------- Sessões no servidor ----------
// Cada login cria uma sessão no banco. O cookie leva só um código assinado; o servidor confere a sessão
// a cada pedido, então dá para encerrar uma sessão (ou todas) na hora e expirar por inatividade.
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const clientIp = (req) => String(req?.ip || '').replace(/^::ffff:/, '').slice(0, 64) || null;
const clientUa = (req) => String(req?.get?.('user-agent') || '').slice(0, 300) || null;
// 0 = desligado: a sessão não fecha por falta de uso (continua valendo o limite de 12 horas do login).
export const idleMinutes = () => {
  const n = Number(getSettings().session_idle_minutes);
  return n === 0 ? 0 : Math.max(5, Math.min(480, n || 30));
};

/** Registra um evento de segurança (login, falha, bloqueio, sessão encerrada...). A tabela não aceita alteração. */
export function logSecurity(req, type, { user = null, email = null, severity = 'info', detail = null } = {}) {
  db.prepare('INSERT INTO security_events (type, severity, user_id, email, ip, user_agent, detail) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(type, severity, user?.id ?? null, (email || user?.email || null)?.toLowerCase?.() ?? null, clientIp(req), clientUa(req), detail ? String(detail).slice(0, 1000) : null);
}

export function setSession(res, user, req) {
  const sid = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + MAX_AGE_MS).toISOString().slice(0, 19).replace('T', ' ');
  // Login a partir de um endereço nunca usado antes por este usuário: fica registrado como alerta leve.
  const ip = clientIp(req);
  const known = ip && db.prepare('SELECT 1 FROM user_sessions WHERE user_id = ? AND ip = ? LIMIT 1').get(user.id, ip);
  const hadAny = db.prepare('SELECT 1 FROM user_sessions WHERE user_id = ? LIMIT 1').get(user.id);
  db.prepare('INSERT INTO user_sessions (sid_hash, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)').run(sha(sid), user.id, expires, ip, clientUa(req));
  logSecurity(req, 'login_ok', { user });
  if (hadAny && ip && !known) logSecurity(req, 'new_location', { user, severity: 'aviso', detail: `Primeiro acesso deste usuário a partir de ${ip}` });
  const token = jwt.sign({ uid: user.id, v: user.token_version, sid }, SECRET, { expiresIn: MAX_AGE_MS / 1000 });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIE !== 'true',
    maxAge: MAX_AGE_MS,
  });
}

/** Encerra a sessão do cookie atual (logout). */
export function endSession(req, reason = 'logout') {
  const token = req.cookies?.[COOKIE];
  if (!token) return;
  try {
    const { sid } = jwt.verify(token, SECRET);
    if (sid) db.prepare("UPDATE user_sessions SET revoked_at = datetime('now'), revoked_reason = ? WHERE sid_hash = ? AND revoked_at IS NULL").run(reason, sha(sid));
  } catch { /* cookie inválido: nada a encerrar */ }
}

/** Encerra todas as sessões de um usuário (bloqueio, troca de senha, remoção). */
export function revokeUserSessions(userId, reason) {
  return db.prepare("UPDATE user_sessions SET revoked_at = datetime('now'), revoked_reason = ? WHERE user_id = ? AND revoked_at IS NULL").run(reason, userId).changes;
}

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

export function authenticate(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  let message = 'Sessão expirada. Faça login novamente.';
  try {
    const { uid, v, sid } = jwt.verify(token, SECRET);
    if (!sid) throw new Error('sem sessão');
    const sess = db.prepare('SELECT * FROM user_sessions WHERE sid_hash = ?').get(sha(sid));
    if (!sess || sess.revoked_at || sess.user_id !== uid) throw new Error('sessão encerrada');
    const now = Date.now();
    if (new Date(sess.expires_at.replace(' ', 'T') + 'Z').getTime() < now) throw new Error('expirada');
    const idleMs = now - new Date(sess.last_seen_at.replace(' ', 'T') + 'Z').getTime();
    if (idleMinutes() > 0 && idleMs > idleMinutes() * 60000) {
      db.prepare("UPDATE user_sessions SET revoked_at = datetime('now'), revoked_reason = 'inatividade' WHERE id = ?").run(sess.id);
      logSecurity(req, 'session_idle', { user: { id: uid }, detail: `Sessão encerrada após ${idleMinutes()} min sem uso` });
      message = 'Sua sessão foi encerrada por inatividade. Entre novamente.';
      throw new Error('inatividade');
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    if (!user || !user.active || user.token_version !== v || user.role === 'aluno') throw new Error('invalid');
    // Atualiza o "visto por último" no máximo 1x por minuto (pedidos automáticos de fundo não contam como uso).
    if (idleMs > 60000 && req.get('X-Background') !== '1') db.prepare("UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?").run(sess.id);
    req.user = publicUser(user);
    req.sessionId = sess.id;
    next();
  } catch {
    clearSession(res);
    res.status(401).json({ error: message });
  }
}

/** Confere se o usuário pode fazer a ação no módulo. É a regra usada em todas as rotas do servidor. */
// Telas só da proprietária do sistema (nem outros administradores veem).
export const OWNER_ONLY = new Set(['acessos', 'documentacao']);
// Financeiro: só administradores. Funcionários nunca veem, mesmo que a permissão tenha sido marcada antes.
export const ADMIN_ONLY = new Set(['financeiro']);

export function canAccess(user, module, action = 'ver') {
  if (!user) return false;
  if (OWNER_ONLY.has(module)) return !!user.is_owner && user.role === 'admin';
  if (user.role === 'admin') return true;
  if (ADMIN_ONLY.has(module)) return false;
  if (user.role !== 'profissional' || !user.active) return false;
  if (module === 'configuracoes') return false;
  const acts = user.grants?.[ALIAS[module] || module];
  if (!acts) return false;
  return acts.includes('administrar') || acts.includes(action);
}

// Ação exigida conforme o tipo de requisição.
const METHOD_ACTION = { GET: 'ver', HEAD: 'ver', POST: 'cadastrar', PUT: 'editar', PATCH: 'editar', DELETE: 'excluir' };
const ACTION_LABEL = { ver: 'visualizar', cadastrar: 'cadastrar', editar: 'editar', excluir: 'excluir', administrar: 'administrar' };

export const requireModule = (module, action) => (req, res, next) => {
  const act = action || METHOD_ACTION[req.method] || 'ver';
  if (canAccess(req.user, module, act)) return next();
  const label = MODULES.find((m) => m.key === module)?.label || module;
  res.status(403).json({ error: `Você não tem permissão para ${ACTION_LABEL[act]} em ${label}. Fale com a administradora.` });
};

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Você não tem permissão para acessar este recurso.' });

// Limite simples de tentativas de login por IP + e-mail.
const attempts = new Map();
export function loginRateLimit(req, res, next) {
  const key = `${req.ip}|${String(req.body?.email || '').toLowerCase()}`;
  const now = Date.now();
  const a = attempts.get(key) || { count: 0, until: 0 };
  if (a.until > now) {
    return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' });
  }
  // Bloqueio por conta (vale para qualquer endereço): 8 falhas em 15 minutos travam o e-mail por 15 minutos.
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (email) {
    const fails = db.prepare("SELECT COUNT(*) c FROM security_events WHERE type = 'login_fail' AND email = ? AND at >= datetime('now', '-15 minutes')").get(email).c;
    if (fails >= 8) {
      if (!db.prepare("SELECT 1 FROM security_events WHERE type = 'account_locked' AND email = ? AND at >= datetime('now', '-15 minutes')").get(email)) {
        logSecurity(req, 'account_locked', { email, severity: 'alto', detail: `${fails} senhas erradas em 15 minutos` });
      }
      return res.status(429).json({ error: 'Muitas tentativas para esta conta. Aguarde 15 minutos e tente novamente.' });
    }
  }
  req.loginAttempt = {
    fail(reason = 'senha incorreta') {
      logSecurity(req, 'login_fail', { email: String(req.body?.email || '').trim().toLowerCase() || null, severity: 'aviso', detail: reason });
      a.count += 1;
      if (a.count >= 5) {
        a.until = now + 10 * 60 * 1000;
        a.count = 0;
      }
      attempts.set(key, a);
    },
    ok() {
      attempts.delete(key);
    },
  };
  next();
}

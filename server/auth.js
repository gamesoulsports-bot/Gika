import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from './db.js';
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
    student_id: u.student_id,
    active: !!u.active,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
  };
}

export function setSession(res, user) {
  const token = jwt.sign({ uid: user.id, v: user.token_version }, SECRET, { expiresIn: MAX_AGE_MS / 1000 });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIE !== 'true',
    maxAge: MAX_AGE_MS,
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

export function authenticate(req, res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  try {
    const { uid, v } = jwt.verify(token, SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    if (!user || !user.active || user.token_version !== v) throw new Error('invalid');
    req.user = publicUser(user);
    next();
  } catch {
    clearSession(res);
    res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }
}

/** Confere se o usuário pode fazer a ação no módulo. É a regra usada em todas as rotas do servidor. */
export function canAccess(user, module, action = 'ver') {
  if (!user) return false;
  if (user.role === 'admin') return true;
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
  req.loginAttempt = {
    fail() {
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

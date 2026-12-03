import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from './db.js';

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

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    permissions: JSON.parse(u.permissions || '[]'),
    student_id: u.student_id,
    active: !!u.active,
    last_login_at: u.last_login_at,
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

export function canAccess(user, module) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'aluno') return false;
  if (module === 'configuracoes') return false;
  return user.permissions.includes(module);
}

export const requireModule = (module) => (req, res, next) =>
  canAccess(req.user, module) ? next() : res.status(403).json({ error: 'Você não tem permissão para acessar este recurso.' });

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

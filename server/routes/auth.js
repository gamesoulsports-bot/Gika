import express from 'express';
import { db, audit, getSettings } from '../db.js';
import { HttpError } from '../crud.js';
import { readLink, useLink } from '../accounts.js';
import {
  authenticate, checkPassword, hashPassword, validatePassword, publicUser, setSession, clearSession, loginRateLimit, logSecurity, endSession, revokeUserSessions, idleMinutes,
} from '../auth.js';

const r = express.Router();
const userCount = () => db.prepare('SELECT COUNT(*) c FROM users').get().c;

// Estado inicial: indica se é preciso criar o primeiro administrador.
// APP_MODE=crm: o site mostra só o CRM Grupo G3 (ex.: treinadoragika.online).
const APP_MODE = process.env.APP_MODE === 'crm' ? 'crm' : 'full';
r.get('/status', (req, res) => res.json({ needsSetup: userCount() === 0, businessName: getSettings().business_name, app_mode: APP_MODE }));

// Criação do primeiro administrador (só funciona com o banco vazio).
r.post('/setup', (req, res) => {
  if (userCount() > 0) throw new HttpError(403, 'O sistema já foi configurado.');
  const { name, email, password } = req.body || {};
  if (!name || !email) throw new HttpError(400, 'Informe nome e e-mail.');
  const err = validatePassword(password);
  if (err) throw new HttpError(400, err);
  const info = db
    .prepare(`INSERT INTO users (name, email, password_hash, role, permissions, is_owner) VALUES (?, ?, ?, 'admin', '[]', 1)`)
    .run(String(name).trim(), String(email).trim().toLowerCase(), hashPassword(password));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  audit({ user: publicUser(user), entity: 'users', entityId: user.id, action: 'create', summary: 'Administrador inicial criado' });
  setSession(res, user, req);
  res.status(201).json({ ...publicUser(user), idle_minutes: idleMinutes(), app_mode: APP_MODE });
});

r.post('/login', loginRateLimit, (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim().toLowerCase());
  if (user?.invite_pending) {
    req.loginAttempt.fail('convite ainda não aceito');
    throw new HttpError(401, 'Seu acesso ainda não foi ativado. Crie sua senha pelo link do convite que você recebeu.');
  }
  if (!user || !checkPassword(String(password || ''), user.password_hash)) {
    req.loginAttempt.fail();
    throw new HttpError(401, 'E-mail ou senha incorretos.');
  }
  // Só diz que está bloqueado para quem acertou a senha.
  if (!user.active) {
    logSecurity(req, 'login_blocked', { user, severity: 'aviso', detail: 'Tentativa de entrar com acesso bloqueado' });
    throw new HttpError(403, 'Seu acesso está bloqueado. Fale com a administradora.');
  }
  // Alunos não têm acesso ao sistema (o aluno só preenche os links de anamnese e check-in).
  if (user.role === 'aluno') {
    logSecurity(req, 'login_blocked', { user, severity: 'aviso', detail: 'Tentativa de entrar com usuário de aluno' });
    throw new HttpError(403, 'Este sistema é só para a equipe.');
  }
  req.loginAttempt.ok();
  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);
  setSession(res, user, req);
  res.json({ ...publicUser(user), idle_minutes: idleMinutes(), app_mode: APP_MODE });
});

// Convite / nova senha: a pessoa abre o link, vê o nome e o e-mail e cria a senha.
r.get('/link/:token', (req, res) => {
  const { user, row } = readLink(req.params.token);
  res.json({ name: user.name, email: user.email, kind: row.kind, expires_at: row.expires_at });
});
r.post('/link/:token', loginRateLimit, (req, res) => {
  const user = useLink(req.params.token, req.body?.password);
  req.loginAttempt.ok();
  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);
  setSession(res, user, req);
  res.json({ ...publicUser(user), idle_minutes: idleMinutes(), app_mode: APP_MODE });
});

r.post('/logout', (req, res) => {
  endSession(req, 'logout');
  clearSession(res);
  res.status(204).end();
});

r.get('/me', authenticate, (req, res) => res.json({ ...req.user, idle_minutes: idleMinutes(), app_mode: APP_MODE }));

r.post('/password', authenticate, (req, res) => {
  const { current, next } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!checkPassword(String(current || ''), user.password_hash)) throw new HttpError(400, 'Senha atual incorreta.');
  const err = validatePassword(next);
  if (err) throw new HttpError(400, err);
  db.prepare(`UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = datetime('now') WHERE id = ?`).run(hashPassword(next), user.id);
  audit({ user: req.user, entity: 'users', entityId: user.id, action: 'update', summary: 'Senha alterada' });
  revokeUserSessions(user.id, 'senha alterada');
  logSecurity(req, 'password_changed', { user: req.user, detail: 'Senha alterada pelo próprio usuário; outras sessões encerradas' });
  setSession(res, db.prepare('SELECT * FROM users WHERE id = ?').get(user.id), req);
  res.status(204).end();
});

export default r;

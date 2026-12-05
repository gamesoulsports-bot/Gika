import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import Database from 'better-sqlite3';
import { db, audit, getSettings, setSetting, DEFAULT_SETTINGS, backupNow, BACKUP_DIR, DB_PATH, openDb, closeDb } from '../db.js';
import { HttpError } from '../crud.js';
import { requireRole, hashPassword, validatePassword, publicUser } from '../auth.js';
import { MODULES, ENTITIES } from '../../shared/schema.js';
import { exportRows, toXlsx } from '../spreadsheet.js';
import { importEscritorio, DEFAULT_SOURCE } from '../importers/escritorio.js';
import { status as msgStatus } from '../messaging.js';
import { aiStatus } from '../agents.js';

const r = express.Router();
r.use(requireRole('admin'));

// ---------- Usuários ----------
const MODULE_KEYS = MODULES.map((m) => m.key).filter((k) => k !== 'configuracoes');

function cleanUser(body, isNew) {
  const out = {};
  const errors = {};
  if (isNew || 'name' in body) {
    out.name = String(body.name || '').trim();
    if (!out.name) errors.name = 'Informe o nome.';
  }
  if (isNew || 'email' in body) {
    out.email = String(body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) errors.email = 'E-mail inválido.';
  }
  if (isNew || 'role' in body) {
    out.role = body.role;
    if (!['admin', 'profissional', 'aluno'].includes(out.role)) errors.role = 'Perfil inválido.';
  }
  if ('permissions' in body) out.permissions = JSON.stringify((body.permissions || []).filter((p) => MODULE_KEYS.includes(p)));
  if ('student_id' in body) out.student_id = body.student_id ? Number(body.student_id) : null;
  if ('active' in body) out.active = body.active ? 1 : 0;
  if (body.password || isNew) {
    const err = validatePassword(body.password);
    if (err) errors.password = err;
    else out.password_hash = hashPassword(body.password);
  }
  if ((out.role ?? body.role) === 'aluno' && !(out.student_id ?? body.student_id)) errors.student_id = 'Vincule o usuário a um aluno.';
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  return out;
}

r.get('/users', (req, res) => {
  res.json(
    db.prepare('SELECT u.*, s.full_name student_name FROM users u LEFT JOIN students s ON s.id = u.student_id ORDER BY u.name').all().map((u) => ({ ...publicUser(u), student_name: u.student_name }))
  );
});
r.post('/users', (req, res) => {
  const data = cleanUser(req.body || {}, true);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(data.email)) throw new HttpError(400, 'Já existe um usuário com este e-mail.', { email: 'E-mail já cadastrado.' });
  const cols = Object.keys(data);
  const info = db.prepare(`INSERT INTO users (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => data[c]));
  audit({ user: req.user, entity: 'users', entityId: info.lastInsertRowid, action: 'create', summary: `Usuário ${data.email} criado (${data.role})` });
  res.status(201).json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid)));
});
r.put('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const before = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!before) throw new HttpError(404, 'Usuário não encontrado.');
  const body = { ...req.body };
  if (!body.password) delete body.password;
  const data = cleanUser({ role: before.role, student_id: before.student_id, ...body }, false);
  if (id === req.user.id && (data.role && data.role !== 'admin' || data.active === 0)) throw new HttpError(400, 'Você não pode remover seu próprio acesso de administrador.');
  if (data.email && db.prepare('SELECT 1 FROM users WHERE email = ? AND id <> ?').get(data.email, id)) throw new HttpError(400, 'E-mail já cadastrado.', { email: 'E-mail já cadastrado.' });
  // Alterar senha, perfil ou desativar encerra as sessões abertas do usuário.
  const revoke = data.password_hash || (data.role && data.role !== before.role) || data.active === 0 || data.permissions;
  const cols = Object.keys(data);
  db.prepare(`UPDATE users SET ${cols.map((c) => `${c} = ?`).join(', ')}${revoke ? ', token_version = token_version + 1' : ''}, updated_at = datetime('now') WHERE id = ?`).run(
    ...cols.map((c) => data[c]),
    id
  );
  audit({ user: req.user, entity: 'users', entityId: id, action: 'update', summary: `Usuário ${before.email} alterado: ${cols.map((c) => (c === 'password_hash' ? 'senha' : c)).join(', ')}` });
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)));
});
r.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) throw new HttpError(400, 'Você não pode excluir o próprio usuário.');
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) throw new HttpError(404, 'Usuário não encontrado.');
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  audit({ user: req.user, entity: 'users', entityId: id, action: 'delete', summary: `Usuário ${u.email} excluído` });
  res.status(204).end();
});

// ---------- Parâmetros ----------
r.get('/settings', (req, res) => res.json(getSettings()));
r.put('/settings', (req, res) => {
  const changed = [];
  for (const [k, v] of Object.entries(req.body || {})) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    if (k !== 'business_name' && k !== 'student_area_enabled' && !(Number(v) >= 0)) throw new HttpError(400, `Valor inválido para ${k}.`);
    setSetting(k, v);
    changed.push(k);
  }
  audit({ user: req.user, entity: 'settings', action: 'update', summary: `Parâmetros alterados: ${changed.join(', ')}` });
  res.json(getSettings());
});

// ---------- Histórico de alterações ----------
r.get('/audit', (req, res) => {
  const where = [];
  const p = [];
  if (req.query.entity) {
    where.push('entity = ?');
    p.push(req.query.entity);
  }
  if (req.query.user_id) {
    where.push('user_id = ?');
    p.push(Number(req.query.user_id));
  }
  if (req.query.q) {
    where.push('summary LIKE ?');
    p.push(`%${req.query.q}%`);
  }
  res.json(db.prepare(`SELECT * FROM audit_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 500`).all(...p));
});

// ---------- Backup e recuperação ----------
r.get('/backups', (req, res) => {
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.db'))
    .sort()
    .reverse()
    .map((f) => ({ name: f, size: fs.statSync(path.join(BACKUP_DIR, f)).size, created_at: fs.statSync(path.join(BACKUP_DIR, f)).mtime }));
  res.json(files);
});
r.post('/backups', async (req, res) => {
  const file = await backupNow('manual');
  audit({ user: req.user, entity: 'backup', action: 'create', summary: `Backup manual ${path.basename(file)}` });
  res.status(201).json({ name: path.basename(file) });
});
const safeBackup = (name) => {
  if (!/^gika-[\w-]+\.db$/.test(name || '')) throw new HttpError(400, 'Arquivo inválido.');
  const file = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(file)) throw new HttpError(404, 'Backup não encontrado.');
  return file;
};
r.get('/backups/:name', (req, res) => res.download(safeBackup(req.params.name)));

const restoreUpload = multer({ dest: path.join(BACKUP_DIR, 'tmp'), limits: { fileSize: 500 * 1024 * 1024 } });

async function restoreFrom(file, req) {
  // Confere se o arquivo é um banco válido do sistema antes de substituir.
  let check;
  try {
    check = new Database(file, { readonly: true, fileMustExist: true });
    const ok = check.prepare(`SELECT COUNT(*) c FROM sqlite_master WHERE type='table' AND name IN ('users','students','leads')`).get().c === 3;
    const integrity = check.pragma('integrity_check', { simple: true });
    if (!ok || integrity !== 'ok') throw new Error();
    if (!check.prepare(`SELECT COUNT(*) c FROM users WHERE role = 'admin' AND active = 1`).get().c) throw new HttpError(400, 'O backup não possui administrador ativo.');
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, 'O arquivo enviado não é um backup válido do sistema.');
  } finally {
    check?.close();
  }
  await backupNow('pre-restauracao');
  closeDb();
  for (const ext of ['-wal', '-shm']) if (fs.existsSync(DB_PATH + ext)) fs.unlinkSync(DB_PATH + ext);
  fs.copyFileSync(file, DB_PATH);
  openDb();
  audit({ user: req.user, entity: 'backup', action: 'restore', summary: `Dados restaurados a partir de ${path.basename(req.params.name || 'arquivo enviado')}` });
}
r.post('/backups/:name/restore', async (req, res) => {
  await restoreFrom(safeBackup(req.params.name), req);
  res.json({ ok: true });
});
r.post('/restore-upload', restoreUpload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Envie o arquivo de backup.');
  try {
    await restoreFrom(req.file.path, req);
  } finally {
    fs.rmSync(req.file.path, { force: true });
  }
  res.json({ ok: true });
});

// ---------- Exportar tudo em uma planilha (uma aba por cadastro) ----------
r.get('/export-all', async (req, res) => {
  const sheets = Object.keys(ENTITIES).map((name) => ({ name: ENTITIES[name].plural, ...exportRows(name, {}) }));
  audit({ user: req.user, entity: 'export', action: 'export', summary: 'Exportação completa em planilha' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="gika360-dados-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  res.send(await toXlsx(sheets));
});

// ---------- Importação do escritório (Horizons) ----------
r.get('/import/escritorio', (req, res) => {
  const last = db.prepare(`SELECT at, summary FROM audit_log WHERE entity = 'import' ORDER BY id DESC LIMIT 1`).get();
  res.json({ source: DEFAULT_SOURCE, last: last || null });
});
r.post('/import/escritorio', async (req, res) => {
  await backupNow('pre-importacao');
  res.json(await importEscritorio(req.user, { source: req.body?.source || DEFAULT_SOURCE }));
});

// ---------- Integrações (somente estado real; nada é simulado) ----------
r.get('/integrations', (req, res) => {
  const m = msgStatus();
  res.json([
    { key: 'whatsapp', name: 'WhatsApp Business (API oficial)', connected: m.whatsapp.connected, note: m.whatsapp.connected ? 'Envio e recebimento de mensagens pelo sistema. Configure em Comunicação → Integrações.' : 'Não conectado. Configure em Comunicação → Integrações.' },
    { key: 'email', name: 'E-mail (SMTP)', connected: m.email.connected, note: m.email.connected ? `Enviando como ${m.email.from}.` : 'Não conectado. Configure em Comunicação → Integrações.' },
    { key: 'ia', name: 'IA dos agentes (Anthropic)', connected: aiStatus().configured, note: 'Configure em Escritório → Agentes de IA.' },
    { key: 'gfit', name: 'GFIT Trainer', connected: false, env: [], note: 'Integração prevista via API REST (/api). Os dados da Gika Treinadora ficam em banco próprio e isolado.' },
  ]);
});

export default r;

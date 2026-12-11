import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import Database from 'better-sqlite3';
import { db, audit, getSettings, setSetting, DEFAULT_SETTINGS, backupNow, BACKUP_DIR, DB_PATH, openDb, closeDb, isEncryptedBackup, decryptBackup } from '../db.js';
import { HttpError } from '../crud.js';
import { requireRole, publicUser, revokeUserSessions, logSecurity } from '../auth.js';
import { create } from '../crud.js';
import { adminCount, cleanAccount, createLink, emailLink, listAccounts, unusablePassword } from '../accounts.js';
import { MODULES, ENTITIES } from '../../shared/schema.js';
import { exportRows, toXlsx } from '../spreadsheet.js';
import { importEscritorio, DEFAULT_SOURCE } from '../importers/escritorio.js';
import { status as msgStatus } from '../messaging.js';
import { aiStatus } from '../agents.js';

const r = express.Router();
r.use(requireRole('admin'));

// ---------- Usuários (funcionários com acesso ao sistema) ----------
const baseUrl = (req) => `${req.protocol}://${req.get('host')}`;
const one = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
// A conta da proprietária só pode ser alterada por ela mesma: outros administradores não editam, bloqueiam, removem nem geram link para ela.
const guardOwner = (target, req) => {
  if (target?.is_owner && target.id !== req.user.id) throw new HttpError(403, 'Esta é a conta da proprietária. Só ela pode alterar o próprio cadastro e acesso.');
};

r.get('/users', (req, res) => res.json(listAccounts()));

// Adicionar funcionário: cria (ou vincula) o cadastro do funcionário e o usuário dele.
// mode "senha": a administradora define a senha inicial; mode "convite": a pessoa cria a senha pelo link.
r.post('/users', async (req, res) => {
  const body = req.body || {};
  const mode = body.mode === 'convite' || (!body.mode && !body.password) ? 'convite' : 'senha';
  if (mode === 'senha' && !body.password) throw new HttpError(400, 'Defina a senha inicial ou escolha enviar um convite.', { password: 'Informe a senha inicial.' });
  const data = cleanAccount({ ...(body.permissions ? {} : { grants: {} }), ...body, password: mode === 'senha' ? body.password : undefined }, { isNew: true });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(data.email)) throw new HttpError(400, 'Já existe um usuário com este e-mail.', { email: 'E-mail já cadastrado.' });
  const created = db.transaction(() => {
    // Cria o cadastro do funcionário quando ele ainda não existe.
    if (!data.employee_id && body.employee && data.role !== 'aluno') {
      const emp = create('employees', {
        business: body.employee.business || 'grupo', name: data.name, email: data.email, phone: data.phone, job_title: data.job_title || 'A definir',
        sector: data.sector || 'operacional', start_date: body.employee.start_date || undefined, manager: body.employee.manager, contract: body.employee.contract,
        steps_done: ['acesso'],
      }, req.user);
      data.employee_id = emp.id;
    }
    // Funcionário que já existia: a etapa "Acesso ao sistema criado" da integração fica marcada.
    else if (data.employee_id) {
      const emp = db.prepare('SELECT steps_done FROM employees WHERE id = ?').get(data.employee_id);
      let steps = [];
      try { steps = JSON.parse(emp?.steps_done || '[]'); } catch {}
      if (!steps.includes('acesso')) db.prepare(`UPDATE employees SET steps_done = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify([...steps, 'acesso']), data.employee_id);
    }
    if (mode === 'convite') {
      data.password_hash = unusablePassword();
      data.invite_pending = 1;
    }
    const cols = Object.keys(data);
    const info = db.prepare(`INSERT INTO users (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => data[c]));
    audit({ user: req.user, entity: 'users', entityId: info.lastInsertRowid, action: 'create', summary: `Acesso criado para ${data.email} (${data.access_level || data.role}${mode === 'convite' ? ', por convite' : ''})` });
    return one(info.lastInsertRowid);
  })();
  let invite = null;
  if (mode === 'convite') {
    const link = createLink(created.id, 'convite', baseUrl(req));
    invite = { ...link, ...(body.send_email === false ? { emailed: false } : await emailLink(created, link, req.user)) };
  }
  res.status(201).json({ ...publicUser(created), user: publicUser(created), invite });
});

r.put('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const before = one(id);
  if (!before) throw new HttpError(404, 'Usuário não encontrado.');
  guardOwner(before, req);
  const body = { ...req.body };
  if (!body.password) delete body.password;
  const data = cleanAccount(body, { before });
  if (data.email && db.prepare('SELECT 1 FROM users WHERE email = ? AND id <> ?').get(data.email, id)) throw new HttpError(400, 'E-mail já cadastrado.', { email: 'E-mail já cadastrado.' });
  const losesAdmin = before.role === 'admin' && ((data.role && data.role !== 'admin') || data.active === 0 || (data.access_level && data.access_level !== 'admin'));
  if (before.is_owner && losesAdmin) throw new HttpError(400, 'A proprietária tem sempre acesso total. Para deixar de ser proprietária, transfira a propriedade para outro administrador antes.');
  if (id === req.user.id && losesAdmin) throw new HttpError(400, 'Você não pode remover nem bloquear o seu próprio acesso de administradora.');
  if (losesAdmin && adminCount() <= 1) throw new HttpError(400, 'O sistema precisa de pelo menos um administrador ativo.');
  // Mudar senha, perfil, permissões ou bloquear encerra as sessões abertas do usuário na hora.
  const revoke = data.password_hash || (data.role && data.role !== before.role) || data.active === 0 || data.grants !== undefined && data.grants !== before.grants || data.access_level && data.access_level !== before.access_level;
  const cols = Object.keys(data);
  if (cols.length) {
    db.prepare(`UPDATE users SET ${cols.map((c) => `${c} = ?`).join(', ')}${revoke ? ', token_version = token_version + 1' : ''}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((c) => data[c]), id);
  }
  const what = cols.map((c) => ({ password_hash: 'senha', grants: 'permissões', permissions: null, businesses: 'empresas', access_level: 'nível de acesso', active: data.active ? 'acesso reativado' : 'acesso bloqueado' }[c] ?? c)).filter(Boolean);
  const scopeChanged = data.businesses !== undefined && data.businesses !== before.businesses;
  if (revoke || scopeChanged) revokeUserSessions(id, data.active === 0 ? 'acesso bloqueado' : 'permissões alteradas');
  audit({ user: req.user, entity: 'users', entityId: id, action: 'update', summary: `Usuário ${before.email} alterado: ${what.join(', ')}`,
    before: { access_level: before.access_level, role: before.role, grants: before.grants, businesses: before.businesses, active: before.active },
    after: { access_level: data.access_level ?? before.access_level, role: data.role ?? before.role, grants: data.grants ?? before.grants, businesses: data.businesses !== undefined ? data.businesses : before.businesses, active: data.active ?? before.active } });
  if (data.active === 0 && before.active) logSecurity(req, 'user_blocked', { user: req.user, severity: 'aviso', detail: `Acesso de ${before.email} bloqueado; sessões encerradas` });
  else if (data.active === 1 && !before.active) logSecurity(req, 'user_unblocked', { user: req.user, detail: `Acesso de ${before.email} reativado` });
  if ((data.grants !== undefined && data.grants !== before.grants) || (data.access_level && data.access_level !== before.access_level) || (data.role && data.role !== before.role) || scopeChanged) {
    logSecurity(req, 'permission_changed', { user: req.user, severity: 'aviso', detail: `Permissões de ${before.email} alteradas (${what.join(', ')})` });
  }
  res.json(publicUser(one(id)));
});

// Novo link: convite (se ainda não aceitou) ou redefinição de senha. A administradora nunca vê a senha da pessoa.
r.post('/users/:id/link', async (req, res) => {
  const u = one(Number(req.params.id));
  if (!u) throw new HttpError(404, 'Usuário não encontrado.');
  guardOwner(u, req);
  if (!u.active) throw new HttpError(400, 'Reative o acesso antes de enviar um link.');
  const link = createLink(u.id, u.invite_pending ? 'convite' : 'senha', baseUrl(req));
  const mail = req.body?.send_email === false ? { emailed: false } : await emailLink(u, link, req.user);
  audit({ user: req.user, entity: 'users', entityId: u.id, action: 'update', summary: `${link.kind === 'convite' ? 'Convite' : 'Link de nova senha'} gerado para ${u.email}${mail.emailed ? ' e enviado por e-mail' : ''}` });
  res.json({ ...link, ...mail });
});

// Remover acesso: apaga o usuário (o cadastro do funcionário continua no Onboarding).
r.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) throw new HttpError(400, 'Você não pode remover o próprio acesso.');
  const u = one(id);
  if (!u) throw new HttpError(404, 'Usuário não encontrado.');
  guardOwner(u, req);
  if (u.is_owner) throw new HttpError(400, 'A conta da proprietária não pode ser removida.');
  if (u.role === 'admin' && u.active && adminCount() <= 1) throw new HttpError(400, 'O sistema precisa de pelo menos um administrador ativo.');
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  audit({ user: req.user, entity: 'users', entityId: id, action: 'delete', summary: `Acesso de ${u.email} removido` });
  logSecurity(req, 'user_removed', { user: req.user, severity: 'aviso', detail: `Acesso de ${u.email} removido` });
  res.status(204).end();
});

// Transferir a propriedade: só a proprietária, e só para um administrador ativo que já entrou no sistema.
r.post('/users/:id/owner', (req, res) => {
  if (!req.user.is_owner) throw new HttpError(403, 'Só a proprietária pode transferir a propriedade do sistema.');
  const u = one(Number(req.params.id));
  if (!u) throw new HttpError(404, 'Usuário não encontrado.');
  if (u.id === req.user.id) throw new HttpError(400, 'Você já é a proprietária.');
  if (u.role !== 'admin' || !u.active || u.invite_pending) throw new HttpError(400, 'A propriedade só pode ir para um administrador ativo que já tenha criado a senha.');
  db.transaction(() => {
    db.prepare('UPDATE users SET is_owner = 0 WHERE is_owner = 1').run();
    db.prepare(`UPDATE users SET is_owner = 1, access_level = 'admin', updated_at = datetime('now') WHERE id = ?`).run(u.id);
  })();
  audit({ user: req.user, entity: 'users', entityId: u.id, action: 'update', summary: `Propriedade do sistema transferida para ${u.email}` });
  res.json(publicUser(one(u.id)));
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
  const file = await backupNow('manual', req.user.name);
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
  const plain = req.file.path + '.db';
  try {
    // Backup criptografado (baixado do painel de segurança): precisa da senha escolhida no download.
    const buf = fs.readFileSync(req.file.path);
    if (isEncryptedBackup(buf)) {
      if (!req.body?.passphrase) throw new HttpError(400, 'Este backup é criptografado: informe a senha usada no download.');
      let out;
      try { out = decryptBackup(buf, req.body.passphrase); } catch { throw new HttpError(400, 'Senha do backup incorreta ou arquivo corrompido.'); }
      fs.writeFileSync(plain, out, { mode: 0o600 });
      await restoreFrom(plain, req);
    } else {
      await restoreFrom(req.file.path, req);
    }
  } finally {
    fs.rmSync(plain, { force: true });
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

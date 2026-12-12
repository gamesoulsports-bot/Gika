// Painel de segurança (só administradores): status geral, sessões, acessos, alertas, auditoria, backups e LGPD.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, audit, getSettings, setSetting, backupNow, testBackup, encryptBackup, verifyAuditChain, BACKUP_DIR } from '../db.js';
import { HttpError } from '../crud.js';
import { requireRole, revokeUserSessions, logSecurity, idleMinutes } from '../auth.js';
import { privacyPolicy } from '../privacy.js';

const r = express.Router();
r.use(requireRole('admin'));

const EVENT_LABEL = {
  login_ok: 'Entrou no sistema',
  login_fail: 'Senha errada',
  account_locked: 'Conta travada por tentativas',
  login_blocked: 'Tentou entrar com acesso bloqueado',
  new_location: 'Acesso de um endereço novo',
  session_idle: 'Sessão encerrada por inatividade',
  session_revoked: 'Sessão encerrada pela administradora',
  password_changed: 'Senha alterada',
  permission_changed: 'Permissões alteradas',
  user_blocked: 'Acesso bloqueado',
  user_unblocked: 'Acesso reativado',
  user_removed: 'Acesso removido',
  backup_download: 'Backup baixado',
  settings_changed: 'Configuração de segurança alterada',
};

// Backups que existiam antes do histórico entram nele (com hash) na primeira consulta.
function syncBackups() {
  const known = new Set(db.prepare('SELECT file FROM backup_history').all().map((x) => x.file));
  for (const f of fs.readdirSync(BACKUP_DIR).filter((x) => /^gika-[\w-]+\.db$/.test(x))) {
    if (known.has(f)) continue;
    const file = path.join(BACKUP_DIR, f);
    const st = fs.statSync(file);
    const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const label = f.replace(/^gika-/, '').replace(/-\d{4}-.*$/, '');
    db.prepare('INSERT INTO backup_history (file, label, size, sha256, created_at) VALUES (?, ?, ?, ?, ?)').run(f, label, st.size, sha, st.mtime.toISOString().slice(0, 19).replace('T', ' '));
  }
}
const backupRows = () => {
  syncBackups();
  return db.prepare('SELECT * FROM backup_history ORDER BY id DESC LIMIT 60').all().map((b) => ({ ...b, exists: fs.existsSync(path.join(BACKUP_DIR, b.file)) }));
};

/** Alertas de atividade suspeita, calculados a partir dos eventos e da auditoria (últimos 7 dias). */
function alerts() {
  const out = [];
  for (const e of db.prepare("SELECT * FROM security_events WHERE type IN ('account_locked','login_blocked','new_location') AND at >= datetime('now','-7 days') ORDER BY id DESC LIMIT 30").all()) {
    out.push({ at: e.at, level: e.type === 'account_locked' ? 'alto' : 'aviso', title: EVENT_LABEL[e.type], detail: `${e.email || ''} ${e.detail ? '· ' + e.detail : ''} ${e.ip ? '· IP ' + e.ip : ''}`.trim() });
  }
  for (const x of db.prepare("SELECT ip, COUNT(*) c, MAX(at) at, COUNT(DISTINCT email) emails FROM security_events WHERE type = 'login_fail' AND at >= datetime('now','-1 day') AND ip IS NOT NULL GROUP BY ip HAVING c >= 5").all()) {
    out.push({ at: x.at, level: x.emails >= 3 ? 'alto' : 'aviso', title: 'Muitas senhas erradas do mesmo endereço', detail: `${x.c} tentativas em 24h a partir do IP ${x.ip}${x.emails > 1 ? `, em ${x.emails} contas diferentes` : ''}` });
  }
  for (const x of db.prepare("SELECT user_name, strftime('%Y-%m-%d %H', at) h, COUNT(*) c, MAX(at) at FROM audit_log WHERE action = 'delete' AND at >= datetime('now','-7 days') AND user_id IS NOT NULL GROUP BY user_id, h HAVING c >= 15").all()) {
    out.push({ at: x.at, level: 'alto', title: 'Muitas exclusões em pouco tempo', detail: `${x.user_name} excluiu ${x.c} registros em uma hora` });
  }
  for (const x of db.prepare("SELECT user_name, COUNT(*) c, MAX(at) at FROM audit_log WHERE action = 'export' AND at >= datetime('now','-7 days') AND user_id IS NOT NULL GROUP BY user_id HAVING c >= 5").all()) {
    out.push({ at: x.at, level: 'aviso', title: 'Muitas exportações de dados', detail: `${x.user_name} exportou dados ${x.c} vezes em 7 dias` });
  }
  for (const x of db.prepare("SELECT user_name, COUNT(DISTINCT student_id) c, MAX(at) at FROM audit_log WHERE action = 'view' AND at >= datetime('now','-1 day') AND user_id IS NOT NULL GROUP BY user_id HAVING c >= 25").all()) {
    out.push({ at: x.at, level: 'aviso', title: 'Muitas consultas a dados de saúde', detail: `${x.user_name} abriu dados sensíveis de ${x.c} alunos em 24h` });
  }
  for (const x of db.prepare("SELECT user_name, COUNT(*) c, MAX(at) at FROM audit_log WHERE at >= datetime('now','-7 days') AND user_id IS NOT NULL AND (CAST(strftime('%H', at, '-3 hours') AS INTEGER) < 5) GROUP BY user_id HAVING c >= 10").all()) {
    out.push({ at: x.at, level: 'aviso', title: 'Atividade de madrugada', detail: `${x.user_name} fez ${x.c} alterações entre meia-noite e 5h` });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

function overview(req) {
  const users = db.prepare("SELECT role, active, invite_pending FROM users WHERE role <> 'aluno'").all();
  const chain = verifyAuditChain();
  const backups = backupRows();
  const last = backups.find((b) => b.exists);
  const lastAgeH = last ? (Date.now() - new Date(last.created_at.replace(' ', 'T') + 'Z').getTime()) / 3600e3 : null;
  const lastTested = backups.find((b) => b.tested_at);
  const al = alerts();
  const openIncidents = db.prepare("SELECT COUNT(*) c FROM security_incidents WHERE status <> 'encerrado'").get().c;
  const lateRequests = db.prepare("SELECT COUNT(*) c FROM data_requests WHERE status IN ('aberta','em_andamento') AND due_date < date('now','localtime')").get().c;
  const openRequests = db.prepare("SELECT COUNT(*) c FROM data_requests WHERE status IN ('aberta','em_andamento')").get().c;
  const https = req.secure || req.get('x-forwarded-proto') === 'https';
  const checks = [
    { key: 'https', ok: https, label: 'Conexão criptografada (HTTPS)', detail: https ? 'Os dados trafegam criptografados.' : 'Acesse pelo endereço https://.' },
    { key: 'audit', ok: chain.ok, label: 'Auditoria íntegra', detail: chain.ok ? `${chain.checked} registros conferidos, nenhum alterado.` : `Registro #${chain.broken_id} foi alterado fora do sistema.` },
    { key: 'backup', ok: lastAgeH != null && lastAgeH < 36, label: 'Backup recente', detail: last ? `Último em ${last.created_at} (UTC).` : 'Nenhum backup encontrado.' },
    { key: 'restore', ok: !!lastTested?.test_ok, label: 'Teste de restauração', detail: lastTested ? lastTested.test_detail : 'Ainda não testado.' },
    { key: 'idle', ok: idleMinutes() > 0 && idleMinutes() <= 60, label: 'Encerramento por inatividade', detail: idleMinutes() ? `Sessões sem uso fecham após ${idleMinutes()} minutos.` : 'Desligado: a sessão só fecha 12 horas depois do login ou quando a pessoa clica em Sair.' },
    { key: 'alerts', ok: !al.some((a) => a.level === 'alto' && a.at >= new Date(Date.now() - 864e5).toISOString().slice(0, 19).replace('T', ' ')), label: 'Sem alertas graves nas últimas 24h', detail: `${al.length} alerta(s) nos últimos 7 dias.` },
    { key: 'lgpd', ok: lateRequests === 0, label: 'Pedidos LGPD no prazo', detail: lateRequests ? `${lateRequests} pedido(s) de titular com prazo vencido.` : `${openRequests} pedido(s) em aberto.` },
    { key: 'incidents', ok: openIncidents === 0, label: 'Sem incidentes abertos', detail: openIncidents ? `${openIncidents} incidente(s) em aberto.` : 'Nenhum incidente aberto.' },
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return {
    score,
    checks,
    users: {
      active: users.filter((u) => u.active && !u.invite_pending).length,
      blocked: users.filter((u) => !u.active).length,
      pending: users.filter((u) => u.invite_pending).length,
      admins: users.filter((u) => u.role === 'admin' && u.active).length,
    },
    sessions: db.prepare("SELECT COUNT(*) c FROM user_sessions WHERE revoked_at IS NULL AND expires_at > datetime('now') AND last_seen_at > datetime('now', ?)").get(`-${idleMinutes() || 30} minutes`).c,
    failed24h: db.prepare("SELECT COUNT(*) c FROM security_events WHERE type = 'login_fail' AND at >= datetime('now','-1 day')").get().c,
    alerts: al.slice(0, 20),
    idle_minutes: idleMinutes(),
  };
}

r.get('/overview', (req, res) => res.json(overview(req)));

// Sessões abertas agora (quem está conectado)
r.get('/sessions', (req, res) => {
  res.json(db.prepare(`SELECT s.id, s.user_id, u.name, u.email, s.created_at, s.last_seen_at, s.ip, s.user_agent
    FROM user_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.revoked_at IS NULL AND s.expires_at > datetime('now') AND s.last_seen_at > datetime('now', ?)
    ORDER BY s.last_seen_at DESC`).all(`-${idleMinutes() || 30} minutes`).map((s) => ({ ...s, current: s.id === req.sessionId })));
});
r.post('/sessions/:id/revoke', (req, res) => {
  const s = db.prepare('SELECT s.*, u.email FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(Number(req.params.id));
  if (!s) throw new HttpError(404, 'Sessão não encontrada.');
  if (s.id === req.sessionId) throw new HttpError(400, 'Esta é a sua sessão atual. Para sair, use "Sair".');
  db.prepare("UPDATE user_sessions SET revoked_at = datetime('now'), revoked_reason = 'encerrada pela administradora' WHERE id = ?").run(s.id);
  logSecurity(req, 'session_revoked', { user: req.user, severity: 'aviso', detail: `Sessão de ${s.email} encerrada` });
  res.json({ ok: true });
});
r.post('/users/:id/revoke-all', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
  if (!u) throw new HttpError(404, 'Usuário não encontrado.');
  if (u.is_owner && u.id !== req.user.id) throw new HttpError(403, 'Só a proprietária pode encerrar as próprias sessões.');
  const n = revokeUserSessions(u.id, 'encerrada pela administradora');
  logSecurity(req, 'session_revoked', { user: req.user, severity: 'aviso', detail: `Todas as sessões de ${u.email} encerradas (${n})` });
  res.json({ ok: true, revoked: n });
});

// Últimos acessos por usuário e eventos de segurança
r.get('/users', (req, res) => {
  res.json(db.prepare(`SELECT u.id, u.name, u.email, u.role, u.access_level, u.active, u.invite_pending, u.is_owner, u.grants, u.businesses, u.sector, u.job_title, u.last_login_at,
    (SELECT COUNT(*) FROM security_events e WHERE e.email = u.email AND e.type = 'login_fail' AND e.at >= datetime('now','-7 days')) fails7d,
    (SELECT COUNT(*) FROM user_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > datetime('now') AND s.last_seen_at > datetime('now', ?)) sessions
    FROM users u WHERE u.role <> 'aluno' ORDER BY u.is_owner DESC, u.active DESC, u.name`).all(`-${idleMinutes() || 30} minutes`));
});
r.get('/events', (req, res) => {
  const where = [];
  const p = [];
  if (req.query.type) { where.push('type = ?'); p.push(String(req.query.type)); }
  if (req.query.email) { where.push('email = ?'); p.push(String(req.query.email).toLowerCase()); }
  if (req.query.only === 'falhas') where.push("type IN ('login_fail','account_locked','login_blocked')");
  const rows = db.prepare(`SELECT * FROM security_events ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 300`).all(...p);
  res.json(rows.map((e) => ({ ...e, label: EVENT_LABEL[e.type] || e.type })));
});

// Auditoria: verificação da corrente
r.get('/audit/verify', (req, res) => res.json(verifyAuditChain()));

// Backups
r.get('/backups', (req, res) => res.json(backupRows()));
r.post('/backups', async (req, res) => {
  const file = await backupNow('manual', req.user.name);
  audit({ user: req.user, entity: 'backup', action: 'create', summary: `Backup manual ${path.basename(file)}` });
  res.status(201).json(db.prepare('SELECT * FROM backup_history WHERE file = ?').get(path.basename(file)));
});
r.post('/backups/:id/test', (req, res) => {
  const out = testBackup(Number(req.params.id));
  if (!out) throw new HttpError(404, 'Backup não encontrado.');
  audit({ user: req.user, entity: 'backup', entityId: Number(req.params.id), action: 'test', summary: `Teste de restauração: ${out.detail}` });
  res.json(out);
});
// Download criptografado: a senha é escolhida na hora e não fica salva em lugar nenhum.
r.post('/backups/:id/download', (req, res) => {
  const b = db.prepare('SELECT * FROM backup_history WHERE id = ?').get(Number(req.params.id));
  if (!b || !/^gika-[\w-]+\.db$/.test(b.file)) throw new HttpError(404, 'Backup não encontrado.');
  const file = path.join(BACKUP_DIR, b.file);
  if (!fs.existsSync(file)) throw new HttpError(404, 'O arquivo deste backup já foi removido pela rotação.');
  const pass = String(req.body?.passphrase || '');
  if (pass.length < 10) throw new HttpError(400, 'Use uma senha com pelo menos 10 caracteres para proteger o arquivo.');
  const buf = encryptBackup(file, pass);
  audit({ user: req.user, entity: 'backup', entityId: b.id, action: 'export', summary: `Backup ${b.file} baixado (criptografado)` });
  logSecurity(req, 'backup_download', { user: req.user, severity: 'aviso', detail: `${b.file} (criptografado)` });
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${b.file.replace(/\.db$/, '')}.gikabk"`);
  res.send(buf);
});

// Configurações de segurança e política de privacidade
r.get('/settings', (req, res) => {
  const s = getSettings();
  res.json({ session_idle_minutes: Number(s.session_idle_minutes) === 0 ? 0 : Number(s.session_idle_minutes) || 30, backup_keep: Number(s.backup_keep) || 14, privacy_contact: s.privacy_contact || '', privacy_company: s.privacy_company || '', privacy_doc: s.privacy_doc || '', privacy_address: s.privacy_address || '', privacy_policy: s.privacy_policy || '', privacy_policy_version: s.privacy_policy_version || '1', default_policy: privacyPolicy().text });
});
r.put('/settings', (req, res) => {
  const b = req.body || {};
  const changed = [];
  if (b.session_idle_minutes !== undefined) {
    const n = Math.trunc(Number(b.session_idle_minutes));
    if (!(n === 0 || (n >= 5 && n <= 480))) throw new HttpError(400, 'O tempo de inatividade deve ser 0 (desligado) ou ficar entre 5 e 480 minutos.');
    setSetting('session_idle_minutes', n); changed.push(n ? `inatividade ${n} min` : 'encerramento por inatividade desligado');
  }
  if (b.backup_keep !== undefined) {
    const n = Math.trunc(Number(b.backup_keep));
    if (!(n >= 3 && n <= 90)) throw new HttpError(400, 'Guarde entre 3 e 90 backups automáticos.');
    setSetting('backup_keep', n); changed.push(`guardar ${n} backups`);
  }
  if (b.privacy_contact !== undefined) { setSetting('privacy_contact', String(b.privacy_contact).slice(0, 300)); changed.push('contato do encarregado'); }
  for (const [k, l] of [['privacy_company', 'razão social'], ['privacy_doc', 'CNPJ/CPF'], ['privacy_address', 'endereço']]) {
    if (b[k] !== undefined && String(b[k]).slice(0, 300) !== (getSettings()[k] || '')) { setSetting(k, String(b[k]).slice(0, 300)); changed.push(l); }
  }
  if (b.privacy_policy !== undefined) {
    const text = String(b.privacy_policy).slice(0, 30000);
    if (text !== (getSettings().privacy_policy || '')) {
      setSetting('privacy_policy', text);
      setSetting('privacy_policy_version', String((Number(getSettings().privacy_policy_version) || 1) + 1));
      setSetting('privacy_policy_updated', new Date().toISOString().slice(0, 10));
      changed.push('política de privacidade (nova versão)');
    }
  }
  if (changed.length) {
    audit({ user: req.user, entity: 'settings', action: 'update', summary: `Segurança: ${changed.join(', ')}` });
    logSecurity(req, 'settings_changed', { user: req.user, detail: changed.join(', ') });
  }
  res.json({ ok: true });
});

export default r;

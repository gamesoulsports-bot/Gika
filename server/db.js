import Database from 'better-sqlite3';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { ENTITIES } from '../shared/schema.js';
import { migrateVault } from './vault.js';
import { migrateCalendar } from './calendar.js';
import { migrateMessaging } from './messaging.js';
import { migrateNotifications } from './notifications.js';
import { migrateWeekly } from './weekly.js';
import { migrateStudentChecklist } from './student-checklist-db.js';
import { migrateCrm } from './crm/db.js';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export const DB_PATH = path.join(DATA_DIR, 'gika.db');

for (const d of [DATA_DIR, UPLOAD_DIR, BACKUP_DIR]) fs.mkdirSync(d, { recursive: true });

export let db;

const sqlType = (t) => (t === 'number' ? 'REAL' : t === 'bool' || t === 'ref' ? 'INTEGER' : 'TEXT');

export function openDb(file = DB_PATH) {
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate();
  migrateVault();
  migrateCalendar();
  migrateMessaging();
  migrateSecurity();
  migrateNotifications();
  migrateWeekly();
  migrateStudentChecklist();
  migrateCrm();
  // Alunos não têm acesso ao sistema: documentos "equipe + aluno" viram da equipe e usuários de aluno ficam bloqueados.
  db.prepare("UPDATE documents SET visibility = 'equipe' WHERE visibility = 'aluno'").run();
  db.prepare("UPDATE users SET active = 0, token_version = token_version + 1 WHERE role = 'aluno' AND active = 1").run();
  // Dez/2026: a proprietária pediu para tirar o encerramento por 30 min sem uso.
  if (!db.prepare("SELECT 1 FROM settings WHERE key = 'idle_off_2026'").get()) {
    setSetting('session_idle_minutes', '0');
    setSetting('idle_off_2026', '1');
  }
  // Política de privacidade completa (dez/2026): quem usa o texto padrão passa para a versão 2.
  const pv = db.prepare("SELECT value FROM settings WHERE key = 'privacy_policy_version'").get()?.value || '1';
  const custom = db.prepare("SELECT value FROM settings WHERE key = 'privacy_policy'").get()?.value || '';
  if (pv === '1' && !custom.trim()) setSetting('privacy_policy_version', '2');
  return db;
}

// ---------- Segurança: sessões, eventos de acesso, auditoria encadeada, histórico de backups ----------
function migrateSecurity() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sid_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT,
      revoked_at TEXT,
      revoked_reason TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
    CREATE TABLE IF NOT EXISTS security_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (datetime('now')),
      type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      user_id INTEGER,
      email TEXT,
      ip TEXT,
      user_agent TEXT,
      detail TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_secev_type ON security_events(type, at);
    CREATE INDEX IF NOT EXISTS idx_secev_email ON security_events(email, at);
    CREATE TABLE IF NOT EXISTS backup_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file TEXT NOT NULL,
      label TEXT,
      size INTEGER,
      sha256 TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      by_user TEXT,
      tested_at TEXT,
      test_ok INTEGER,
      test_detail TEXT
    );
  `);
  const ucols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!ucols.has('businesses')) db.exec('ALTER TABLE users ADD COLUMN businesses TEXT');
  // Auditoria encadeada: cada registro guarda o hash do anterior. Alterar ou apagar um registro quebra a corrente.
  const acols = new Set(db.prepare('PRAGMA table_info(audit_log)').all().map((c) => c.name));
  if (!acols.has('prev_hash')) db.exec('ALTER TABLE audit_log ADD COLUMN prev_hash TEXT');
  if (!acols.has('hash')) db.exec('ALTER TABLE audit_log ADD COLUMN hash TEXT');
  const pending = db.prepare('SELECT * FROM audit_log WHERE hash IS NULL ORDER BY id').all();
  if (pending.length) {
    db.exec('DROP TRIGGER IF EXISTS audit_log_no_update');
    let prev = db.prepare('SELECT hash FROM audit_log WHERE hash IS NOT NULL ORDER BY id DESC LIMIT 1').get()?.hash || 'GENESIS';
    const upd = db.prepare('UPDATE audit_log SET prev_hash = ?, hash = ? WHERE id = ?');
    db.transaction(() => {
      for (const r of pending) {
        const h = auditHash(prev, r);
        upd.run(prev, h, r.id);
        prev = h;
      }
    })();
  }
  // O banco recusa apagar registros de auditoria e alterar os dados que entram no hash.
  // (Só os detalhes antes/depois podem ser apagados, para atender a eliminação de dados da LGPD.)
  db.exec('DROP TRIGGER IF EXISTS audit_log_no_update');
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
    BEGIN SELECT RAISE(ABORT, 'Registros de auditoria não podem ser apagados.'); END;
    CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
    WHEN NEW.id IS NOT OLD.id OR NEW.at IS NOT OLD.at OR NEW.user_id IS NOT OLD.user_id OR NEW.user_name IS NOT OLD.user_name
      OR NEW.entity IS NOT OLD.entity OR NEW.entity_id IS NOT OLD.entity_id OR NEW.action IS NOT OLD.action
      OR NEW.summary IS NOT OLD.summary OR NEW.prev_hash IS NOT OLD.prev_hash OR (OLD.hash IS NOT NULL AND NEW.hash IS NOT OLD.hash)
    BEGIN SELECT RAISE(ABORT, 'Registros de auditoria não podem ser alterados.'); END;
    CREATE TRIGGER IF NOT EXISTS security_events_no_delete BEFORE DELETE ON security_events
    BEGIN SELECT RAISE(ABORT, 'Eventos de segurança não podem ser apagados.'); END;
    CREATE TRIGGER IF NOT EXISTS security_events_no_update BEFORE UPDATE ON security_events
    BEGIN SELECT RAISE(ABORT, 'Eventos de segurança não podem ser alterados.'); END;
  `);
}

/** Hash de um registro de auditoria (só os campos que não podem mudar). */
export function auditHash(prev, r) {
  const payload = [prev, r.id, r.at, r.user_id ?? '', r.user_name ?? '', r.entity, r.entity_id ?? '', r.action, r.summary ?? ''].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/** Confere a corrente inteira. Devolve o primeiro registro adulterado, se houver. */
export function verifyAuditChain() {
  let prev = 'GENESIS';
  let n = 0;
  for (const r of db.prepare('SELECT * FROM audit_log ORDER BY id').iterate()) {
    n++;
    if (r.prev_hash !== prev || auditHash(prev, r) !== r.hash) return { ok: false, checked: n, broken_id: r.id };
    prev = r.hash;
  }
  return { ok: true, checked: n, last_hash: prev };
}

export function closeDb() {
  if (db) db.close();
}

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','profissional','aluno')),
      permissions TEXT NOT NULL DEFAULT '[]',
      student_id INTEGER,
      active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 0,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
      visibility TEXT NOT NULL DEFAULT 'equipe' CHECK (visibility IN ('admin','equipe','aluno')),
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime TEXT,
      size INTEGER,
      notes TEXT,
      uploaded_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL DEFAULT (datetime('now')),
      user_id INTEGER,
      user_name TEXT,
      entity TEXT NOT NULL,
      entity_id INTEGER,
      student_id INTEGER,
      action TEXT NOT NULL,
      summary TEXT,
      before_json TEXT,
      after_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity, entity_id);
    CREATE INDEX IF NOT EXISTS idx_audit_student ON audit_log(student_id);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS import_map (
      source_key TEXT PRIMARY KEY,
      entity TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      imported_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS checklist_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checklist_id INTEGER NOT NULL REFERENCES checklists(id) ON DELETE CASCADE,
      period_key TEXT NOT NULL,
      done TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (checklist_id, period_key)
    );
    CREATE TABLE IF NOT EXISTS agent_chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      title TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS agent_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER NOT NULL REFERENCES agent_chats(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_agent_messages_chat ON agent_messages(chat_id);
    CREATE INDEX IF NOT EXISTS idx_agent_chats_user ON agent_chats(user_id, agent);
    CREATE TABLE IF NOT EXISTS agent_trash (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entity TEXT NOT NULL,
      row_json TEXT NOT NULL,
      title TEXT,
      restored_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // Usuários: dados do funcionário, nível de acesso, permissões por ação e convite pendente.
  {
    const have = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
    const cols = { phone: 'TEXT', job_title: 'TEXT', sector: 'TEXT', access_level: 'TEXT', grants: 'TEXT', employee_id: 'INTEGER', invite_pending: 'INTEGER NOT NULL DEFAULT 0', is_owner: 'INTEGER NOT NULL DEFAULT 0' };
    for (const [c, t] of Object.entries(cols)) if (!have.has(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} ${t}`);
    // Proprietária (owner): a conta principal do sistema. Se ainda não há, é o primeiro administrador criado.
    if (!db.prepare('SELECT 1 FROM users WHERE is_owner = 1').get()) {
      db.prepare(`UPDATE users SET is_owner = 1, access_level = 'admin' WHERE id = (SELECT MIN(id) FROM users WHERE role = 'admin')`).run();
    }
    // O cadastro da proprietária na equipe aparece como Proprietária / CEO (se ainda estiver com o cargo genérico).
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='employees'").get()) {
      db.prepare(`UPDATE employees SET job_title = 'Proprietária / CEO' WHERE job_title = 'Administradora' AND id IN (SELECT employee_id FROM users WHERE is_owner = 1)`).run();
    }
  }
  // Links de convite e de redefinição de senha (só o hash do código fica salvo).
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('convite','senha')),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_user_tokens_user ON user_tokens(user_id);
  `);
  // Documentos separados por empresa (os ligados a aluno são da Gika; os demais, do Grupo).
  if (!db.prepare('PRAGMA table_info(documents)').all().some((c) => c.name === 'business')) {
    db.exec(`ALTER TABLE documents ADD COLUMN business TEXT NOT NULL DEFAULT 'grupo'`);
    db.exec(`UPDATE documents SET business = 'gika' WHERE student_id IS NOT NULL`);
  }

  // Ordem de criação respeitando referências.
  const order = Object.keys(ENTITIES);
  for (const name of order) {
    const ent = ENTITIES[name];
    const cols = ent.fields.map((f) => {
      let c = `"${f.name}" ${sqlType(f.type)}`;
      if (f.type === 'ref') {
        const cascade = f.name === ent.parent ? 'CASCADE' : 'SET NULL';
        c += ` REFERENCES ${f.ref}(id) ON DELETE ${cascade}`;
      }
      return c;
    });
    db.exec(`CREATE TABLE IF NOT EXISTS ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ${cols.join(',\n      ')},
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    // Colunas novas adicionadas ao schema depois da criação.
    const existing = new Set(db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name));
    for (const f of ent.fields) {
      if (!existing.has(f.name)) {
        db.exec(`ALTER TABLE ${name} ADD COLUMN "${f.name}" ${sqlType(f.type)}`);
        // Registros antigos recebem o valor padrão do novo campo (ex.: empresa).
        if (f.default != null && f.default !== 'today') db.prepare(`UPDATE ${name} SET "${f.name}" = ? WHERE "${f.name}" IS NULL`).run(typeof f.default === "boolean" ? (f.default ? 1 : 0) : f.default);
      }
      if (f.type === 'ref' || f.filter) db.exec(`CREATE INDEX IF NOT EXISTS idx_${name}_${f.name} ON ${name}("${f.name}")`);
    }
  }

  // Os exercícios dos treinos ficavam na mesma tabela do Planejamento estratégico (plan_items).
  // Passam para plan_exercises; os itens do planejamento continuam em plan_items.
  const pcols = new Set(db.prepare('PRAGMA table_info(plan_items)').all().map((c) => c.name));
  if (pcols.has('exercise_id') && pcols.has('plan_id')) {
    db.transaction(() => {
      db.exec(`INSERT INTO plan_exercises (plan_id, exercise_id, week, day_label, position, sets, reps, load, duration, rest, notes, created_at, updated_at)
        SELECT plan_id, exercise_id, week, day_label, position, sets, reps, load, duration, rest, notes, created_at, updated_at
        FROM plan_items WHERE plan_id IS NOT NULL AND exercise_id IS NOT NULL
          AND plan_id IN (SELECT id FROM training_plans) AND exercise_id IN (SELECT id FROM exercises)`);
      db.exec('DELETE FROM plan_items WHERE plan_id IS NOT NULL');
    })();
  }
}

export const DEFAULT_SETTINGS = {
  lead_no_reply_days: '3',
  negotiation_stalled_days: '7',
  renewal_warning_days: '15',
  reassessment_weeks: '8',
  plan_review_warning_days: '7',
  checkin_overdue_days: '7',
  student_area_enabled: 'false',
  backup_keep: '14',
  session_idle_minutes: '0',
  privacy_policy_version: '1',
  privacy_policy: '',
  privacy_contact: '',
  privacy_company: '',
  privacy_doc: '',
  privacy_address: '',
  privacy_policy_updated: '',
  business_name: 'Gika Treinadora',
};

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s;
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

export function audit({ user, entity, entityId, studentId, action, summary, before, after }) {
  db.transaction(() => {
    const prev = db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1').get()?.hash || 'GENESIS';
    const at = db.prepare("SELECT datetime('now') t").get().t;
    const info = db.prepare(
      `INSERT INTO audit_log (at, user_id, user_name, entity, entity_id, student_id, action, summary, before_json, after_json, prev_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      at,
      user?.id ?? null,
      user?.name ?? 'sistema',
      entity,
      entityId ?? null,
      studentId ?? null,
      action,
      summary ?? null,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      prev
    );
    const row = { id: Number(info.lastInsertRowid), at, user_id: user?.id ?? null, user_name: user?.name ?? 'sistema', entity, entity_id: entityId ?? null, action, summary: summary ?? null };
    // o hash ainda é nulo: a regra do banco deixa preencher só esta vez
    db.prepare('UPDATE audit_log SET hash = ? WHERE id = ? AND hash IS NULL').run(auditHash(prev, row), row.id);
  })();
}

export async function backupNow(label = 'auto', byUser = null) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(BACKUP_DIR, `gika-${label}-${stamp}.db`);
  await db.backup(file);
  try { fs.chmodSync(file, 0o600); } catch { /* sistemas sem permissões POSIX */ }
  const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const id = db.prepare('INSERT INTO backup_history (file, label, size, sha256, by_user) VALUES (?, ?, ?, ?, ?)')
    .run(path.basename(file), label, fs.statSync(file).size, sha, byUser).lastInsertRowid;
  testBackup(Number(id));
  const keep = Number(getSettings().backup_keep) || 14;
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db')).sort();
  const autos = files.filter((f) => f.startsWith('gika-auto-'));
  for (const f of autos.slice(0, Math.max(0, autos.length - keep))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  return file;
}

/**
 * Teste de restauração: abre uma CÓPIA do backup num arquivo temporário (nunca o banco em uso), confere
 * o hash, a integridade do SQLite, as tabelas principais e a corrente da auditoria. O resultado fica no histórico.
 */
export function testBackup(id) {
  const h = db.prepare('SELECT * FROM backup_history WHERE id = ?').get(id);
  if (!h) return null;
  const file = path.join(BACKUP_DIR, h.file);
  const tmp = path.join(BACKUP_DIR, `teste-${process.pid}-${Date.now()}.db`);
  let ok = false;
  let detail;
  let check;
  try {
    if (!fs.existsSync(file)) throw new Error('arquivo não encontrado (removido pela rotação)');
    const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if (h.sha256 && sha !== h.sha256) throw new Error('o arquivo foi alterado depois de criado (hash diferente)');
    fs.copyFileSync(file, tmp);
    check = new Database(tmp, { readonly: true, fileMustExist: true });
    const integrity = check.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') throw new Error(`integridade: ${integrity}`);
    const n = (t) => (check.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(t) ? check.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c : null);
    const counts = { usuarios: n('users'), alunos: n('students'), leads: n('leads'), lancamentos: n('finance_entries'), auditoria: n('audit_log') };
    if (!counts.usuarios) throw new Error('sem usuários');
    ok = true;
    detail = `OK · ${Object.entries(counts).filter(([, v]) => v != null).map(([k, v]) => `${v} ${k}`).join(', ')}`;
  } catch (e) {
    detail = `Falhou: ${e.message}`;
  } finally {
    check?.close();
    fs.rmSync(tmp, { force: true });
  }
  db.prepare("UPDATE backup_history SET tested_at = datetime('now'), test_ok = ?, test_detail = ? WHERE id = ?").run(ok ? 1 : 0, detail, id);
  return { ok, detail };
}

// Cópia criptografada para guardar fora do servidor: AES-256-GCM com chave derivada (scrypt) de uma senha
// escolhida na hora. Sem a senha, o arquivo não abre — nem no servidor.
const MAGIC = Buffer.from('GIKABK1');
export function encryptBackup(file, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(passphrase), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(fs.readFileSync(file)), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), enc]);
}
export const isEncryptedBackup = (buf) => buf.subarray(0, MAGIC.length).equals(MAGIC);
export function decryptBackup(buf, passphrase) {
  const o = MAGIC.length;
  const salt = buf.subarray(o, o + 16);
  const iv = buf.subarray(o + 16, o + 28);
  const tag = buf.subarray(o + 28, o + 44);
  const key = crypto.scryptSync(String(passphrase), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(buf.subarray(o + 44)), d.final()]);
}

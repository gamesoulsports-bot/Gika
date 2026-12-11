import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { ENTITIES } from '../shared/schema.js';
import { migrateVault } from './vault.js';
import { migrateCalendar } from './calendar.js';
import { migrateMessaging } from './messaging.js';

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
  return db;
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
        if (f.default != null && f.default !== 'today') db.prepare(`UPDATE ${name} SET "${f.name}" = ? WHERE "${f.name}" IS NULL`).run(f.default);
      }
      if (f.type === 'ref' || f.filter) db.exec(`CREATE INDEX IF NOT EXISTS idx_${name}_${f.name} ON ${name}("${f.name}")`);
    }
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
  db.prepare(
    `INSERT INTO audit_log (user_id, user_name, entity, entity_id, student_id, action, summary, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    user?.id ?? null,
    user?.name ?? 'sistema',
    entity,
    entityId ?? null,
    studentId ?? null,
    action,
    summary ?? null,
    before ? JSON.stringify(before) : null,
    after ? JSON.stringify(after) : null
  );
}

export async function backupNow(label = 'auto') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(BACKUP_DIR, `gika-${label}-${stamp}.db`);
  await db.backup(file);
  const keep = Number(getSettings().backup_keep) || 14;
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db')).sort();
  const autos = files.filter((f) => f.startsWith('gika-auto-'));
  for (const f of autos.slice(0, Math.max(0, autos.length - keep))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  return file;
}

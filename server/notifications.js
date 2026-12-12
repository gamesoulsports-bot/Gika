// Avisos dentro do sistema (o sino 🔔 do topo): lembretes, respostas de alunos e resultados das automações.
import { db } from './db.js';

export function migrateNotifications() {
  // Memória da Secretária: o que ela aprendeu sobre cada pessoa (preferências, rotina, contatos).
  db.exec(`CREATE TABLE IF NOT EXISTS agent_memory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_agent_memory_user ON agent_memory(user_id)');
  // E-mails do onboarding da GFIT já enviados para cada assinante (um por passo).
  db.exec(`CREATE TABLE IF NOT EXISTS gfit_onboarding_sent (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES gfit_customers(id) ON DELETE CASCADE,
    email_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    sent_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (customer_id, email_id)
  )`);
  db.exec(`
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'aviso',
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    dedupe_key TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
  -- Automações (configuração, histórico de execuções e itens enviados aos alunos)
  CREATE TABLE IF NOT EXISTS automations (
    key TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    time TEXT,
    options TEXT,
    last_period TEXT,
    last_run_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS automation_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    automation TEXT NOT NULL,
    trigger TEXT NOT NULL DEFAULT 'agenda',
    status TEXT NOT NULL,
    summary TEXT,
    detail TEXT,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_automation_runs ON automation_runs(automation, id);
  CREATE TABLE IF NOT EXISTS automation_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    automation TEXT NOT NULL,
    period TEXT NOT NULL,
    student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
    channel TEXT,
    status TEXT NOT NULL,
    text TEXT,
    error TEXT,
    sent_at TEXT,
    answered_at TEXT,
    reminded_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (automation, period, student_id)
  );
`);
}

/** Quem recebe os avisos da gestão: administradores ativos (a proprietária primeiro). */
export function adminIds() {
  return db.prepare(`SELECT id FROM users WHERE role = 'admin' AND active = 1 ORDER BY is_owner DESC, id`).all().map((u) => u.id);
}

/**
 * Cria um aviso para cada usuário. Com dedupe, o mesmo aviso não se repete para a mesma pessoa.
 * Devolve quantos avisos novos foram criados.
 */
export function notify({ userIds = adminIds(), kind = 'aviso', title, body = null, link = null, dedupe = null }) {
  const ins = db.prepare('INSERT OR IGNORE INTO notifications (user_id, kind, title, body, link, dedupe_key) VALUES (?, ?, ?, ?, ?, ?)');
  let n = 0;
  for (const uid of userIds) n += ins.run(uid, kind, String(title).slice(0, 200), body ? String(body).slice(0, 4000) : null, link, dedupe).changes;
  return n;
}

export function listFor(userId, limit = 50) {
  const items = db.prepare('SELECT id, kind, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, limit);
  const unread = db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND read_at IS NULL').get(userId).c;
  return { items, unread };
}

export function markRead(userId, id = null) {
  if (id) return db.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND id = ? AND read_at IS NULL`).run(userId, id).changes;
  return db.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL`).run(userId).changes;
}

// Avisos lidos com mais de 90 dias saem da lista.
export function pruneNotifications() {
  db.prepare(`DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at < datetime('now', '-90 days')`).run();
}

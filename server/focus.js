// Foco do dia: até 3 prioridades por pessoa e por dia (CEO 360 → Meu dia, e a Sol).
import { db } from './db.js';
import { HttpError, today } from './crud.js';

export function migrateFocus() {
  db.exec(`CREATE TABLE IF NOT EXISTS daily_focus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    text TEXT NOT NULL,
    business TEXT,
    link TEXT,
    source TEXT,
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_focus_user ON daily_focus(user_id, date)');
  db.exec(`CREATE TABLE IF NOT EXISTS hidden_pending (user_id INTEGER NOT NULL, key TEXT NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, key))`);
}

export function focusOf(userId, date = today()) {
  migrateFocus();
  return db.prepare('SELECT id, text, business, link, source, done FROM daily_focus WHERE user_id = ? AND date = ? ORDER BY id').all(userId, date).map((f) => ({ ...f, done: !!f.done }));
}

export function addFocus(userId, { text, business, link, source }) {
  migrateFocus();
  const t = today();
  const clean = String(text || '').trim().slice(0, 200);
  if (!clean) throw new HttpError(400, 'Escreva a prioridade.');
  const cur = focusOf(userId, t);
  if (cur.length >= 3) throw new HttpError(400, 'O foco do dia já tem 3 prioridades. Conclua ou tire uma antes.');
  if (source && cur.some((f) => f.source === source)) throw new HttpError(400, 'Esse item já está no foco do dia.');
  db.prepare('INSERT INTO daily_focus (user_id, date, text, business, link, source) VALUES (?,?,?,?,?,?)').run(userId, t, clean, business || null, link || null, source || null);
  return focusOf(userId, t);
}

/** Marca/desmarca; se a prioridade veio da lista da semana, marca lá também. */
export function setFocusDone(userId, id, done) {
  migrateFocus();
  const row = db.prepare('SELECT * FROM daily_focus WHERE id = ? AND user_id = ?').get(Number(id), userId);
  if (!row) throw new HttpError(404, 'Prioridade não encontrada.');
  db.prepare('UPDATE daily_focus SET done = ? WHERE id = ?').run(done ? 1 : 0, row.id);
  const m = /^todo:(\d+)$/.exec(row.source || '');
  if (m) db.prepare('UPDATE weekly_todos SET done = ?, done_at = ? WHERE id = ? AND user_id = ?').run(done ? 1 : 0, done ? new Date().toISOString() : null, Number(m[1]), userId);
  return row;
}

export function removeFocus(userId, id) {
  migrateFocus();
  db.prepare('DELETE FROM daily_focus WHERE id = ? AND user_id = ?').run(Number(id), userId);
}

// Notas pessoais (informações soltas: telefones, combinados, ideias) — CEO 360 → Meu dia → Notas, e a Sol.
export function migrateNotes() {
  db.exec(`CREATE TABLE IF NOT EXISTS personal_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_pnotes_user ON personal_notes(user_id)');
}
export function notesOf(userId) {
  migrateNotes();
  return db.prepare('SELECT id, text, pinned, created_at, updated_at FROM personal_notes WHERE user_id = ? ORDER BY pinned DESC, updated_at DESC, id DESC').all(userId).map((n) => ({ ...n, pinned: !!n.pinned }));
}
const cleanNote = (t) => {
  const s = String(t || '').trim().slice(0, 4000);
  if (!s) throw new HttpError(400, 'Escreva a nota.');
  return s;
};
export function addNote(userId, text) {
  migrateNotes();
  const r = db.prepare('INSERT INTO personal_notes (user_id, text) VALUES (?, ?)').run(userId, cleanNote(text));
  return Number(r.lastInsertRowid);
}
export function editNote(userId, id, { text, pinned }) {
  migrateNotes();
  const row = db.prepare('SELECT id FROM personal_notes WHERE id = ? AND user_id = ?').get(Number(id), userId);
  if (!row) throw new HttpError(404, 'Nota não encontrada.');
  if (text !== undefined) db.prepare("UPDATE personal_notes SET text = ?, updated_at = datetime('now') WHERE id = ?").run(cleanNote(text), row.id);
  if (pinned !== undefined) db.prepare('UPDATE personal_notes SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, row.id);
}
export function removeNote(userId, id) {
  migrateNotes();
  db.prepare('DELETE FROM personal_notes WHERE id = ? AND user_id = ?').run(Number(id), userId);
}

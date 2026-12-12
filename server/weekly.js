// Afazeres da semana: lista pessoal que a Sol guarda quando a pessoa pede ("guarda pra mim…").
// Cada pessoa vê só a sua. O que não foi feito continua aparecendo nas semanas seguintes.
import { db } from './db.js';
import { HttpError } from './errors.js';

export const DAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
export const DAY_LABEL = { seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta', sex: 'Sexta', sab: 'Sábado', dom: 'Domingo' };

export function migrateWeekly() {
  db.exec(`CREATE TABLE IF NOT EXISTS weekly_todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    week TEXT NOT NULL,
    day TEXT,
    text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    done_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_weekly_user ON weekly_todos(user_id, week)');
}

/** Segunda-feira da semana atual (horário de Brasília), AAAA-MM-DD. */
export function weekStart(date = new Date(Date.now() - 3 * 3600 * 1000)) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

const cleanDay = (v) => (DAYS.includes(String(v || '').toLowerCase().slice(0, 3)) ? String(v).toLowerCase().slice(0, 3) : null);

/** Afazeres da semana atual + os pendentes de semanas anteriores (marcados como "ficou da semana passada"). */
export function listWeekly(userId) {
  const wk = weekStart();
  const rows = db.prepare(`SELECT id, week, day, text, done, done_at, created_at FROM weekly_todos
    WHERE user_id = ? AND (week = ? OR (week < ? AND done = 0)) ORDER BY done, CASE WHEN day IS NULL THEN 9 ELSE 0 END, id`).all(userId, wk, wk);
  const order = (r) => (r.day ? DAYS.indexOf(r.day) : 9);
  rows.sort((a, b) => a.done - b.done || order(a) - order(b) || a.id - b.id);
  return { week: wk, items: rows.map((r) => ({ ...r, done: !!r.done, carried: r.week < wk })) };
}

export function addWeekly(userId, items, day) {
  const list = (Array.isArray(items) ? items : [items]).map((t) => String(t || '').trim().slice(0, 200)).filter(Boolean);
  if (!list.length) throw new HttpError(400, 'Escreva o afazer.');
  const open = db.prepare('SELECT COUNT(*) n FROM weekly_todos WHERE user_id = ? AND done = 0').get(userId).n;
  if (open + list.length > 150) throw new HttpError(400, 'A lista da semana está cheia (150 itens em aberto). Conclua ou apague alguns.');
  const wk = weekStart();
  const ins = db.prepare('INSERT INTO weekly_todos (user_id, week, day, text) VALUES (?, ?, ?, ?)');
  return db.transaction(() => list.map((t) => ({ id: ins.run(userId, wk, cleanDay(day), t).lastInsertRowid, text: t })))();
}

export function setWeeklyDone(userId, id, done) {
  const r = db.prepare(`UPDATE weekly_todos SET done = ?, done_at = CASE WHEN ? THEN datetime('now') ELSE NULL END,
    week = CASE WHEN ? AND week < ? THEN ? ELSE week END WHERE id = ? AND user_id = ?`)
    .run(done ? 1 : 0, done ? 1 : 0, done ? 1 : 0, weekStart(), weekStart(), Number(id), userId);
  if (!r.changes) throw new HttpError(404, 'Afazer não encontrado.');
}

export function editWeekly(userId, id, { text, day }) {
  const row = db.prepare('SELECT * FROM weekly_todos WHERE id = ? AND user_id = ?').get(Number(id), userId);
  if (!row) throw new HttpError(404, 'Afazer não encontrado.');
  const t = text === undefined ? row.text : String(text).trim().slice(0, 200);
  if (!t) throw new HttpError(400, 'Escreva o afazer.');
  db.prepare('UPDATE weekly_todos SET text = ?, day = ? WHERE id = ?').run(t, day === undefined ? row.day : cleanDay(day), row.id);
}

export function removeWeekly(userId, id) {
  const r = db.prepare('DELETE FROM weekly_todos WHERE id = ? AND user_id = ?').run(Number(id), userId);
  if (!r.changes) throw new HttpError(404, 'Afazer não encontrado.');
}

// Limpeza: afazeres concluídos há mais de 8 semanas.
export function pruneWeekly() {
  db.prepare("DELETE FROM weekly_todos WHERE done = 1 AND week < date('now','-56 days')").run();
}

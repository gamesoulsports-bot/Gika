// Afazeres da semana: lista pessoal que a Sol guarda quando a pessoa pede ("guarda pra mim…").
// Cada pessoa vê só a sua. O que não foi feito continua aparecendo nas semanas seguintes.
import { db, getSettings, setSetting } from './db.js';
import { HttpError } from './errors.js';

export const DAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
export const DAY_LABEL = { seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta', sex: 'Sexta', sab: 'Sábado', dom: 'Domingo' };
// Grupos da lista: urgente / hoje, esta semana, sem prazo e contas (com valor e situação).
export const PRIORITIES = ['urgente', 'semana', 'sem_prazo', 'contas'];
export const PRIORITY_LABEL = { urgente: 'Urgente / hoje', semana: 'Esta semana', sem_prazo: 'Sem prazo definido', contas: 'Contas' };
const cleanPriority = (v) => (PRIORITIES.includes(v) ? v : 'semana');
const cleanAmount = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null;
};
const cleanNote = (v) => (v === undefined || v === null ? null : String(v).trim().slice(0, 2000) || null);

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
  const cols = db.prepare('PRAGMA table_info(weekly_todos)').all().map((c) => c.name);
  if (!cols.includes('priority')) db.exec("ALTER TABLE weekly_todos ADD COLUMN priority TEXT NOT NULL DEFAULT 'semana'");
  if (!cols.includes('amount')) db.exec('ALTER TABLE weekly_todos ADD COLUMN amount REAL');
  if (!cols.includes('note')) db.exec('ALTER TABLE weekly_todos ADD COLUMN note TEXT');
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
  const rows = db.prepare(`SELECT id, week, day, text, done, done_at, created_at, priority, amount, note FROM weekly_todos
    WHERE user_id = ? AND (week = ? OR (week < ? AND done = 0)) ORDER BY done, CASE WHEN day IS NULL THEN 9 ELSE 0 END, id`).all(userId, wk, wk);
  const order = (r) => (r.day ? DAYS.indexOf(r.day) : 9);
  rows.sort((a, b) => a.done - b.done || order(a) - order(b) || a.id - b.id);
  return { week: wk, items: rows.map((r) => ({ ...r, done: !!r.done, carried: r.week < wk })) };
}

export function addWeekly(userId, items, day, extra = {}) {
  const list = (Array.isArray(items) ? items : [items]).map((t) => String(t || '').trim().slice(0, 200)).filter(Boolean);
  if (!list.length) throw new HttpError(400, 'Escreva o afazer.');
  const open = db.prepare('SELECT COUNT(*) n FROM weekly_todos WHERE user_id = ? AND done = 0').get(userId).n;
  if (open + list.length > 150) throw new HttpError(400, 'A lista da semana está cheia (150 itens em aberto). Conclua ou apague alguns.');
  const wk = weekStart();
  const ins = db.prepare('INSERT INTO weekly_todos (user_id, week, day, text, priority, amount, note) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const pr = cleanPriority(extra.priority);
  const amount = cleanAmount(extra.amount);
  const note = cleanNote(extra.note);
  return db.transaction(() => list.map((t) => ({ id: ins.run(userId, wk, cleanDay(day), t, pr, amount, note).lastInsertRowid, text: t })))();
}

export function setWeeklyDone(userId, id, done) {
  const r = db.prepare(`UPDATE weekly_todos SET done = ?, done_at = CASE WHEN ? THEN datetime('now') ELSE NULL END,
    week = CASE WHEN ? AND week < ? THEN ? ELSE week END WHERE id = ? AND user_id = ?`)
    .run(done ? 1 : 0, done ? 1 : 0, done ? 1 : 0, weekStart(), weekStart(), Number(id), userId);
  if (!r.changes) throw new HttpError(404, 'Afazer não encontrado.');
}

export function editWeekly(userId, id, { text, day, priority, amount, note }) {
  const row = db.prepare('SELECT * FROM weekly_todos WHERE id = ? AND user_id = ?').get(Number(id), userId);
  if (!row) throw new HttpError(404, 'Afazer não encontrado.');
  const t = text === undefined ? row.text : String(text).trim().slice(0, 200);
  if (!t) throw new HttpError(400, 'Escreva o afazer.');
  db.prepare('UPDATE weekly_todos SET text = ?, day = ?, priority = ?, amount = ?, note = ? WHERE id = ?').run(
    t,
    day === undefined ? row.day : cleanDay(day),
    priority === undefined ? row.priority : cleanPriority(priority),
    amount === undefined ? row.amount : cleanAmount(amount),
    note === undefined ? row.note : cleanNote(note),
    row.id,
  );
}

export function removeWeekly(userId, id) {
  const r = db.prepare('DELETE FROM weekly_todos WHERE id = ? AND user_id = ?').run(Number(id), userId);
  if (!r.changes) throw new HttpError(404, 'Afazer não encontrado.');
}

// Limpeza: afazeres concluídos há mais de 8 semanas.
export function pruneWeekly() {
  db.prepare("DELETE FROM weekly_todos WHERE done = 1 AND week < date('now','-56 days')").run();
}

// Lista que a proprietária já tinha passado (12/12/2026), colocada uma única vez na conta dela.
// Só roda quando a conta da proprietária existe; num banco novo (sem ninguém) espera a próxima inicialização.
const OWNER_LIST = [
  ['urgente', 'Conta desenvolvedor Apple — Sicredi?'],
  ['urgente', 'Passar do Google pra nós na conta desenvolvedor'],
  ['urgente', 'Proposta do Cristitofer'],
  ['urgente', 'GRID: boleto R$ 259 vencido 10/12 — pagar ou mandar comprovante'],
  ['urgente', 'Hostinger: 80 vulnerabilidades no site.gfitrainer.com.br'],
  ['urgente', 'Responder WhatsApp dos alunos', { done: true }],
  ['semana', 'Ligar pra Vivo — portabilidade Unifique (era 10/12)'],
  ['semana', 'Marcar exame de sangue em outro horário'],
  ['semana', 'Fechamento financeiro da semana'],
  ['semana', 'Confirmar Mobius/Google?', { done: true }],
  ['sem_prazo', 'Ver um investimento com o Leandro'],
  ['sem_prazo', 'Contador: CNAEs, personal e novo CNPJ'],
  ['sem_prazo', 'Enviar extrato Sicredi de novembro p/ resumo'],
  ['sem_prazo', 'Identificar pagamentos Francine e Marketplace/Mercado Pago'],
  ['sem_prazo', 'Google Merchant: exibir política de devolução'],
  ['sem_prazo', '3 vídeos e 3 posts Gika', { done: true }],
  ['sem_prazo', '2 vídeos e 2 posts GFIT', { done: true }],
  ['sem_prazo', 'Cloud Game Soul', { done: true }],
  ['sem_prazo', 'Colocar no Claude o MFIT pra ele achar vários', { done: true }],
  ['sem_prazo', 'Reunião com o Leandro', { done: true }],
  ['contas', 'Carro — parcela', { amount: 1290, note: 'Vencida 07/12' }],
  ['contas', 'Fies', { amount: 400, note: 'Vencida 10/12' }],
  ['contas', 'Sicredi', { amount: 172, note: 'Vencida 10/12' }],
  ['contas', 'Internet Claro', { amount: 30, note: 'Vencida 07/12' }],
  ['contas', 'GRID Coworking', { amount: 259, note: 'Vencida 10/12 — pagar ou mandar comprovante' }],
  ['contas', 'Mercado Pago', { note: 'Conferir no app — novo aviso 11/12' }],
  ['contas', 'Snabber', { note: 'Teste termina ~hoje: conferir cobrança' }],
  ['contas', 'Douglas/Jaque (a receber)', { amount: 300, note: 'A receber — vencida desde 10/12' }],
];

export function seedOwnerWeekly() {
  if (getSettings().weekly_owner_list_v1) return;
  const owner = db.prepare("SELECT id FROM users WHERE is_owner = 1 AND active = 1 ORDER BY id LIMIT 1").get()
    || db.prepare("SELECT id FROM users WHERE role = 'admin' AND active = 1 ORDER BY id LIMIT 1").get();
  if (!owner) return;
  const wk = weekStart();
  const ins = db.prepare(`INSERT INTO weekly_todos (user_id, week, day, text, priority, amount, note, done, done_at)
    VALUES (?, ?, NULL, ?, ?, ?, ?, ?, CASE WHEN ? THEN datetime('now') ELSE NULL END)`);
  db.transaction(() => {
    for (const [pr, text, o = {}] of OWNER_LIST) ins.run(owner.id, wk, text, pr, o.amount ?? null, o.note ?? null, o.done ? 1 : 0, o.done ? 1 : 0);
    setSetting('weekly_owner_list_v1', '1');
  })();
}

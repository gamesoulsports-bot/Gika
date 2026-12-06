// Integração Alunos ↔ Financeiro da Gika.
// Cada aluno ativo com valor e vencimento tem UMA cobrança em aberto (a receber) no Financeiro da Gika.
// Semântica (igual ao sistema antigo): "Vencimento" é a data da cobrança atual e "Pagamento: Pago" diz que ela foi paga.
// Aluno pago → a próxima cobrança fica em aberto no vencimento + período do plano (mensal, trimestral...).
import { db, audit } from './db.js';

export const PERIOD_MONTHS = { mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12, avulso: 0 };
const PERIOD_LABEL = { mensal: 'Mensal', bimestral: 'Bimestral', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual', avulso: 'Avulso' };
const SYS = { id: null, name: 'Sistema (integração financeiro)' };

export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
const months = (st) => PERIOD_MONTHS[st.billing_period] ?? 1;
export const chargeDescription = (st) => `Mensalidade ${PERIOD_LABEL[st.billing_period] || ''} — ${st.full_name}`.replace('  ', ' ');

/** Data da cobrança em aberto do aluno (ou null se não há o que cobrar). */
export function openDueDate(st) {
  if (!st || st.status !== 'ativo' || !(Number(st.monthly_fee) > 0) || !st.payment_due_date) return null;
  if (st.payment_status !== 'pago') return st.payment_due_date;
  const n = months(st);
  return n ? addMonths(st.payment_due_date, n) : null;
}

/** Garante que o Financeiro reflita o cadastro: uma cobrança em aberto na data certa, com o valor atual. */
export function ensureCharges(st) {
  if (!st) return;
  const open = db.prepare(`SELECT * FROM finance_entries WHERE student_id = ? AND paid = 0 ORDER BY due_date`).all(st.id);
  const due = openDueDate(st);
  if (!due) {
    for (const e of open) db.prepare(`DELETE FROM finance_entries WHERE id = ?`).run(e.id);
    return;
  }
  const [keep, ...extra] = open;
  for (const e of extra) db.prepare(`DELETE FROM finance_entries WHERE id = ?`).run(e.id);
  // Já recebida nessa data (ex.: baixa feita no Financeiro)? Não cria de novo.
  if (!keep && db.prepare(`SELECT 1 FROM finance_entries WHERE student_id = ? AND paid = 1 AND due_date = ?`).get(st.id, due)) return;
  const desc = chargeDescription(st);
  if (keep) {
    db.prepare(`UPDATE finance_entries SET due_date = ?, amount = ?, description = ?, business = 'gika', kind = 'receita', recurring = 0, updated_at = datetime('now') WHERE id = ?`).run(due, Number(st.monthly_fee), desc, keep.id);
  } else {
    db.prepare(
      `INSERT INTO finance_entries (business, kind, description, category, amount, due_date, paid, recurring, notes, student_id) VALUES ('gika', 'receita', ?, 'servicos', ?, ?, 0, 0, ?, ?)`
    ).run(desc, Number(st.monthly_fee), due, 'Gerado automaticamente pelo cadastro do aluno.', st.id);
  }
}

/** Marca como recebida a cobrança do aluno na data `due` (cria o lançamento se não existir). */
export function markChargePaid(st, due, paidDate) {
  const done = db.prepare(`SELECT id FROM finance_entries WHERE student_id = ? AND paid = 1 AND due_date = ?`).get(st.id, due);
  if (done) return done.id;
  const e = db.prepare(`SELECT * FROM finance_entries WHERE student_id = ? AND paid = 0 AND due_date = ?`).get(st.id, due)
    || db.prepare(`SELECT * FROM finance_entries WHERE student_id = ? AND paid = 0 ORDER BY due_date`).get(st.id);
  if (e) {
    db.prepare(`UPDATE finance_entries SET paid = 1, paid_date = ?, due_date = ?, updated_at = datetime('now') WHERE id = ?`).run(paidDate, due, e.id);
    return e.id;
  }
  if (!(Number(st.monthly_fee) > 0)) return null;
  return db.prepare(
    `INSERT INTO finance_entries (business, kind, description, category, amount, due_date, paid, paid_date, recurring, notes, student_id) VALUES ('gika', 'receita', ?, 'servicos', ?, ?, 1, ?, 0, ?, ?)`
  ).run(chargeDescription(st), Number(st.monthly_fee), due, paidDate, 'Gerado automaticamente pelo cadastro do aluno.', st.id).lastInsertRowid;
}

export function syncAllCharges() {
  db.transaction(() => {
    for (const st of db.prepare(`SELECT * FROM students`).all()) ensureCharges(st);
  })();
  audit({ user: SYS, entity: 'finance_entries', action: 'create', summary: 'Mensalidades dos alunos integradas ao Financeiro da Gika' });
}

/** Painel da Gika: planos/mensalidades do mês (pagos e em aberto), os atrasados e os que vencem em breve. */
export function billingBoard(today, warnDays = 7) {
  const month = today.slice(0, 7);
  const limit = new Date(Date.parse(today) + warnDays * 86400000).toISOString().slice(0, 10);
  const rows = db
    .prepare(
      `SELECT f.id entry_id, f.due_date, f.amount, f.paid, f.paid_date, s.id student_id, s.full_name, s.billing_period, s.category, s.status, s.phone, s.recurring_billing
       FROM finance_entries f JOIN students s ON s.id = f.student_id
       WHERE (substr(f.due_date,1,7) = ? OR (f.paid = 0 AND f.due_date <= ?))
       ORDER BY f.paid, f.due_date, s.full_name`
    )
    .all(month, limit);
  return rows.map((r) => {
    const days = Math.round((Date.parse(r.due_date) - Date.parse(today)) / 86400000);
    let situation = 'pago';
    if (!r.paid) situation = days < 0 ? 'vencido' : days <= warnDays ? 'vencendo' : 'aberto';
    return { ...r, days, situation };
  });
}

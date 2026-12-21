// Assinaturas pagas ligadas às despesas "Ferramentas / assinaturas" de cada empresa.
// A ligação é pelo nome (sem acentos, espaços e símbolos; "Assinatura: X" = "X"), porque a virada do mês copia as despesas recorrentes.
import { db, audit } from './db.js';
import { create, update, HttpError, today } from './crud.js';

export const normSub = (t) => String(t || '').replace(/^\s*assinatura\s*:\s*/i, '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

export function addMonths(d, n) {
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString().slice(0, 10);
}
const CYCLE = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };

/** Despesas (de qualquer mês) que são desta assinatura. */
export function entriesOf(sub) {
  const key = normSub(sub.name);
  return db.prepare(`SELECT * FROM finance_entries WHERE kind = 'despesa' AND business IS ? ORDER BY due_date DESC, id DESC`).all(sub.business)
    .filter((e) => normSub(e.description) === key);
}

/** Cria uma assinatura para cada despesa "Ferramentas / assinaturas" que ainda não tem. Retorna quantas criou. */
export function syncSubscriptions(business = null, user0 = null) {
  const user = user0 || { id: null, name: 'sistema' };
  const rows = db.prepare(`SELECT * FROM finance_entries WHERE kind = 'despesa' AND category = 'ferramentas' ${business ? 'AND business = ?' : ''} ORDER BY due_date DESC, id DESC`).all(...(business ? [business] : []));
  const have = new Set(db.prepare(`SELECT business, name FROM subscriptions`).all().map((s) => `${s.business}|${normSub(s.name)}`));
  let created = 0;
  for (const e of rows) {
    const key = `${e.business}|${normSub(e.description)}`;
    if (!normSub(e.description) || have.has(key)) continue;
    have.add(key);
    const amount = rows.find((x) => `${x.business}|${normSub(x.description)}` === key && x.amount > 0)?.amount ?? e.amount ?? 0;
    let next = e.paid ? addMonths(e.due_date, 1) : e.due_date;
    if (e.paid) while (next.slice(0, 7) < today().slice(0, 7)) next = addMonths(next, 1); // já pago: a próxima é deste mês em diante
    create('subscriptions', {
      business: e.business, name: String(e.description).replace(/^\s*assinatura\s*:\s*/i, '').trim(), category: 'sistemas', amount, cycle: 'mensal',
      next_charge: next, status: 'ativa', payment_method: 'cartao',
      notes: amount ? null : 'Valor ainda não informado.',
    }, user);
    created++;
  }
  if (created && user0) audit({ user, entity: 'subscriptions', action: 'create', summary: `${created} assinatura(s) trazida(s) das despesas` });
  return created;
}

/** Situação de cada assinatura: último pagamento e se a cobrança do mês já está lançada/paga. */
export function subscriptionStatus(subs) {
  const month = today().slice(0, 7);
  const out = {};
  for (const s of subs) {
    const list = entriesOf(s);
    const paid = list.filter((e) => e.paid);
    const thisMonth = list.filter((e) => String(e.due_date).slice(0, 7) === month);
    out[s.id] = {
      last_paid: paid[0] ? (paid[0].paid_date || paid[0].due_date) : null,
      last_amount: paid[0]?.amount ?? null,
      month_state: !thisMonth.length ? 'sem_lancamento' : thisMonth.every((e) => e.paid) ? 'pago' : 'em_aberto',
      paid_total: Math.round(paid.reduce((a, e) => a + (e.amount || 0), 0) * 100) / 100,
      entries: list.length,
    };
  }
  return out;
}

/** Paguei: dá baixa na despesa do mês da cobrança (se já existir) ou cria uma, e avança a próxima cobrança. */
export function paySubscription(id, user) {
  const s = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
  if (!s) throw new HttpError(404, 'Assinatura não encontrada.');
  const due = s.next_charge || today();
  const month = due.slice(0, 7);
  const open = entriesOf(s).find((e) => !e.paid && String(e.due_date).slice(0, 7) === month);
  let entry;
  if (open) entry = update('finance_entries', open.id, { paid: 1, paid_date: today(), amount: open.amount || s.amount }, user);
  else entry = create('finance_entries', { business: s.business, kind: 'despesa', description: s.name, category: 'ferramentas', amount: s.amount, due_date: due, paid: 1, paid_date: today(), notes: s.card ? `Pago com: ${s.card}` : null }, user);
  update('subscriptions', s.id, { next_charge: addMonths(due, CYCLE[s.cycle] || 1) }, user);
  return { entry, used_existing: !!open };
}

// Virada automática do mês no Financeiro: os lançamentos marcados como recorrentes
// (despesas, custos e receitas fixas) passam sozinhos para o mês que entra.
// Cada mês é virado uma única vez: se um lançamento gerado for apagado, ele não volta.
import { db, audit, getSettings, setSetting } from './db.js';

export const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
};
const lastDayOf = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};
/** Mês atual no horário de Brasília (AAAA-MM). */
export const currentMonthBr = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(now).slice(0, 7);

/** Copia para `month` os recorrentes do mês anterior (sem duplicar). Retorna quantos criou. */
export function copyRecurring(month, user = null) {
  const prev = shiftMonth(month, -1);
  const rows = db.prepare(`SELECT * FROM finance_entries WHERE recurring = 1 AND substr(due_date,1,7) = ? ORDER BY id`).all(prev);
  const exists = db.prepare(`SELECT 1 FROM finance_entries WHERE business IS ? AND kind = ? AND lower(trim(description)) = lower(trim(?)) AND substr(due_date,1,7) = ?`);
  const ins = db.prepare(
    `INSERT INTO finance_entries (business, kind, description, category, amount, due_date, paid, recurring, notes) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)`
  );
  let created = 0;
  db.transaction(() => {
    for (const x of rows) {
      if (exists.get(x.business, x.kind, x.description, month)) continue;
      const day = Math.min(Number(String(x.due_date).slice(8, 10)) || 1, lastDayOf(month));
      ins.run(x.business, x.kind, x.description, x.category, x.amount, `${month}-${String(day).padStart(2, '0')}`, x.notes);
      created++;
    }
    setSetting(`fin_roll_${month}`, 1);
  })();
  if (created) audit({ user, entity: 'finance_entries', action: 'create', summary: `${created} lançamento(s) recorrente(s) levado(s) para ${month}${user ? '' : ' (virada automática do mês)'}` });
  return created;
}

/** Vira automaticamente os meses que ainda não foram virados, até o mês atual. */
export function autoRollFinance(now = new Date()) {
  const cur = currentMonthBr(now);
  const s = getSettings();
  if (!s.fin_roll_baseline) {
    // Primeira execução: o mês atual já está montado; a virada automática começa no próximo.
    setSetting('fin_roll_baseline', cur);
    setSetting(`fin_roll_${cur}`, 1);
    return 0;
  }
  let total = 0;
  // Recupera meses perdidos (servidor parado na virada), no máximo 12.
  for (let i = 11; i >= 0; i--) {
    const m = shiftMonth(cur, -i);
    if (m <= s.fin_roll_baseline || getSettings()[`fin_roll_${m}`]) continue;
    total += copyRecurring(m);
  }
  return total;
}

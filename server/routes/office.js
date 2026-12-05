import express from 'express';
import { db, audit } from '../db.js';
import { HttpError, today } from '../crud.js';
import { requireModule, canAccess } from '../auth.js';
import { BUSINESSES } from '../../shared/schema.js';

const r = express.Router();
const monthOf = (s) => String(s || today()).slice(0, 7);
const validMonth = (m) => {
  if (!/^\d{4}-\d{2}$/.test(m)) throw new HttpError(400, 'Mês inválido (use AAAA-MM).');
  return m;
};
const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
const round = (v) => Math.round((v || 0) * 100) / 100;

function financeSummary(month, business) {
  const bw = business ? 'AND business = ?' : '';
  const bp = business ? [business] : [];
  const totals = db
    .prepare(
      `SELECT business,
        SUM(CASE WHEN kind='receita' THEN amount ELSE 0 END) receitas,
        SUM(CASE WHEN kind='despesa' THEN amount ELSE 0 END) despesas,
        SUM(CASE WHEN kind='receita' AND paid=1 THEN amount ELSE 0 END) recebido,
        SUM(CASE WHEN kind='despesa' AND paid=1 THEN amount ELSE 0 END) pago
       FROM finance_entries WHERE substr(due_date,1,7) = ? ${bw} GROUP BY business`
    )
    .all(month, ...bp);
  const byBusiness = BUSINESSES.map(([k, label]) => {
    const t = totals.find((x) => x.business === k) || {};
    return { business: k, label, receitas: round(t.receitas), despesas: round(t.despesas), recebido: round(t.recebido), pago: round(t.pago), resultado: round((t.receitas || 0) - (t.despesas || 0)) };
  }).filter((b) => !business || b.business === business);
  const sum = (k) => round(byBusiness.reduce((a, b) => a + b[k], 0));
  const byCategory = db
    .prepare(`SELECT category, SUM(amount) total FROM finance_entries WHERE kind='despesa' AND substr(due_date,1,7) = ? ${bw} GROUP BY category ORDER BY total DESC`)
    .all(month, ...bp)
    .map((x) => ({ ...x, total: round(x.total) }));
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(month, i - 11));
  const seriesRows = db
    .prepare(
      `SELECT substr(due_date,1,7) m, SUM(CASE WHEN kind='receita' THEN amount ELSE 0 END) r, SUM(CASE WHEN kind='despesa' THEN amount ELSE 0 END) d
       FROM finance_entries WHERE substr(due_date,1,7) BETWEEN ? AND ? ${bw} GROUP BY m`
    )
    .all(months[0], months[11], ...bp);
  const series = months.map((m) => {
    const x = seriesRows.find((s) => s.m === m) || {};
    return { month: m, receitas: round(x.r), despesas: round(x.d) };
  });
  const t = today();
  const openRows = db
    .prepare(`SELECT id, business, kind, description, amount, due_date FROM finance_entries WHERE (paid = 0 OR paid IS NULL) AND amount > 0 ${bw} ORDER BY due_date`)
    .all(...bp);
  return {
    month,
    totals: { receitas: sum('receitas'), despesas: sum('despesas'), recebido: sum('recebido'), pago: sum('pago'), resultado: sum('resultado') },
    byBusiness,
    byCategory,
    series,
    overdue: openRows.filter((x) => x.due_date < t),
    upcoming: openRows.filter((x) => x.due_date >= t && x.due_date <= shiftDays(t, 15)),
  };
}
function shiftDays(d, n) {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

r.get('/finance', requireModule('financeiro'), (req, res) => {
  res.json(financeSummary(validMonth(monthOf(req.query.month)), req.query.business || null));
});

// Gera no mês informado as despesas/receitas marcadas como recorrentes no mês anterior.
r.post('/finance/recurring', requireModule('financeiro'), (req, res) => {
  const month = validMonth(monthOf(req.body?.month));
  const prev = shiftMonth(month, -1);
  const rows = db.prepare(`SELECT * FROM finance_entries WHERE recurring = 1 AND substr(due_date,1,7) = ?`).all(prev);
  const exists = db.prepare(`SELECT 1 FROM finance_entries WHERE business = ? AND kind = ? AND description = ? AND substr(due_date,1,7) = ?`);
  const ins = db.prepare(
    `INSERT INTO finance_entries (business, kind, description, category, amount, due_date, paid, recurring, notes) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)`
  );
  let created = 0;
  db.transaction(() => {
    for (const x of rows) {
      if (exists.get(x.business, x.kind, x.description, month)) continue;
      const day = Math.min(Number(x.due_date.slice(8, 10)) || 1, 28);
      ins.run(x.business, x.kind, x.description, x.category, x.amount, `${month}-${String(day).padStart(2, '0')}`, x.notes);
      created++;
    }
  })();
  audit({ user: req.user, entity: 'finance_entries', action: 'create', summary: `${created} lançamento(s) recorrente(s) gerado(s) para ${month}` });
  res.json({ created });
});

// Painel CEO 360: visão consolidada de todas as empresas.
r.get('/overview', requireModule('ceo'), (req, res) => {
  const t = today();
  const month = monthOf(t);
  const u = req.user;
  const out = { today: t, month };
  if (canAccess(u, 'financeiro')) out.finance = financeSummary(month, null);
  if (canAccess(u, 'tarefas')) {
    const tasks = db.prepare(`SELECT id, business, title, due_date, priority, responsible FROM tasks WHERE status = 'pendente' ORDER BY due_date IS NULL, due_date`).all();
    out.tasks = { pending: tasks.length, overdue: tasks.filter((x) => x.due_date && x.due_date < t), next: tasks.filter((x) => !x.due_date || x.due_date >= t).slice(0, 8) };
  }
  if (canAccess(u, 'estrategia')) {
    out.goals = db.prepare(`SELECT id, business, horizon, title, progress, status, due_date FROM goals WHERE status IN ('aberta','atrasada') ORDER BY CASE horizon WHEN 'semana' THEN 0 WHEN 'mes' THEN 1 WHEN 'trimestre' THEN 2 WHEN 'semestre' THEN 3 ELSE 4 END, due_date LIMIT 20`).all();
  }
  if (canAccess(u, 'reunioes')) {
    out.meetings = db.prepare(`SELECT id, business, date, title FROM meetings WHERE status = 'agendada' AND date >= ? ORDER BY date LIMIT 5`).all(t);
  }
  if (canAccess(u, 'agenda')) {
    out.events = db.prepare(`SELECT id, business, title, type, start_at FROM events WHERE status = 'pendente' AND substr(start_at,1,10) BETWEEN ? AND ? ORDER BY start_at LIMIT 10`).all(t, shiftDays(t, 7));
  }
  if (canAccess(u, 'marketing')) {
    out.marketing = db.prepare(`SELECT business, status, COUNT(*) c FROM marketing_items GROUP BY business, status`).all();
  }
  if (canAccess(u, 'dashboard')) {
    out.gika = {
      active_students: db.prepare(`SELECT COUNT(*) c FROM students WHERE status = 'ativo'`).get().c,
      open_leads: db.prepare(`SELECT COUNT(*) c FROM leads WHERE stage NOT IN ('fechado','perdido')`).get().c,
    };
  }
  out.kpis = db.prepare(`SELECT business, metric, value, target, unit, month FROM business_kpis WHERE month = (SELECT MAX(month) FROM business_kpis k2 WHERE k2.business = business_kpis.business AND k2.metric = business_kpis.metric) ORDER BY business, metric`).all();
  res.json(out);
});

export default r;

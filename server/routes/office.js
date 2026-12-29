import express from 'express';
import { db, audit } from '../db.js';
import { HttpError, today, create, update } from '../crud.js';
import { requireModule, canAccess, canSeeBusiness } from '../auth.js';
import { BUSINESSES } from '../../shared/schema.js';
import { copyRecurring } from '../finance-roll.js';
import { paySubscription, subscriptionStatus, syncSubscriptions } from '../subscriptions.js';
import { homeData, searchAll } from '../home.js';

const r = express.Router();
// Página inicial e busca geral: cada bloco já respeita as empresas e os módulos liberados para a pessoa.
r.get('/inicio', requireModule('ceo'), (req, res) => res.json(homeData(req.user)));
r.get('/busca', (req, res) => {
  if (req.user.role === 'aluno') return res.status(403).json({ error: 'Sem acesso à busca.' });
  res.json(searchAll(req.user, String(req.query.q || '').slice(0, 80)));
});
// Quem só pode ver algumas empresas: cada painel exige uma empresa permitida; visões consolidadas só para quem vê todas.
r.use((req, res, next) => {
  const allowed = req.user.businesses;
  if (!allowed) return next();
  let b = req.query.business || req.body?.business;
  if (req.path.startsWith('/gfit')) b = 'gfit';
  if (req.path.startsWith('/gamesoul')) b = 'gamesoul';
  if (!b) return res.status(403).json({ error: 'A visão de todas as empresas juntas é só para quem tem acesso a todas. Escolha uma empresa.' });
  if (!allowed.includes(b)) return res.status(403).json({ error: 'Você não tem acesso a essa empresa.' });
  if (req.query.consolidado === '1' && !ECOSYSTEM.every((x) => allowed.includes(x))) return res.status(403).json({ error: 'A visão consolidada é só para quem tem acesso a todas as empresas do grupo.' });
  next();
});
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

// Empresas somadas no resumo consolidado do Grupo / Ecossistema (o Pessoal fica de fora).
export const ECOSYSTEM = ['grupo', 'gika', 'gfit', 'gamesoul'];

// business: uma empresa ('gika'), uma lista de empresas (consolidado) ou null (tudo).
function financeSummary(month, business) {
  const list = Array.isArray(business) ? business : business ? [business] : null;
  const bw = list ? `AND business IN (${list.map(() => '?').join(',')})` : '';
  const bp = list || [];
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
  // Ticket médio: receita ÷ número de lançamentos de receita (no mês e no ano até o mês escolhido).
  const year = month.slice(0, 4);
  const tk = db
    .prepare(
      `SELECT business,
        SUM(CASE WHEN kind='receita' AND substr(due_date,1,7) = ? THEN 1 ELSE 0 END) n_mes,
        SUM(CASE WHEN kind='receita' AND substr(due_date,1,7) = ? THEN amount ELSE 0 END) r_mes,
        SUM(CASE WHEN kind='receita' THEN 1 ELSE 0 END) n_ano,
        SUM(CASE WHEN kind='receita' THEN amount ELSE 0 END) r_ano,
        SUM(CASE WHEN kind='despesa' THEN amount ELSE 0 END) d_ano
       FROM finance_entries WHERE substr(due_date,1,7) BETWEEN ? AND ? AND amount > 0 ${bw} GROUP BY business`
    )
    .all(month, month, `${year}-01`, month, ...bp);
  const ticketOf = (rows) => {
    const g = (k) => rows.reduce((a, x) => a + (x[k] || 0), 0);
    const nM = g('n_mes'), rM = g('r_mes'), nA = g('n_ano'), rA = g('r_ano'), dA = g('d_ano');
    return { mes: nM ? round(rM / nM) : null, vendas_mes: nM, ano: nA ? round(rA / nA) : null, vendas_ano: nA, receitas_ano: round(rA), despesas_ano: round(dA) };
  };
  const pct = (r, d) => {
    const tot = (r || 0) + (d || 0);
    return { entrada: tot ? Math.round((r / tot) * 1000) / 10 : null, saida: tot ? Math.round((d / tot) * 1000) / 10 : null, comprometido: r ? Math.round((d / r) * 1000) / 10 : null };
  };
  const byBusiness = BUSINESSES.map(([k, label]) => {
    const t = totals.find((x) => x.business === k) || {};
    const ticket = ticketOf(tk.filter((x) => x.business === k));
    return { business: k, label, receitas: round(t.receitas), despesas: round(t.despesas), recebido: round(t.recebido), pago: round(t.pago), resultado: round((t.receitas || 0) - (t.despesas || 0)), ticket, pct: pct(t.receitas, t.despesas), pctAno: pct(ticket.receitas_ano, ticket.despesas_ano) };
  }).filter((b) => !list || list.includes(b.business));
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
  const byIncome = db
    .prepare(`SELECT category, SUM(amount) total FROM finance_entries WHERE kind='receita' AND substr(due_date,1,7) = ? ${bw} GROUP BY category ORDER BY total DESC`)
    .all(month, ...bp)
    .map((x) => ({ ...x, total: round(x.total) }));
  const prev = series[10] || { receitas: 0, despesas: 0 };
  // Contas do mês ainda em aberto (a receber e a pagar), com as atrasadas de meses anteriores.
  const monthOpen = openRows.filter((x) => x.due_date.slice(0, 7) <= month && (x.due_date.slice(0, 7) === month || x.due_date < t));
  const receber = monthOpen.filter((x) => x.kind === 'receita');
  const pagar = monthOpen.filter((x) => x.kind === 'despesa');
  const tot = (l) => round(l.reduce((a, x) => a + x.amount, 0));
  return {
    month,
    today: t,
    totals: { receitas: sum('receitas'), despesas: sum('despesas'), recebido: sum('recebido'), pago: sum('pago'), resultado: sum('resultado') },
    ticket: (() => { const x = ticketOf(tk.filter((r) => !list || list.includes(r.business))); return { ...x, pct: pct(sum('receitas'), sum('despesas')), pctAno: pct(x.receitas_ano, x.despesas_ano) }; })(),
    previous: { month: shiftMonth(month, -1), receitas: prev.receitas, despesas: prev.despesas, resultado: round(prev.receitas - prev.despesas) },
    receber: { total: tot(receber), items: receber },
    pagar: { total: tot(pagar), items: pagar },
    byIncome,
    byBusiness: byBusiness.map((b) => ({
      ...b,
      receber: tot(receber.filter((x) => x.business === b.business)),
      pagar: tot(pagar.filter((x) => x.business === b.business)),
    })),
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
  const month = validMonth(monthOf(req.query.month));
  // Grupo / Ecossistema consolidado: soma o próprio grupo + Gika + GFIT + Game Soul.
  if (req.query.business === 'grupo' && req.query.consolidado === '1') return res.json({ ...financeSummary(month, ECOSYSTEM), consolidado: true });
  res.json(financeSummary(month, req.query.business || null));
});

// Visão anual: mês a mês (receitas, despesas, resultado), por empresa e por categoria.
r.get('/finance/year', requireModule('financeiro'), (req, res) => {
  const year = /^\d{4}$/.test(String(req.query.year)) ? String(req.query.year) : today().slice(0, 4);
  const business = BUSINESSES.some(([k]) => k === req.query.business) ? req.query.business : null;
  // Grupo / Ecossistema consolidado: soma o próprio grupo + Gika + GFIT + Game Soul.
  const list = business === 'grupo' && req.query.consolidado === '1' ? ECOSYSTEM : business ? [business] : null;
  const bw = list ? `AND business IN (${list.map(() => '?').join(',')})` : '';
  const bp = list || [];
  const rows = db
    .prepare(
      `SELECT substr(due_date,6,2) m, business, kind, category, SUM(amount) total, SUM(CASE WHEN paid=1 THEN amount ELSE 0 END) paid
       FROM finance_entries WHERE substr(due_date,1,4) = ? ${bw} GROUP BY m, business, kind, category`
    )
    .all(year, ...bp);
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
  const pick = (f) => months.map((m) => round(rows.filter((x) => x.m === m && f(x)).reduce((a, x) => a + x.total, 0)));
  const receitas = pick((x) => x.kind === 'receita');
  const despesas = pick((x) => x.kind === 'despesa');
  const byBusiness = BUSINESSES.filter(([k]) => !list || list.includes(k)).map(([k, label]) => {
    const rec = pick((x) => x.business === k && x.kind === 'receita');
    const des = pick((x) => x.business === k && x.kind === 'despesa');
    return { business: k, label, receitas: rec, despesas: des, resultado: rec.map((v, i) => round(v - des[i])) };
  }).filter((b) => b.receitas.some(Boolean) || b.despesas.some(Boolean));
  const cats = [...new Set(rows.filter((x) => x.kind === 'despesa').map((x) => x.category || 'outros'))];
  const byCategory = cats.map((c) => ({ category: c, values: pick((x) => x.kind === 'despesa' && (x.category || 'outros') === c) }))
    .sort((a, b) => b.values.reduce((s, v) => s + v, 0) - a.values.reduce((s, v) => s + v, 0));
  res.json({ year, months, receitas, despesas, resultado: receitas.map((v, i) => round(v - despesas[i])), byBusiness, byCategory });
});

// Gera no mês informado as despesas/receitas marcadas como recorrentes no mês anterior
// (a virada também acontece sozinha todo mês — ver finance-roll.js).
r.post('/finance/recurring', requireModule('financeiro'), (req, res) => {
  const month = validMonth(monthOf(req.body?.month));
  res.json({ created: copyRecurring(month, req.user) });
});

// Assinaturas pagas ligadas às despesas "Ferramentas / assinaturas".
const subBiz = (req) => {
  const b = String(req.query.business || req.body?.business || '');
  if (!BUSINESSES.some(([k]) => k === b)) throw new HttpError(400, 'Empresa inválida.');
  if (!canSeeBusiness(req.user, b)) throw new HttpError(403, 'Sem acesso a esta empresa.');
  return b;
};
r.get('/subscriptions/status', requireModule('financeiro'), (req, res) => {
  const b = subBiz(req);
  res.json(subscriptionStatus(db.prepare('SELECT * FROM subscriptions WHERE business = ?').all(b)));
});
r.post('/subscriptions/sync', requireModule('financeiro', 'cadastrar'), (req, res) => {
  res.json({ created: syncSubscriptions(subBiz(req), req.user) });
});
r.post('/subscriptions/:id/pay', requireModule('financeiro', 'cadastrar'), (req, res) => {
  const s = db.prepare('SELECT business FROM subscriptions WHERE id = ?').get(Number(req.params.id));
  if (!s || !canSeeBusiness(req.user, s.business)) throw new HttpError(404, 'Assinatura não encontrada.');
  res.json(paySubscription(Number(req.params.id), req.user));
});

// Painel CEO 360: por empresa (?business=gika|gfit|gamesoul|grupo) ou consolidado (sem parâmetro).
r.get('/overview', requireModule('ceo'), (req, res) => {
  const t = today();
  const month = monthOf(t);
  const u = req.user;
  const biz = BUSINESSES.some(([k]) => k === req.query.business) ? req.query.business : null;
  // Grupo / Ecossistema (ou sem empresa) = Gika + GFIT + Game Soul + grupo. O Pessoal fica separado.
  const list = !biz || biz === 'grupo' ? ECOSYSTEM : [biz];
  const bw = `AND business IN (${list.map(() => '?').join(',')})`;
  const bp = list;
  const show = (k) => list.includes(k);
  const out = { today: t, month, business: biz };
  if (canAccess(u, 'financeiro')) out.finance = financeSummary(month, list);
  if (canAccess(u, 'tarefas')) {
    const tasks = db.prepare(`SELECT id, business, title, due_date, priority, responsible FROM tasks WHERE status = 'pendente' ${bw} ORDER BY due_date IS NULL, due_date`).all(...bp);
    out.tasks = { pending: tasks.length, overdue: tasks.filter((x) => x.due_date && x.due_date < t), next: tasks.filter((x) => !x.due_date || x.due_date >= t).slice(0, 8) };
  }
  if (canAccess(u, 'estrategia')) {
    out.goals = db.prepare(`SELECT id, business, horizon, title, progress, status, due_date FROM goals WHERE status IN ('aberta','atrasada') ${bw} ORDER BY CASE horizon WHEN 'semana' THEN 0 WHEN 'mes' THEN 1 WHEN 'trimestre' THEN 2 WHEN 'semestre' THEN 3 ELSE 4 END, due_date LIMIT 20`).all(...bp);
  }
  if (canAccess(u, 'reunioes')) {
    out.meetings = db.prepare(`SELECT id, business, date, title FROM meetings WHERE status = 'agendada' AND date >= ? ${bw} ORDER BY date LIMIT 5`).all(t, ...bp);
  }
  if (canAccess(u, 'agenda')) {
    out.events = db.prepare(`SELECT id, business, title, type, start_at FROM events WHERE status = 'pendente' AND substr(start_at,1,10) BETWEEN ? AND ? ${bw} ORDER BY start_at LIMIT 10`).all(t, shiftDays(t, 7), ...bp);
  }
  if (canAccess(u, 'marketing')) {
    out.marketing = db.prepare(`SELECT business, status, COUNT(*) c FROM marketing_items WHERE 1=1 ${bw} GROUP BY business, status`).all(...bp);
  }
  if (canAccess(u, 'dashboard') && show('gika')) {
    out.gika = {
      active_students: db.prepare(`SELECT COUNT(*) c FROM students WHERE status = 'ativo'`).get().c,
      open_leads: db.prepare(`SELECT COUNT(*) c FROM leads WHERE stage NOT IN ('fechado','perdido')`).get().c,
    };
  }
  if (canAccess(u, 'gfit') && show('gfit')) {
    const a = db.prepare(`SELECT COUNT(*) c, SUM(COALESCE(amount,0)) mrr FROM gfit_customers WHERE status = 'ativo'`).get();
    out.gfit = { active: a.c, mrr: round(a.mrr), trial: db.prepare(`SELECT COUNT(*) c FROM gfit_customers WHERE status = 'trial'`).get().c };
  }
  if (canAccess(u, 'gamesoul') && show('gamesoul')) {
    const o = db.prepare(`SELECT COUNT(*) c, SUM(total) v FROM gs_orders WHERE substr(date,1,7) = ? AND status NOT IN ('cancelado','devolvido')`).get(month);
    out.gamesoul = { orders: o.c, revenue: round(o.v), to_ship: db.prepare(`SELECT COUNT(*) c FROM gs_orders WHERE status IN ('novo','pago')`).get().c };
  }
  out.kpis = db.prepare(`SELECT id, business, metric, value, target, unit, month FROM business_kpis WHERE month = (SELECT MAX(month) FROM business_kpis k2 WHERE k2.business = business_kpis.business AND k2.metric = business_kpis.metric) ${bw} ORDER BY business, metric`).all(...bp);
  res.json(out);
});

// ---------- GFIT Trainer ----------
const MONTHS_IN_PLAN = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };
r.get('/gfit', requireModule('gfit'), (req, res) => {
  const t = today();
  const month = monthOf(t);
  const customers = db.prepare('SELECT * FROM gfit_customers').all();
  const active = customers.filter((c) => c.status === 'ativo');
  const mrr = round(active.reduce((a, c) => a + (Number(c.amount) || 0), 0));
  const leads = db.prepare(`SELECT stage, COUNT(*) c FROM gfit_leads GROUP BY stage`).all();
  const roadmap = db.prepare(`SELECT status, COUNT(*) c FROM product_items GROUP BY status`).all();
  const openBugs = db.prepare(`SELECT COUNT(*) c FROM product_items WHERE type = 'bug' AND status <> 'publicado'`).get().c;
  const series = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)).map((m) => ({
    month: m,
    novos: customers.filter((c) => (c.start_date || '').slice(0, 7) === m).length,
    cancelados: customers.filter((c) => (c.canceled_at || '').slice(0, 7) === m).length,
  }));
  const startOfMonthActive = customers.filter((c) => (c.start_date || '') < `${month}-01` && (!c.canceled_at || c.canceled_at >= `${month}-01`)).length;
  const canceledMonth = series[5].cancelados;
  res.json({
    month,
    kpis: {
      active: active.length,
      trial: customers.filter((c) => c.status === 'trial').length,
      overdue: customers.filter((c) => c.status === 'inadimplente').length,
      mrr,
      arr: round(mrr * 12),
      ticket: active.length ? round(mrr / active.length) : 0,
      new_month: series[5].novos,
      canceled_month: canceledMonth,
      churn: startOfMonthActive ? round((canceledMonth / startOfMonthActive) * 100) : 0,
      students: active.reduce((a, c) => a + (Number(c.students_count) || 0), 0),
      open_leads: leads.filter((l) => !['fechado', 'perdido'].includes(l.stage)).reduce((a, l) => a + l.c, 0),
      open_bugs: openBugs,
    },
    renewals: db.prepare(`SELECT id, name, plan, amount, renewal_date FROM gfit_customers WHERE status IN ('ativo','inadimplente') AND renewal_date IS NOT NULL AND renewal_date <= ? ORDER BY renewal_date`).all(shiftDays(t, 15)),
    followups: db.prepare(`SELECT id, name, company, stage, next_contact FROM gfit_leads WHERE stage NOT IN ('fechado','perdido') AND next_contact IS NOT NULL AND next_contact <= ? ORDER BY next_contact`).all(shiftDays(t, 3)),
    leads,
    roadmap,
    series,
    plans: Object.keys(MONTHS_IN_PLAN).map((p) => ({ plan: p, c: active.filter((c) => c.plan === p).length })),
    finance: canAccess(req.user, 'financeiro') ? financeSummary(month, 'gfit').totals : null,
  });
});
r.post('/gfit/leads/:id/convert', requireModule('gfit_comercial', 'editar'), requireModule('gfit_clientes', 'cadastrar'), (req, res) => {
  const lead = db.prepare('SELECT * FROM gfit_leads WHERE id = ?').get(Number(req.params.id));
  if (!lead) throw new HttpError(404, 'Lead não encontrado.');
  if (lead.customer_id) throw new HttpError(400, 'Este lead já virou assinante.');
  const customer = db.transaction(() => {
    const c = create('gfit_customers', { name: lead.company ? `${lead.name} (${lead.company})` : lead.name, email: lead.email, phone: lead.phone, source: lead.source, status: req.body?.status || 'trial', plan: req.body?.plan || 'mensal', amount: req.body?.amount, notes: lead.notes }, req.user);
    update('gfit_leads', lead.id, { stage: 'fechado', customer_id: c.id }, req.user, { includeSystem: true, summary: 'Lead GFIT convertido em assinante' });
    return c;
  })();
  res.status(201).json(customer);
});

// ---------- Game Soul Sports ----------
r.get('/gamesoul', requireModule('gamesoul'), (req, res) => {
  const month = validMonth(monthOf(req.query.month));
  const valid = `status NOT IN ('cancelado','devolvido')`;
  const tot = db.prepare(`SELECT COUNT(*) c, SUM(total) total, SUM(COALESCE(shipping,0)) ship, SUM(COALESCE(fees,0)) fees, SUM(quantity) items FROM gs_orders WHERE substr(date,1,7) = ? AND ${valid}`).get(month);
  const cmv = db.prepare(`SELECT SUM(o.quantity * COALESCE(p.cost,0)) v FROM gs_orders o JOIN gs_products p ON p.id = o.product_id WHERE substr(o.date,1,7) = ? AND o.${valid}`).get(month).v || 0;
  const revenue = round(tot.total);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
  const sRows = db.prepare(`SELECT substr(date,1,7) m, COUNT(*) c, SUM(total) v FROM gs_orders WHERE substr(date,1,7) BETWEEN ? AND ? AND ${valid} GROUP BY m`).all(months[0], months[5]);
  res.json({
    month,
    kpis: {
      orders: tot.c,
      revenue,
      ticket: tot.c ? round(revenue / tot.c) : 0,
      items: tot.items || 0,
      gross_profit: round(revenue - cmv - (tot.fees || 0) - (tot.ship || 0)),
      margin: revenue ? round(((revenue - cmv - (tot.fees || 0) - (tot.ship || 0)) / revenue) * 100) : 0,
      to_ship: db.prepare(`SELECT COUNT(*) c FROM gs_orders WHERE status IN ('novo','pago')`).get().c,
      low_stock: db.prepare(`SELECT COUNT(*) c FROM gs_products WHERE status = 'ativo' AND COALESCE(stock,0) <= COALESCE(min_stock,0)`).get().c,
    },
    series: months.map((m) => {
      const x = sRows.find((s) => s.m === m) || {};
      return { month: m, orders: x.c || 0, revenue: round(x.v) };
    }),
    byChannel: db.prepare(`SELECT channel, COUNT(*) c, SUM(total) v FROM gs_orders WHERE substr(date,1,7) = ? AND ${valid} GROUP BY channel ORDER BY v DESC`).all(month).map((x) => ({ ...x, v: round(x.v) })),
    topProducts: db.prepare(`SELECT p.id, p.name, SUM(o.quantity) q, SUM(o.total) v FROM gs_orders o JOIN gs_products p ON p.id = o.product_id WHERE substr(o.date,1,7) = ? AND o.${valid} GROUP BY p.id ORDER BY q DESC LIMIT 8`).all(month).map((x) => ({ ...x, v: round(x.v) })),
    lowStock: db.prepare(`SELECT id, name, sku, stock, min_stock FROM gs_products WHERE status = 'ativo' AND COALESCE(stock,0) <= COALESCE(min_stock,0) ORDER BY stock`).all(),
    toShip: db.prepare(`SELECT o.id, o.date, o.customer, o.status, o.channel, p.name product FROM gs_orders o LEFT JOIN gs_products p ON p.id = o.product_id WHERE o.status IN ('novo','pago') ORDER BY o.date`).all(),
    finance: canAccess(req.user, 'financeiro') ? financeSummary(month, 'gamesoul').totals : null,
  });
});

export default r;

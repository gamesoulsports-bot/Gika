// CRM Grupo G3 — relatórios por empresa e consolidados (sempre com a empresa em cada linha, sem misturar).
import { db } from '../db.js';
import { CRM_BUSINESSES, COMPANY_DEFAULTS, CRM_SOURCES, label } from '../../shared/crm.js';
import { bizFilter, localToday, TZ } from './service.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const inList = (arr) => `(${arr.map(() => '?').join(',')})`;
const short = (b) => COMPANY_DEFAULTS[b]?.short || b;

export function buildReport(user, q = {}) {
  const biz = bizFilter(user, q.business).filter((b) => CRM_BUSINESSES.includes(b));
  const today = localToday();
  const to = DATE_RE.test(q.to || '') ? q.to : today;
  const start = new Date(`${to}T12:00:00Z`);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 11);
  const from = DATE_RE.test(q.from || '') ? q.from : start.toISOString().slice(0, 10);
  const group = q.group === 'day' ? 'day' : 'month';
  const per = (col, local = true) => (group === 'day' ? `date(${col}${local ? `, '${TZ}'` : ''})` : `strftime('%Y-%m', ${col}${local ? `, '${TZ}'` : ''})`);
  const period = (col) => `date(${col}, '${TZ}') BETWEEN ? AND ?`;
  if (!biz.length) return { from, to, group, businesses: [], empty: true };
  const B = inList(biz);

  const leads = db.prepare(`SELECT ${per('entry_date', false)} period, business, COUNT(*) n FROM crm_contact_links WHERE business IN ${B} AND entry_date BETWEEN ? AND ? GROUP BY 1, 2 ORDER BY 1`).all(...biz, from, to);
  const created = db.prepare(`SELECT ${per('created_at')} period, business, COUNT(*) n FROM crm_deals WHERE business IN ${B} AND ${period('created_at')} GROUP BY 1, 2`).all(...biz, from, to);
  const won = db.prepare(`SELECT ${per('won_at')} period, business, COUNT(*) n, ROUND(SUM(value), 2) revenue FROM crm_deals WHERE business IN ${B} AND won_at IS NOT NULL AND ${period('won_at')} GROUP BY 1, 2`).all(...biz, from, to);
  const periods = [...new Set([...leads, ...created, ...won].map((r) => r.period))].sort();
  const timeline = periods.flatMap((p) => biz.map((b) => {
    const f = (arr) => arr.find((r) => r.period === p && r.business === b) || {};
    const c = f(created).n || 0;
    const w = f(won).n || 0;
    return { period: p, business: b, leads: f(leads).n || 0, deals_created: c, sales: w, revenue: f(won).revenue || 0, conversion: c ? Math.round((w / c) * 1000) / 10 : null };
  })).filter((r) => r.leads || r.deals_created || r.sales);

  const summary = biz.map((b) => {
    const one = (sql, ...p) => db.prepare(sql).get(...p);
    const c = one(`SELECT COUNT(*) n FROM crm_deals WHERE business = ? AND ${period('created_at')}`, b, from, to).n;
    const w = one(`SELECT COUNT(*) n, COALESCE(SUM(value),0) v, AVG(julianday(won_at) - julianday(created_at)) cycle FROM crm_deals WHERE business = ? AND won_at IS NOT NULL AND ${period('won_at')}`, b, from, to);
    const lost = one(`SELECT COUNT(*) n FROM crm_deals WHERE business = ? AND lost_at IS NOT NULL AND ${period('lost_at')}`, b, from, to).n;
    const everClients = one(`SELECT COUNT(DISTINCT contact_id) n FROM crm_deals WHERE business = ? AND won_at IS NOT NULL AND date(won_at, '${TZ}') <= ?`, b, to).n;
    const activeClients = one(`SELECT COUNT(DISTINCT d.contact_id) n FROM crm_deals d JOIN crm_contact_links l ON l.contact_id = d.contact_id AND l.business = d.business WHERE d.business = ? AND d.won_at IS NOT NULL AND date(d.won_at, '${TZ}') <= ? AND l.status = 'cliente'`, b, to).n;
    const repeat = one(`SELECT COUNT(*) n FROM (SELECT contact_id FROM crm_deals WHERE business = ? AND won_at IS NOT NULL AND date(won_at, '${TZ}') <= ? GROUP BY contact_id HAVING COUNT(*) >= 2)`, b, to).n;
    return {
      business: b,
      leads: one(`SELECT COUNT(*) n FROM crm_contact_links WHERE business = ? AND entry_date BETWEEN ? AND ?`, b, from, to).n,
      deals_created: c,
      sales: w.n,
      revenue: Math.round(w.v * 100) / 100,
      conversion: c ? Math.round((w.n / c) * 1000) / 10 : null,
      avg_ticket: w.n ? Math.round((w.v / w.n) * 100) / 100 : null,
      avg_cycle_days: w.cycle != null ? Math.round(w.cycle * 10) / 10 : null,
      lost,
      reactivated: one(`SELECT COUNT(*) n FROM crm_contact_links WHERE business = ? AND reactivated_at IS NOT NULL AND ${period('reactivated_at')}`, b, from, to).n,
      clients_total: everClients,
      clients_active: activeClients,
      retention: everClients ? Math.round((activeClients / everClients) * 1000) / 10 : null,
      repeat_buyers: repeat,
      ...responseTime(b, from, to),
    };
  });

  const sources = db.prepare(`SELECT business, COALESCE(source,'sem_origem') source, COUNT(*) n FROM crm_contact_links WHERE business IN ${B} AND entry_date BETWEEN ? AND ? GROUP BY 1, 2 ORDER BY 1, n DESC`).all(...biz, from, to)
    .map((r) => ({ ...r, source_label: r.source === 'sem_origem' ? 'Sem origem' : label(CRM_SOURCES, r.source) }));
  const lostReasons = db.prepare(`SELECT business, COALESCE(lost_reason,'(sem motivo)') reason, COUNT(*) n, ROUND(SUM(value),2) value FROM crm_deals WHERE business IN ${B} AND lost_at IS NOT NULL AND ${period('lost_at')} GROUP BY 1, 2 ORDER BY 1, n DESC`).all(...biz, from, to);
  const owners = db.prepare(`SELECT x.business, x.owner_id, COALESCE(u.name, '(sem responsável)') owner_name,
      SUM(x.leads) leads, SUM(x.won) won, ROUND(SUM(x.revenue),2) revenue, SUM(x.lost) lost, SUM(x.tasks_done) tasks_done FROM (
      SELECT business, owner_id, COUNT(*) leads, 0 won, 0 revenue, 0 lost, 0 tasks_done FROM crm_contact_links WHERE business IN ${B} AND entry_date BETWEEN ? AND ? GROUP BY 1, 2
      UNION ALL SELECT business, owner_id, 0, COUNT(*), SUM(value), 0, 0 FROM crm_deals WHERE business IN ${B} AND won_at IS NOT NULL AND ${period('won_at')} GROUP BY 1, 2
      UNION ALL SELECT business, owner_id, 0, 0, 0, COUNT(*), 0 FROM crm_deals WHERE business IN ${B} AND lost_at IS NOT NULL AND ${period('lost_at')} GROUP BY 1, 2
      UNION ALL SELECT business, owner_id, 0, 0, 0, 0, COUNT(*) FROM crm_tasks WHERE business IN ${B} AND completed_at IS NOT NULL AND ${period('completed_at')} GROUP BY 1, 2
    ) x LEFT JOIN users u ON u.id = x.owner_id GROUP BY 1, 2 ORDER BY 1, revenue DESC, won DESC`).all(...biz, from, to, ...biz, from, to, ...biz, from, to, ...biz, from, to)
    .map((r) => ({ ...r, conversion: r.leads ? Math.round((r.won / r.leads) * 1000) / 10 : null }));
  const reactivatedList = db.prepare(`SELECT l.business, c.full_name, l.reactivated_at FROM crm_contact_links l JOIN crm_contacts c ON c.id = l.contact_id WHERE l.business IN ${B} AND l.reactivated_at IS NOT NULL AND ${period('l.reactivated_at')} ORDER BY l.reactivated_at DESC LIMIT 200`).all(...biz, from, to);
  return { from, to, group, businesses: biz, summary, timeline, sources, lostReasons, owners, reactivatedList };
}

/** Tempo médio até a primeira resposta da equipe a cada nova mensagem do cliente (minutos), no período. */
function responseTime(business, from, to) {
  const msgs = db.prepare(`SELECT m.conversation_id, m.direction, m.at FROM crm_wa_messages m WHERE m.business = ? AND m.status <> 'erro' AND date(m.at, '${TZ}') BETWEEN ? AND date(?, '+1 day') ORDER BY m.conversation_id, m.id`).all(business, from, to);
  let total = 0;
  let n = 0;
  let waiting = null;
  let conv = null;
  for (const m of msgs) {
    if (m.conversation_id !== conv) { conv = m.conversation_id; waiting = null; }
    if (m.direction === 'in') { if (!waiting) waiting = m.at; }
    else if (waiting) {
      total += (new Date(m.at.replace(' ', 'T') + 'Z') - new Date(waiting.replace(' ', 'T') + 'Z')) / 60000;
      n++;
      waiting = null;
    }
  }
  return { avg_response_min: n ? Math.round(total / n) : null, responses: n };
}

/** Planilhas para exportação (uma aba por seção). */
export function reportSheets(rep) {
  const money = (v) => (v == null ? '' : Number(v));
  const pct = (v) => (v == null ? '' : `${String(v).replace('.', ',')}%`);
  return [
    { name: 'Resumo por empresa', headers: ['Empresa', 'Leads', 'Oportunidades criadas', 'Vendas', 'Receita registrada (R$)', 'Conversão', 'Ticket médio (R$)', 'Ciclo médio (dias)', 'Perdidas', 'Reativados', 'Clientes (total)', 'Clientes ativos', 'Retenção', 'Recompra (2+ vendas)', 'Tempo médio de resposta (min)'],
      rows: rep.summary.map((s) => [short(s.business), s.leads, s.deals_created, s.sales, money(s.revenue), pct(s.conversion), money(s.avg_ticket), s.avg_cycle_days ?? '', s.lost, s.reactivated, s.clients_total, s.clients_active, pct(s.retention), s.repeat_buyers, s.avg_response_min ?? '']) },
    { name: 'Por período', headers: ['Período', 'Empresa', 'Leads', 'Oportunidades', 'Vendas', 'Receita (R$)', 'Conversão'], rows: rep.timeline.map((r) => [r.period, short(r.business), r.leads, r.deals_created, r.sales, money(r.revenue), pct(r.conversion)]) },
    { name: 'Origem dos leads', headers: ['Empresa', 'Origem', 'Leads'], rows: rep.sources.map((r) => [short(r.business), r.source_label, r.n]) },
    { name: 'Responsáveis', headers: ['Empresa', 'Responsável', 'Leads', 'Vendas', 'Receita (R$)', 'Perdidas', 'Tarefas concluídas', 'Conversão'], rows: rep.owners.map((r) => [short(r.business), r.owner_name, r.leads, r.won, money(r.revenue), r.lost, r.tasks_done, pct(r.conversion)]) },
    { name: 'Oportunidades perdidas', headers: ['Empresa', 'Motivo', 'Quantidade', 'Valor (R$)'], rows: rep.lostReasons.map((r) => [short(r.business), r.reason, r.n, money(r.value)]) },
    { name: 'Clientes reativados', headers: ['Empresa', 'Cliente', 'Reativado em'], rows: rep.reactivatedList.map((r) => [short(r.business), r.full_name, r.reactivated_at]) },
  ];
}

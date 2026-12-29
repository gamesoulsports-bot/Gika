import { toLocal } from './calendar.js';
import { db, getSettings } from './db.js';
import { today } from './crud.js';
import { billingBoard } from './student-billing.js';
import { CATEGORIES, SOURCES, LEAD_STAGES, optionLabel } from '../shared/schema.js';

// ---------- Datas ----------
const toDate = (s) => new Date(s + 'T00:00:00Z');
const fmt = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
};
const brd = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '');
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function bucketStart(period, s) {
  const d = toDate(s);
  if (period === 'semanal') {
    const dow = (d.getUTCDay() + 6) % 7; // segunda-feira
    d.setUTCDate(d.getUTCDate() - dow);
  } else if (period === 'mensal') d.setUTCDate(1);
  else if (period === 'trimestral') {
    d.setUTCDate(1);
    d.setUTCMonth(Math.floor(d.getUTCMonth() / 3) * 3);
  } else {
    d.setUTCDate(1);
    d.setUTCMonth(0);
  }
  return fmt(d);
}
function nextBucket(period, start) {
  const d = toDate(start);
  if (period === 'semanal') d.setUTCDate(d.getUTCDate() + 7);
  else if (period === 'mensal') d.setUTCMonth(d.getUTCMonth() + 1);
  else if (period === 'trimestral') d.setUTCMonth(d.getUTCMonth() + 3);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return fmt(d);
}
function prevBucket(period, start) {
  const d = toDate(start);
  if (period === 'semanal') d.setUTCDate(d.getUTCDate() - 7);
  else if (period === 'mensal') d.setUTCMonth(d.getUTCMonth() - 1);
  else if (period === 'trimestral') d.setUTCMonth(d.getUTCMonth() - 3);
  else d.setUTCFullYear(d.getUTCFullYear() - 1);
  return fmt(d);
}
function bucketLabel(period, start) {
  const d = toDate(start);
  const y = d.getUTCFullYear();
  if (period === 'semanal') return `${start.slice(8, 10)}/${start.slice(5, 7)}`;
  if (period === 'mensal') return `${MONTHS[d.getUTCMonth()]}/${String(y).slice(2)}`;
  if (period === 'trimestral') return `${Math.floor(d.getUTCMonth() / 3) + 1}T/${String(y).slice(2)}`;
  return String(y);
}
export function periodRange(period = 'mensal', ref = today()) {
  const start = bucketStart(period, ref);
  return { start, end: addDays(nextBucket(period, start), -1) };
}
function buckets(period, n, ref = today()) {
  let start = bucketStart(period, ref);
  const out = [];
  for (let i = 0; i < n; i++) {
    out.unshift({ start, end: addDays(nextBucket(period, start), -1), label: bucketLabel(period, start) });
    start = prevBucket(period, start);
  }
  return out;
}

// ---------- Consultas básicas ----------
const one = (sql, ...p) => Object.values(db.prepare(sql).get(...p) || { v: 0 })[0] || 0;

const activeAt = (d) =>
  one(`SELECT COUNT(*) FROM students WHERE COALESCE(start_date, substr(created_at,1,10)) <= ? AND (inactive_since IS NULL OR inactive_since > ?) AND status <> 'arquivado'`, d, d);

function rangeMetrics(from, to) {
  const leads = one('SELECT COUNT(*) FROM leads WHERE entry_date BETWEEN ? AND ?', from, to);
  const conversions = one('SELECT COUNT(*) FROM leads WHERE closed_at BETWEEN ? AND ?', from, to);
  const activeStart = activeAt(from);
  const retained = one(
    `SELECT COUNT(*) FROM students WHERE COALESCE(start_date, substr(created_at,1,10)) <= ? AND (inactive_since IS NULL OR inactive_since > ?) AND status <> 'arquivado'`,
    from,
    to
  );
  const accompanied = one(
    `SELECT COUNT(DISTINCT sid) FROM (
       SELECT student_id sid FROM checkins WHERE date BETWEEN ? AND ?
       UNION SELECT student_id FROM progress WHERE date BETWEEN ? AND ?
       UNION SELECT student_id FROM assessments WHERE status = 'realizada' AND date BETWEEN ? AND ?
       UNION SELECT student_id FROM events WHERE status = 'concluido' AND student_id IS NOT NULL AND substr(start_at,1,10) BETWEEN ? AND ?)`,
    from, to, from, to, from, to, from, to
  );
  return {
    // Comerciais
    leads_received: leads,
    leads_qualified: one('SELECT COUNT(*) FROM leads WHERE qualified_at BETWEEN ? AND ?', from, to),
    proposals_sent: one('SELECT COUNT(*) FROM leads WHERE proposal_sent_at BETWEEN ? AND ?', from, to),
    conversions,
    conversion_rate: leads ? Math.round((conversions / leads) * 1000) / 10 : 0,
    // Operacionais
    new_students: one(`SELECT COUNT(*) FROM students WHERE start_date BETWEEN ? AND ?`, from, to),
    active_end: activeAt(to),
    accompanied,
    checkins_done: one('SELECT COUNT(*) FROM checkins WHERE date BETWEEN ? AND ?', from, to),
    assessments_done: one(`SELECT COUNT(*) FROM assessments WHERE status = 'realizada' AND date BETWEEN ? AND ?`, from, to),
    plans_delivered: one('SELECT COUNT(*) FROM training_plans WHERE delivered_at BETWEEN ? AND ?', from, to),
    // Relacionamento
    renewals: one(`SELECT COUNT(*) FROM audit_log WHERE action = 'renewal' AND substr(at,1,10) BETWEEN ? AND ?`, from, to),
    inactivated: one('SELECT COUNT(*) FROM students WHERE inactive_since BETWEEN ? AND ?', from, to),
    feedbacks:
      one(`SELECT COUNT(*) FROM communications WHERE type = 'feedback' AND date BETWEEN ? AND ?`, from, to) +
      one(`SELECT COUNT(*) FROM checkins WHERE feedback IS NOT NULL AND feedback <> '' AND date BETWEEN ? AND ?`, from, to),
    retention_rate: activeStart ? Math.round((retained / activeStart) * 1000) / 10 : null,
  };
}

// ---------- Pendências / alertas ----------
export function pendencies() {
  const s = getSettings();
  const t = today();
  const noReply = addDays(t, -Number(s.lead_no_reply_days));
  const stalled = addDays(t, -Number(s.negotiation_stalled_days));
  const renewalLimit = addDays(t, Number(s.renewal_warning_days));
  const planLimit = addDays(t, Number(s.plan_review_warning_days));
  const defaultReassess = Number(s.reassessment_weeks) * 7;

  const leadsNoReply = db
    .prepare(
      `SELECT l.id, l.name, l.stage, l.next_contact_date, l.entry_date,
        (SELECT MAX(date) FROM lead_interactions i WHERE i.lead_id = l.id) AS last_contact
       FROM leads l WHERE l.stage NOT IN ('fechado','perdido')`
    )
    .all()
    .filter((l) => (l.next_contact_date && l.next_contact_date < t) || (!l.next_contact_date && (l.last_contact || l.entry_date) <= noReply))
    .map((l) => ({ ...l, reason: l.next_contact_date && l.next_contact_date < t ? `Contato previsto para ${brd(l.next_contact_date)} não realizado` : `Sem contato desde ${brd(l.last_contact || l.entry_date)}` }));

  const stalledNegotiations = db
    .prepare(
      `SELECT id, name, stage, stage_changed_at FROM leads
       WHERE stage IN ('proposta_enviada','negociacao') AND COALESCE(substr(stage_changed_at,1,10), entry_date) <= ?`
    )
    .all(stalled);

  const renewals = db
    .prepare(
      `SELECT id, full_name, category, contract_end_date FROM students
       WHERE status = 'ativo' AND contract_end_date IS NOT NULL AND contract_end_date <= ? ORDER BY contract_end_date`
    )
    .all(renewalLimit);

  const pendingAssessments = db
    .prepare(
      `SELECT s.id, s.full_name, s.start_date,
        (SELECT MIN(a.date) FROM assessments a WHERE a.student_id = s.id AND a.status = 'agendada') AS scheduled
       FROM students s WHERE s.status = 'ativo'
       AND NOT EXISTS (SELECT 1 FROM assessments a WHERE a.student_id = s.id AND a.status = 'realizada')`
    )
    .all();

  const reassessments = db
    .prepare(
      `SELECT s.id, s.full_name, a.date AS last_date, a.next_reassessment, p.reassessment_weeks
       FROM students s
       JOIN assessments a ON a.id = (SELECT a2.id FROM assessments a2 WHERE a2.student_id = s.id AND a2.status = 'realizada' ORDER BY a2.date DESC, a2.id DESC LIMIT 1)
       LEFT JOIN programs p ON p.id = s.program_id
       WHERE s.status = 'ativo'`
    )
    .all()
    .map((r) => ({ ...r, due: r.next_reassessment || addDays(r.last_date, r.reassessment_weeks ? r.reassessment_weeks * 7 : defaultReassess) }))
    .filter((r) => r.due <= addDays(t, 7))
    .sort((a, b) => a.due.localeCompare(b.due));

  const plansToUpdate = db
    .prepare(
      `SELECT tp.id, tp.name, tp.student_id, CASE WHEN tp.person = 'dupla' AND s.partner_name IS NOT NULL AND s.partner_name != '' THEN s.partner_name ELSE s.full_name END full_name, tp.review_date, tp.end_date, tp.status
       FROM training_plans tp JOIN students s ON s.id = tp.student_id
       WHERE s.status = 'ativo' AND (
         (tp.status = 'entregue' AND ((tp.review_date IS NOT NULL AND tp.review_date <= ? AND (tp.delivered_at IS NULL OR tp.delivered_at < tp.review_date)) OR (tp.end_date IS NOT NULL AND tp.end_date <= ? AND (tp.delivered_at IS NULL OR tp.delivered_at < tp.end_date))))
         OR tp.status IN ('rascunho','revisao','vencido'))`
    )
    .all(planLimit, planLimit)
    .map((x) => {
      const due = ['entregue', 'vencido'].includes(x.status) ? [x.review_date, x.end_date].filter(Boolean).sort()[0] || null : null;
      return { ...x, due, expired: x.status === 'vencido' || (!!due && due < t), days_overdue: due && due < t ? Math.round((new Date(t) - new Date(due)) / 86400000) : 0 };
    })
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));

  const studentsWithoutPlan = db
    .prepare(
      `SELECT s.id, s.full_name FROM students s WHERE s.status = 'ativo'
       AND NOT EXISTS (SELECT 1 FROM training_plans tp WHERE tp.student_id = s.id AND tp.status <> 'encerrado')`
    )
    .all();

  const tasks = db.prepare(`SELECT id, title, due_date, priority FROM tasks WHERE status = 'pendente' ORDER BY due_date IS NULL, due_date`).all();
  const overdueEvents = db
    .prepare(`SELECT id, title, type, start_at FROM events WHERE status = 'pendente' AND feed_id IS NULL AND start_at < ? ORDER BY start_at`)
    .all(toLocal(new Date()));
  const checkinsToReview = db
    .prepare(`SELECT c.id, c.date, c.student_id, s.full_name FROM checkins c JOIN students s ON s.id = c.student_id WHERE c.status = 'pendente' ORDER BY c.date`)
    .all();

  return {
    leadsNoReply,
    stalledNegotiations,
    renewals,
    pendingAssessments,
    reassessments,
    plansToUpdate,
    studentsWithoutPlan,
    tasks,
    overdueTasks: tasks.filter((x) => x.due_date && x.due_date < t),
    overdueEvents,
    checkinsToReview,
    billing: billingBoard(t, 7),
  };
}

// ---------- Dashboard ----------
export function dashboard(period = 'mensal') {
  if (!['semanal', 'mensal', 'trimestral', 'anual'].includes(period)) period = 'mensal';
  const { start, end } = periodRange(period);
  const monthRange = periodRange('mensal');
  const p = pendencies();
  const byCat = Object.fromEntries(
    db.prepare(`SELECT category, COUNT(*) c FROM students WHERE status = 'ativo' GROUP BY category`).all().map((r) => [r.category, r.c])
  );
  const m = rangeMetrics(start, end);

  const series = buckets(period, period === 'anual' ? 5 : 12).map((b) => {
    const r = {
      label: b.label,
      active: activeAt(b.end),
      new_students: one('SELECT COUNT(*) FROM students WHERE start_date BETWEEN ? AND ?', b.start, b.end),
      leads: one('SELECT COUNT(*) FROM leads WHERE entry_date BETWEEN ? AND ?', b.start, b.end),
      conversions: one('SELECT COUNT(*) FROM leads WHERE closed_at BETWEEN ? AND ?', b.start, b.end),
    };
    r.conversion_rate = r.leads ? Math.round((r.conversions / r.leads) * 1000) / 10 : 0;
    return r;
  });

  const origins = db
    .prepare(`SELECT COALESCE(source,'nao_informado') source, COUNT(*) c FROM students WHERE status <> 'arquivado' GROUP BY 1 ORDER BY c DESC`)
    .all()
    .map((r) => ({ label: r.source === 'nao_informado' ? 'Não informado' : optionLabel(SOURCES, r.source), value: r.c }));

  return {
    period,
    range: { start, end },
    kpis: {
      active_students: one(`SELECT COUNT(*) FROM students WHERE status = 'ativo'`),
      new_students_month: one('SELECT COUNT(*) FROM students WHERE start_date BETWEEN ? AND ?', monthRange.start, monthRange.end),
      new_students_period: m.new_students,
      presencial: byCat.presencial || 0,
      online: byCat.online || 0,
      performance: byCat.performance || 0,
      reabilitacao: byCat.reabilitacao || 0,
      leads_received: m.leads_received,
      leads_negotiation: one(`SELECT COUNT(*) FROM leads WHERE stage = 'negociacao'`),
      proposals_sent: m.proposals_sent,
      conversions: m.conversions,
      conversion_rate: m.conversion_rate,
      renewals_soon: p.renewals.length,
      payments_overdue: p.billing.filter((b) => b.situation === 'vencido').length,
      payments_due_soon: p.billing.filter((b) => b.situation === 'vencendo').length,
      payments_received_month: p.billing.filter((b) => b.paid && b.due_date.slice(0, 7) === today().slice(0, 7)).reduce((a, b) => a + b.amount, 0),
      payments_open_month: p.billing.filter((b) => !b.paid && b.due_date.slice(0, 7) === today().slice(0, 7)).reduce((a, b) => a + b.amount, 0),
      pending_assessments: p.pendingAssessments.length,
      pending_reassessments: p.reassessments.length,
      plans_to_update: p.plansToUpdate.length,
      plans_expired: p.plansToUpdate.filter((x) => x.expired).length,
      plans_expiring: p.plansToUpdate.filter((x) => x.due && !x.expired && x.due <= addDays(today(), 7)).length,
      pending_tasks: p.tasks.length,
      overdue_tasks: p.overdueTasks.length,
    },
    series,
    distribution: CATEGORIES.map(([k, label]) => ({ label, value: byCat[k] || 0 })),
    origins,
    funnel: LEAD_STAGES.map(([k, label]) => ({ key: k, label, value: one('SELECT COUNT(*) FROM leads WHERE stage = ?', k) })),
    pendencies: p,
  };
}

// ---------- Indicadores com comparação de períodos ----------
export function indicators({ from, to, compareFrom, compareTo }) {
  const current = rangeMetrics(from, to);
  const previous = compareFrom && compareTo ? rangeMetrics(compareFrom, compareTo) : null;
  const salesBySource = db
    .prepare(`SELECT source, COUNT(*) c FROM leads WHERE closed_at BETWEEN ? AND ? GROUP BY source ORDER BY c DESC`)
    .all(from, to)
    .map((r) => ({ label: optionLabel(SOURCES, r.source), value: r.c }));
  const leadsBySource = db
    .prepare(`SELECT source, COUNT(*) c FROM leads WHERE entry_date BETWEEN ? AND ? GROUP BY source ORDER BY c DESC`)
    .all(from, to)
    .map((r) => ({ label: optionLabel(SOURCES, r.source), value: r.c }));
  const p = pendencies();
  const snapshot = {
    active_students: one(`SELECT COUNT(*) FROM students WHERE status = 'ativo'`),
    inactive_students: one(`SELECT COUNT(*) FROM students WHERE status IN ('inativo','pausado','cancelado')`),
    pending_reassessments: p.reassessments.length,
    overdue_tasks: p.overdueTasks.length + p.overdueEvents.length,
  };
  const monthly = buckets('mensal', 12, to).map((b) => ({ label: b.label, ...rangeMetrics(b.start, b.end) }));
  return { current, previous, snapshot, salesBySource, leadsBySource, monthly };
}

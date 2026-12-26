import { protocolDocx, protocolPdf } from '../protocol-export.js';
import express from 'express';
import { db, audit, getSettings } from '../db.js';
import { HttpError, create, update, getOne, today, registerStudentPayment } from '../crud.js';
import { requireModule, requireRole, canAccess } from '../auth.js';
import { dashboard, indicators, pendencies, addDays } from '../metrics.js';
import { assessmentPdf, monthlyPdf, exportStudentData } from '../reports.js';
import { evolutionPdf, evolutionData, evolutionOpts } from '../evolution-report.js';
import { CONSULTING_STEPS } from '../../shared/schema.js';
import { billingBoard } from '../student-billing.js';

const r = express.Router();
const brd = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : 'nenhum');
const id = (req, name = 'id') => {
  const v = Number(req.params[name]);
  if (!Number.isInteger(v)) throw new HttpError(400, 'Identificador inválido.');
  return v;
};

// ---------- Dashboard e indicadores ----------
r.get('/dashboard', requireModule('dashboard'), (req, res) => res.json(dashboard(req.query.period)));
r.get('/pendencies', requireModule('dashboard'), (req, res) => res.json(pendencies()));
r.get('/indicators', requireModule('indicadores'), (req, res) => {
  const { from, to, compareFrom, compareTo } = req.query;
  if (!from || !to) throw new HttpError(400, 'Informe o período.');
  res.json(indicators({ from, to, compareFrom, compareTo }));
});

// ---------- CRM: converter lead em aluno ----------
r.post('/leads/:id/convert', requireModule('crm', 'editar'), requireModule('alunos', 'cadastrar'), (req, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id(req));
  if (!lead) throw new HttpError(404, 'Lead não encontrado.');
  if (lead.student_id) throw new HttpError(400, 'Este lead já foi convertido em aluno.');
  const body = req.body || {};
  const tx = db.transaction(() => {
    const history = db.prepare('SELECT date, summary FROM lead_interactions WHERE lead_id = ? ORDER BY date').all(lead.id);
    const student = create(
      'students',
      {
        full_name: lead.name,
        phone: lead.phone,
        email: lead.email,
        category: body.category || lead.modality_interest,
        program_id: body.program_id,
        cycle_weeks: body.cycle_weeks,
        goal: lead.goal,
        start_date: body.start_date || today(),
        contract_end_date: body.contract_end_date,
        follow_type: body.category === 'online' || lead.modality_interest === 'online' ? 'online' : 'presencial',
        source: lead.source,
        status: 'ativo',
        technical_notes: [lead.notes, lead.instagram && `Instagram: ${lead.instagram}`].filter(Boolean).join('\n') || null,
        lead_id: lead.id,
      },
      req.user,
      { includeSystem: true }
    );
    update('leads', lead.id, { stage: 'fechado', student_id: student.id }, req.user, { includeSystem: true, summary: 'Lead convertido em aluno' });
    // Histórico de conversas segue para a comunicação do aluno.
    for (const h of history) create('communications', { student_id: student.id, date: h.date, type: 'contato', summary: `[Comercial] ${h.summary}`, status: 'resolvido' }, req.user);
    // Consultoria online: criada automaticamente pela integração do cadastro do aluno (crud.syncConsultingFor).
    return student;
  });
  res.status(201).json(tx());
});

// ---------- Alunos ----------
r.get('/students/:id/history', requireModule('alunos'), (req, res) => {
  res.json(db.prepare('SELECT id, at, user_name, entity, action, summary FROM audit_log WHERE student_id = ? ORDER BY id DESC LIMIT 500').all(id(req)));
});
r.post('/students/:id/payment', requireModule('alunos', 'editar'), (req, res) => {
  res.json(registerStudentPayment(id(req), req.user, req.body?.paid_date || today()));
});
r.post('/students/:id/renew', requireModule('alunos', 'editar'), (req, res) => {
  const sid = id(req);
  const s = db.prepare('SELECT * FROM students WHERE id = ?').get(sid);
  if (!s) throw new HttpError(404, 'Aluno não encontrado.');
  const { contract_end_date, cycle_weeks, program_id } = req.body || {};
  if (!contract_end_date) throw new HttpError(400, 'Informe a nova data de término.', { contract_end_date: 'Obrigatório.' });
  if (s.contract_end_date && contract_end_date <= s.contract_end_date) throw new HttpError(400, 'A nova data deve ser posterior ao término atual.', { contract_end_date: 'Deve ser posterior ao término atual.' });
  const out = update('students', sid, { contract_end_date, cycle_weeks: cycle_weeks ?? s.cycle_weeks, program_id: program_id ?? s.program_id, status: 'ativo' }, req.user, { summary: 'Renovação registrada' });
  db.prepare(`UPDATE consulting SET end_date = ?, updated_at = datetime('now') WHERE student_id = ? AND status = 'ativo'`).run(contract_end_date, sid);
  audit({ user: req.user, entity: 'students', entityId: sid, studentId: sid, action: 'renewal', summary: `Renovação até ${contract_end_date}` });
  res.json(out);
});
r.get('/students/:id/export', requireRole('admin'), (req, res) => {
  const data = exportStudentData(id(req));
  audit({ user: req.user, entity: 'students', entityId: data.student.id, studentId: data.student.id, action: 'export', summary: 'Exportação de dados pessoais (LGPD)' });
  res.setHeader('Content-Disposition', `attachment; filename="dados-aluno-${data.student.id}.json"`);
  res.json(data);
});
// Anonimização (direito à eliminação — LGPD). Mantém registros técnicos sem identificação pessoal.
r.post('/students/:id/anonymize', requireRole('admin'), (req, res) => {
  const sid = id(req);
  const s = db.prepare('SELECT * FROM students WHERE id = ?').get(sid);
  if (!s) throw new HttpError(404, 'Aluno não encontrado.');
  if ((req.body || {}).confirm !== 'ANONIMIZAR') throw new HttpError(400, 'Confirmação inválida.');
  db.transaction(() => {
    db.prepare(
      `UPDATE students SET full_name = ?, birth_date = NULL, phone = NULL, email = NULL, technical_notes = NULL,
       partner_name = NULL, partner_birth_date = NULL, partner_phone = NULL, partner_email = NULL, status = 'arquivado',
       inactive_since = COALESCE(inactive_since, ?), updated_at = datetime('now') WHERE id = ?`
    ).run(`Aluno anonimizado #${sid}`, today(), sid);
    if (s.lead_id) db.prepare(`UPDATE leads SET name = ?, phone = NULL, email = NULL, instagram = NULL, notes = NULL WHERE id = ?`).run(`Lead anonimizado #${s.lead_id}`, s.lead_id);
    db.prepare(`UPDATE users SET active = 0, token_version = token_version + 1 WHERE student_id = ?`).run(sid);
    db.prepare(`UPDATE audit_log SET before_json = NULL, after_json = NULL WHERE student_id = ?`).run(sid);
  })();
  audit({ user: req.user, entity: 'students', entityId: sid, studentId: sid, action: 'anonymize', summary: 'Dados pessoais anonimizados (LGPD)' });
  res.json({ ok: true });
});

// ---------- Avaliações: comparação ----------
r.get('/students/:id/assessments/compare', requireModule('avaliacoes'), (req, res) => {
  const sid = id(req);
  const P = req.query.pessoa === 'dupla' ? " AND person = 'dupla'" : " AND (person IS NULL OR person != 'dupla')";
  const rows = db.prepare(`SELECT id, date, type, metrics FROM assessments WHERE student_id = ?${P} AND status = 'realizada' ORDER BY date, id`).all(sid);
  const assessments = rows.map((r) => ({ ...r, metrics: JSON.parse(r.metrics || '[]') }));
  const names = [];
  for (const a of assessments) for (const m of a.metrics) {
    const k = `${m.name}${m.side ? ` (${m.side})` : ''}`;
    if (!names.includes(k)) names.push(k);
  }
  const matrix = names.map((k) => ({
    metric: k,
    unit: assessments.flatMap((a) => a.metrics).find((m) => `${m.name}${m.side ? ` (${m.side})` : ''}` === k)?.unit || '',
    values: assessments.map((a) => a.metrics.find((m) => `${m.name}${m.side ? ` (${m.side})` : ''}` === k)?.value ?? null),
  }));
  res.json({ assessments: assessments.map(({ metrics, ...a }) => a), matrix });
});

// ---------- Relatórios PDF ----------
r.get('/reports/assessment/:id', requireModule('avaliacoes'), (req, res) => assessmentPdf(res, id(req), req.query.compare ? Number(req.query.compare) : null, req.query.obs));
r.get('/reports/protocol/:id/pdf', requireModule('avaliacoes'), (req, res) => protocolPdf(res, id(req)));
r.get('/reports/protocol/:id/docx', requireModule('avaliacoes'), async (req, res) => protocolDocx(res, id(req)));
r.get('/reports/monthly/:id', requireModule('evolucao'), (req, res) => monthlyPdf(res, id(req), req.query.month, req.query.obs, req.query.pessoa));
r.get('/reports/evolution/:id', requireModule('evolucao'), (req, res) => evolutionPdf(res, id(req), req.query));
r.get('/reports/evolution/:id/resumo', requireModule('evolucao'), (req, res) => { const d = evolutionData(id(req), req.query.from, req.query.to, evolutionOpts(req.query)); res.json({ from: d.from, to: d.to, assessments: d.assessments, fisica: d.fisCount, postural: !!d.posture, indicators: d.indicators.length, checkins: d.checkins, adherence: d.adherence, scoresImproved: d.scores.filter((x) => x.first != null && x.last != null && x.last > x.first).length, measures: d.measures.length, plan: d.plan?.name || null, indicatorNames: d.indicators.map((i) => i.metric), measureNames: d.compare ? d.compare.rows.map((r) => r.name) : d.measures.map((m) => m.name), scores: d.scores.length, checkinAnswers: d.checkinRows.filter((c) => c.sono || c.energia || c.alimentacao || c.dor).length, months: d.checkinMonths.length, fisList: d.fisList, assessList: d.assessList, anamnese: d.anamnese ? d.anamnese.date : null, conclusions: d.conclusions.length, compare: d.compare ? d.compare.dates.length : 0 }); });

// ---------- Treinamentos ----------
r.post('/training_plans/:id/duplicate', requireModule('treinamentos'), (req, res) => {
  const plan = getOne('training_plans', id(req));
  if (!plan) throw new HttpError(404, 'Programa não encontrado.');
  const body = req.body || {};
  const tx = db.transaction(() => {
    const copy = create(
      'training_plans',
      {
        student_id: body.student_id || plan.student_id,
        name: body.name || `${plan.name} (cópia)`,
        phase: body.phase ?? plan.phase,
        objective: plan.objective,
        cycle_weeks: plan.cycle_weeks,
        start_date: body.start_date || today(),
        status: 'rascunho',
        notes: plan.notes,
      },
      req.user
    );
    const items = db.prepare('SELECT * FROM plan_exercises WHERE plan_id = ?').all(plan.id);
    for (const it of items) {
      const { id: _i, plan_id: _p, created_at: _c, updated_at: _u, ...rest } = it;
      create('plan_exercises', { ...rest, plan_id: copy.id }, req.user);
    }
    return copy;
  });
  res.status(201).json(tx());
});
r.get('/training_plans/:id/history', requireModule('treinamentos'), (req, res) => {
  const pid = id(req);
  res.json(
    db
      .prepare(
        `SELECT id, at, user_name, entity, action, summary, before_json, after_json FROM audit_log
         WHERE (entity = 'training_plans' AND entity_id = ?)
            OR (entity IN ('plan_exercises', 'training_logs') AND (json_extract(after_json, '$.plan_id') = ? OR json_extract(before_json, '$.plan_id') = ?))
         ORDER BY id DESC LIMIT 300`
      )
      .all(pid, pid, pid)
  );
});

// ---------- Consultoria ----------
r.post('/consulting/:id/step', requireModule('consultoria', 'editar'), (req, res) => {
  const step = Number(req.body?.step);
  if (!(step >= 1 && step <= CONSULTING_STEPS.length)) throw new HttpError(400, 'Etapa inválida.');
  res.json(update('consulting', id(req), { step }, req.user, { summary: `Consultoria: etapa "${CONSULTING_STEPS[step - 1]}"` }));
});
r.get('/consulting-board', requireModule('consultoria'), (req, res) => {
  const s = getSettings();
  const t = today();
  const rows = db
    .prepare(
      `SELECT c.*, COALESCE(c.end_date, s.contract_end_date) end_date, s.full_name, s.phone, s.email, s.status student_status, p.name program_name, tp.name plan_name,
        (SELECT MAX(date) FROM checkins k WHERE k.student_id = c.student_id) last_checkin,
        (SELECT COUNT(*) FROM checkins k WHERE k.student_id = c.student_id AND k.status = 'pendente') checkins_pending,
        (SELECT MAX(date) FROM assessments a WHERE a.student_id = c.student_id AND a.status = 'realizada') last_assessment,
        EXISTS (SELECT 1 FROM anamneses an WHERE an.student_id = c.student_id) has_anamnese,
        COALESCE(tp.id, (SELECT id FROM training_plans x WHERE x.student_id = c.student_id ORDER BY COALESCE(x.delivered_at, x.start_date, x.created_at) DESC LIMIT 1)) plan_ref
       FROM consulting c JOIN students s ON s.id = c.student_id
       LEFT JOIN programs p ON p.id = c.program_id
       LEFT JOIN training_plans tp ON tp.id = c.current_plan_id
       WHERE c.status = 'ativo' ORDER BY s.full_name`
    )
    .all();
  const board = rows.map((c) => {
    const alerts = [];
    const freq = c.checkin_frequency_days || Number(s.checkin_overdue_days);
    if (c.step >= 9) {
      const ref = c.last_checkin || c.start_date;
      if (addDays(ref, freq) < t) alerts.push(`Check-in atrasado (último: ${brd(c.last_checkin)})`);
    }
    if (c.checkins_pending) alerts.push(`${c.checkins_pending} check-in(s) aguardando análise`);
    if (c.step < 8 && addDays(c.start_date, 14) < t) alerts.push('Programa ainda não entregue após 14 dias');
    if (c.step >= 5 && !c.has_anamnese) alerts.push('Anamnese não registrada');
    if (c.next_reassessment && c.next_reassessment <= addDays(t, 7)) alerts.push(`Reavaliação em ${brd(c.next_reassessment)}`);
    if (c.end_date && c.end_date <= addDays(t, Number(s.renewal_warning_days))) alerts.push(`Contrato termina em ${brd(c.end_date)}`);
    // Resumo simples para a lista: um selo (situação) + datas principais.
    const plan = c.plan_ref ? db.prepare('SELECT name, status, delivered_at, start_date, end_date, review_date FROM training_plans WHERE id = ?').get(c.plan_ref) : null;
    const planEnd = plan ? plan.end_date || plan.review_date || null : null;
    const nextCheckin = addDays(c.last_checkin || c.start_date, freq);
    const flags = [];
    const red = (k, l) => flags.push({ k, l, tone: 'danger' });
    const amber = (k, l) => flags.push({ k, l, tone: 'warn' });
    const started = !!plan || c.step >= 9;
    if (started && nextCheckin < t) red('ck_atrasado', 'Check-in atrasado');
    if (!plan && addDays(c.start_date, 14) < t) red('sem_treino', 'Sem treino entregue');
    if (planEnd && planEnd < t) red('treino_vencido', 'Treino vencido');
    if (c.end_date && c.end_date < t) red('contrato_vencido', 'Contrato vencido');
    if (c.checkins_pending) amber('analisar', 'Analisar check-in');
    if (planEnd && planEnd >= t && planEnd <= addDays(t, 7)) amber('treino_vencendo', 'Trocar treino');
    if (c.end_date && c.end_date >= t && c.end_date <= addDays(t, Number(s.renewal_warning_days))) amber('contrato_vencendo', 'Renovar contrato');
    if (c.next_reassessment && c.next_reassessment <= addDays(t, 7)) amber('reavaliacao', 'Reavaliação');
    return {
      ...c, has_anamnese: !!c.has_anamnese, alerts,
      plan_name: plan?.name || c.plan_name || null, plan_delivered: plan?.delivered_at || plan?.start_date || null, plan_end: planEnd,
      next_checkin: started ? nextCheckin : null, flags,
    };
  });
  res.json(board);
});

// ---------- Checklists ----------
export function periodKey(freq, date = today()) {
  if (freq === 'diario') return date;
  if (freq === 'mensal') return date.slice(0, 7);
  if (freq === 'trimestral') return `T${date.slice(0, 4)}-${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`;
  if (freq === 'atendimento') return 'atendimento'; // checklist do atendimento em andamento; reiniciado manualmente
  const d = new Date(date + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return 'S' + d.toISOString().slice(0, 10);
}
r.get('/checklist-runs', requireModule('tarefas'), (req, res) => {
  const date = req.query.date || today();
  const lists = db.prepare('SELECT * FROM checklists ORDER BY id').all();
  res.json(
    lists.map((l) => {
      const key = periodKey(l.frequency, date);
      const run = db.prepare('SELECT done FROM checklist_runs WHERE checklist_id = ? AND period_key = ?').get(l.id, key);
      return { ...l, items: JSON.parse(l.items || '[]'), period_key: key, done: run ? JSON.parse(run.done) : [] };
    })
  );
});
r.put('/checklist-runs/:id', requireModule('tarefas'), (req, res) => {
  const cid = id(req);
  const { period_key, done } = req.body || {};
  if (!period_key || !Array.isArray(done)) throw new HttpError(400, 'Dados inválidos.');
  db.prepare(
    `INSERT INTO checklist_runs (checklist_id, period_key, done) VALUES (?, ?, ?)
     ON CONFLICT(checklist_id, period_key) DO UPDATE SET done = excluded.done, updated_at = datetime('now')`
  ).run(cid, period_key, JSON.stringify(done.map(Number).filter(Number.isInteger)));
  res.json({ ok: true });
});

// ---------- Agenda integrada ----------
r.get('/agenda', requireModule('agenda'), (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) throw new HttpError(400, 'Informe o período.');
  // Cada empresa vê só a sua agenda.
  const business = /^[a-z]+$/.test(req.query.business || '') ? req.query.business : null;
  const bw = business ? 'AND e.business = ?' : '';
  const bp = business ? [business] : [];
  const events = db
    .prepare(
      `SELECT e.*, s.full_name student_name, l.name lead_name FROM events e
       LEFT JOIN students s ON s.id = e.student_id LEFT JOIN leads l ON l.id = e.lead_id
       WHERE substr(e.start_at,1,10) BETWEEN ? AND ? ${bw} ORDER BY e.start_at`
    )
    .all(from, to, ...bp);
  // Itens derivados de outros módulos (somente leitura na agenda). Leads, alunos, avaliações e treinos são da Gika Treinadora.
  const gika = !business || business === 'gika';
  const derived = [
    ...(!gika ? [] : db
      .prepare(`SELECT id, name, next_contact_date d, next_action FROM leads WHERE stage NOT IN ('fechado','perdido') AND next_contact_date BETWEEN ? AND ?`)
      .all(from, to)
      .map((l) => ({ key: `lead-${l.id}`, date: l.d, type: 'retorno_comercial', title: `Retorno: ${l.name}${l.next_action ? ` — ${l.next_action}` : ''}`, link: `/crm?lead=${l.id}` }))),
    ...(!gika ? [] : db
      .prepare(`SELECT id, full_name, contract_end_date d FROM students WHERE status = 'ativo' AND contract_end_date BETWEEN ? AND ?`)
      .all(from, to)
      .map((s) => ({ key: `ren-${s.id}`, date: s.d, type: 'renovacao', title: `Renovação: ${s.full_name}`, link: `/alunos/${s.id}` }))),
    ...(!gika ? [] : db
      .prepare(
        `SELECT a.id, a.next_reassessment d, s.full_name, s.id sid FROM assessments a JOIN students s ON s.id = a.student_id
         WHERE s.status = 'ativo' AND a.next_reassessment BETWEEN ? AND ?
         AND a.id = (SELECT a2.id FROM assessments a2 WHERE a2.student_id = s.id ORDER BY a2.date DESC, a2.id DESC LIMIT 1)`
      )
      .all(from, to)
      .map((a) => ({ key: `rea-${a.id}`, date: a.d, type: 'reavaliacao', title: `Reavaliação prevista: ${a.full_name}`, link: `/alunos/${a.sid}?tab=avaliacoes` }))),
    ...(!gika ? [] : db
      .prepare(`SELECT tp.id, tp.name, tp.review_date d, s.full_name, s.id sid FROM training_plans tp JOIN students s ON s.id = tp.student_id WHERE tp.status = 'entregue' AND tp.review_date BETWEEN ? AND ?`)
      .all(from, to)
      .map((p) => ({ key: `plan-${p.id}`, date: p.d, type: 'entrega', title: `Atualizar treino: ${p.full_name} (${p.name})`, link: `/treinamentos?plan=${p.id}` }))),
    ...db
      .prepare(`SELECT id, title, due_date d FROM tasks WHERE status = 'pendente' AND due_date BETWEEN ? AND ? ${business ? 'AND business = ?' : ''}`)
      .all(from, to, ...bp)
      .map((t) => ({ key: `task-${t.id}`, date: t.d, type: 'tarefa', title: `Tarefa: ${t.title}`, link: '/tarefas' })),
  ];
  res.json({ events, derived });
});

// ---------- Escritório virtual: cada setor da Gika é um agente com a sua fila de trabalho ----------
/** Filas de pendências por agente (usadas no Escritório virtual e no "Para fechar" do CEO 360). */
function buildAgents(user) {
  const p = pendencies();
  const t = today();
  const todayEvents = db
    .prepare(
      `SELECT e.id, e.title, e.start_at, e.business, s.full_name student_name FROM events e LEFT JOIN students s ON s.id = e.student_id
       WHERE e.status = 'pendente' AND substr(e.start_at,1,10) = ? ORDER BY e.start_at`
    )
    .all(t);
  const hm = (s) => String(s).slice(11, 16);
  const money = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
  const item = (text, detail, link, urgent = false, due = null, biz = null) => ({ text, detail, link, urgent, due: due ? String(due).slice(0, 10) : null, biz });
  const BIZ = { grupo: 'Grupo', gika: 'Gika', gfit: 'GFIT', gamesoul: 'Game Soul', pessoal: 'Pessoal' };
  const billing = billingBoard(t, 7).filter((b) => b.situation === 'vencido' || b.situation === 'vencendo');
  const agents = [
    {
      key: 'comercial', module: 'crm', name: 'Bia', role: 'Comercial', link: '/crm',
      items: [
        ...p.leadsNoReply.map((l) => item(`Retornar ${l.name}`, l.reason, `/crm?lead=${l.id}`, true)),
        ...p.stalledNegotiations.map((l) => item(`Destravar negociação: ${l.name}`, `parada desde ${brd(l.stage_changed_at)}`, `/crm?lead=${l.id}`, true)),
      ],
    },
    {
      key: 'relacionamento', module: 'alunos', name: 'Rafa', role: 'Relacionamento', link: '/alunos',
      items: p.renewals.map((s) => item(`Renovação de ${s.full_name}`, `contrato até ${brd(s.contract_end_date)}`, `/alunos/${s.id}`, s.contract_end_date < t, s.contract_end_date)),
    },
    {
      key: 'financeiro', module: 'financeiro', name: 'Léo', role: 'Mensalidades Gika', link: '/gika',
      items: billing.map((b) => item(`${b.situation === 'vencido' ? 'Cobrar' : 'Lembrar'} ${b.full_name}`, `${money(b.amount)} · vence ${brd(b.due_date)}`, `/alunos/${b.student_id}`, b.situation === 'vencido', b.due_date)),
    },
    {
      key: 'avaliacoes', module: 'alunos', name: 'Ana', role: 'Avaliações', link: '/alunos',
      items: [
        // Só avaliações com data marcada (os alunos sem avaliação cadastrada não entram na fila).
        ...p.pendingAssessments.filter((s) => s.scheduled).map((s) => item(`Avaliar ${s.full_name}`, `agendada ${brd(s.scheduled)}`, `/alunos/${s.id}?tab=avaliacoes`, s.scheduled < t, s.scheduled)),
        ...p.reassessments.map((s) => item(`Reavaliar ${s.full_name}`, `prevista ${brd(s.due)}`, `/alunos/${s.id}?tab=avaliacoes`, s.due < t, s.due)),
      ],
    },
    {
      key: 'treinos', module: 'treinamentos', name: 'Téo', role: 'Treinos', link: '/treinamentos',
      // Só o que está no Kanban de treinos: em montagem, em revisão, vencidos ou perto de vencer.
      items: [
        ...p.plansToUpdate.map((x) => item(`${['entregue', 'vencido'].includes(x.status) ? 'Atualizar' : 'Finalizar'} treino de ${x.full_name}`, x.due ? `vence ${brd(x.due)}` : 'em montagem', `/treinamentos?plan=${x.id}`, x.expired, x.due)),
      ],
    },
    {
      key: 'consultoria', module: 'consultoria', name: 'Clara', role: 'Consultoria online', link: '/consultoria',
      items: p.checkinsToReview.map((c) => item(`Analisar check-in de ${c.full_name}`, `enviado ${brd(c.date)}`, '/consultoria', c.date < addDays(t, -2))),
    },
    {
      key: 'agenda', module: 'agenda', name: 'Sol', role: 'Secretaria', link: '/agenda',
      items: [
        ...p.overdueEvents.map((e) => item(`Atrasado: ${e.title}`, brd(e.start_at), '/agenda', true, e.start_at)),
        ...todayEvents.map((e) => item(`${hm(e.start_at)} ${e.title}`, e.student_name || 'hoje', '/agenda', false, e.start_at, e.business)),
      ],
    },
    // ---- Agentes do grupo inteiro ----
    {
      key: 'ceo', module: 'estrategia', name: 'Cora', role: 'CEO 360', link: '/estrategia',
      items: db.prepare(`SELECT id, business, title, progress, due_date, status FROM goals WHERE status IN ('aberta','atrasada') AND due_date IS NOT NULL AND due_date <= ? ORDER BY due_date LIMIT 40`).all(addDays(t, 30))
        .map((g) => item(`Meta: ${g.title}`, `${BIZ[g.business] || g.business || ''} · ${g.progress || 0}% · prazo ${brd(g.due_date)}`, `/estrategia?empresa=${g.business}`, g.status === 'atrasada' || g.due_date < t, g.due_date, g.business)),
    },
    {
      key: 'marketing', module: 'marketing', name: 'Mel', role: 'Marketing', link: '/marketing',
      items: db.prepare(`SELECT id, business, title, date, status FROM marketing_items WHERE status <> 'publicado' AND date IS NOT NULL AND date <= ? ORDER BY date LIMIT 40`).all(addDays(t, 7))
        .map((m) => item(`${m.status === 'ideia' ? 'Produzir' : m.status === 'agendado' ? 'Conferir publicação' : 'Finalizar'}: ${m.title}`, `${BIZ[m.business] || m.business || ''} · ${brd(m.date)}`, `/marketing?empresa=${m.business}`, m.date < t, m.date, m.business)),
    },
    {
      key: 'financeiro_grupo', module: 'financeiro', name: 'Nina', role: 'Financeiro do grupo', link: '/financeiro?empresa=grupo',
      items: db.prepare(`SELECT id, business, kind, description, amount, due_date FROM finance_entries WHERE (paid IS NULL OR paid = 0) AND student_id IS NULL AND due_date <= ? ORDER BY due_date LIMIT 60`).all(addDays(t, 7))
        .map((f) => item(`${f.kind === 'receita' ? 'Receber' : 'Pagar'}: ${f.description}`, `${BIZ[f.business] || f.business} · ${money(f.amount)} · ${f.due_date < t ? 'venceu' : 'vence'} ${brd(f.due_date)}`, `/financeiro?empresa=${f.business}`, f.due_date < t, f.due_date, f.business)),
    },
    {
      key: 'gfit', module: 'gfit_clientes', name: 'Gui', role: 'GFIT Trainer', link: '/gfit-assinantes',
      items: [
        ...db.prepare(`SELECT id, name FROM gfit_customers WHERE status = 'inadimplente' ORDER BY name`).all().map((c) => item(`Cobrar ${c.name}`, 'assinatura inadimplente', '/gfit-assinantes', true)),
        ...db.prepare(`SELECT id, name, start_date FROM gfit_customers WHERE status = 'trial' ORDER BY start_date`).all().map((c) => item(`Converter teste: ${c.name}`, c.start_date ? `em teste desde ${brd(c.start_date)}` : 'em teste', '/gfit-assinantes')),
        ...db.prepare(`SELECT id, name, renewal_date FROM gfit_customers WHERE status = 'ativo' AND renewal_date IS NOT NULL AND renewal_date <= ? ORDER BY renewal_date`).all(addDays(t, 7)).map((c) => item(`Renovação de ${c.name}`, `${brd(c.renewal_date)}`, '/gfit-assinantes', c.renewal_date < t, c.renewal_date)),
      ],
    },
    {
      key: 'gamesoul', module: 'gs_pedidos', name: 'Duda', role: 'Game Soul Sports', link: '/gamesoul-pedidos',
      items: [
        ...db.prepare(`SELECT o.id, o.customer, o.status, o.date, p.name product FROM gs_orders o LEFT JOIN gs_products p ON p.id = o.product_id WHERE o.status IN ('novo','pago') ORDER BY o.date`).all()
          .map((o) => item(`${o.status === 'novo' ? 'Confirmar pagamento' : 'Enviar pedido'}: ${o.customer}`, `${o.product || 'pedido'} · ${brd(o.date)}`, '/gamesoul-pedidos', o.date < addDays(t, -2))),
        ...db.prepare(`SELECT id, name, stock, min_stock FROM gs_products WHERE status = 'ativo' AND min_stock > 0 AND stock <= min_stock ORDER BY stock`).all()
          .map((g) => item(`Repor estoque: ${g.name}`, `${g.stock} em estoque (mínimo ${g.min_stock})`, '/gamesoul-produtos', g.stock <= 0)),
      ],
    },
  ].filter((a) => canAccess(user, a.module));
  const AGENT_BIZ = { comercial: 'gika', relacionamento: 'gika', financeiro: 'gika', avaliacoes: 'gika', treinos: 'gika', consultoria: 'gika', agenda: 'grupo', gfit: 'gfit', gamesoul: 'gamesoul' };
  for (const a of agents) for (const it of a.items) if (!it.biz) it.biz = AGENT_BIZ[a.key] || 'grupo';
  return { agents, t };
}

r.get('/escritorio-virtual', (req, res, next) => (canAccess(req.user, 'agentes') || canAccess(req.user, 'escritorio_virtual') ? next() : requireModule('agentes')(req, res, next)), (req, res) => {
  const { agents, t } = buildAgents(req.user);

  const feed = req.user.role === 'admin'
    ? db.prepare(`SELECT id, at, user_name, entity, action, summary FROM audit_log WHERE user_id IS NOT NULL ORDER BY id DESC LIMIT 12`).all()
    : db.prepare(`SELECT id, at, user_name, entity, action, summary FROM audit_log WHERE user_id = ? ORDER BY id DESC LIMIT 12`).all(req.user.id);
  res.json({ agents, feed, today: t });
});

// ---------- Para fechar + Foco do dia (CEO 360) ----------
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
const focusOf = (userId, date) => db.prepare('SELECT id, text, business, link, source, done FROM daily_focus WHERE user_id = ? AND date = ? ORDER BY id').all(userId, date).map((f) => ({ ...f, done: !!f.done }));

r.get('/para-fechar', (req, res) => {
  migrateFocus();
  const { agents, t } = buildAgents(req.user);
  const week = addDays(t, 7);
  const items = [];
  const ACTION = { comercial: 'Responder', relacionamento: 'Renovar', financeiro: 'Cobrar', avaliacoes: 'Avaliar', treinos: 'Abrir treino', consultoria: 'Analisar', agenda: 'Ver agenda', ceo: 'Ver meta', marketing: 'Abrir', financeiro_grupo: 'fin', gfit: 'Abrir', gamesoul: 'Abrir' };
  for (const a of agents) {
    for (const it of a.items) {
      const when = it.due && it.due < t ? 'atrasado' : it.due === t ? 'hoje' : !it.due && it.urgent ? 'atrasado' : !it.due ? 'hoje' : it.due <= week ? 'semana' : null;
      if (!when) continue;
      const action = ACTION[a.key] === 'fin' ? (it.text.startsWith('Receber') ? 'Receber' : 'Pagar') : ACTION[a.key] || 'Abrir';
      items.push({ key: `${a.key}:${it.link}:${it.text}`, text: it.text, detail: it.detail, link: it.link, business: it.biz, when, source: 'auto', area: a.role, action });
    }
  }
  // Assinaturas que cobram nos próximos 7 dias.
  if (canAccess(req.user, 'financeiro')) {
    try {
      for (const s of db.prepare(`SELECT id, business, name, amount, next_charge FROM subscriptions WHERE status = 'ativa' AND next_charge IS NOT NULL AND next_charge <= ? ORDER BY next_charge`).all(week)) {
        items.push({ key: `sub:${s.id}`, text: `Assinatura ${s.name} cobra R$ ${Number(s.amount || 0).toFixed(2).replace('.', ',')}`, detail: `${s.next_charge < t ? 'venceu' : 'cobra'} ${brd(s.next_charge)}`, link: `/financeiro?empresa=${s.business}&aba=assinaturas`, business: s.business, when: s.next_charge < t ? 'atrasado' : s.next_charge === t ? 'hoje' : 'semana', source: 'auto', area: 'Assinaturas', action: 'Ver assinatura' });
      }
    } catch { /* tabela ainda não existe */ }
  }
  // Os afazeres anotados com a Sol (lista pessoal da semana).
  const DAYIDX = { seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6, dom: 0 };
  const todayIdx = new Date(`${t}T12:00:00Z`).getUTCDay();
  for (const w of db.prepare(`SELECT id, text, day, priority, amount, week FROM weekly_todos WHERE user_id = ? AND done = 0 ORDER BY id`).all(req.user.id)) {
    const urgent = w.priority === 'urgente';
    const when = urgent || (w.day && DAYIDX[w.day] === todayIdx) ? 'hoje' : 'semana';
    items.push({ key: `todo:${w.id}`, todo_id: w.id, text: w.text, detail: w.amount ? `R$ ${Number(w.amount).toFixed(2).replace('.', ',')}` : (w.priority === 'contas' ? 'conta' : null), link: null, business: w.priority === 'contas' ? 'pessoal' : null, when, source: 'sol', area: 'Anotado com a Sol' });
  }
  const hidden = new Set(db.prepare('SELECT key FROM hidden_pending WHERE user_id = ?').all(req.user.id).map((h) => h.key));
  for (let i = items.length - 1; i >= 0; i--) if (items[i].source === 'auto' && hidden.has(items[i].key)) items.splice(i, 1);
  const focus = focusOf(req.user.id, t);
  const counts = { hoje: 0, semana: 0, atrasado: 0 };
  for (const it of items) counts[it.when] += 1;
  counts.semana += counts.hoje; // "Esta semana" inclui o de hoje
  res.json({ today: t, focus, items, counts });
});

r.post('/foco', (req, res) => {
  migrateFocus();
  const t = today();
  const text = String(req.body?.text || '').trim().slice(0, 200);
  if (!text) throw new HttpError(400, 'Escreva a prioridade.');
  const cur = focusOf(req.user.id, t);
  if (cur.length >= 3) throw new HttpError(400, 'O foco do dia já tem 3 prioridades. Conclua ou tire uma antes.');
  if (req.body?.source && cur.some((f) => f.source === req.body.source)) throw new HttpError(400, 'Esse item já está no foco do dia.');
  db.prepare('INSERT INTO daily_focus (user_id, date, text, business, link, source) VALUES (?,?,?,?,?,?)').run(req.user.id, t, text, req.body?.business || null, req.body?.link || null, req.body?.source || null);
  res.status(201).json(focusOf(req.user.id, t));
});
r.patch('/foco/:id', (req, res) => {
  migrateFocus();
  const row = db.prepare('SELECT * FROM daily_focus WHERE id = ? AND user_id = ?').get(id(req), req.user.id);
  if (!row) throw new HttpError(404, 'Prioridade não encontrada.');
  if (req.body?.text !== undefined) {
    const text = String(req.body.text || '').trim().slice(0, 200);
    if (!text) throw new HttpError(400, 'Escreva a prioridade.');
    db.prepare('UPDATE daily_focus SET text = ? WHERE id = ?').run(text, row.id);
    if (req.body?.done === undefined) return res.json(focusOf(req.user.id, row.date));
  }
  const done = !!req.body?.done;
  db.prepare('UPDATE daily_focus SET done = ? WHERE id = ?').run(done ? 1 : 0, row.id);
  // Prioridade que veio da lista da Sol: marca lá também.
  const m = /^todo:(\d+)$/.exec(row.source || '');
  if (m) db.prepare('UPDATE weekly_todos SET done = ?, done_at = ? WHERE id = ? AND user_id = ?').run(done ? 1 : 0, done ? new Date().toISOString() : null, Number(m[1]), req.user.id);
  res.json(focusOf(req.user.id, row.date));
});
// Ocultar uma pendência automática do "Para fechar" (volta se a situação mudar).
r.post('/para-fechar/ocultar', (req, res) => {
  migrateFocus();
  const key = String(req.body?.key || '').slice(0, 400);
  if (!key) throw new HttpError(400, 'Item inválido.');
  db.prepare('INSERT OR IGNORE INTO hidden_pending (user_id, key) VALUES (?, ?)').run(req.user.id, key);
  res.status(204).end();
});
r.delete('/foco/:id', (req, res) => {
  migrateFocus();
  db.prepare('DELETE FROM daily_focus WHERE id = ? AND user_id = ?').run(id(req), req.user.id);
  res.status(204).end();
});

export default r;

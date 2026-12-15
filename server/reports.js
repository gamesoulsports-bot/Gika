import PDFDocument from 'pdfkit';
import { db, getSettings } from './db.js';
import { deserialize, HttpError } from './crud.js';
import { CATEGORIES, optionLabel } from '../shared/schema.js';

const BRAND = '#0F3D3E';
const MUTED = '#5B6770';
const br = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');

export function startDoc(res, filename, title, student) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: title, Author: getSettings().business_name } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  doc.pipe(res);
  doc.rect(0, 0, doc.page.width, 70).fill(BRAND);
  doc.fillColor('#fff').fontSize(18).font('Helvetica-Bold').text(getSettings().business_name.toUpperCase(), 50, 22);
  doc.fontSize(10).font('Helvetica').text(title, 50, 44);
  doc.fillColor('#000').moveDown(3);
  doc.y = 90;
  doc.fontSize(14).font('Helvetica-Bold').text(student.full_name);
  doc.fontSize(9).font('Helvetica').fillColor(MUTED);
  const age = student.birth_date ? Math.floor((Date.now() - new Date(student.birth_date)) / 31557600000) + ' anos' : null;
  doc.text(
    [optionLabel(CATEGORIES, student.category), student.sport, age, `Início: ${br(student.start_date)}`].filter(Boolean).join('  ·  ')
  );
  doc.fillColor('#000').moveDown(1);
  return doc;
}

export function section(doc, title) {
  if (doc.y > doc.page.height - 120) doc.addPage();
  doc.moveDown(0.6);
  doc.fontSize(11).font('Helvetica-Bold').fillColor(BRAND).text(title.toUpperCase());
  doc.moveTo(50, doc.y + 2).lineTo(doc.page.width - 50, doc.y + 2).strokeColor('#D5DBDF').stroke();
  doc.moveDown(0.4).fillColor('#000').font('Helvetica').fontSize(10);
}

export function field(doc, label, value) {
  if (!value) return;
  if (doc.y > doc.page.height - 90) doc.addPage();
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text(label);
  doc.font('Helvetica').fontSize(10).fillColor('#000').text(String(value));
  doc.moveDown(0.4);
}

export function table(doc, headers, rows, widths) {
  const x0 = 50;
  const draw = (cells, bold) => {
    if (doc.y > doc.page.height - 80) doc.addPage();
    const y = doc.y;
    let x = x0;
    let h = 0;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
    cells.forEach((c, i) => {
      doc.text(String(c ?? '—'), x + 3, y + 3, { width: widths[i] - 6 });
      h = Math.max(h, doc.y - y);
      x += widths[i];
    });
    doc.y = y + h + 4;
    doc.moveTo(x0, doc.y - 1).lineTo(x0 + widths.reduce((a, b) => a + b, 0), doc.y - 1).strokeColor('#E3E7EA').stroke();
  };
  draw(headers, true);
  rows.forEach((r) => draw(r));
  doc.x = x0;
  doc.moveDown(0.5);
}

export function footer(doc) {
  doc.moveDown(1.5);
  doc.fontSize(8).fillColor(MUTED).text(
    'Documento de registro e acompanhamento profissional de treinamento. Não constitui diagnóstico médico. ' +
      'Dados pessoais tratados conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).',
    { align: 'left' }
  );
  doc.text(`Emitido em ${new Date().toLocaleString('pt-BR')}`);
}

const fmtNum = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR'));
const diff = (a, b) => (a == null || b == null ? '—' : (b - a > 0 ? '+' : '') + fmtNum(Math.round((b - a) * 100) / 100));

// Segundo cadastro (dupla): mesmos dados do contrato, com nome e contatos da segunda pessoa.
const asPerson = (st, dupla) => (dupla && st?.partner_name ? { ...st, full_name: st.partner_name, birth_date: st.partner_birth_date, phone: st.partner_phone, email: st.partner_email, goal: st.partner_goal ?? st.goal } : st);

export function assessmentPdf(res, assessmentId, compareId, obs) {
  const a = deserialize('assessments', db.prepare('SELECT * FROM assessments WHERE id = ?').get(assessmentId));
  if (!a) throw new HttpError(404, 'Avaliação não encontrada.');
  const student = asPerson(db.prepare('SELECT * FROM students WHERE id = ?').get(a.student_id), a.person === 'dupla');
  let base = null;
  if (compareId) base = deserialize('assessments', db.prepare('SELECT * FROM assessments WHERE id = ? AND student_id = ?').get(compareId, a.student_id));
  else
    base = deserialize(
      'assessments',
      db.prepare(`SELECT * FROM assessments WHERE student_id = ? AND ${a.person === 'dupla' ? "person = 'dupla'" : "(person IS NULL OR person != 'dupla')"} AND status = 'realizada' AND id <> ? AND date <= ? ORDER BY date ASC, id ASC LIMIT 1`).get(a.student_id, a.id, a.date)
    );

  const doc = startDoc(res, `avaliacao-${a.id}.pdf`, `Relatório de ${a.type === 'inicial' ? 'avaliação inicial' : 'reavaliação'} — ${br(a.date)}`, student);
  section(doc, 'Avaliação física e funcional');
  field(doc, 'Objetivos', a.goals);
  field(doc, 'Limitações funcionais', a.functional_limitations);
  field(doc, 'Mobilidade', a.mobility);
  field(doc, 'Estabilidade', a.stability);
  field(doc, 'Força', a.strength);
  field(doc, 'Controle motor', a.motor_control);
  field(doc, 'Testes específicos da modalidade', a.specific_tests);

  if (a.metrics.length) {
    section(doc, base ? `Medições — comparação com ${br(base.date)}` : 'Medições');
    if (base) {
      const baseMap = new Map(base.metrics.map((m) => [`${m.name}|${m.side}`, m]));
      table(
        doc,
        ['Teste / medida', 'Lado', br(base.date), br(a.date), 'Variação'],
        a.metrics.map((m) => {
          const b = baseMap.get(`${m.name}|${m.side}`);
          return [m.name, m.side || '—', b ? `${fmtNum(b.value)} ${b.unit}` : '—', `${fmtNum(m.value)} ${m.unit}`, b ? diff(b.value, m.value) : '—'];
        }),
        [170, 50, 85, 85, 105]
      );
    } else {
      table(doc, ['Teste / medida', 'Lado', 'Resultado'], a.metrics.map((m) => [m.name, m.side || '—', `${fmtNum(m.value)} ${m.unit}`]), [250, 70, 175]);
    }
  }
  section(doc, 'Observações técnicas');
  field(doc, 'Observações', a.notes || '—');
  field(doc, 'Próxima reavaliação', a.next_reassessment ? br(a.next_reassessment) : null);
  const obsTxt = String(obs || '').replace(/\r/g, '').trim().slice(0, 3000);
  if (obsTxt) {
    section(doc, 'Observações da treinadora');
    doc.font('Helvetica-Oblique').fontSize(10.5).fillColor('#222').text(obsTxt, { lineGap: 2 });
    doc.font('Helvetica').fillColor('#000').moveDown(0.5);
  }
  footer(doc);
  doc.end();
}

export function monthlyPdf(res, studentId, month, obs, pessoa) {
  const dupla = pessoa === 'dupla';
  const P = dupla ? " AND person = 'dupla'" : " AND (person IS NULL OR person != 'dupla')";
  if (!/^\d{4}-\d{2}$/.test(month || '')) throw new HttpError(400, 'Informe o mês no formato AAAA-MM.');
  const student = asPerson(db.prepare('SELECT * FROM students WHERE id = ?').get(studentId), dupla);
  if (!student) throw new HttpError(404, 'Aluno não encontrado.');
  const from = `${month}-01`;
  const to = `${month}-31`;
  const [y, m] = month.split('-');
  const doc = startDoc(res, `acompanhamento-${student.id}-${month}.pdf`, `Relatório mensal de acompanhamento — ${m}/${y}`, student);

  const sessions = db.prepare(`SELECT COUNT(*) c FROM events WHERE student_id = ? AND type = 'treino' AND status = 'concluido' AND substr(start_at,1,10) BETWEEN ? AND ?`).get(studentId, from, to).c;
  const missed = db.prepare(`SELECT COUNT(*) c FROM events WHERE student_id = ? AND type = 'treino' AND status = 'cancelado' AND substr(start_at,1,10) BETWEEN ? AND ?`).get(studentId, from, to).c;
  const checkins = db.prepare(`SELECT * FROM checkins WHERE student_id = ?${P} AND date BETWEEN ? AND ? ORDER BY date`).all(studentId, from, to);
  section(doc, 'Frequência');
  const done = checkins.reduce((s, c) => s + (c.sessions_done || 0), 0);
  const planned = checkins.reduce((s, c) => s + (c.sessions_planned || 0), 0);
  field(doc, 'Sessões presenciais concluídas', `${sessions}${missed ? ` (${missed} cancelada(s))` : ''}`);
  if (checkins.length) field(doc, 'Sessões relatadas nos check-ins', planned ? `${done} de ${planned} (${Math.round((done / planned) * 100)}%)` : String(done));

  const progress = db.prepare(`SELECT * FROM progress WHERE student_id = ?${P} AND date BETWEEN ? AND ? ORDER BY metric, date`).all(studentId, from, to);
  if (progress.length) {
    section(doc, 'Evolução no período');
    const byMetric = new Map();
    for (const p of progress) {
      if (!byMetric.has(p.metric)) byMetric.set(p.metric, []);
      byMetric.get(p.metric).push(p);
    }
    table(
      doc,
      ['Indicador', 'Primeiro registro', 'Último registro', 'Variação'],
      [...byMetric.entries()].map(([k, arr]) => {
        const f = arr[0];
        const l = arr[arr.length - 1];
        return [k, `${fmtNum(f.value)} ${f.unit || ''} (${br(f.date)})`, `${fmtNum(l.value)} ${l.unit || ''} (${br(l.date)})`, diff(f.value, l.value)];
      }),
      [165, 120, 120, 90]
    );
    const notes = progress.filter((p) => p.notes || p.feedback || p.difficulties);
    notes.forEach((p) => field(doc, `${br(p.date)} — ${p.metric}`, [p.feedback && `Feedback: ${p.feedback}`, p.difficulties && `Dificuldades: ${p.difficulties}`, p.notes].filter(Boolean).join('\n')));
  }
  if (checkins.length) {
    section(doc, 'Check-ins');
    checkins.forEach((c) =>
      field(
        doc,
        `${br(c.date)}${c.effort != null ? ` — esforço ${c.effort}/10` : ''}`,
        [c.feedback && `Feedback: ${c.feedback}`, c.difficulties && `Dificuldades: ${c.difficulties}`, c.adjustments && `Ajustes: ${c.adjustments}`].filter(Boolean).join('\n') || '—'
      )
    );
  }
  const assessments = db.prepare(`SELECT * FROM assessments WHERE student_id = ?${P} AND status = 'realizada' AND date BETWEEN ? AND ?`).all(studentId, from, to);
  if (assessments.length) {
    section(doc, 'Avaliações realizadas');
    assessments.forEach((a) => field(doc, `${br(a.date)} — ${a.type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'}`, a.notes || 'Ver relatório de avaliação.'));
  }
  const plan = db.prepare(`SELECT * FROM training_plans WHERE student_id = ? AND status = 'entregue' ORDER BY start_date DESC LIMIT 1`).get(studentId);
  section(doc, 'Treinamento atual');
  field(doc, 'Programa', plan ? `${plan.name}${plan.phase ? ` — fase ${plan.phase}` : ''}` : 'Nenhum programa entregue.');
  if (plan?.review_date) field(doc, 'Próxima revisão', br(plan.review_date));
  const obsTxt = String(obs || '').replace(/\r/g, '').trim().slice(0, 3000);
  if (obsTxt) {
    section(doc, 'Observações da treinadora');
    doc.font('Helvetica-Oblique').fontSize(10.5).fillColor('#222').text(obsTxt, { lineGap: 2 });
    doc.font('Helvetica').fillColor('#000').moveDown(0.5);
  }
  footer(doc);
  doc.end();
}

/** Exportação completa dos dados de um aluno (portabilidade — LGPD art. 18). */
export function exportStudentData(studentId) {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
  if (!student) throw new HttpError(404, 'Aluno não encontrado.');
  const by = (t, col = 'student_id') => db.prepare(`SELECT * FROM ${t} WHERE ${col} = ?`).all(studentId);
  const plans = by('training_plans');
  return {
    exported_at: new Date().toISOString(),
    student,
    anamneses: by('anamneses'),
    assessments: by('assessments'),
    training_plans: plans.map((p) => ({ ...p, items: db.prepare('SELECT pi.*, e.name exercise FROM plan_exercises pi JOIN exercises e ON e.id = pi.exercise_id WHERE plan_id = ?').all(p.id) })),
    consulting: by('consulting'),
    checkins: by('checkins'),
    progress: by('progress'),
    events: by('events'),
    communications: by('communications'),
    documents: by('documents').map(({ stored_name, ...d }) => d),
  };
}

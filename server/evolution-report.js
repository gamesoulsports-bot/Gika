// "Resumo da evolução": PDF para entregar ao aluno, juntando a jornada dele num período —
// avaliações (primeira x última), testes de movimento (notas 0–3), postura, indicadores, check-ins e treino atual.
import { db } from './db.js';
import { deserialize, HttpError } from './crud.js';
import { PROTOCOLS } from '../shared/protocols.js';
import { field, footer, section, startDoc, table } from './reports.js';

const BRAND = '#0F3D3E';
const GOLD = '#E8C547';
const MUTED = '#5B6770';
const GREEN = '#2F8F4E';
const br = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const num = (v) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }));
const signed = (d) => (d > 0 ? '+' : '') + num(Math.round(d * 100) / 100);
// Respostas do check-in do aluno: ficam no texto do feedback como "• <pergunta> <resposta>".
const CK_ITEMS = (() => {
  const items = (PROTOCOLS.checkin?.sections || []).flatMap((x) => x.items);
  return ['sono', 'energia', 'alimentacao', 'dor'].map((id) => ({ id, label: items.find((i) => i.id === id)?.label })).filter((i) => i.label);
})();
function checkinAnswers(feedback) {
  const out = {};
  const lines = String(feedback || '').split('\n');
  for (const it of CK_ITEMS) {
    const ln = lines.find((l) => l.startsWith(`• ${it.label} `));
    if (ln) out[it.id] = ln.slice(it.label.length + 3).replace(/\s*\(.*\)\s*$/, '').trim();
  }
  return out;
}
const clean = (s, n = 1500) => String(s || '').replace(/\r/g, '').trim().slice(0, n);

/** Dados do resumo (também usados na prévia da tela). */
export function evolutionData(studentId, from, to, opts = {}) {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
  if (!student) throw new HttpError(404, 'Aluno não encontrado.');
  const f = /^\d{4}-\d{2}-\d{2}$/.test(from || '') ? from : (student.start_date || '2000-01-01');
  const t = /^\d{4}-\d{2}-\d{2}$/.test(to || '') ? to : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  if (f > t) throw new HttpError(400, 'A data inicial precisa ser antes da final.');

  const assessments = db.prepare(`SELECT * FROM assessments WHERE student_id = ? AND status = 'realizada' AND date BETWEEN ? AND ? ORDER BY date, id`).all(studentId, f, t).map((a) => deserialize('assessments', a));
  const assessList = assessments.map((a) => ({ id: a.id, date: a.date, type: a.type }));
  const pickA = Array.isArray(opts.avaliacoes) ? assessments.filter((a) => opts.avaliacoes.includes(a.id)) : assessments.slice();
  assessments.length = 0; assessments.push(...pickA);
  const firstA = assessments[0] || null;
  const lastA = assessments.length > 1 ? assessments[assessments.length - 1] : null;
  const measures = [];
  if (firstA && lastA) {
    const base = new Map((firstA.metrics || []).map((m) => [`${m.name}|${m.side || ''}`, m]));
    for (const m of lastA.metrics || []) {
      const b = base.get(`${m.name}|${m.side || ''}`);
      if (b && b.value != null && m.value != null) measures.push({ name: m.name + (m.side ? ` (${m.side})` : ''), unit: m.unit || '', first: Number(b.value), last: Number(m.value) });
    }
  } else if (firstA) {
    for (const m of firstA.metrics || []) if (m.value != null) measures.push({ name: m.name + (m.side ? ` (${m.side})` : ''), unit: m.unit || '', first: Number(m.value), last: null });
  }

  // Comparação entre avaliações (até 4: a primeira e as 3 mais recentes escolhidas).
  const cmpA = assessments.length > 4 ? [assessments[0], ...assessments.slice(-3)] : assessments;
  const cmpRows = new Map();
  cmpA.forEach((a, i) => {
    for (const m of a.metrics || []) {
      if (m.value == null || m.value === '') continue;
      const k = `${m.name}${m.side ? ` (${m.side})` : ''}`;
      if (!cmpRows.has(k)) cmpRows.set(k, { name: k, unit: m.unit || '', vals: cmpA.map(() => null) });
      cmpRows.get(k).vals[i] = Number(m.value);
    }
  });
  const compare = cmpA.length > 1 ? { dates: cmpA.map((a) => a.date), rows: [...cmpRows.values()] } : null;
  const conclusions = assessments.map((a) => ({
    date: a.date, type: a.type,
    items: [['Objetivos', a.goals], ['Limitações funcionais', a.functional_limitations], ['Mobilidade', a.mobility], ['Estabilidade', a.stability], ['Força', a.strength], ['Controle motor', a.motor_control], ['Testes específicos', a.specific_tests], ['Conclusão / observações', a.notes]]
      .filter(([, v]) => v && String(v).trim()),
  })).filter((c) => c.items.length);

  const prots = db.prepare(`SELECT * FROM protocols WHERE student_id = ? AND date BETWEEN ? AND ? ORDER BY date, id`).all(studentId, f, t).map((p) => deserialize('protocols', p));
  const fisAll = prots.filter((p) => p.kind === 'fisica');
  const fisList = fisAll.map((p) => ({ id: p.id, date: p.date }));
  const fis = Array.isArray(opts.fichas) ? fisAll.filter((p) => opts.fichas.includes(p.id)) : fisAll;
  // Até 4 fichas lado a lado: a primeira e as 3 mais recentes.
  const fisCols = fis.length > 4 ? [fis[0], ...fis.slice(-3)] : fis;
  const scores = [];
  for (const sec of PROTOCOLS.fisica.sections) {
    const it = sec.items.find((i) => i.type === 'score');
    if (!it || !fisCols.length) continue;
    const vals = fisCols.map((f) => { const v = (f.answers || {})[it.id]; return v === undefined || v === '' || v == null ? null : Number(v); });
    const obs = clean((fisCols[fisCols.length - 1].answers || {})[`${it.id}_obs`] || '', 300);
    if (vals.some((v) => v != null)) scores.push({ test: sec.title, vals, first: vals[0], last: vals.length > 1 ? vals[vals.length - 1] : null, obs });
  }
  const fisDates = fisCols.map((f) => f.date);
  // Anamnese: a ficha mais recente (protocolo novo ou ficha antiga).
  const anaP = db.prepare(`SELECT * FROM protocols WHERE student_id = ? AND kind = 'anamnese' ORDER BY date DESC, id DESC LIMIT 1`).get(studentId);
  let anamnese = null;
  if (anaP) {
    const ans = deserialize('protocols', anaP).answers || {};
    const skip = new Set(['nome', 'nascimento', 'email']);
    const rows = PROTOCOLS.anamnese.sections.flatMap((sec) => sec.items).filter((it) => !skip.has(it.id) && ans[it.id] != null && String(ans[it.id]).trim() !== '')
      .map((it) => [it.label, it.type === 'yesno' ? (ans[it.id] === true || ans[it.id] === 'sim' || ans[it.id] === 'Sim' ? 'Sim' : ans[it.id] === false ? 'Não' : String(ans[it.id])) : clean(ans[it.id], 800)]);
    anamnese = { date: anaP.date, rows };
  } else {
    const a = db.prepare('SELECT * FROM anamneses WHERE student_id = ? ORDER BY date DESC, id DESC LIMIT 1').get(studentId);
    if (a) anamnese = { date: a.date, rows: [['Objetivos', a.goals], ['Histórico esportivo', a.sport_history], ['Lesões', a.injury_history], ['Cirurgias', a.surgeries], ['Condições de saúde', a.health_conditions], ['Medicamentos', a.medications], ['Limitações funcionais', a.functional_limitations], ['Sintomas', a.symptoms], ['Rotina', a.routine], ['Observações', a.notes]].filter(([, v]) => v && String(v).trim()).map(([k, v]) => [k, clean(v, 800)]) };
  }
  if (anamnese && !anamnese.rows.length) anamnese = null;
  const pos = prots.filter((p) => p.kind === 'postural');
  const postureCount = (ans) => {
    let sim = 0, leve = 0;
    for (const sec of PROTOCOLS.postural.sections) for (const it of sec.items) {
      if (it.type !== 'choice') continue;
      if (ans?.[it.id] === 'Sim') sim++;
      else if (ans?.[it.id] === 'Levemente') leve++;
    }
    return { sim, leve };
  };
  const posture = pos.length ? {
    firstDate: pos[0].date, lastDate: pos.length > 1 ? pos[pos.length - 1].date : null,
    first: postureCount(pos[0].answers), last: pos.length > 1 ? postureCount(pos[pos.length - 1].answers) : null,
    devolutiva: (pos[pos.length - 1].answers || {}).devolutiva || null,
    items: (() => {
      const ans = pos[pos.length - 1].answers || {};
      const out = [];
      for (const sec of PROTOCOLS.postural.sections) for (const it of sec.items) {
        if (it.type === 'choice' && (ans[it.id] === 'Sim' || ans[it.id] === 'Levemente')) out.push([sec.title, it.label, ans[it.id], clean(ans[`${it.id}_obs`] || '', 200)]);
      }
      return out;
    })(),
  } : null;

  const progRows = db.prepare('SELECT metric, value, unit, date FROM progress WHERE student_id = ? AND date BETWEEN ? AND ? AND value IS NOT NULL ORDER BY metric, date, id').all(studentId, f, t);
  const byMetric = new Map();
  for (const p of progRows) { if (!byMetric.has(p.metric)) byMetric.set(p.metric, []); byMetric.get(p.metric).push(p); }
  const indicators = [...byMetric.entries()].map(([metric, arr]) => ({ metric, unit: arr[arr.length - 1].unit || '', points: arr.map((p) => ({ date: p.date, value: Number(p.value) })) }));

  const checkins = db.prepare('SELECT date, sessions_done, sessions_planned, effort, feedback FROM checkins WHERE student_id = ? AND date BETWEEN ? AND ? ORDER BY date').all(studentId, f, t);
  const done = checkins.reduce((s, c) => s + (c.sessions_done || 0), 0);
  const planned = checkins.reduce((s, c) => s + (c.sessions_planned || 0), 0);
  const efforts = checkins.map((c) => c.effort).filter((e) => e != null);
  const sessions = db.prepare(`SELECT COUNT(*) c FROM events WHERE student_id = ? AND type = 'treino' AND status = 'concluido' AND substr(start_at,1,10) BETWEEN ? AND ?`).get(studentId, f, t).c;
  const plans = db.prepare(`SELECT name, phase, start_date FROM training_plans WHERE student_id = ? AND status = 'entregue' AND (start_date IS NULL OR start_date <= ?) ORDER BY start_date DESC`).all(studentId, t);

  return {
    student, from: f, to: t,
    assessments: assessments.length, firstA, lastA, measures, scores, fisCount: fis.length, fisDates, fisList, assessList, compare, conclusions, anamnese, posture, indicators,
    checkins: checkins.length, sessionsDone: done, sessionsPlanned: planned, adherence: planned ? Math.round((done / planned) * 100) : null,
    effort: efforts.length ? Math.round((efforts.reduce((a, b) => a + b, 0) / efforts.length) * 10) / 10 : null,
    checkinMonths: (() => {
      const rows = checkins.map((c) => ({ ...c, ...checkinAnswers(c.feedback) }));
      const by = new Map();
      for (const r of rows) { const m = String(r.date).slice(0, 7); if (!by.has(m)) by.set(m, []); by.get(m).push(r); }
      const mode = (arr, k) => {
        const cnt = {};
        for (const r of arr) if (r[k]) cnt[r[k]] = (cnt[r[k]] || 0) + 1;
        const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
        return top ? top[0] : null;
      };
      return [...by.entries()].map(([m, arr]) => {
        const dn = arr.reduce((a, r) => a + (r.sessions_done || 0), 0);
        const pl = arr.reduce((a, r) => a + (r.sessions_planned || 0), 0);
        const ef = arr.map((r) => r.effort).filter((e) => e != null);
        const dores = arr.filter((r) => r.dor && r.dor !== 'Não').length;
        return { month: m, n: arr.length, done: dn, planned: pl, pct: pl ? Math.round((dn / pl) * 100) : null,
          effort: ef.length ? Math.round((ef.reduce((a, b) => a + b, 0) / ef.length) * 10) / 10 : null,
          sono: mode(arr, 'sono'), energia: mode(arr, 'energia'), alimentacao: mode(arr, 'alimentacao'),
          dor: arr.some((r) => r.dor) ? (dores ? `${dores} de ${arr.length}` : 'Sem dor') : null };
      });
    })(),
    checkinRows: checkins.map((c) => ({ date: c.date, done: c.sessions_done, planned: c.sessions_planned, effort: c.effort, ...checkinAnswers(c.feedback) })),
    presencial: sessions, plan: plans[0] || null, plansCount: plans.length,
  };
}

function sparkline(doc, points, x, y, w, h) {
  if (points.length < 2) return;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  doc.save().lineWidth(1.5).strokeColor(BRAND);
  points.forEach((p, i) => {
    const px = x + (i / (points.length - 1)) * w;
    const py = y + h - ((p.value - min) / span) * h;
    if (i === 0) doc.moveTo(px, py); else doc.lineTo(px, py);
  });
  doc.stroke();
  const last = points[points.length - 1];
  doc.circle(x + w, y + h - ((last.value - min) / span) * h, 2.5).fill(GOLD);
  doc.restore();
}

function highlight(doc, items) {
  // Faixa de destaques: até 4 números grandes.
  if (doc.y > doc.page.height - 140) doc.addPage();
  const y = doc.y + 4;
  const w = (doc.page.width - 100 - (items.length - 1) * 8) / items.length;
  items.forEach(([label, value], i) => {
    const x = 50 + i * (w + 8);
    doc.roundedRect(x, y, w, 52, 6).fill('#FBF7E6');
    doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(16).text(String(value), x + 8, y + 8, { width: w - 16 });
    doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(label, x + 8, y + 32, { width: w - 16 });
  });
  doc.fillColor('#000');
  doc.x = 50;
  doc.y = y + 62;
}

export const SECTIONS = ['destaques', 'mensagem', 'anamnese', 'testes', 'postura', 'medicoes', 'conclusao', 'indicadores', 'constancia', 'treino', 'objetivos'];
const listParam = (v, sep = ',') => (v == null ? null : String(v).split(sep).map((x) => x.trim()).filter(Boolean));

const idList = (v) => (v == null ? undefined : String(v).split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0));
export function evolutionOpts(q = {}) { return { fichas: idList(q.fichas), avaliacoes: idList(q.avaliacoes) }; }

export function evolutionPdf(res, studentId, q = {}) {
  const { from, to, msg, next, secoes, indicadores, medidas, checkins: ckParam, obsPostura, conclusao } = q;
  const checkinsOn = ckParam !== '0';
  const d = evolutionData(studentId, from, to, evolutionOpts(q));
  // O que entra no PDF: sem o parâmetro, tudo; com ele, só o que foi marcado.
  const want = listParam(secoes);
  const on = (k) => !want || want.includes(k);
  const pickInd = listParam(indicadores, '|');
  if (pickInd) d.indicators = d.indicators.filter((i) => pickInd.includes(i.metric));
  const pickMed = listParam(medidas, '|');
  if (pickMed) d.measures = d.measures.filter((m) => pickMed.includes(m.name));
  const doc = startDoc(res, `evolucao-${d.student.id}.pdf`, `Resumo da sua evolução — ${br(d.from)} a ${br(d.to)}`, d.student);

  const months = Math.max(1, Math.round((new Date(d.to) - new Date(d.from)) / (30.44 * 864e5)));
  const hl = [[`${months === 1 ? 'mês' : 'meses'} de acompanhamento`, months]];
  if (d.adherence != null) hl.push(['dos treinos planejados feitos', `${d.adherence}%`]);
  else if (d.presencial) hl.push(['treinos presenciais', d.presencial]);
  hl.push(['avaliações no período', d.assessments + d.fisCount + (d.posture ? 1 : 0)]);
  const improved = d.scores.filter((s) => s.first != null && s.last != null && s.last > s.first).length;
  if (improved) hl.push(['testes de movimento que melhoraram', improved]);
  else if (d.checkins) hl.push(['check-ins enviados', d.checkins]);
  if (on('destaques')) highlight(doc, hl.slice(0, 4));

  const message = clean(msg);
  if (message && on('mensagem')) {
    section(doc, 'Mensagem da sua treinadora');
    doc.font('Helvetica-Oblique').fontSize(10.5).fillColor('#222').text(message, { lineGap: 2 });
    doc.font('Helvetica').fillColor('#000').moveDown(0.5);
  }

  if (d.anamnese && on('anamnese')) {
    section(doc, `Anamnese — ${br(d.anamnese.date)}`);
    for (const [k, v] of d.anamnese.rows) field(doc, k, v);
  }

  if (d.scores.length && on('testes')) {
    const n = d.fisDates.length;
    section(doc, n > 1 ? 'Avaliação física — testes de movimento (nota de 0 a 3)' : 'Avaliação física — ponto de partida (nota de 0 a 3)');
    const colW = n > 1 ? Math.floor(150 / n) : 95;
    const head = ['Teste', ...d.fisDates.map(br), ...(n > 1 ? ['Resultado'] : [])];
    table(doc, head,
      d.scores.map((s) => [s.test, ...s.vals.map((v) => v ?? '—'),
        ...(n > 1 ? [s.first != null && s.last != null ? (s.last > s.first ? 'Melhorou' : s.last < s.first ? 'Atenção' : 'Manteve') : ''] : [])]),
      n > 1 ? [235, ...d.fisDates.map(() => colW), 495 - 235 - colW * n] : [400, 95]);
    const obs = d.scores.filter((s) => s.obs);
    if (obs.length) { for (const s of obs) field(doc, `Observação — ${s.test}`, s.obs); }
    doc.fontSize(8).fillColor(MUTED).text('0 = dor ao executar · 1 = não conseguiu · 2 = executou com alguma disfunção · 3 = completo, sem erros').fillColor('#000').moveDown(0.4);
  }

  const obsP = clean(obsPostura, 2000);
  if ((d.posture || obsP) && on('postura')) {
    section(doc, 'Avaliação postural');
    const p = d.posture;
    if (p) {
      const txt = (c) => `${c.sim} ponto(s) de atenção e ${c.leve} leve(s)`;
      field(doc, p.lastDate ? `${br(p.firstDate)} a ${br(p.lastDate)}` : br(p.firstDate), p.last ? `Início: ${txt(p.first)}.  Agora: ${txt(p.last)}.` : `${txt(p.first)}.`);
      if (p.items.length) table(doc, ['Região', 'Ponto observado', 'Resultado', 'Observação'], p.items.map(([a, b, c, o]) => [a, b, c, o || '—']), [100, 175, 70, 150]);
      if (p.devolutiva) field(doc, 'Devolutiva', clean(p.devolutiva, 2000));
    }
    if (obsP) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('OBSERVAÇÃO DA TREINADORA');
      doc.font('Helvetica-Oblique').fontSize(10.5).fillColor('#222').text(obsP, { lineGap: 2 });
      doc.font('Helvetica').fillColor('#000').moveDown(0.5);
    }
  }

  if (on('medicoes') && (d.compare || d.measures.length)) {
    if (d.compare) {
      const n = d.compare.dates.length;
      const keep = pickMed ? d.compare.rows.filter((r) => pickMed.includes(r.name)) : d.compare.rows;
      if (keep.length) {
        section(doc, 'Comparação entre avaliações');
        const colW = Math.floor(240 / n);
        table(doc, ['Medida', ...d.compare.dates.map(br), 'Variação'],
          keep.map((r) => {
            const f = r.vals.find((v) => v != null); const l = [...r.vals].reverse().find((v) => v != null);
            return [r.name, ...r.vals.map((v) => (v == null ? '—' : `${num(v)} ${r.unit}`)), f != null && l != null && r.vals.filter((v) => v != null).length > 1 ? signed(l - f) : '—'];
          }),
          [175, ...d.compare.dates.map(() => colW), 495 - 175 - colW * n]);
      }
    } else {
      section(doc, `Medições — ${br(d.firstA.date)}`);
      table(doc, ['Medida', 'Resultado'], d.measures.map((m) => [m.name, `${num(m.first)} ${m.unit}`]), [300, 195]);
    }
  }

  const concl = clean(conclusao, 3000);
  if ((d.conclusions.length || concl) && on('conclusao')) {
    section(doc, 'Conclusão das avaliações');
    for (const c of d.conclusions) {
      if (doc.y > doc.page.height - 100) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(10).fillColor(BRAND).text(`${c.type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'} — ${br(c.date)}`).fillColor('#000').moveDown(0.2);
      for (const [k, v] of c.items) field(doc, k, clean(v, 1500));
    }
    if (concl) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('CONCLUSÃO DA TREINADORA');
      doc.font('Helvetica-Oblique').fontSize(10.5).fillColor('#222').text(concl, { lineGap: 2 });
      doc.font('Helvetica').fillColor('#000').moveDown(0.5);
    }
  }

  if (d.indicators.length && on('indicadores')) {
    section(doc, 'Seus indicadores ao longo do tempo');
    for (const ind of d.indicators) {
      if (doc.y > doc.page.height - 90) doc.addPage();
      const y = doc.y;
      const first = ind.points[0], last = ind.points[ind.points.length - 1];
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#000').text(ind.metric, 50, y, { width: 200 });
      doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(ind.points.length > 1 ? `de ${num(first.value)} para ${num(last.value)} ${ind.unit}` : `${num(first.value)} ${ind.unit}`, 50, y + 14, { width: 200 });
      const delta = last.value - first.value;
      if (ind.points.length > 1) doc.fillColor(delta === 0 ? MUTED : GREEN).font('Helvetica-Bold').text(signed(delta), 260, y + 6, { width: 70 });
      sparkline(doc, ind.points, 345, y + 2, 200, 24);
      doc.fillColor('#000').font('Helvetica');
      doc.x = 50;
      doc.y = y + 36;
    }
  }

  if ((d.checkins || d.presencial) && on('constancia')) {
    section(doc, 'Constância');
    if (d.presencial) field(doc, 'Treinos presenciais concluídos', String(d.presencial));
    if (d.checkins) field(doc, 'Check-ins enviados', `${d.checkins}${d.sessionsPlanned ? ` · ${d.sessionsDone} de ${d.sessionsPlanned} treinos feitos (${d.adherence}%)` : ''}${d.effort != null ? ` · esforço médio ${num(d.effort)}/10` : ''}`);
    if (d.checkinMonths.length && checkinsOn) {
      doc.moveDown(0.3);
      if (doc.y > doc.page.height - 140) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('MÉDIA DOS CHECK-INS POR MÊS').fillColor('#000').font('Helvetica').moveDown(0.2);
      const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
      table(doc, ['Mês', 'Check-ins', 'Treinos feitos', 'Esforço', 'Sono', 'Energia', 'Alimentação', 'Dor'],
        d.checkinMonths.map((m) => [`${MES[Number(m.month.slice(5)) - 1]}/${m.month.slice(0, 4)}`, m.n, m.pct != null ? `${m.done}/${m.planned} (${m.pct}%)` : '—', m.effort != null ? `${num(m.effort)}/10` : '—', m.sono || '—', m.energia || '—', m.alimentacao || '—', m.dor || '—']),
        [55, 50, 80, 50, 55, 55, 70, 80]);
      doc.fontSize(8).fillColor(MUTED).text('Sono, energia e alimentação: resposta mais frequente no mês. Dor: em quantos check-ins o aluno relatou dor ou desconforto.').fillColor('#000').moveDown(0.3);
    }
  }

  if (on('treino')) {
    section(doc, 'Seu treino');
    field(doc, 'Programa atual', d.plan ? `${d.plan.name}${d.plan.phase ? ` — fase ${d.plan.phase}` : ''}` : 'Em preparação.');
    if (d.plansCount > 1) field(doc, 'Programas entregues no período', String(d.plansCount));
  }

  const nxt = clean(next);
  if (nxt && on('objetivos')) {
    section(doc, 'Próximos objetivos');
    nxt.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => doc.fontSize(10.5).text(`•  ${l.replace(/^[-•*]\s*/, '')}`, { lineGap: 2 }));
    doc.moveDown(0.4);
  }
  footer(doc);
  doc.end();
}

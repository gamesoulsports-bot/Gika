// Exporta os protocolos de avaliação (anamnese, física e postural) em PDF e em Word.
import { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { db, getSettings } from './db.js';
import { deserialize, HttpError } from './crud.js';
import { PROTOCOLS, answerText } from '../shared/protocols.js';
import { field, footer, section, startDoc, table } from './reports.js';

const br = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

function load(id) {
  const row = deserialize('protocols', db.prepare('SELECT * FROM protocols WHERE id = ?').get(id));
  if (!row) throw new HttpError(404, 'Protocolo não encontrado.');
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(row.student_id);
  if (!student) throw new HttpError(404, 'Aluno não encontrado.');
  const def = PROTOCOLS[row.kind];
  if (!def) throw new HttpError(400, 'Protocolo desconhecido.');
  return { row, student, def, a: row.answers || {} };
}

// Seções em linhas prontas: tabela (perguntas curtas) e textos longos.
function rowsOf(def, a) {
  const off = Array.isArray(a._excluded) ? a._excluded : [];
  return def.sections.filter((sec) => !off.includes(sec.title)).map((sec) => {
    const short = [];
    const long = [];
    for (const it of sec.items) {
      const txt = answerText(it, a[it.id], it.obs ? a[`${it.id}_obs`] : '');
      if (it.type === 'textarea') long.push([it.label, txt]);
      else short.push([it.label, txt]);
    }
    return { title: sec.title, short, long };
  });
}

export function protocolPdf(res, id) {
  const { row, student, def, a } = load(id);
  const doc = startDoc(res, `${slug(def.short)}_${slug(student.full_name)}.pdf`, `${def.title} — ${br(row.date)}`, student);
  for (const sec of rowsOf(def, a)) {
    section(doc, sec.title);
    if (sec.short.length) table(doc, ['Item', 'Resposta'], sec.short.map(([l, t]) => [l, t || '—']), [300, 195]);
    for (const [l, t] of sec.long) field(doc, l, t || '—');
  }
  if (row.notes) { section(doc, 'Observações'); field(doc, 'Observações', row.notes); }
  footer(doc);
  doc.end();
}

const cell = (text, opts = {}) => new TableCell({
  width: { size: opts.w || 50, type: WidthType.PERCENTAGE },
  shading: opts.head ? { fill: 'F3E9A8' } : undefined,
  children: [new Paragraph({ children: [new TextRun({ text: text || '', bold: !!opts.head, size: 20 })] })],
});

export async function protocolDocx(res, id) {
  const { row, student, def, a } = load(id);
  const kids = [
    new Paragraph({ children: [new TextRun({ text: (getSettings().business_name || '').toUpperCase(), bold: true, size: 20, color: '555555' })] }),
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: def.title.toUpperCase(), bold: true })] }),
    new Paragraph({ children: [new TextRun({ text: `Aluno(a): ${student.full_name}`, bold: true }), new TextRun({ text: `    Data: ${br(row.date)}` })] }),
    new Paragraph(''),
  ];
  for (const sec of rowsOf(def, a)) {
    kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: sec.title.toUpperCase(), bold: true })] }));
    if (sec.short.length) {
      kids.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ tableHeader: true, children: [cell('Item', { head: true, w: 60 }), cell('Resposta', { head: true, w: 40 })] }),
          ...sec.short.map(([l, t]) => new TableRow({ children: [cell(l, { w: 60 }), cell(t || '—', { w: 40 })] })),
        ],
      }));
    }
    for (const [l, t] of sec.long) {
      kids.push(new Paragraph({ spacing: { before: 160 }, children: [new TextRun({ text: l, bold: true, size: 20 })] }));
      for (const line of String(t || '—').split('\n')) kids.push(new Paragraph({ children: [new TextRun({ text: line, size: 22 })] }));
    }
    kids.push(new Paragraph(''));
  }
  if (row.notes) {
    kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: 'OBSERVAÇÕES', bold: true })] }));
    kids.push(new Paragraph(row.notes));
  }
  kids.push(new Paragraph({
    spacing: { before: 400 },
    border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' } },
    alignment: AlignmentType.LEFT,
    children: [new TextRun({ text: 'Documento de registro e acompanhamento profissional de treinamento. Não constitui diagnóstico médico.', size: 16, color: '777777' })],
  }));
  const buf = await Packer.toBuffer(new Document({ creator: getSettings().business_name || 'Gika', title: def.title, sections: [{ children: kids }] }));
  const name = `${slug(def.short)}_${slug(student.full_name)}_${row.date}.docx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(buf);
}

// Checklist de documentos e avaliações de cada aluno.
// Parte é automática (o que já está no sistema: protocolos, anamnese, avaliações, termo LGPD, arquivos);
// o resto a equipe marca à mão ("já tenho fora do sistema").
import express from 'express';
import { db, audit } from './db.js';
import { requireModule } from './auth.js';
import { HttpError } from './errors.js';

export const CHECK_ITEMS = [
  ['anamnese', 'Anamnese'],
  ['fisica', 'Avaliação física'],
  ['postural', 'Avaliação postural'],
  ['lgpd', 'Termo LGPD / consentimento'],
  ['contrato', 'Contrato assinado'],
  ['atestado', 'Atestado / liberação médica'],
  ['fotos', 'Fotos iniciais'],
  ['documento', 'Documento de identidade'],
];
const KEYS = CHECK_ITEMS.map(([k]) => k);

/** O que o sistema já sabe sozinho, para uma lista de alunos. */
function autoStatus(ids) {
  const out = Object.fromEntries(ids.map((id) => [id, {}]));
  if (!ids.length) return out;
  const qs = ids.map(() => '?').join(',');
  const set = (id, k, how) => { if (out[id] && !out[id][k]) out[id][k] = how; };
  for (const r of db.prepare(`SELECT student_id, kind, MAX(date) d FROM protocols WHERE student_id IN (${qs}) GROUP BY student_id, kind`).all(...ids)) set(r.student_id, r.kind, `ficha de ${r.d.split('-').reverse().join('/')}`);
  for (const r of db.prepare(`SELECT student_id, MAX(date) d, MAX(medical_clearance) mc FROM anamneses WHERE student_id IN (${qs}) GROUP BY student_id`).all(...ids)) {
    set(r.student_id, 'anamnese', `anamnese de ${String(r.d).split('-').reverse().join('/')}`);
    if (r.mc && /sim|liberad|apto/i.test(String(r.mc))) set(r.student_id, 'atestado', 'liberação na anamnese');
  }
  for (const r of db.prepare(`SELECT student_id, MAX(date) d FROM assessments WHERE student_id IN (${qs}) GROUP BY student_id`).all(...ids)) set(r.student_id, 'fisica', `avaliação de ${String(r.d).split('-').reverse().join('/')}`);
  for (const r of db.prepare(`SELECT id, lgpd_consent, lgpd_consent_date FROM students WHERE id IN (${qs})`).all(...ids)) {
    if (r.lgpd_consent) set(r.id, 'lgpd', r.lgpd_consent_date ? `aceito em ${r.lgpd_consent_date.split('-').reverse().join('/')}` : 'aceito');
  }
  for (const r of db.prepare(`SELECT student_id, category, title FROM documents WHERE student_id IN (${qs})`).all(...ids)) {
    const t = `${r.category} ${r.title}`.toLowerCase();
    if (r.category === 'anamnese') set(r.student_id, 'anamnese', 'arquivo anexado');
    if (r.category === 'avaliacao') set(r.student_id, /postur/.test(t) ? 'postural' : 'fisica', 'arquivo anexado');
    if (/contrato/.test(t)) set(r.student_id, 'contrato', 'arquivo anexado');
    if (/atestado|libera/.test(t)) set(r.student_id, 'atestado', 'arquivo anexado');
    if (/foto/.test(t)) set(r.student_id, 'fotos', 'arquivo anexado');
    if (/\b(rg|cpf|cnh|identidade|documento)\b/.test(t)) set(r.student_id, 'documento', 'arquivo anexado');
  }
  return out;
}

export function checklistFor(ids) {
  const auto = autoStatus(ids);
  const manual = {};
  if (ids.length) {
    for (const r of db.prepare(`SELECT student_id, item, done, note, updated_by, updated_at FROM student_checklist WHERE student_id IN (${ids.map(() => '?').join(',')})`).all(...ids)) {
      (manual[r.student_id] ||= {})[r.item] = r;
    }
  }
  return Object.fromEntries(ids.map((id) => {
    const items = CHECK_ITEMS.map(([k, label]) => {
      const a = auto[id][k];
      const m = manual[id]?.[k];
      const done = !!a || !!m?.done;
      return { key: k, label, done, source: a ? 'sistema' : m?.done ? 'manual' : null, how: a || (m?.done ? `marcado por ${m.updated_by || 'equipe'}` : null), note: m?.note || null };
    });
    return [id, { items, done: items.filter((i) => i.done).length, total: items.length }];
  }));
}

const r = express.Router();
r.use(requireModule('alunos'));

// Todos os alunos (ativos por padrão) com o checklist.
r.get('/', (req, res) => {
  const all = req.query.status === 'todos';
  const rows = db.prepare(`SELECT id, full_name, category, status FROM students WHERE ${all ? "status != 'arquivado'" : "status = 'ativo'"} ORDER BY full_name`).all();
  const map = checklistFor(rows.map((s) => s.id));
  res.json({ items: CHECK_ITEMS, students: rows.map((s) => ({ ...s, ...map[s.id] })) });
});

r.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM students WHERE id = ?').get(id)) throw new HttpError(404, 'Aluno não encontrado.');
  res.json(checklistFor([id])[id]);
});

// Marca / desmarca um item à mão.
r.put('/:id/:item', requireModule('alunos', 'editar'), (req, res) => {
  const id = Number(req.params.id);
  const item = String(req.params.item);
  if (!KEYS.includes(item)) throw new HttpError(400, 'Item do checklist inválido.');
  const st = db.prepare('SELECT id, full_name FROM students WHERE id = ?').get(id);
  if (!st) throw new HttpError(404, 'Aluno não encontrado.');
  const done = !!req.body?.done;
  const note = req.body?.note == null ? null : String(req.body.note).trim().slice(0, 200) || null;
  if (done || note) {
    db.prepare(`INSERT INTO student_checklist (student_id, item, done, note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, item) DO UPDATE SET done = excluded.done, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .run(id, item, done ? 1 : 0, note, req.user.name);
  } else {
    db.prepare('DELETE FROM student_checklist WHERE student_id = ? AND item = ?').run(id, item);
  }
  const label = CHECK_ITEMS.find(([k]) => k === item)[1];
  audit({ user: req.user, entity: 'students', entityId: id, studentId: id, action: 'update', summary: `Checklist: ${label} ${done ? 'marcado' : 'desmarcado'}` });
  res.json(checklistFor([id])[id]);
});

export default r;

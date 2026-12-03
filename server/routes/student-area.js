import express from 'express';
import path from 'node:path';
import { db, getSettings, UPLOAD_DIR } from '../db.js';
import { HttpError, create, deserialize } from '../crud.js';
import { requireRole } from '../auth.js';

// Área do aluno: cada rota usa somente o student_id do usuário autenticado.
const r = express.Router();
r.use(requireRole('aluno'), (req, res, next) => {
  if (getSettings().student_area_enabled !== 'true') throw new HttpError(403, 'A área do aluno não está habilitada.');
  if (!req.user.student_id) throw new HttpError(403, 'Usuário sem aluno vinculado.');
  next();
});

const sid = (req) => req.user.student_id;

r.get('/profile', (req, res) => {
  const s = db
    .prepare(`SELECT s.id, s.full_name, s.birth_date, s.phone, s.email, s.category, s.goal, s.sport, s.start_date, s.contract_end_date, s.frequency, p.name program_name FROM students s LEFT JOIN programs p ON p.id = s.program_id WHERE s.id = ?`)
    .get(sid(req));
  res.json(s);
});

r.get('/plans', (req, res) => {
  const plans = db.prepare(`SELECT id, name, phase, objective, start_date, end_date, notes FROM training_plans WHERE student_id = ? AND status = 'entregue' ORDER BY start_date DESC`).all(sid(req));
  res.json(
    plans.map((p) => ({
      ...p,
      items: db
        .prepare(`SELECT pi.week, pi.day_label, pi.position, pi.sets, pi.reps, pi.load, pi.duration, pi.rest, pi.notes, e.name, e.video_url FROM plan_items pi JOIN exercises e ON e.id = pi.exercise_id WHERE pi.plan_id = ? ORDER BY pi.week, pi.day_label, pi.position`)
        .all(p.id),
    }))
  );
});

r.get('/assessments', (req, res) => {
  res.json(
    db.prepare(`SELECT id, date, type, metrics, next_reassessment FROM assessments WHERE student_id = ? AND status = 'realizada' ORDER BY date DESC`).all(sid(req)).map((a) => deserialize('assessments', a))
  );
});

r.get('/checkins', (req, res) => {
  res.json(db.prepare('SELECT id, date, sessions_done, sessions_planned, effort, feedback, difficulties, status FROM checkins WHERE student_id = ? ORDER BY date DESC LIMIT 52').all(sid(req)));
});
r.post('/checkins', (req, res) => {
  const { sessions_done, sessions_planned, effort, feedback, difficulties } = req.body || {};
  res.status(201).json(create('checkins', { student_id: sid(req), sessions_done, sessions_planned, effort, feedback, difficulties, status: 'pendente' }, req.user));
});

r.get('/documents', (req, res) => {
  res.json(db.prepare(`SELECT id, title, category, original_name, created_at FROM documents WHERE student_id = ? AND visibility = 'aluno' ORDER BY id DESC`).all(sid(req)));
});
r.get('/documents/:id/file', (req, res) => {
  const d = db.prepare(`SELECT * FROM documents WHERE id = ? AND student_id = ? AND visibility = 'aluno'`).get(Number(req.params.id), sid(req));
  if (!d) throw new HttpError(404, 'Documento não encontrado.');
  res.download(path.join(UPLOAD_DIR, d.stored_name), d.original_name);
});

export default r;

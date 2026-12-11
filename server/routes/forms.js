// Link para o aluno preencher um protocolo (ex.: anamnese) sozinho, sem login.
// O link é pessoal, vale 30 dias e só pode ser enviado uma vez; a resposta entra na ficha do aluno.
import crypto from 'node:crypto';
import express from 'express';
import { db, getSettings } from '../db.js';
import { create, HttpError } from '../crud.js';
import { requireModule } from '../auth.js';
import { PROTOCOLS } from '../../shared/protocols.js';

let ready = false;
function ensureTable() {
  if (ready) return;
  ready = true;
  db.exec(`
  CREATE TABLE IF NOT EXISTS student_form_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    protocol_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_form_links_student ON student_form_links(student_id);
`);
}

export const STUDENT_FORMS = ['anamnese']; // protocolos que o próprio aluno pode preencher
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function linkByToken(token) {
  ensureTable();
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(String(token || ''))) return null;
  const l = db.prepare('SELECT * FROM student_form_links WHERE token_hash = ?').get(hash(token));
  if (!l) return null;
  const student = db.prepare('SELECT id, full_name, email, birth_date FROM students WHERE id = ?').get(l.student_id);
  return student ? { ...l, student } : null;
}
const isExpired = (l) => l.expires_at < new Date().toISOString();

// ---------- Equipe (logada): gerar o link ----------
export const formAdminRoutes = express.Router();
formAdminRoutes.post('/', requireModule('avaliacoes', 'cadastrar'), (req, res) => {
  ensureTable();
  const studentId = Number(req.body?.student_id);
  const kind = String(req.body?.kind || 'anamnese');
  if (!STUDENT_FORMS.includes(kind)) throw new HttpError(400, 'Esse protocolo não pode ser preenchido pelo aluno.');
  if (!db.prepare('SELECT id FROM students WHERE id = ?').get(studentId)) throw new HttpError(404, 'Aluno não encontrado.');
  // um link aberto por aluno e protocolo: o novo substitui o anterior
  db.prepare('DELETE FROM student_form_links WHERE student_id = ? AND kind = ? AND used_at IS NULL').run(studentId, kind);
  const token = crypto.randomBytes(24).toString('base64url');
  const expires = new Date(Date.now() + 30 * 864e5).toISOString();
  db.prepare('INSERT INTO student_form_links (student_id, kind, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(studentId, kind, hash(token), expires);
  res.status(201).json({ path: `/ficha/${token}`, expires_at: expires });
});

// ---------- Público (aluno, sem login) ----------
export const formPublicRoutes = express.Router();
const tries = new Map();
formPublicRoutes.use((req, res, next) => {
  // limite simples contra abuso: 60 pedidos por 10 minutos por IP
  const now = Date.now();
  const t = (tries.get(req.ip) || []).filter((x) => now - x < 600000);
  t.push(now);
  tries.set(req.ip, t);
  if (t.length > 60) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  next();
});

formPublicRoutes.get('/:token', (req, res) => {
  const l = linkByToken(req.params.token);
  if (!l) throw new HttpError(404, 'Link inválido. Peça um novo link para a sua treinadora.');
  if (l.used_at) return res.json({ done: true, business: getSettings().business_name });
  if (isExpired(l)) throw new HttpError(410, 'Este link expirou. Peça um novo link para a sua treinadora.');
  const def = PROTOCOLS[l.kind];
  res.json({
    kind: l.kind,
    business: getSettings().business_name,
    first_name: String(l.student.full_name || '').split(' ')[0],
    prefill: { nome: l.student.full_name || '', email: l.student.email || '', nascimento: l.student.birth_date ? l.student.birth_date.split('-').reverse().join('/') : '' },
    title: def.title,
  });
});

formPublicRoutes.post('/:token', (req, res) => {
  const l = linkByToken(req.params.token);
  if (!l) throw new HttpError(404, 'Link inválido. Peça um novo link para a sua treinadora.');
  if (l.used_at) throw new HttpError(409, 'Esta ficha já foi enviada. Obrigado!');
  if (isExpired(l)) throw new HttpError(410, 'Este link expirou. Peça um novo link para a sua treinadora.');
  const def = PROTOCOLS[l.kind];
  const input = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  // só aceita as perguntas do protocolo, como texto curto
  const answers = {};
  for (const sec of def.sections) {
    for (const it of sec.items) {
      for (const key of [it.id, `${it.id}_obs`]) {
        let v = input[key];
        if (v == null || v === '') continue;
        if (Array.isArray(v)) v = v.map((x) => String(x).slice(0, 200)).slice(0, 20);
        else v = String(v).slice(0, 5000);
        answers[key] = v;
      }
    }
  }
  if (!Object.keys(answers).length) throw new HttpError(400, 'Responda pelo menos uma pergunta antes de enviar.');
  const actor = { id: null, name: `${l.student.full_name} (link do aluno)` };
  const row = db.transaction(() => {
    const p = create('protocols', { student_id: l.student_id, kind: l.kind, date: new Date().toISOString().slice(0, 10), answers, notes: 'Preenchido pelo aluno pelo link.' }, actor);
    db.prepare("UPDATE student_form_links SET used_at = datetime('now'), protocol_id = ? WHERE id = ?").run(p.id, l.id);
    return p;
  })();
  res.status(201).json({ ok: true, id: row.id });
});

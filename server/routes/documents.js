import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import mammoth from 'mammoth';
import { db, audit, UPLOAD_DIR } from '../db.js';
import { HttpError } from '../crud.js';
import { canAccess } from '../auth.js';
import { BUSINESSES, DOC_CATEGORIES } from '../../shared/schema.js';

const ALLOWED = /^(application\/pdf|image\/(png|jpe?g|webp|heic)|application\/(msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel)|text\/(plain|csv)|video\/(mp4|quicktime))$/;

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase().replace(/[^.\w]/g, '')),
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (ALLOWED.test(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Tipo de arquivo não permitido. Use PDF, imagem, documento do Office, texto ou vídeo MP4.'))),
});

const r = express.Router();
// A biblioteca (Documentação e Links) é só da proprietária. A equipe acessa apenas os documentos
// ligados a um aluno (ficha do aluno) ou a uma empresa marcados para a equipe (Processos).
const ACT = { GET: 'ver', HEAD: 'ver', POST: 'cadastrar', PUT: 'editar', PATCH: 'editar', DELETE: 'excluir' };
r.use((req, res, next) => {
  if (req.user.is_owner && req.user.role === 'admin') return next();
  const act = ACT[req.method] || 'ver';
  if (canAccess(req.user, 'alunos', act) || canAccess(req.user, 'processos', act)) return next();
  res.status(403).json({ error: 'Você não tem permissão para acessar estes documentos.' });
});

// Documentos marcados como "admin" ficam visíveis apenas para administradores.
// Quem só vê algumas empresas não vê documentos das outras (as chaves das empresas já foram validadas no cadastro).
const bizClause = (user, col) => (user.businesses ? `(${col} IS NULL OR ${col} IN (${user.businesses.filter((b) => /^[a-z]+$/.test(b)).map((b) => `'${b}'`).join(',') || "''"}))` : '1=1');
const visibleClause = (user) => (user.is_owner && user.role === 'admin' ? '1=1' : `d.visibility <> 'admin' AND (d.student_id IS NOT NULL OR d.business IS NOT NULL) AND ${bizClause(user, 'd.business')}`);

r.get('/', (req, res) => {
  const where = [visibleClause(req.user)];
  const p = [];
  if (req.query.student_id) {
    where.push('d.student_id = ?');
    p.push(Number(req.query.student_id));
  }
  if (req.query.sem_aluno === '1') where.push('d.student_id IS NULL');
  if (req.query.sem_admin === '1') where.push("d.visibility <> 'admin'");
  if (req.query.business) {
    where.push('d.business = ?');
    p.push(String(req.query.business));
  }
  if (req.query.category) {
    where.push('d.category = ?');
    p.push(req.query.category);
  }
  if (req.query.q) {
    where.push('(d.title LIKE ? OR d.original_name LIKE ? OR d.notes LIKE ?)');
    p.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`);
  }
  res.json(
    db
      .prepare(`SELECT d.*, s.full_name student_id_label, u.name uploaded_by_name FROM documents d LEFT JOIN students s ON s.id = d.student_id LEFT JOIN users u ON u.id = d.uploaded_by WHERE ${where.join(' AND ')} ORDER BY d.id DESC`)
      .all(...p)
  );
});

function validateMeta(body) {
  const errors = {};
  const out = {};
  out.title = String(body.title || '').trim();
  if (!out.title) errors.title = 'Informe o título.';
  out.category = body.category;
  if (!DOC_CATEGORIES.some((c) => c[0] === out.category)) errors.category = 'Categoria inválida.';
  // Alunos não veem nada no sistema: um documento é da equipe ou só da administradora.
  out.visibility = body.visibility === 'admin' ? 'admin' : 'equipe';
  out.student_id = body.student_id ? Number(body.student_id) : null;
  if (out.student_id && !db.prepare('SELECT 1 FROM students WHERE id = ?').get(out.student_id)) errors.student_id = 'Aluno não encontrado.';
  out.business = body.business || (out.student_id ? 'gika' : 'grupo');
  if (!BUSINESSES.some(([k]) => k === out.business)) errors.business = 'Empresa inválida.';
  out.notes = body.notes ? String(body.notes) : null;
  return { out, errors };
}

r.post('/', upload.single('file'), (req, res) => {
  if (!req.file) throw new HttpError(400, 'Selecione um arquivo.');
  const { out, errors } = validateMeta(req.body || {});
  if (Object.keys(errors).length) {
    fs.rmSync(req.file.path, { force: true });
    throw new HttpError(400, 'Verifique os campos destacados.', errors);
  }
  if (out.visibility === 'admin' && req.user.role !== 'admin') out.visibility = 'equipe';
  const info = db
    .prepare(`INSERT INTO documents (business, title, category, student_id, visibility, original_name, stored_name, mime, size, notes, uploaded_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(out.business, out.title, out.category, out.student_id, out.visibility, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size, out.notes, req.user.id);
  audit({ user: req.user, entity: 'documents', entityId: info.lastInsertRowid, studentId: out.student_id, action: 'create', summary: `Documento anexado: ${out.title}` });
  res.status(201).json(db.prepare('SELECT * FROM documents WHERE id = ?').get(info.lastInsertRowid));
});

const load = (req) => {
  const d = db.prepare(`SELECT d.* FROM documents d WHERE d.id = ? AND ${visibleClause(req.user)}`).get(Number(req.params.id));
  if (!d) throw new HttpError(404, 'Documento não encontrado.');
  return d;
};

r.put('/:id', (req, res) => {
  const d = load(req);
  const { out, errors } = validateMeta({ ...d, ...req.body });
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  if (out.visibility === 'admin' && req.user.role !== 'admin') out.visibility = d.visibility;
  db.prepare(`UPDATE documents SET business=?, title=?, category=?, student_id=?, visibility=?, notes=?, updated_at=datetime('now') WHERE id=?`).run(out.business, out.title, out.category, out.student_id, out.visibility, out.notes, d.id);
  audit({ user: req.user, entity: 'documents', entityId: d.id, studentId: out.student_id, action: 'update', summary: `Documento alterado: ${out.title}` });
  res.json(db.prepare('SELECT * FROM documents WHERE id = ?').get(d.id));
});

// Tipos que o navegador mostra com segurança dentro do sistema (sem HTML/SVG, que poderiam rodar scripts).
const INLINE = /^(application\/pdf|image\/(png|jpe?g|webp)|text\/(plain|csv)|video\/(mp4|quicktime))$/;

r.get('/:id/file', (req, res) => {
  const d = load(req);
  const inline = req.query.inline === '1' && INLINE.test(d.mime || '');
  audit({ user: req.user, entity: 'documents', entityId: d.id, studentId: d.student_id, action: 'view', summary: `Documento ${inline ? 'aberto' : 'baixado'}: ${d.title}` });
  const file = path.join(UPLOAD_DIR, d.stored_name);
  if (!inline) return res.download(file, d.original_name);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', d.mime.startsWith('text/') ? `${d.mime}; charset=utf-8` : d.mime);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(d.original_name)}`);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(file);
});

// Word (.docx): converte para HTML para ver dentro do sistema. O HTML é exibido num iframe
// isolado (sandbox, sem scripts) no navegador.
const DOCX = /wordprocessingml\.document$/;
export const isDocx = (d) => DOCX.test(d.mime || '') || /\.docx$/i.test(d.original_name || '');
r.get('/:id/preview', async (req, res, next) => {
  try {
    const d = load(req);
    if (!isDocx(d)) throw new HttpError(400, 'Este tipo de arquivo não tem visualização.');
    audit({ user: req.user, entity: 'documents', entityId: d.id, studentId: d.student_id, action: 'view', summary: `Documento aberto: ${d.title}` });
    const { value } = await mammoth.convertToHtml({ path: path.join(UPLOAD_DIR, d.stored_name) });
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.json({ html: value });
  } catch (e) {
    if (e instanceof HttpError) return next(e);
    next(new HttpError(422, 'Não foi possível abrir este arquivo do Word. Use o botão Baixar.'));
  }
});

r.delete('/:id', (req, res) => {
  const d = load(req);
  db.prepare('DELETE FROM documents WHERE id = ?').run(d.id);
  fs.rmSync(path.join(UPLOAD_DIR, d.stored_name), { force: true });
  audit({ user: req.user, entity: 'documents', entityId: d.id, studentId: d.student_id, action: 'delete', summary: `Documento excluído: ${d.title}` });
  res.status(204).end();
});

export default r;

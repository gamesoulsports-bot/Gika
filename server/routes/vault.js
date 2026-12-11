import express from 'express';
import { db, audit } from '../db.js';
import { HttpError } from '../crud.js';
import { requireModule } from '../auth.js';
import { BUSINESSES } from '../../shared/schema.js';
import { encrypt, decrypt, addVaultEntry } from '../vault.js';

const r = express.Router();
// Ver a lista e revelar uma senha exigem "visualizar"; criar, alterar e excluir seguem o tipo da requisição.
r.use((req, res, next) => requireModule('acessos', /\/reveal$/.test(req.path) ? 'ver' : undefined)(req, res, next));

const BIZ = BUSINESSES.map((b) => b[0]);
const pub = (row) => {
  const { secret_enc, ...rest } = row;
  return { ...rest, has_secret: !!secret_enc };
};
function clean(body, isNew) {
  const out = {};
  const errors = {};
  for (const k of ['area', 'title', 'login', 'url', 'notes']) if (k in body) out[k] = body[k] == null ? null : String(body[k]).trim() || null;
  if ('business' in body || isNew) {
    out.business = body.business || 'grupo';
    if (!BIZ.includes(out.business)) errors.business = 'Empresa inválida.';
  }
  if (isNew && !out.title) errors.title = 'Informe o nome do acesso.';
  if (out.url && !/^https?:\/\//i.test(out.url)) errors.url = 'Use um endereço começando com http:// ou https://';
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  return out;
}
const getRow = (id, user) => {
  const row = db.prepare('SELECT * FROM vault WHERE id = ?').get(Number(id));
  if (!row || (user?.businesses && !user.businesses.includes(row.business))) throw new HttpError(404, 'Acesso não encontrado.');
  return row;
};

r.get('/', (req, res) => {
  const where = [];
  const p = [];
  if (req.user.businesses) where.push(`business IN (${req.user.businesses.filter((x) => /^[a-z]+$/.test(x)).map((x) => `'${x}'`).join(',') || "''"})`);
  if (req.query.business) {
    where.push('business = ?');
    p.push(req.query.business);
  }
  if (req.query.q) {
    where.push('(title LIKE ? OR login LIKE ? OR area LIKE ? OR notes LIKE ?)');
    p.push(...Array(4).fill(`%${req.query.q}%`));
  }
  res.json(db.prepare(`SELECT * FROM vault ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY business, area, title`).all(...p).map(pub));
});
r.post('/', (req, res) => {
  const data = clean(req.body || {}, true);
  if (req.user.businesses && !req.user.businesses.includes(data.business)) throw new HttpError(403, 'Você não tem acesso a essa empresa.');
  const id = addVaultEntry({ ...data, secret: req.body?.secret });
  audit({ user: req.user, entity: 'vault', entityId: id, action: 'create', summary: `Acesso "${data.title}" cadastrado no cofre` });
  res.status(201).json(pub(getRow(id)));
});
r.put('/:id', (req, res) => {
  const before = getRow(req.params.id, req.user);
  const data = clean(req.body || {}, false);
  if (req.user.businesses && data.business !== undefined && !req.user.businesses.includes(data.business)) throw new HttpError(403, 'Você não tem acesso a essa empresa.');
  if (typeof req.body?.secret === 'string' && req.body.secret !== '') data.secret_enc = encrypt(req.body.secret);
  const cols = Object.keys(data);
  if (cols.length) db.prepare(`UPDATE vault SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((c) => data[c]), before.id);
  audit({ user: req.user, entity: 'vault', entityId: before.id, action: 'update', summary: `Acesso "${before.title}" alterado: ${cols.map((c) => (c === 'secret_enc' ? 'senha' : c)).join(', ')}` });
  res.json(pub(getRow(before.id)));
});
r.delete('/:id', (req, res) => {
  const row = getRow(req.params.id, req.user);
  db.prepare('DELETE FROM vault WHERE id = ?').run(row.id);
  audit({ user: req.user, entity: 'vault', entityId: row.id, action: 'delete', summary: `Acesso "${row.title}" excluído do cofre` });
  res.status(204).end();
});
// Revelar a senha fica registrado no histórico.
r.post('/:id/reveal', (req, res) => {
  const row = getRow(req.params.id, req.user);
  let secret;
  try {
    secret = decrypt(row.secret_enc);
  } catch {
    throw new HttpError(500, 'Não foi possível abrir esta senha (chave do cofre diferente da usada ao salvar).');
  }
  audit({ user: req.user, entity: 'vault', entityId: row.id, action: 'reveal', summary: `Senha de "${row.title}" visualizada` });
  res.json({ secret });
});

export default r;

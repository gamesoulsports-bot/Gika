// Automações (só administradores) e avisos do sino 🔔 (cada pessoa vê só os seus).
import express from 'express';
import { HttpError } from '../crud.js';
import { requireRole } from '../auth.js';
import { audit } from '../db.js';
import { DEFS, overview, saveConfig, runAutomation, markItemSent, rememberSiteUrl } from '../automations.js';
import { listFor, markRead } from '../notifications.js';

export const noticeRoutes = express.Router();
noticeRoutes.get('/', (req, res) => res.json(listFor(req.user.id)));
noticeRoutes.post('/lidas', (req, res) => res.json({ ok: true, changed: markRead(req.user.id) }));
noticeRoutes.post('/:id/lida', (req, res) => res.json({ ok: true, changed: markRead(req.user.id, Number(req.params.id)) }));

const r = express.Router();
r.use(requireRole('admin'));
const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    next(e.status && !(e instanceof HttpError) ? new HttpError(e.status, e.message) : e);
  }
};

r.get('/', (req, res) => {
  // O endereço do site entra nos links enviados aos alunos pelas automações.
  if (req.secure || req.get('x-forwarded-proto') === 'https') rememberSiteUrl(`https://${req.get('host')}`);
  res.json(overview());
});

r.put('/:key', wrap((req, res) => {
  const key = req.params.key;
  if (!DEFS[key]) throw new HttpError(404, 'Automação desconhecida.');
  const cfg = saveConfig(key, req.body || {});
  audit({ user: req.user, entity: 'automations', action: 'update', summary: `Automação "${DEFS[key].label}": ${cfg.enabled ? 'ligada' : 'desligada'}${cfg.time ? ` às ${cfg.time}` : ''}` });
  res.json(cfg);
}));

r.post('/:key/executar', wrap(async (req, res) => {
  const key = req.params.key;
  if (!DEFS[key]) throw new HttpError(404, 'Automação desconhecida.');
  audit({ user: req.user, entity: 'automations', action: 'update', summary: `Automação "${DEFS[key].label}" executada manualmente` });
  const out = await runAutomation(key, { trigger: 'manual' });
  res.json(out);
}));

r.post('/itens/:id/enviado', wrap((req, res) => {
  markItemSent(req.params.id);
  res.json({ ok: true });
}));

export default r;

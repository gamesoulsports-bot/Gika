import express from 'express';
import { db, audit } from '../db.js';
import { HttpError } from '../crud.js';
import { requireModule } from '../auth.js';
import { BUSINESSES } from '../../shared/schema.js';
import { newToken, normalizeFeedUrl, syncFeed, removeFeed } from '../calendar.js';

const r = express.Router();
// O link pessoal da agenda (token) é do próprio usuário: basta visualizar a agenda.
r.use((req, res, next) => requireModule('agenda', req.path === '/token' ? 'ver' : undefined)(req, res, next));

const feedUrl = (req, token) => (token ? `${req.protocol}://${req.get('host')}/api/calendar/feed/${token}.ics` : null);
const maskUrl = (u) => {
  try {
    const x = new URL(u);
    return `${x.hostname}/…${x.pathname.slice(-12)}`;
  } catch {
    return '…';
  }
};

r.get('/', (req, res) => {
  const token = db.prepare('SELECT calendar_token FROM users WHERE id = ?').get(req.user.id)?.calendar_token;
  const feeds = db
    .prepare(`SELECT f.id, f.name, f.business, f.url, f.last_sync_at, f.last_error, (SELECT COUNT(*) FROM events e WHERE e.feed_id = f.id) events FROM calendar_feeds f ORDER BY f.name`)
    .all()
    .map(({ url, ...f }) => ({ ...f, url: maskUrl(url) }));
  res.json({ feedUrl: feedUrl(req, token), feeds });
});

// Link privado para assinar no Google Agenda. Gerar de novo invalida o anterior.
r.post('/token', (req, res) => {
  const token = newToken(req.user.id);
  audit({ user: req.user, entity: 'calendar', action: 'token', summary: 'Link da agenda para o Google gerado/renovado' });
  res.json({ feedUrl: feedUrl(req, token) });
});
r.delete('/token', (req, res) => {
  db.prepare('UPDATE users SET calendar_token = NULL WHERE id = ?').run(req.user.id);
  audit({ user: req.user, entity: 'calendar', action: 'token', summary: 'Link da agenda para o Google desativado' });
  res.status(204).end();
});

r.post('/feeds', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const business = req.body?.business || 'grupo';
  const errors = {};
  if (!name) errors.name = 'Dê um nome para a agenda (ex.: Google Agenda da Gika).';
  if (!BUSINESSES.some((b) => b[0] === business)) errors.business = 'Empresa inválida.';
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  const url = normalizeFeedUrl(req.body?.url);
  if (db.prepare('SELECT 1 FROM calendar_feeds WHERE url = ?').get(url)) throw new HttpError(400, 'Esta agenda já está conectada.', { url: 'Esta agenda já está conectada.' });
  const info = db.prepare('INSERT INTO calendar_feeds (name, url, business, created_by) VALUES (?, ?, ?, ?)').run(name, url, business, req.user.id);
  const feed = db.prepare('SELECT * FROM calendar_feeds WHERE id = ?').get(info.lastInsertRowid);
  try {
    const result = await syncFeed(feed);
    audit({ user: req.user, entity: 'calendar', entityId: feed.id, action: 'create', summary: `Agenda externa "${name}" conectada (${result.total} eventos)` });
    res.status(201).json({ id: feed.id, ...result });
  } catch (e) {
    db.prepare('DELETE FROM calendar_feeds WHERE id = ?').run(feed.id);
    throw e;
  }
});
r.post('/feeds/:id/sync', async (req, res) => {
  const feed = db.prepare('SELECT * FROM calendar_feeds WHERE id = ?').get(Number(req.params.id));
  if (!feed) throw new HttpError(404, 'Agenda não encontrada.');
  res.json(await syncFeed(feed));
});
r.put('/feeds/:id', (req, res) => {
  const feed = db.prepare('SELECT * FROM calendar_feeds WHERE id = ?').get(Number(req.params.id));
  if (!feed) throw new HttpError(404, 'Agenda não encontrada.');
  const business = req.body?.business || feed.business;
  if (!BUSINESSES.some((b) => b[0] === business)) throw new HttpError(400, 'Empresa inválida.');
  const name = String(req.body?.name || feed.name).trim();
  db.prepare('UPDATE calendar_feeds SET name = ?, business = ? WHERE id = ?').run(name, business, feed.id);
  db.prepare('UPDATE events SET business = ? WHERE feed_id = ?').run(business, feed.id);
  res.json({ ok: true });
});
r.delete('/feeds/:id', (req, res) => {
  removeFeed(Number(req.params.id), req.user);
  res.status(204).end();
});

export default r;

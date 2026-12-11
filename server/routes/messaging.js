import express from 'express';
import { requireModule, requireRole } from '../auth.js';
import { HttpError } from '../errors.js';
import * as msg from '../messaging.js';

const r = express.Router();
// Marcar como lida conta como visualizar; enviar mensagem exige cadastrar.
r.use((req, res, next) => requireModule('comunicacao', req.path === '/read' ? 'ver' : undefined)(req, res, next));

r.get('/status', (req, res) => {
  const s = msg.status();
  // Somente o administrador vê o código de verificação do webhook.
  if (req.user.role !== 'admin') s.whatsapp.verifyToken = '';
  res.json({ ...s, unread: msg.unreadCount(), webhookUrl: `${req.protocol}://${req.get('host')}/api/whatsapp/webhook` });
});
r.put('/config', requireRole('admin'), (req, res) => res.json(msg.saveConfig(req.body || {}, req.user)));

r.get('/inbox', (req, res) => res.json(msg.inbox({ channel: req.query.channel, contact: req.query.contact, limit: Number(req.query.limit) || 300 })));
r.get('/lead/:id', (req, res) => res.json(msg.leadConversation(Number(req.params.id))));
r.post('/read', (req, res) => {
  msg.markRead(String(req.body?.channel || ''), String(req.body?.contact || ''));
  res.json({ ok: true });
});

r.post('/send', async (req, res) => {
  const b = req.body || {};
  const common = { to: b.to, user: req.user, student_id: Number(b.student_id) || null, lead_id: Number(b.lead_id) || null, name: b.name || null };
  if (b.channel === 'whatsapp') return res.json(await msg.sendWhatsApp({ ...common, text: b.text, template: b.template?.name ? b.template : null }));
  if (b.channel === 'email') return res.json(await msg.sendEmail({ ...common, subject: b.subject, text: b.text }));
  throw new HttpError(400, 'Canal inválido.');
});

r.post('/test-email', requireRole('admin'), async (req, res) => {
  res.json(await msg.sendEmail({ to: req.body?.to || req.user.email, subject: 'Teste do Ecossistema Gika 360', text: 'Se você recebeu este e-mail, o envio pelo sistema está funcionando.', user: req.user }));
});

export default r;

import express from 'express';
import { requireModule, requireRole } from '../auth.js';
import { HttpError } from '../errors.js';
import * as msg from '../messaging.js';
import { db, audit } from '../db.js';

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

// Envio para vários alunos de uma vez (WhatsApp e/ou e-mail), com {{nome}} trocado pelo primeiro nome de cada um.
r.post('/bulk', async (req, res) => {
  const b = req.body || {};
  const ids = [...new Set((Array.isArray(b.student_ids) ? b.student_ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const channels = (Array.isArray(b.channels) ? b.channels : []).filter((c) => c === 'whatsapp' || c === 'email');
  const text = String(b.text || '').slice(0, 4000);
  const subject = String(b.subject || '').slice(0, 200);
  if (!ids.length) throw new HttpError(400, 'Escolha pelo menos um aluno.');
  if (ids.length > 300) throw new HttpError(400, 'No máximo 300 alunos por envio.');
  if (!channels.length) throw new HttpError(400, 'Marque WhatsApp, e-mail ou os dois.');
  if (!text.trim()) throw new HttpError(400, 'Escreva a mensagem.');
  const st = msg.status();
  for (const c of channels) if (!st[c]?.connected) throw new HttpError(400, c === 'email' ? 'O e-mail ainda não está conectado (Comunicação → Integrações).' : 'O WhatsApp Business ainda não está conectado (Comunicação → Integrações).');
  const rows = db.prepare(`SELECT id, full_name, phone, email FROM students WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  const out = { sent: 0, failed: [], skipped: [] };
  for (const s of rows) {
    const first = String(s.full_name || '').split(' ')[0];
    const body = text.replaceAll('{{nome}}', first);
    for (const c of channels) {
      const to = c === 'email' ? s.email : s.phone;
      if (!to || !String(to).trim()) { out.skipped.push({ name: s.full_name, channel: c, error: c === 'email' ? 'sem e-mail' : 'sem telefone' }); continue; }
      try {
        if (c === 'email') await msg.sendEmail({ to, subject: subject.replaceAll('{{nome}}', first) || 'Mensagem da Gika Treinadora', text: body, user: req.user, student_id: s.id, name: s.full_name });
        else await msg.sendWhatsApp({ to, text: body, user: req.user, student_id: s.id, name: s.full_name });
        out.sent++;
      } catch (e) {
        out.failed.push({ name: s.full_name, channel: c, error: e.message });
      }
    }
  }
  audit({ user: req.user, entity: 'messages', action: 'envio_em_massa', summary: `Envio para ${rows.length} aluno(s) por ${channels.join(' e ')}: ${out.sent} enviado(s), ${out.failed.length} falha(s)` });
  res.json(out);
});

r.post('/test-email', requireRole('admin'), async (req, res) => {
  res.json(await msg.sendEmail({ to: req.body?.to || req.user.email, subject: 'Teste do Ecossistema Gika 360', text: 'Se você recebeu este e-mail, o envio pelo sistema está funcionando.', user: req.user }));
});

export default r;

import { formAdminRoutes, formPublicRoutes } from './routes/forms.js';
import securityRoutes from './routes/security.js';
import { privacyPolicy } from './privacy.js';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authenticate } from './auth.js';
import { crudRouter, HttpError } from './crud.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import opsRoutes from './routes/ops.js';
import documentRoutes from './routes/documents.js';
import studentRoutes from './routes/student-area.js';
import vaultRoutes from './routes/vault.js';
import officeRoutes from './routes/office.js';
import calendarRoutes from './routes/calendar.js';
import agentRoutes from './routes/agents.js';
import messagingRoutes from './routes/messaging.js';
import { verifyWebhook, validSignature, receiveWebhook } from './messaging.js';
import { userByToken, buildIcs } from './calendar.js';
import { canAccess, publicUser } from './auth.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          frameSrc: ["'self'"],
          objectSrc: ["'none'"],
        },
      },
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb', verify: (req, res, buf) => { if (req.originalUrl.startsWith('/api/whatsapp/webhook')) req.rawBody = buf; } }));

  // Webhook do WhatsApp Business (chamado pela Meta, sem cookie e sem cabeçalho anti-CSRF; validado pela assinatura).
  app.get('/api/whatsapp/webhook', (req, res) => {
    const challenge = verifyWebhook(req.query);
    return challenge !== null ? res.type('text/plain').send(challenge) : res.sendStatus(403);
  });
  app.post('/api/whatsapp/webhook', (req, res) => {
    if (!validSignature(req.rawBody, req.get('X-Hub-Signature-256'))) return res.sendStatus(401);
    try { receiveWebhook(req.body); } catch (e) { console.error('Webhook WhatsApp', e); }
    res.sendStatus(200);
  });

  // Proteção CSRF complementar ao cookie SameSite: escritas exigem o cabeçalho enviado pelo cliente.
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.get('X-Requested-With') !== 'gika') {
      return res.status(403).json({ error: 'Requisição recusada.' });
    }
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  // Agenda pública por link privado (assinada pelo Google Agenda). Não usa cookie: o token é o acesso.
  app.get('/api/calendar/feed/:file', (req, res) => {
    const token = String(req.params.file).replace(/\.ics$/, '');
    const user = userByToken(token);
    if (!user || !canAccess(publicUser(user), 'agenda')) return res.status(404).send('Agenda não encontrada.');
    const business = /^[a-z]+$/.test(req.query.empresa || '') ? req.query.empresa : null;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buildIcs({ host: req.get('host'), business, calName: 'Ecossistema Gika 360' + (business ? ` — ${business}` : '') }));
  });
  app.use('/api/public/ficha', formPublicRoutes);
  app.get('/api/public/privacy', (req, res) => res.json(privacyPolicy()));
  app.use('/api', authenticate);
  app.use('/api/protocol-links', formAdminRoutes);
  app.use('/api/me', studentRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/security', securityRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/agentes', agentRoutes);
  app.use('/api/mensagens', messagingRoutes);
  app.use('/api/vault', vaultRoutes);
  app.use('/api/office', officeRoutes);
  app.use('/api/data', crudRouter());
  app.use('/api', opsRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Recurso não encontrado.' }));

  // Frontend compilado.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // Tratamento de erros padronizado.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.details });
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Arquivo maior que o limite permitido.' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dados inválidos.' });
    if (String(err?.code || '').startsWith('SQLITE_CONSTRAINT')) return res.status(400).json({ error: 'A operação viola uma regra de integridade dos dados.' });
    console.error(err);
    res.status(500).json({ error: 'Erro interno. Tente novamente.' });
  });
  return app;
}

import { formAdminRoutes, formPublicRoutes } from './routes/forms.js';
import securityRoutes from './routes/security.js';
import automationRoutes, { noticeRoutes } from './routes/automations.js';
import { privacyPolicy } from './privacy.js';
import { rateLimit } from './ratelimit.js';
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
import studentChecklistRoutes from './student-checklist.js';
import vaultRoutes from './routes/vault.js';
import officeRoutes from './routes/office.js';
import calendarRoutes from './routes/calendar.js';
import agentRoutes from './routes/agents.js';
import messagingRoutes from './routes/messaging.js';
import crmRoutes from './routes/crm.js';
import * as crmWa from './crm/whatsapp.js';
import './crm/automations.js';
import { verifyWebhook, validSignature, receiveWebhook } from './messaging.js';
import { userByToken, buildIcs } from './calendar.js';
import { canAccess, publicUser } from './auth.js';

const isWebhook = (url) => url.startsWith('/api/whatsapp/webhook') || url.startsWith('/api/crm/whatsapp/webhook');

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // HTTPS obrigatório: a Hostinger já redireciona; aqui é a segunda camada (só quando o proxy avisa que veio por http).
  app.use((req, res, next) => {
    if (process.env.NODE_ENV === 'production' && req.get('x-forwarded-proto') === 'http') {
      return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
    }
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          mediaSrc: ["'self'", 'blob:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          frameSrc: ["'self'"],
          frameAncestors: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          workerSrc: ["'self'", 'blob:'],
          upgradeInsecureRequests: [],
        },
      },
      strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );
  app.use((req, res, next) => {
    // Recursos do navegador que o sistema não usa ficam desligados (o microfone fica liberado para o ditado da Secretária).
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), interest-cohort=(), microphone=(self)');
    // Sistema interno: não deve aparecer no Google.
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  // Respostas da API nunca ficam em cache (dados pessoais e financeiros).
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // Limite geral por IP em toda a API (proteção contra robôs e varreduras).
  app.use('/api', rateLimit({ name: 'api', max: 600, windowMs: 60_000, key: (req) => req.ip }));
  app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));
  // Rotas públicas aceitam corpo pequeno (o resto do sistema aceita até 2 MB).
  app.use(['/api/public', '/api/auth', '/api/whatsapp', '/api/crm/whatsapp/webhook'], express.json({ limit: '100kb', verify: (req, res, buf) => { if (isWebhook(req.originalUrl)) req.rawBody = buf; } }));
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb', verify: (req, res, buf) => { if (isWebhook(req.originalUrl)) req.rawBody = buf; } }));

  // Webhook do WhatsApp Business (chamado pela Meta, sem cookie e sem cabeçalho anti-CSRF; validado pela assinatura).
  const webhookLimit = rateLimit({ name: 'webhook', max: 300, windowMs: 60_000, key: (req) => req.ip });
  // O endereço antigo continua valendo e também entrega ao CRM os números configurados nele (mesmo app da Meta).
  app.get('/api/whatsapp/webhook', webhookLimit, (req, res) => {
    const challenge = verifyWebhook(req.query) ?? crmWa.verifyWebhook(req.query);
    return challenge !== null ? res.type('text/plain').send(challenge) : res.sendStatus(403);
  });
  app.post('/api/whatsapp/webhook', webhookLimit, (req, res) => {
    const sig = req.get('X-Hub-Signature-256');
    const legacy = validSignature(req.rawBody, sig);
    const crm = crmWa.validSignature(req.rawBody, sig);
    if (!legacy && !crm) return res.sendStatus(401);
    if (legacy) { try { receiveWebhook(req.body); } catch (e) { console.error('Webhook WhatsApp', e); } }
    if (crm) { try { crmWa.processWebhook(req.body); } catch (e) { console.error('Webhook WhatsApp (CRM)', e); } }
    res.sendStatus(200);
  });
  // Webhook do CRM Grupo G3 (três números; a empresa é identificada pelo phone_number_id de cada mensagem).
  app.get('/api/crm/whatsapp/webhook', webhookLimit, (req, res) => {
    const challenge = crmWa.verifyWebhook(req.query);
    return challenge !== null ? res.type('text/plain').send(challenge) : res.sendStatus(403);
  });
  app.post('/api/crm/whatsapp/webhook', webhookLimit, (req, res) => {
    if (!crmWa.validSignature(req.rawBody, req.get('X-Hub-Signature-256'))) return res.sendStatus(401);
    try { crmWa.processWebhook(req.body); } catch (e) { console.error('Webhook WhatsApp (CRM)', e); }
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
  // Login, primeiro acesso e links de convite: no máximo 30 tentativas a cada 15 minutos por IP.
  app.use('/api/auth', rateLimit({ name: 'auth', max: 30, windowMs: 15 * 60_000, key: (req) => req.ip, skip: (req) => req.method === 'GET' && /^\/(me|status)$/.test(req.path), message: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }));
  app.use('/api/auth', authRoutes);
  // Agenda pública por link privado (assinada pelo Google Agenda). Não usa cookie: o token é o acesso.
  app.get('/api/calendar/feed/:file', rateLimit({ name: 'feed', max: 60, windowMs: 60_000, key: (req) => req.ip }), (req, res) => {
    const token = String(req.params.file).replace(/\.ics$/, '');
    const user = userByToken(token);
    if (!user || !canAccess(publicUser(user), 'agenda')) return res.status(404).send('Agenda não encontrada.');
    const business = /^[a-z]+$/.test(req.query.empresa || '') ? req.query.empresa : null;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buildIcs({ host: req.get('host'), business, calName: 'Ecossistema Gika 360' + (business ? ` — ${business}` : '') }));
  });
  // Fichas do aluno: no máximo 8 envios a cada 15 minutos e 60 aberturas por minuto por IP.
  app.post('/api/public/ficha/:token', rateLimit({ name: 'ficha-post', max: 8, windowMs: 15 * 60_000, key: (req) => req.ip, message: 'Muitos envios seguidos. Aguarde alguns minutos e tente de novo.' }));
  app.get('/api/public/ficha/:token', rateLimit({ name: 'ficha-get', max: 60, windowMs: 60_000, key: (req) => req.ip }));
  app.use('/api/public/ficha', formPublicRoutes);
  app.get('/api/public/privacy', (req, res) => res.json(privacyPolicy()));
  app.use('/api', authenticate);
  app.use('/api/protocol-links', formAdminRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/security', securityRoutes);
  app.use('/api/automacoes', automationRoutes);
  app.use('/api/avisos', noticeRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/aluno-checklist', studentChecklistRoutes);
  app.use('/api/calendar', calendarRoutes);
  // IA tem custo por uso: no máximo 20 mensagens por minuto e 300 por dia por usuário.
  app.post('/api/agentes/*splat', rateLimit({ name: 'ia-min', max: 20, windowMs: 60_000, message: 'Muitas mensagens para a IA em pouco tempo. Aguarde um minuto.' }), rateLimit({ name: 'ia-dia', max: 300, windowMs: 24 * 3600_000, message: 'Limite diário de mensagens para a IA atingido. Volta amanhã.' }));
  app.use('/api/agentes', agentRoutes);
  // Envio de arquivos e mensagens: 60 por 10 minutos por usuário.
  app.post(['/api/documents', '/api/mensagens/*splat'], rateLimit({ name: 'upload-msg', max: 60, windowMs: 10 * 60_000 }));
  app.use('/api/mensagens', messagingRoutes);
  app.post('/api/crm/whatsapp/conversations/:id/send', rateLimit({ name: 'crm-send', max: 120, windowMs: 10 * 60_000 }));
  app.use('/api/crm', crmRoutes);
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
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Os dados enviados são grandes demais.' });
    if (String(err?.code || '').startsWith('SQLITE_CONSTRAINT')) return res.status(400).json({ error: 'A operação viola uma regra de integridade dos dados.' });
    console.error(err);
    res.status(500).json({ error: 'Erro interno. Tente novamente.' });
  });
  return app;
}

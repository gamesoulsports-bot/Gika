import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb, backupNow, db } from './db.js';
import { seed } from './seed.js';
import { authenticate } from './auth.js';
import { crudRouter, HttpError } from './crud.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import opsRoutes from './routes/ops.js';
import documentRoutes from './routes/documents.js';
import studentRoutes from './routes/student-area.js';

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
  app.use(express.json({ limit: '2mb' }));

  // Proteção CSRF complementar ao cookie SameSite: escritas exigem o cabeçalho enviado pelo cliente.
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.get('X-Requested-With') !== 'gika') {
      return res.status(403).json({ error: 'Requisição recusada.' });
    }
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api', authenticate);
  app.use('/api/me', studentRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/documents', documentRoutes);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  openDb();
  seed();
  const app = createApp();
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => console.log(`Gika Treinadora — API em http://localhost:${port}`));

  // Backup automático diário (e um na inicialização).
  backupNow('auto').catch((e) => console.error('Falha no backup', e));
  setInterval(() => backupNow('auto').catch((e) => console.error('Falha no backup', e)), 24 * 60 * 60 * 1000).unref();
  process.on('SIGTERM', () => {
    db.close();
    process.exit(0);
  });
}

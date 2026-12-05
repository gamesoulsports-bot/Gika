// Ponto de entrada do servidor (usado em produção e em `npm run dev`).
import { openDb, backupNow, db } from './db.js';
import { seed } from './seed.js';
import { createApp } from './index.js';

openDb();
seed();
const app = createApp();
const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`Gika Treinadora — servidor em http://localhost:${port}`));

// Backup automático na inicialização e a cada 24 horas.
const runBackup = () => backupNow('auto').catch((e) => console.error('Falha no backup', e));
runBackup();
setInterval(runBackup, 24 * 60 * 60 * 1000).unref();

process.on('SIGTERM', () => {
  db.close();
  process.exit(0);
});

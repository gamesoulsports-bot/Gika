// Ponto de entrada do servidor (usado em produção e em `npm run dev`).
import { openDb, backupNow, db } from './db.js';
import { seed } from './seed.js';
import { createApp } from './index.js';
import { syncAll } from './calendar.js';
import { autoRollFinance } from './finance-roll.js';
import { startScheduler } from './automations.js';
import { startCrmScheduler } from './crm/automations.js';

openDb();
seed();
const app = createApp();
const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`Gika Treinadora — servidor em http://localhost:${port}`));

// Backup automático na inicialização e a cada 24 horas.
const runBackup = () => backupNow('auto').catch((e) => console.error('Falha no backup', e));
runBackup();
setInterval(runBackup, 24 * 60 * 60 * 1000).unref();

// Sincroniza as agendas externas (Google Agenda) a cada 15 minutos.
const runSync = () => syncAll().catch((e) => console.error('Falha ao sincronizar agendas', e));
setTimeout(runSync, 10_000).unref();
setInterval(runSync, 15 * 60 * 1000).unref();

// Financeiro: na virada do mês os lançamentos recorrentes passam sozinhos para o mês novo.
const runRoll = () => {
  try {
    const n = autoRollFinance();
    if (n) console.log(`Financeiro: ${n} lançamento(s) recorrente(s) levado(s) para o novo mês.`);
  } catch (e) {
    console.error('Falha na virada do financeiro', e);
  }
};
runRoll();
setInterval(runRoll, 60 * 60 * 1000).unref();

// Automações: resumo da manhã, lembretes e check-in mensal dos alunos (confere a cada minuto).
startScheduler();
// CRM Grupo G3: automações por empresa e avisos de tarefas (a cada 5 minutos).
startCrmScheduler();

process.on('SIGTERM', () => {
  db.close();
  process.exit(0);
});

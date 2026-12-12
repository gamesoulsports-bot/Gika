// Relatório da semana: o que foi feito (afazeres, contas, tarefas, agenda, alunos, financeiro) e o que fica para a próxima.
import { db } from './db.js';
import { addDays } from './metrics.js';
import { weekStart, PRIORITY_LABEL } from './weekly.js';

const brd = (s) => (s ? String(s).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
const money = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
// done_at / updated_at ficam em UTC; o relatório conta pelo horário de Brasília.
const LOCAL = (col) => `date(datetime(${col}, '-3 hours'))`;

export function weeklyReport(userId, wk = weekStart()) {
  const end = addDays(wk, 7);
  const items = db.prepare(`SELECT id, text, priority, amount, note, done, done_at, week FROM weekly_todos WHERE user_id = ?
    AND ((done = 1 AND ${LOCAL('done_at')} >= ? AND ${LOCAL('done_at')} < ?) OR (done = 0 AND week < ?))`).all(userId, wk, end, end);
  const done = items.filter((i) => i.done);
  const open = items.filter((i) => !i.done);
  const tasksDone = db.prepare(`SELECT title FROM tasks WHERE status = 'concluida' AND ${LOCAL('updated_at')} >= ? AND ${LOCAL('updated_at')} < ? ORDER BY updated_at`).all(wk, end);
  const tasksLate = db.prepare(`SELECT title, due_date FROM tasks WHERE status = 'pendente' AND due_date IS NOT NULL AND due_date < ? ORDER BY due_date LIMIT 15`).all(end);
  const events = db.prepare(`SELECT COUNT(*) n FROM events WHERE substr(start_at,1,10) >= ? AND substr(start_at,1,10) < ? AND status != 'cancelado'`).get(wk, end).n;
  const checkins = db.prepare('SELECT COUNT(*) n FROM checkins WHERE date >= ? AND date < ?').get(wk, end).n;
  const checkinsWaiting = db.prepare("SELECT COUNT(*) n FROM checkins WHERE status = 'pendente'").get().n;
  const leadsNew = db.prepare('SELECT COUNT(*) n FROM leads WHERE entry_date >= ? AND entry_date < ?').get(wk, end).n;
  const studentsNew = db.prepare(`SELECT COUNT(*) n FROM students WHERE ${LOCAL('created_at')} >= ? AND ${LOCAL('created_at')} < ?`).get(wk, end).n;
  const fin = db.prepare(`SELECT kind, COALESCE(SUM(amount),0) total FROM finance_entries WHERE paid = 1 AND business != 'pessoal'
    AND COALESCE(paid_date, due_date) >= ? AND COALESCE(paid_date, due_date) < ? GROUP BY kind`).all(wk, end);
  const receitas = fin.find((f) => f.kind === 'receita')?.total || 0;
  const despesas = fin.find((f) => f.kind === 'despesa')?.total || 0;
  return {
    week: wk, end: addDays(wk, 6),
    done, open, tasksDone, tasksLate, events, checkins, checkinsWaiting, leadsNew, studentsNew, receitas, despesas,
  };
}

const GROUPS = [['urgente', '🔴'], ['semana', '🟠'], ['sem_prazo', '🟡'], ['contas', '💰']];

export function reportText(r) {
  const out = [];
  const total = r.done.length + r.open.length;
  const pct = total ? Math.round((r.done.length / total) * 100) : 0;
  out.push(`📊 Relatório da semana — ${brd(r.week)} a ${brd(r.end)}`);
  out.push(total ? `Você concluiu ${r.done.length} de ${total} afazeres (${pct}%).` : 'Nenhum afazer na lista desta semana.');
  const doneItems = GROUPS.flatMap(([k, ic]) => r.done.filter((i) => (i.priority || 'semana') === k).map((i) => `${ic} ${i.text}${i.amount != null ? ` (${money(i.amount)})` : ''}`));
  if (doneItems.length) out.push(`✅ Feito:\n${doneItems.map((t) => `• ${t}`).join('\n')}`);
  const paid = r.done.filter((i) => i.priority === 'contas' && i.amount != null && !/receber/i.test(`${i.text} ${i.note || ''}`));
  if (paid.length) out.push(`💸 Contas resolvidas: ${paid.length} · ${money(paid.reduce((a, i) => a + i.amount, 0))}`);
  if (r.tasksDone.length) out.push(`📋 Tarefas do sistema concluídas (${r.tasksDone.length}):\n${r.tasksDone.slice(0, 12).map((t) => `• ${t.title}`).join('\n')}${r.tasksDone.length > 12 ? `\n• …e mais ${r.tasksDone.length - 12}` : ''}`);
  const nums = [];
  if (r.events) nums.push(`${r.events} compromisso(s) na agenda`);
  if (r.checkins) nums.push(`${r.checkins} check-in(s) de alunos recebidos`);
  if (r.studentsNew) nums.push(`${r.studentsNew} aluno(s) novo(s)`);
  if (r.leadsNew) nums.push(`${r.leadsNew} lead(s) novo(s)`);
  if (nums.length) out.push(`📅 Na semana: ${nums.join(' · ')}.`);
  if (r.receitas || r.despesas) out.push(`💰 Financeiro das empresas (pago na semana): entrou ${money(r.receitas)} · saiu ${money(r.despesas)} · resultado ${money(r.receitas - r.despesas)}.`);
  const next = GROUPS.flatMap(([k, ic]) => r.open.filter((i) => (i.priority || 'semana') === k).map((i) => `${ic} ${i.text}${i.amount != null ? ` (${money(i.amount)})` : ''}`));
  if (next.length) out.push(`➡️ Fica para a próxima semana (${next.length}):\n${next.slice(0, 15).map((t) => `• ${t}`).join('\n')}${next.length > 15 ? `\n• …e mais ${next.length - 15}` : ''}`);
  const alerts = [];
  if (r.tasksLate.length) alerts.push(`${r.tasksLate.length} tarefa(s) atrasada(s)`);
  if (r.checkinsWaiting) alerts.push(`${r.checkinsWaiting} check-in(s) esperando a sua análise`);
  if (alerts.length) out.push(`⚠️ Atenção: ${alerts.join(' · ')}.`);
  if (total && pct >= 70) out.push('Semana produtiva! 👏');
  return out.join('\n\n');
}

export { PRIORITY_LABEL };

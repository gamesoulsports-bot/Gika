import express from 'express';
import { db } from '../db.js';
import { HttpError, list, create, update, remove } from '../crud.js';
import { audit } from '../db.js';
import { requireModule, requireRole } from '../auth.js';
import { AGENTS, agentByKey, aiStatus, setApiKey, runAgent, chatView, memoriesOf } from '../agents.js';
import { dayFacts } from '../automations.js';
import { listWeekly, addWeekly, setWeeklyDone, editWeekly, removeWeekly, weekStart } from '../weekly.js';
import { weeklyReport, reportText } from '../weekly-report.js';
import { ENTITIES } from '../../shared/schema.js';
import { canAccess } from '../auth.js';

const r = express.Router();
// Conversar com os agentes exige só visualizar; o que o agente grava é conferido ferramenta por ferramenta.
r.use(requireModule('agentes', 'ver'));

const available = (user) => AGENTS.filter((a) => a.entities.some((n) => canAccess(user, ENTITIES[n].module)));
const ownChat = (req) => {
  const chat = db.prepare('SELECT * FROM agent_chats WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
  if (!chat) throw new HttpError(404, 'Conversa não encontrada.');
  return chat;
};

r.get('/', (req, res) => {
  res.json({
    status: aiStatus(),
    agents: available(req.user).map(({ key, name, short, humano, icon, role, starters }) => ({ key, name, short, humano, icon, role, starters })),
    chats: db.prepare('SELECT id, agent, title, updated_at FROM agent_chats WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100').all(req.user.id),
  });
});

// Memória da Sol: cada pessoa vê e apaga só o que é dela.
r.get('/memoria', (req, res) => res.json(memoriesOf(req.user.id)));
r.delete('/memoria/:id', (req, res) => {
  db.prepare('DELETE FROM agent_memory WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.status(204).end();
});

// Afazeres da semana (lista pessoal; cada um mexe só na sua).
r.get('/afazeres', (req, res) => res.json(listWeekly(req.user.id)));
r.post('/afazeres', (req, res) => { addWeekly(req.user.id, req.body?.text, req.body?.day, { priority: req.body?.priority, amount: req.body?.amount, note: req.body?.note }); res.status(201).json(listWeekly(req.user.id)); });
r.get('/afazeres/relatorio', (req, res) => {
  const wk = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.semana || '')) ? weekStart(new Date(`${req.query.semana}T12:00:00Z`)) : weekStart();
  const data = weeklyReport(req.user.id, wk);
  res.json({ week: wk, text: reportText(data), done: data.done.length, open: data.open.length });
});
r.patch('/afazeres/:id', (req, res) => {
  if (req.body?.done !== undefined) setWeeklyDone(req.user.id, req.params.id, !!req.body.done);
  if (['text', 'day', 'priority', 'amount', 'note'].some((k) => req.body?.[k] !== undefined)) editWeekly(req.user.id, req.params.id, req.body);
  res.json(listWeekly(req.user.id));
});
r.delete('/afazeres/:id', (req, res) => { removeWeekly(req.user.id, req.params.id); res.status(204).end(); });

// Saudação da Sol ao abrir a conversa (sem custo de IA): o resumo do dia em números.
r.get('/saudacao', (req, res) => {
  const now = new Date(Date.now() - 3 * 3600 * 1000);
  const day = now.toISOString().slice(0, 10);
  const hm = now.toISOString().slice(11, 16);
  const f = dayFacts(day);
  const next = f.events.find((e) => (e.start_at.slice(11, 16) || '00:00') >= hm);
  res.json({
    firstName: String(req.user.name || '').trim().split(/\s+/)[0] || '',
    hour: now.getUTCHours(),
    events: f.events.length,
    next: next ? { time: next.start_at.slice(11, 16), title: next.title } : null,
    tasksToday: f.tasks.filter((t) => t.due_date === day).length,
    tasksLate: f.tasks.filter((t) => t.due_date < day).length,
    bills: f.bills.filter((b) => b.due_date <= day).length,
    memories: memoriesOf(req.user.id).length,
    weekly: listWeekly(req.user.id).items.filter((i) => !i.done).length,
  });
});

r.put('/key', requireRole('admin'), (req, res) => {
  setApiKey(req.body?.key, req.user);
  res.json(aiStatus());
});

r.get('/chats/:id', (req, res) => {
  const chat = ownChat(req);
  res.json({ ...chat, messages: chatView(chat.id) });
});
r.delete('/chats/:id', (req, res) => {
  const chat = ownChat(req);
  db.prepare('DELETE FROM agent_chats WHERE id = ?').run(chat.id);
  res.status(204).end();
});

// Pergunta ao agente. Resposta em Server-Sent Events: "step" (ferramenta em uso), "done" ou "error".
const running = new Set();
r.post('/:agent/ask', async (req, res) => {
  const agent = available(req.user).find((a) => a.key === req.params.agent) || null;
  if (!agentByKey(req.params.agent) || !agent) throw new HttpError(404, 'Agente não encontrado.');
  const text = String(req.body?.text || '').trim();
  if (!text) throw new HttpError(400, 'Escreva sua pergunta.');
  if (text.length > 8000) throw new HttpError(400, 'Pergunta longa demais (máximo 8.000 caracteres).');
  if (running.has(req.user.id)) throw new HttpError(429, 'Aguarde a resposta anterior terminar.');
  let chatId = Number(req.body?.chatId) || null;
  if (chatId) {
    const chat = db.prepare('SELECT * FROM agent_chats WHERE id = ? AND user_id = ? AND agent = ?').get(chatId, req.user.id, agent.key);
    if (!chat) throw new HttpError(404, 'Conversa não encontrada.');
  } else {
    chatId = db.prepare('INSERT INTO agent_chats (agent, user_id, title) VALUES (?, ?, ?)').run(agent.key, req.user.id, text.slice(0, 80)).lastInsertRowid;
  }
  running.add(req.user.id);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 10000);
  send('start', { chatId });
  const ctx = {
    created: [],
    drafts: [],
    list: (name, q) => list(name, q),
    create: (name, body) => create(name, body, req.user),
    update: (name, id, body) => update(name, id, body, req.user),
    deleted: [],
    // Antes de apagar, guarda a linha original na lixeira do agente para dar para desfazer.
    remove: (name, id) => {
      const row = db.prepare(`SELECT * FROM ${name} WHERE id = ?`).get(Number(id));
      if (!row) throw new HttpError(404, 'Registro não encontrado.');
      const ent = ENTITIES[name];
      const title = String(row[ent.title] ?? row.title ?? row.name ?? row.description ?? `#${id}`).slice(0, 120);
      remove(name, Number(id), req.user);
      const trashId = db.prepare('INSERT INTO agent_trash (user_id, entity, row_json, title) VALUES (?, ?, ?, ?)').run(req.user.id, name, JSON.stringify(row), title).lastInsertRowid;
      return { trash_id: Number(trashId), id: Number(id), entity: name, kind: ent.label, title };
    },
  };
  try {
    const out = await runAgent({ agent, user: req.user, chatId, text, ctx, onStep: (tool) => send('step', { tool }) });
    send('done', { chatId, text: out.text, created: out.created, drafts: out.drafts, deleted: out.deleted, weekly: out.weekly });
  } catch (e) {
    send('error', { chatId, message: e.status ? e.message : 'Erro inesperado ao falar com o agente.' });
    if (!e.status) console.error('Agente', e);
  } finally {
    clearInterval(ping);
    running.delete(req.user.id);
    // Conversa nova que falhou logo na primeira pergunta não fica vazia na lista.
    if (!db.prepare('SELECT 1 FROM agent_messages WHERE chat_id = ?').get(chatId)) db.prepare('DELETE FROM agent_chats WHERE id = ?').run(chatId);
    res.end();
  }
});

// Desfazer uma exclusão feita pelo agente: recoloca a linha original (mesmo id).
r.post('/lixeira/:id/desfazer', (req, res) => {
  const t = db.prepare('SELECT * FROM agent_trash WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
  if (!t) throw new HttpError(404, 'Item não encontrado na lixeira.');
  if (t.restored_at) throw new HttpError(409, 'Esse item já foi restaurado.');
  const ent = ENTITIES[t.entity];
  if (!ent || !canAccess(req.user, ent.module, 'cadastrar')) throw new HttpError(403, 'Sem permissão para restaurar esse item.');
  const row = JSON.parse(t.row_json);
  const cols = new Set(db.prepare(`PRAGMA table_info(${t.entity})`).all().map((c) => c.name));
  const keys = Object.keys(row).filter((k) => cols.has(k));
  if (db.prepare(`SELECT 1 FROM ${t.entity} WHERE id = ?`).get(row.id)) throw new HttpError(409, 'Já existe um registro com esse número.');
  // Referências que não existem mais (ex.: aluno apagado) voltam vazias.
  for (const f of ent.fields) {
    if (f.type === 'ref' && row[f.name] != null && !db.prepare(`SELECT 1 FROM ${f.ref} WHERE id = ?`).get(row[f.name])) row[f.name] = null;
  }
  db.transaction(() => {
    db.prepare(`INSERT INTO ${t.entity} (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]));
    db.prepare("UPDATE agent_trash SET restored_at = datetime('now') WHERE id = ?").run(t.id);
  })();
  audit({ user: req.user, entity: t.entity, entityId: row.id, action: 'create', summary: `${ent.label} restaurado(a) (exclusão feita pelo agente desfeita)` });
  res.json({ ok: true, entity: t.entity, id: row.id, title: t.title });
});

export default r;

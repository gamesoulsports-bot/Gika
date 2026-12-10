import express from 'express';
import { db } from '../db.js';
import { HttpError, list, create, update } from '../crud.js';
import { requireModule, requireRole } from '../auth.js';
import { AGENTS, agentByKey, aiStatus, setApiKey, runAgent, chatView } from '../agents.js';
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
    agents: available(req.user).map(({ key, name, icon, role, starters }) => ({ key, name, icon, role, starters })),
    chats: db.prepare('SELECT id, agent, title, updated_at FROM agent_chats WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100').all(req.user.id),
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
  };
  try {
    const out = await runAgent({ agent, user: req.user, chatId, text, ctx, onStep: (tool) => send('step', { tool }) });
    send('done', { chatId, text: out.text, created: out.created, drafts: out.drafts });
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

export default r;

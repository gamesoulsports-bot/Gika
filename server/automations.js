// Automações: tarefas que o sistema faz sozinho em horários marcados.
// - resumo_manha: todo dia, um resumo do dia para a gestão (com IA, se estiver ligada).
// - lembretes: a cada 15 minutos, avisos de compromissos, tarefas, contas e check-ins sem resposta.
// - checkin_mensal: no dia escolhido do mês, o link do check-in vai para cada aluno da consultoria (WhatsApp, com e-mail de reserva).
import { db, getSettings, setSetting } from './db.js';
import { toLocal } from './calendar.js';
import { addDays } from './metrics.js';
import { notify, adminIds, pruneNotifications } from './notifications.js';
import { pruneWeekly, weekStart } from './weekly.js';
import { weeklyReport, reportText } from './weekly-report.js';
import { createFormLink, logCheckinSend } from './routes/forms.js';
import { status as channelStatus, sendWhatsApp, sendEmail, normalizePhone } from './messaging.js';
import { aiComplete, aiStatus } from './agents.js';

export const DEFS = {
  resumo_manha: {
    label: 'Resumo da manhã',
    icon: '☀️',
    about: 'Todo dia, no horário escolhido, a Secretária junta a agenda (com o Google Agenda), as tarefas, as contas que vencem e os alunos que pedem atenção, e te entrega um resumo com as prioridades do dia.',
    usesAi: true,
    defaults: { enabled: true, time: '07:00', options: { use_ai: true, email: true, whatsapp: false, owner_phone: '' } },
  },
  lembretes: {
    label: 'Lembretes automáticos',
    icon: '🔔',
    about: 'A cada 15 minutos o sistema confere e te avisa no sino 🔔: compromisso chegando, tarefas do dia e atrasadas, contas a pagar hoje e amanhã, e alunos que não responderam o check-in.',
    usesAi: false,
    defaults: { enabled: true, time: null, options: { eventos: true, minutos_antes: 60, tarefas: true, contas: true, checkin_sem_resposta: true, dias_sem_resposta: 5, email: false } },
  },
  checkin_mensal: {
    label: 'Check-in mensal dos alunos',
    icon: '📲',
    about: 'No dia escolhido de cada mês, cada aluno ativo da consultoria recebe pelo WhatsApp o link do check-in do mês (o formulário mensal, mais curto). Se o WhatsApp falhar e o aluno tiver e-mail, vai por e-mail. Quando ele responde, você recebe o aviso ✅.',
    usesAi: false,
    defaults: { enabled: true, time: '09:00', options: { day: 'ultimo', template: '', language: 'pt_BR', fallback_email: true } },
  },
  checkin_semestral: {
    label: 'Check-in semestral dos alunos',
    icon: '🗓️',
    about: 'Duas vezes por ano, nos meses escolhidos, cada aluno ativo da consultoria recebe o link do check-in do semestre: as perguntas completas do treino e um balanço dos 6 meses (objetivo atingido, satisfação e próximo objetivo). Quando ele responde, você recebe o aviso ✅.',
    usesAi: false,
    defaults: { enabled: true, time: '09:00', options: { day: 'ultimo', months: '6,12', template: '', language: 'pt_BR', fallback_email: true } },
  },
  relatorio_semanal: {
    label: 'Relatório da semana',
    icon: '📊',
    about: 'No fim de cada semana, no dia e horário escolhidos, a Sol junta o que foi feito: afazeres concluídos (com as contas pagas), tarefas do sistema, agenda, check-ins e alunos novos, o financeiro das empresas e o que ficou para a semana seguinte. O relatório chega no sino 🔔, fica na conversa com a Sol e, se o e-mail estiver conectado, vai para o seu e-mail.',
    usesAi: true,
    defaults: { enabled: true, time: '18:00', options: { day: 'sex', use_ai: true, email: true } },
  },
  onboarding_gfit: {
    label: 'Onboarding GFIT por e-mail',
    icon: '📱',
    about: 'Todo dia, cada treinador novo nos Assinantes GFIT recebe o e-mail do onboarding da vez: boas-vindas e "configure sua conta" no dia do cadastro, "aprenda a usar" no 2º dia, "seu 1º resultado" no 3º e "precisa de ajuda" (com o cupom da Game Soul) no 5º. Os textos ficam em Onboarding GFIT → Onboarding de clientes.',
    usesAi: false,
    defaults: { enabled: false, time: '09:00', options: { link_painel: '', link_tutorial: '', link_suporte: '', cupom_gamesoul: '' } },
  },
};

// ---------- Configuração ----------
export function getConfig(key) {
  const def = DEFS[key];
  const row = db.prepare('SELECT * FROM automations WHERE key = ?').get(key);
  let options = {};
  try { options = row?.options ? JSON.parse(row.options) : {}; } catch { options = {}; }
  return {
    key,
    enabled: row ? !!row.enabled : def.defaults.enabled,
    time: row?.time ?? def.defaults.time,
    options: { ...def.defaults.options, ...options },
    last_period: row?.last_period || null,
    last_run_at: row?.last_run_at || null,
  };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function saveConfig(key, body = {}) {
  const def = DEFS[key];
  const cur = getConfig(key);
  const enabled = body.enabled == null ? cur.enabled : !!body.enabled;
  let time = cur.time;
  if (def.defaults.time && body.time != null) {
    if (!HHMM.test(String(body.time))) throw Object.assign(new Error('Horário inválido. Use HH:MM.'), { status: 400 });
    time = String(body.time);
  }
  // Só aceita as opções conhecidas, com o mesmo tipo do padrão.
  const options = { ...cur.options };
  for (const [k, v] of Object.entries(body.options || {})) {
    if (!(k in def.defaults.options)) continue;
    const d = def.defaults.options[k];
    if (typeof d === 'boolean') options[k] = !!v;
    else if (typeof d === 'number') { const n = Number(v); if (Number.isFinite(n)) options[k] = Math.max(1, Math.min(k === 'minutos_antes' ? 240 : 30, Math.round(n))); }
    else options[k] = String(v ?? '').trim().slice(0, k.startsWith('link_') ? 300 : 120);
  }
  for (const k of Object.keys(options)) {
    if (k.startsWith('link_') && options[k] && !/^https?:\/\/\S+$/i.test(options[k])) throw Object.assign(new Error('Os links precisam começar com https://'), { status: 400 });
  }
  if (key === 'relatorio_semanal' && !['sex', 'sab', 'dom'].includes(options.day)) options.day = 'sex';
  if (key === 'checkin_semestral') {
    const ms = [...new Set(String(options.months || '').split(/[^0-9]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12))].sort((a, b) => a - b);
    options.months = (ms.length ? ms : [6, 12]).join(',');
  }
  if (CHECKIN_KEYS.includes(key) && options.day !== 'ultimo') {
    const n = Number(options.day);
    options.day = Number.isInteger(n) && n >= 1 && n <= 28 ? String(n) : 'ultimo';
  }
  if (options.template && !/^[a-z0-9_]{1,100}$/.test(options.template)) throw Object.assign(new Error('O nome do modelo do WhatsApp só pode ter letras minúsculas, números e _ (igual ao cadastrado na Meta).'), { status: 400 });
  if (options.owner_phone) { try { options.owner_phone = normalizePhone(options.owner_phone); } catch { throw Object.assign(new Error('WhatsApp para receber o resumo inválido. Use DDD + número.'), { status: 400 }); } }
  db.prepare(`INSERT INTO automations (key, enabled, time, options, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET enabled = excluded.enabled, time = excluded.time, options = excluded.options, updated_at = excluded.updated_at`)
    .run(key, enabled ? 1 : 0, time, JSON.stringify(options));
  return getConfig(key);
}

// ---------- Ajudantes ----------
const nowLocal = () => toLocal(new Date()); // "AAAA-MM-DDTHH:MM" no fuso da agenda
const brd = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '');
const money = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const siteUrl = () => (getSettings().public_url || process.env.PUBLIC_URL || 'https://treinadoragika.com').replace(/\/+$/, '');
export const rememberSiteUrl = (url) => {
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) && getSettings().public_url !== url) setSetting('public_url', url);
};
const CHECKIN_KEYS = ['checkin_mensal', 'checkin_semestral'];
const monthsOf = (cfg) => String(cfg.options.months || '6,12').split(',').map(Number);
const lastDayOfMonth = (d) => {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const ownerUser = () => db.prepare(`SELECT id, name, email FROM users WHERE role = 'admin' AND active = 1 ORDER BY is_owner DESC, id LIMIT 1`).get();

function startRun(key, trigger) {
  return db.prepare('INSERT INTO automation_runs (automation, trigger, status) VALUES (?, ?, ?)').run(key, trigger, 'rodando').lastInsertRowid;
}
function endRun(id, status, summary, detail = null) {
  db.prepare(`UPDATE automation_runs SET status = ?, summary = ?, detail = ?, finished_at = datetime('now') WHERE id = ?`).run(status, String(summary || '').slice(0, 500), detail ? String(detail).slice(0, 20000) : null, id);
}

// ---------- 1. Resumo da manhã ----------
export function dayFacts(day) {
  const tomorrow = addDays(day, 1);
  const events = db.prepare(`SELECT e.title, e.start_at, s.full_name student, e.feed_id FROM events e LEFT JOIN students s ON s.id = e.student_id
    WHERE e.status = 'pendente' AND substr(e.start_at,1,10) = ? ORDER BY e.start_at`).all(day);
  const tasks = db.prepare(`SELECT title, due_date, priority FROM tasks WHERE status = 'pendente' AND due_date IS NOT NULL AND due_date <= ? ORDER BY due_date, priority LIMIT 30`).all(day);
  const bills = db.prepare(`SELECT business, description, amount, due_date FROM finance_entries WHERE kind = 'despesa' AND paid = 0 AND due_date IS NOT NULL AND due_date <= ? ORDER BY due_date LIMIT 30`).all(tomorrow);
  const receivables = db.prepare(`SELECT f.description, f.amount, f.due_date FROM finance_entries f WHERE f.kind = 'receita' AND f.paid = 0 AND f.due_date IS NOT NULL AND f.due_date < ? ORDER BY f.due_date LIMIT 30`).all(day);
  const checkins = db.prepare(`SELECT s.full_name FROM checkins c JOIN students s ON s.id = c.student_id WHERE c.status = 'pendente' ORDER BY c.date LIMIT 30`).all();
  const leads = db.prepare(`SELECT name, next_contact_date FROM leads WHERE stage NOT IN ('fechado','perdido') AND next_contact_date IS NOT NULL AND next_contact_date <= ? ORDER BY next_contact_date LIMIT 20`).all(day);
  return { events, tasks, bills, receivables, checkins, leads };
}

function factsText(day, f) {
  const out = [];
  const [y, m, d] = day.split('-');
  out.push(`Dia ${d}/${m}/${y}.`);
  out.push(f.events.length ? `Agenda de hoje (${f.events.length}):\n${f.events.map((e) => `- ${e.start_at.slice(11, 16)} ${e.title}${e.student ? ` (${e.student})` : ''}${e.feed_id ? ' [Google Agenda]' : ''}`).join('\n')}` : 'Agenda de hoje: nenhum compromisso.');
  if (f.tasks.length) out.push(`Tarefas para hoje ou atrasadas (${f.tasks.length}):\n${f.tasks.map((t) => `- ${t.title} — prazo ${brd(t.due_date)}${t.due_date < day ? ' (ATRASADA)' : ''}${t.priority === 'alta' ? ' [alta]' : ''}`).join('\n')}`);
  if (f.bills.length) out.push(`Contas a pagar até amanhã (${f.bills.length}):\n${f.bills.map((b) => `- ${b.description} ${money(b.amount)} — vence ${brd(b.due_date)}${b.due_date < day ? ' (VENCIDA)' : ''}`).join('\n')}`);
  if (f.receivables.length) out.push(`Valores a receber já vencidos (${f.receivables.length}):\n${f.receivables.slice(0, 10).map((r) => `- ${r.description} ${money(r.amount)} — venceu ${brd(r.due_date)}`).join('\n')}`);
  if (f.checkins.length) out.push(`Check-ins aguardando a sua análise (${f.checkins.length}): ${f.checkins.map((c) => c.full_name).join(', ')}.`);
  if (f.leads.length) out.push(`Leads com retorno marcado para hoje ou atrasado (${f.leads.length}): ${f.leads.map((l) => l.name).join(', ')}.`);
  return out.join('\n\n');
}

function plainSummary(day, f) {
  const prio = [];
  const late = f.tasks.filter((t) => t.due_date < day);
  if (f.bills.some((b) => b.due_date <= day)) prio.push('Pagar as contas que vencem hoje');
  if (late.length) prio.push(`Resolver ${late.length} tarefa(s) atrasada(s)`);
  if (f.checkins.length) prio.push(`Analisar ${f.checkins.length} check-in(s) de alunos`);
  if (f.leads.length) prio.push(`Dar retorno a ${f.leads.length} lead(s)`);
  if (f.events.length) prio.push(`Cumprir a agenda: ${f.events.length} compromisso(s)`);
  return `Bom dia! ☀️ Aqui está o resumo do seu dia.\n\n${prio.length ? `Prioridades:\n${prio.slice(0, 3).map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n` : 'Nada urgente hoje. 🎉\n\n'}${factsText(day, f)}`;
}

async function runResumo(cfg) {
  const day = nowLocal().slice(0, 10);
  const facts = dayFacts(day);
  let text = plainSummary(day, facts);
  let usedAi = false;
  let aiError = null;
  if (cfg.options.use_ai && aiStatus().configured) {
    try {
      text = await aiComplete({
        system: 'Você é a Secretária Pessoal da treinadora Gika (Gika Treinadora, GFIT Trainer e Game Soul Sports). Escreva em português do Brasil, em tom próximo e direto, um resumo da manhã curto (até 250 palavras), sem markdown pesado: comece com "Bom dia!", traga as 3 prioridades do dia numeradas, depois a agenda e os alertas importantes (contas, atrasos, check-ins, leads). Use só os dados recebidos; não invente nada.',
        text: factsText(day, facts),
      });
      usedAi = true;
    } catch (e) {
      aiError = e.message;
    }
  }
  const owner = ownerUser();
  const sent = ['avisos do sistema'];
  const errors = [];
  notify({ kind: 'resumo', title: `☀️ Resumo da manhã — ${brd(day)}`, body: text, link: '/agentes', dedupe: `resumo:${day}` });
  // Também fica no histórico de conversas da Secretária, para continuar o assunto com ela.
  if (owner) {
    const chat = db.prepare(`INSERT INTO agent_chats (agent, user_id, title) VALUES ('secretaria', ?, ?)`).run(owner.id, `Resumo da manhã ${brd(day)}`).lastInsertRowid;
    const ins = db.prepare('INSERT INTO agent_messages (chat_id, role, content) VALUES (?, ?, ?)');
    ins.run(chat, 'user', JSON.stringify([{ type: 'text', text: 'Resumo da manhã (automático)' }]));
    ins.run(chat, 'assistant', JSON.stringify([{ type: 'text', text }]));
  }
  const ch = channelStatus();
  if (cfg.options.email && ch.email.connected && owner?.email) {
    try { await sendEmail({ to: owner.email, subject: `Resumo da manhã — ${brd(day)}`, text, name: owner.name }); sent.push('e-mail'); } catch (e) { errors.push(`e-mail: ${e.message}`); }
  }
  if (cfg.options.whatsapp && ch.whatsapp.connected && cfg.options.owner_phone) {
    try { await sendWhatsApp({ to: cfg.options.owner_phone, text, name: owner?.name }); sent.push('WhatsApp'); } catch (e) { errors.push(`WhatsApp: ${e.message}`); }
  }
  const summary = `Resumo ${usedAi ? 'escrito pela IA' : 'montado sem IA'} e entregue em: ${sent.join(', ')}.${aiError ? ` (IA indisponível: ${aiError})` : ''}${errors.length ? ` Falhas: ${errors.join(' · ')}` : ''}`;
  return { status: errors.length ? 'parcial' : 'ok', summary, detail: text };
}

// ---------- 2. Lembretes ----------
function runLembretes(cfg) {
  const now = nowLocal();
  const day = now.slice(0, 10);
  const o = cfg.options;
  const made = [];
  if (o.eventos) {
    const until = toLocal(new Date(Date.now() + o.minutos_antes * 60000));
    const evs = db.prepare(`SELECT e.id, e.title, e.start_at, s.full_name student FROM events e LEFT JOIN students s ON s.id = e.student_id
      WHERE e.status = 'pendente' AND e.start_at > ? AND e.start_at <= ? ORDER BY e.start_at`).all(now, until);
    for (const e of evs) {
      if (notify({ kind: 'lembrete', title: `📅 ${e.start_at.slice(11, 16)} — ${e.title}`, body: `Compromisso às ${e.start_at.slice(11, 16)}${e.student ? ` com ${e.student}` : ''}.`, link: '/agenda', dedupe: `evento:${e.id}:${e.start_at}` })) made.push(`compromisso ${e.title}`);
    }
  }
  // Tarefas e contas: um aviso por dia, a partir das 8h.
  if (now.slice(11, 16) >= '08:00') {
    if (o.tarefas) {
      const ts = db.prepare(`SELECT title, due_date FROM tasks WHERE status = 'pendente' AND due_date IS NOT NULL AND due_date <= ? ORDER BY due_date LIMIT 20`).all(day);
      if (ts.length) {
        const late = ts.filter((t) => t.due_date < day).length;
        if (notify({ kind: 'lembrete', title: `✅ ${ts.length} tarefa(s) para hoje${late ? ` · ${late} atrasada(s)` : ''}`, body: ts.map((t) => `• ${t.title} — ${t.due_date < day ? `atrasada desde ${brd(t.due_date)}` : 'hoje'}`).join('\n'), link: '/tarefas', dedupe: `tarefas:${day}` })) made.push(`${ts.length} tarefa(s)`);
      }
    }
    if (o.contas) {
      const bills = db.prepare(`SELECT business, description, amount, due_date FROM finance_entries WHERE kind = 'despesa' AND paid = 0 AND due_date IN (?, ?) ORDER BY due_date`).all(day, addDays(day, 1));
      if (bills.length) {
        const total = bills.reduce((a, b) => a + Number(b.amount || 0), 0);
        if (notify({ kind: 'lembrete', title: `💸 ${bills.length} conta(s) a pagar hoje e amanhã — ${money(total)}`, body: bills.map((b) => `• ${b.description} ${money(b.amount)} — ${b.due_date === day ? 'hoje' : 'amanhã'}`).join('\n'), link: '/financeiro', dedupe: `contas:${day}` })) made.push(`${bills.length} conta(s)`);
      }
    }
  }
  if (o.checkin_sem_resposta) {
    const limit = new Date(Date.now() - o.dias_sem_resposta * 864e5).toISOString().slice(0, 19).replace('T', ' ');
    const rows = db.prepare(`SELECT i.id, i.student_id, s.full_name FROM automation_items i JOIN students s ON s.id = i.student_id
      WHERE i.automation IN ('checkin_mensal', 'checkin_semestral') AND i.answered_at IS NULL AND i.reminded_at IS NULL AND i.sent_at IS NOT NULL AND i.sent_at <= ?`).all(limit);
    for (const r of rows) {
      notify({ kind: 'lembrete', title: `⏰ ${firstName(r.full_name)} ainda não respondeu o check-in`, body: `${r.full_name} recebeu o link do check-in do mês há ${o.dias_sem_resposta} dias e ainda não respondeu. Vale mandar uma mensagem.`, link: '/automacoes', dedupe: `checkin-sem-resposta:${r.id}` });
      db.prepare(`UPDATE automation_items SET reminded_at = datetime('now') WHERE id = ?`).run(r.id);
      made.push(`check-in sem resposta de ${r.full_name}`);
    }
  }
  return { status: 'ok', summary: made.length ? `Avisos criados: ${made.join(', ')}.` : 'Nada para avisar agora.', silent: !made.length };
}

// ---------- 3. Check-in mensal ----------
export function checkinMessage(name, url, key = 'checkin_mensal') {
  if (key === 'checkin_semestral') return `Oi, ${firstName(name)}! 💪 Chegou a hora do check-in do semestre.\nÉ um balanço dos seus últimos 6 meses, leva uns 4 minutinhos:\n${url}\n\nCom ele eu planejo os seus próximos 6 meses. Obrigada! — Gika`;
  return `Oi, ${firstName(name)}! 💪 Chegou a hora do check-in do mês.\nResponda por este link, leva uns 2 minutinhos:\n${url}\n\nAssim eu ajusto o seu treino para o próximo mês. Obrigada! — Gika`;
}

async function runCheckin(cfg, { period }, key = 'checkin_mensal') {
  const ch = channelStatus();
  const o = cfg.options;
  const students = db.prepare(`SELECT DISTINCT s.id, s.full_name, s.phone, s.email FROM consulting c JOIN students s ON s.id = c.student_id
    WHERE c.status = 'ativo' AND s.status = 'ativo' ORDER BY s.full_name`).all();
  const res = { whatsapp: 0, email: 0, manual: 0, erro: 0, ja: 0 };
  const lines = [];
  for (const st of students) {
    const done = db.prepare(`SELECT status FROM automation_items WHERE automation = ? AND period = ? AND student_id = ?`).get(key, period, st.id);
    if (done && done.status !== 'erro' && done.status !== 'manual') { res.ja++; continue; }
    const url = `${siteUrl()}${createFormLink(st.id, key).path}`;
    const text = checkinMessage(st.full_name, url, key);
    let channel = null;
    let error = null;
    if (ch.whatsapp.connected && st.phone) {
      try {
        if (o.template) await sendWhatsApp({ to: st.phone, template: { name: o.template, language: o.language || 'pt_BR', params: [firstName(st.full_name), url] }, student_id: st.id, name: st.full_name });
        else await sendWhatsApp({ to: st.phone, text, student_id: st.id, name: st.full_name });
        channel = 'whatsapp';
      } catch (e) { error = `WhatsApp: ${e.message}`; }
    }
    if (!channel && o.fallback_email && ch.email.connected && st.email) {
      try { await sendEmail({ to: st.email, subject: key === 'checkin_semestral' ? 'Check-in do semestre 💪' : 'Check-in do mês 💪', text, student_id: st.id, name: st.full_name }); channel = 'email'; error = null; } catch (e) { error = [error, `e-mail: ${e.message}`].filter(Boolean).join(' · '); }
    }
    // Sem canal automático: fica na lista "Para enviar" com o botão do WhatsApp pronto.
    const status = channel ? 'enviado' : error ? 'erro' : 'manual';
    db.prepare(`INSERT INTO automation_items (automation, period, student_id, channel, status, text, error, sent_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(automation, period, student_id) DO UPDATE SET channel = excluded.channel, status = excluded.status, text = excluded.text, error = excluded.error, sent_at = excluded.sent_at, answered_at = NULL, reminded_at = NULL`)
      .run(key, period, st.id, channel || 'whatsapp', status, channel ? null : text, error, channel ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null);
    logCheckinSend({ studentId: st.id, kind: key, channel, status: channel ? 'enviado' : status === 'erro' ? 'erro' : 'para_enviar', error, origin: 'automacao' });
    if (channel) res[channel]++;
    else res[status]++;
    lines.push(`${st.full_name}: ${channel ? `enviado por ${channel === 'email' ? 'e-mail' : 'WhatsApp'}` : error || 'para enviar à mão (sem WhatsApp conectado)'}`);
  }
  const parts = [];
  if (res.whatsapp) parts.push(`${res.whatsapp} pelo WhatsApp`);
  if (res.email) parts.push(`${res.email} por e-mail`);
  if (res.manual) parts.push(`${res.manual} para você enviar com um clique`);
  if (res.erro) parts.push(`${res.erro} com erro`);
  if (res.ja) parts.push(`${res.ja} já tinham recebido`);
  const summary = students.length ? `${key === 'checkin_semestral' ? 'Check-in semestral' : 'Check-in'} de ${period}: ${parts.join(', ') || 'nada a fazer'}.` : 'Nenhum aluno ativo na consultoria.';
  if (res.manual || res.erro) notify({ kind: 'automacao', title: `📲 ${key === 'checkin_semestral' ? 'Check-in do semestre' : 'Check-in do mês'}: ${res.manual + res.erro} aluno(s) para enviar`, body: `${summary}\nAbra Automações para enviar pelo WhatsApp com um clique.`, link: '/automacoes', dedupe: `${key}-manual:${period}:${res.manual + res.erro}` });
  return { status: res.erro ? 'parcial' : 'ok', summary, detail: lines.join('\n') };
}

// ---------- Execução ----------
const running = new Set();
// Onboarding GFIT: e-mails para os treinadores (Assinantes GFIT) que entraram há até 10 dias.
// Os alunos ficam no app da GFIT, não neste sistema: para eles os textos servem de modelo para a equipe do app.
export function fillVars(text, vars) {
  return String(text || '').replace(/\{\{([a-z_]+)\}\}/g, (m, k) => (vars[k] ? vars[k] : m));
}
async function runOnboardingGfit(cfg) {
  const ch = channelStatus();
  const today = nowLocal().slice(0, 10);
  const emails = db.prepare("SELECT * FROM client_emails WHERE business = 'gfit' AND active = 1 AND audience IN ('treinador','todos') AND day_offset IS NOT NULL ORDER BY day_offset, step").all();
  if (!emails.length) return { status: 'ok', summary: 'Nenhum e-mail de treinador ativo na régua da GFIT.' };
  const since = addDays(today, -10);
  const customers = db.prepare("SELECT id, name, email, start_date FROM gfit_customers WHERE email IS NOT NULL AND email <> '' AND start_date >= ? AND start_date <= ? AND status IN ('trial','ativo') ORDER BY start_date").all(since, today);
  if (!ch.email.connected) {
    const pend = customers.length;
    if (pend) notify({ kind: 'automacao', title: '📱 Onboarding GFIT esperando o e-mail', body: `${pend} treinador(es) novo(s) esperando os e-mails do onboarding. Conecte o e-mail em Comunicação → Integrações.`, link: '/integracoes', dedupe: `gfit-onb-noemail:${today}` });
    return { status: 'parcial', summary: pend ? `E-mail não conectado: ${pend} treinador(es) esperando.` : 'E-mail não conectado (nenhum treinador novo agora).' };
  }
  const o = cfg.options;
  const sent = db.prepare('SELECT 1 FROM gfit_onboarding_sent WHERE customer_id = ? AND email_id = ? AND status = ?');
  const mark = db.prepare(`INSERT INTO gfit_onboarding_sent (customer_id, email_id, status, error) VALUES (?, ?, ?, ?)
    ON CONFLICT(customer_id, email_id) DO UPDATE SET status = excluded.status, error = excluded.error, sent_at = datetime('now')`);
  let ok = 0;
  let fail = 0;
  const lines = [];
  for (const c of customers) {
    const days = Math.round((Date.parse(today) - Date.parse(c.start_date)) / 86400000);
    const vars = { nome: firstName(c.name), link_painel: o.link_painel, link_tutorial: o.link_tutorial || o.link_painel, link_suporte: o.link_suporte, cupom_gamesoul: o.cupom_gamesoul };
    for (const e of emails) {
      if (e.day_offset > days || sent.get(c.id, e.id, 'enviado')) continue;
      try {
        await sendEmail({ to: c.email, subject: fillVars(e.subject, vars), text: fillVars(e.body, vars), name: c.name });
        mark.run(c.id, e.id, 'enviado', null);
        ok++;
        lines.push(`${c.name}: "${e.phase}" enviado.`);
      } catch (err) {
        mark.run(c.id, e.id, 'erro', String(err.message).slice(0, 300));
        fail++;
        lines.push(`${c.name}: "${e.phase}" com erro (${err.message}).`);
      }
    }
  }
  const summary = ok || fail ? `Onboarding GFIT: ${ok} e-mail(s) enviado(s)${fail ? `, ${fail} com erro` : ''}.` : 'Onboarding GFIT: nenhum e-mail para enviar hoje.';
  return { status: fail ? 'parcial' : 'ok', summary, detail: lines.join('\n') || null };
}

async function runRelatorio(cfg) {
  const owner = ownerUser();
  if (!owner) return { status: 'ok', summary: 'Sem conta de administrador para receber o relatório.' };
  const wk = weekStart();
  const data = weeklyReport(owner.id, wk);
  let text = reportText(data);
  let usedAi = false;
  let aiError = null;
  if (cfg.options.use_ai && aiStatus().configured) {
    try {
      text = await aiComplete({
        system: 'Você é a Sol, secretária pessoal da Gika (Gika Treinadora, GFIT Trainer e Game Soul Sports). Reescreva o relatório da semana em português do Brasil, em tom caloroso e direto, como uma pessoa falando com ela (até 300 palavras). Comece reconhecendo o que ela conquistou, depois o que foi feito, os números da semana, o que fica para a próxima (em ordem de prioridade) e termine com uma sugestão curta para a semana que vem. Use só os dados recebidos; não invente nada. Pode usar emojis com moderação e listas curtas.',
        text: reportText(data),
      });
      usedAi = true;
    } catch (e) {
      aiError = e.message;
    }
  }
  const title = `📊 Relatório da semana — ${brd(wk).slice(0, 5)} a ${brd(addDays(wk, 6)).slice(0, 5)}`;
  notify({ userIds: [owner.id], kind: 'resumo', title, body: text, link: '/agentes', dedupe: `relatorio:${wk}` });
  const chat = db.prepare(`INSERT INTO agent_chats (agent, user_id, title) VALUES ('secretaria', ?, ?)`).run(owner.id, title.replace('📊 ', '')).lastInsertRowid;
  const ins = db.prepare('INSERT INTO agent_messages (chat_id, role, content) VALUES (?, ?, ?)');
  ins.run(chat, 'user', JSON.stringify([{ type: 'text', text: 'Relatório da semana (automático)' }]));
  ins.run(chat, 'assistant', JSON.stringify([{ type: 'text', text }]));
  const sent = ['avisos do sistema', 'conversa com a Sol'];
  const errors = [];
  if (cfg.options.email && channelStatus().email.connected && owner.email) {
    try { await sendEmail({ to: owner.email, subject: title.replace('📊 ', ''), text, name: owner.name }); sent.push('e-mail'); } catch (e) { errors.push(`e-mail: ${e.message}`); }
  }
  const summary = `${data.done.length} afazer(es) feito(s), ${data.open.length} para a próxima semana, ${data.tasksDone.length} tarefa(s) concluída(s). Relatório ${usedAi ? 'escrito pela IA' : 'montado sem IA'} e entregue em: ${sent.join(', ')}.${aiError ? ` (IA indisponível: ${aiError})` : ''}${errors.length ? ` Falhas: ${errors.join(' · ')}` : ''}`;
  return { status: errors.length ? 'parcial' : 'ok', summary, detail: text };
}

const WEEKDAY = { sex: 5, sab: 6, dom: 0 };
const WEEKDAY_LABEL = { sex: 'sexta', sab: 'sábado', dom: 'domingo' };
const weekdayOf = (day) => new Date(`${day}T12:00:00Z`).getUTCDay();

const RUNNERS = { resumo_manha: runResumo, lembretes: runLembretes, checkin_mensal: runCheckin, checkin_semestral: (cfg, o) => runCheckin(cfg, o, 'checkin_semestral'), relatorio_semanal: runRelatorio, onboarding_gfit: runOnboardingGfit };

export async function runAutomation(key, { trigger = 'agenda', period = null } = {}) {
  if (!DEFS[key]) throw Object.assign(new Error('Automação desconhecida.'), { status: 404 });
  if (running.has(key)) throw Object.assign(new Error('Essa automação já está rodando. Aguarde um instante.'), { status: 409 });
  running.add(key);
  const cfg = getConfig(key);
  const runId = startRun(key, trigger);
  try {
    const out = await RUNNERS[key](cfg, { period: period || nowLocal().slice(0, 7) });
    // Lembretes rodam a cada 15 minutos: as rodadas sem novidade não ficam no histórico.
    if (out.silent && trigger === 'agenda') db.prepare('DELETE FROM automation_runs WHERE id = ?').run(runId);
    else endRun(runId, out.status, out.summary, out.detail);
    db.prepare(`INSERT INTO automations (key, enabled, time, options, last_run_at) VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET last_run_at = excluded.last_run_at`).run(key, cfg.enabled ? 1 : 0, cfg.time, JSON.stringify(cfg.options));
    return { ...out, id: Number(runId) };
  } catch (e) {
    endRun(runId, 'erro', e.message || 'Erro inesperado.');
    console.error(`Automação ${key}`, e);
    throw e;
  } finally {
    running.delete(key);
  }
}

/** Período da automação que deve rodar agora (ou null). Uma vez por período. */
export function duePeriod(key, cfg, now = nowLocal()) {
  if (!cfg.enabled) return null;
  const day = now.slice(0, 10);
  const hm = now.slice(11, 16);
  if (key === 'lembretes') {
    const slot = `${day}T${hm.slice(0, 2)}:${String(Math.floor(Number(hm.slice(3)) / 15) * 15).padStart(2, '0')}`;
    return hm >= '06:00' && hm <= '22:00' && cfg.last_period !== slot ? slot : null;
  }
  if (hm < cfg.time) return null;
  if (key === 'resumo_manha') {
    // Só até 3 horas depois do horário: se o servidor ficou fora, não manda um "bom dia" à tarde.
    const [h, m] = cfg.time.split(':').map(Number);
    const limit = `${String(Math.min(23, h + 3)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    return hm <= limit && cfg.last_period !== day ? day : null;
  }
  if (CHECKIN_KEYS.includes(key)) {
    const target = cfg.options.day === 'ultimo' ? lastDayOfMonth(day) : Number(cfg.options.day);
    const month = day.slice(0, 7);
    if (key === 'checkin_semestral' && !monthsOf(cfg).includes(Number(day.slice(5, 7)))) return null;
    return Number(day.slice(8, 10)) === target && cfg.last_period !== month ? month : null;
  }
  if (key === 'onboarding_gfit') return cfg.last_period !== day ? day : null;
  if (key === 'relatorio_semanal') {
    const wk = weekStart(new Date(`${day}T12:00:00Z`));
    return weekdayOf(day) === (WEEKDAY[cfg.options.day] ?? 5) && cfg.last_period !== wk ? wk : null;
  }
  return null;
}

export async function tick(now = nowLocal()) {
  for (const key of Object.keys(DEFS)) {
    const cfg = getConfig(key);
    const period = duePeriod(key, cfg, now);
    if (!period || running.has(key)) continue;
    db.prepare(`INSERT INTO automations (key, enabled, time, options, last_period) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET last_period = excluded.last_period`).run(key, cfg.enabled ? 1 : 0, cfg.time, JSON.stringify(cfg.options), period);
    try {
      await runAutomation(key, { trigger: 'agenda', period: CHECKIN_KEYS.includes(key) ? period : null });
    } catch {
      /* já registrado no histórico */
    }
  }
}

export function startScheduler() {
  const run = () => tick().catch((e) => console.error('Agendador das automações', e));
  setTimeout(run, 20_000).unref();
  setInterval(run, 60_000).unref();
  setInterval(() => {
    try {
      pruneNotifications();
      pruneWeekly();
      db.prepare(`DELETE FROM automation_runs WHERE started_at < datetime('now', '-180 days')`).run();
      // O texto com o link do aluno não fica guardado depois de 15 dias.
      db.prepare(`UPDATE automation_items SET text = NULL WHERE text IS NOT NULL AND created_at < datetime('now', '-15 days')`).run();
    } catch (e) { console.error('Limpeza das automações', e); }
  }, 6 * 3600e3).unref();
}

// ---------- Painel ----------
export function overview() {
  const ch = channelStatus();
  const items = Object.entries(DEFS).map(([key, def]) => {
    const cfg = getConfig(key);
    const last = db.prepare('SELECT status, summary, started_at, trigger FROM automation_runs WHERE automation = ? ORDER BY id DESC LIMIT 1').get(key);
    return { ...cfg, label: def.label, icon: def.icon, about: def.about, usesAi: def.usesAi, hasTime: !!def.defaults.time, last: last || null, next: nextRun(key, cfg) };
  });
  const period = nowLocal().slice(0, 7);
  const checkin = db.prepare(`SELECT i.id, i.automation, i.period, i.status, i.channel, i.error, i.text, i.sent_at, i.answered_at, i.reminded_at, s.id student_id, s.full_name, s.phone
    FROM automation_items i JOIN students s ON s.id = i.student_id WHERE i.automation IN ('checkin_mensal', 'checkin_semestral') AND i.period >= ? ORDER BY i.period DESC, s.full_name`).all(previousMonth(period));
  const consult = db.prepare(`SELECT COUNT(DISTINCT s.id) c, SUM(CASE WHEN s.phone IS NOT NULL AND s.phone <> '' THEN 1 ELSE 0 END) phone FROM consulting c JOIN students s ON s.id = c.student_id WHERE c.status = 'ativo' AND s.status = 'ativo'`).get();
  return {
    items,
    channels: { whatsapp: ch.whatsapp.connected, email: ch.email.connected, ai: aiStatus().configured },
    checkin: { rows: checkin.map((r) => ({ ...r, wa: r.text && r.phone ? waLink(r.phone, r.text) : null, text: undefined })), period, students: consult.c || 0 },
    runs: db.prepare('SELECT id, automation, trigger, status, summary, started_at, finished_at FROM automation_runs ORDER BY id DESC LIMIT 40').all(),
  };
}

function previousMonth(period) {
  const [y, m] = period.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}
function waLink(phone, text) {
  let d = String(phone).replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
function nextRun(key, cfg) {
  if (!cfg.enabled) return null;
  const now = nowLocal();
  const day = now.slice(0, 10);
  if (key === 'lembretes') return 'a cada 15 minutos (das 6h às 22h)';
  if (key === 'onboarding_gfit') return `${cfg.last_period === day || now.slice(11, 16) > cfg.time ? brd(addDays(day, 1)) : brd(day)} às ${cfg.time}`;
  if (key === 'relatorio_semanal') {
    const target = WEEKDAY[cfg.options.day] ?? 5;
    let d = day;
    const doneToday = cfg.last_period === weekStart(new Date(`${day}T12:00:00Z`)) || now.slice(11, 16) > cfg.time;
    for (let i = 0; i < 8; i++) {
      if (weekdayOf(d) === target && !(d === day && doneToday)) break;
      d = addDays(d, 1);
    }
    return `${WEEKDAY_LABEL[cfg.options.day] || 'sexta'}, ${brd(d)} às ${cfg.time}`;
  }
  if (key === 'resumo_manha') return `${cfg.last_period === day || now.slice(11, 16) > cfg.time ? brd(addDays(day, 1)) : brd(day)} às ${cfg.time}`;
  if (key === 'checkin_semestral') {
    const targetOf = (d) => (cfg.options.day === 'ultimo' ? lastDayOfMonth(d) : Number(cfg.options.day));
    let m = `${day.slice(0, 7)}-01`;
    for (let i = 0; i < 13; i++) {
      const month = m.slice(0, 7);
      const date = `${month}-${String(targetOf(m)).padStart(2, '0')}`;
      if (monthsOf(cfg).includes(Number(month.slice(5, 7))) && cfg.last_period !== month && (date > day || (date === day && now.slice(11, 16) <= cfg.time))) return `${brd(date)} às ${cfg.time}`;
      m = `${addDays(`${month}-28`, 7).slice(0, 7)}-01`;
    }
    return null;
  }
  if (key === 'checkin_mensal') {
    const month = day.slice(0, 7);
    const targetOf = (d) => (cfg.options.day === 'ultimo' ? lastDayOfMonth(d) : Number(cfg.options.day));
    let date = `${month}-${String(targetOf(day)).padStart(2, '0')}`;
    if (cfg.last_period === month || date < day || (date === day && now.slice(11, 16) > cfg.time && cfg.last_period === month)) {
      const nm = addDays(`${month}-28`, 7).slice(0, 7);
      date = `${nm}-${String(targetOf(`${nm}-01`)).padStart(2, '0')}`;
    }
    return `${brd(date)} às ${cfg.time}`;
  }
  return null;
}

/** Marcar como enviado à mão (depois de clicar no botão do WhatsApp). */
export function markItemSent(id) {
  const r = db.prepare(`UPDATE automation_items SET status = 'enviado', channel = 'whatsapp', sent_at = datetime('now'), error = NULL, text = NULL WHERE id = ? AND answered_at IS NULL`).run(Number(id));
  if (!r.changes) throw Object.assign(new Error('Item não encontrado.'), { status: 404 });
}

export { adminIds };

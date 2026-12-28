// Conversa com um agente de IA (texto, microfone e leitura em voz alta).
// Usada nas salas de Agentes de IA e no botão flutuante da Secretária.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, brDateTime } from '../api.js';
import { Modal, useToast } from './ui.jsx';
import { DraftCard, useMsgStatus } from './Messaging.jsx';

export const TOOL_LABEL = { listar_registros: 'consultando cadastros', resumir_registros: 'calculando totais', criar_tarefa: 'criando tarefa', agendar_compromisso: 'agendando', criar_anotacao: 'salvando anotação', criar_registro: 'registrando', atualizar_registro: 'atualizando', preparar_mensagem: 'escrevendo mensagem', ver_agenda: 'consultando a agenda e o Google Agenda', excluir_registro: 'excluindo', lembrar_sobre_ela: 'guardando na memória', esquecer: 'esquecendo', ver_conexoes: 'conferindo as conexões', relatorio_da_semana: 'montando o relatório da semana' };

// Markdown simples e seguro (sem HTML): títulos, listas, negrito.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
}
export function Rich({ text }) {
  const blocks = [];
  let list = null;
  text.split('\n').forEach((line, i) => {
    const li = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) {
      if (!list) { list = []; blocks.push(<ul key={`l${i}`} className="agent-list">{list}</ul>); }
      list.push(<li key={i}>{inline(li[1])}</li>);
      return;
    }
    list = null;
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) blocks.push(<div key={i} className="agent-h">{inline(h[1])}</div>);
    else if (line.trim()) blocks.push(<p key={i}>{inline(line)}</p>);
  });
  return <div className="agent-rich">{blocks}</div>;
}

export async function ask(agent, body, onEvent) {
  const res = await fetch(`/api/agentes/${agent}/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify(body), credentials: 'same-origin' });
  if (!res.ok || !res.headers.get('content-type')?.includes('text/event-stream')) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Erro ao falar com o agente.');
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = chunk.match(/^event: (.*)$/m)?.[1];
      const data = chunk.match(/^data: (.*)$/m)?.[1];
      if (ev && data) onEvent(ev, JSON.parse(data));
    }
  }
}

export function KeyModal({ status, onClose, onSaved }) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const save = async (value) => {
    try {
      await api('/agentes/key', { method: 'PUT', body: { key: value } });
      toast(value ? 'Chave salva. Os agentes estão prontos.' : 'Chave removida.');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <Modal title="Configurar a IA dos agentes" onClose={onClose} footer={
      <>
        {status.configured && status.source === 'sistema' && <button className="btn" onClick={() => confirm('Remover a chave? Os agentes param de funcionar.') && save('')}>Remover chave</button>}
        <button className="btn primary" disabled={!key} onClick={() => save(key)}>Salvar chave</button>
      </>
    }>
      <div className="stack" style={{ gap: 10 }}>
        <div className="small">Os agentes usam o Claude, da Anthropic. A conta e os créditos ficam no site da Anthropic:</div>
        <div className="ai-links">
          <a className="btn" href="https://console.anthropic.com/settings/billing" target="_blank" rel="noreferrer">💳 Comprar créditos ↗</a>
          <a className="btn" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">🔑 Criar / ver chaves ↗</a>
          <a className="btn" href="https://console.anthropic.com/usage" target="_blank" rel="noreferrer">📊 Ver consumo ↗</a>
        </div>
        <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Entre na sua conta da Anthropic (ou crie uma) e, em <strong>Comprar créditos</strong>, adicione saldo. O uso é cobrado por pergunta.</li>
          <li>Em <strong>Criar / ver chaves</strong>, crie uma chave e cole abaixo. Se já ligou antes, não precisa colar de novo: só coloque créditos.</li>
        </ol>
        {status.source === 'env' ? <div className="alert">A chave já está configurada no servidor (variável de ambiente).</div> : (
          <label>Chave da API<input type="password" autoComplete="off" value={key} placeholder={status.configured ? '•••••••• (já configurada — cole uma nova para trocar)' : 'sk-ant-…'} onChange={(e) => setKey(e.target.value)} /></label>
        )}
        <div className="muted small">A chave fica guardada criptografada no servidor e nunca volta para a tela. Ao conversar, os dados consultados pelo agente (títulos, valores, nomes de leads e clientes) são enviados à Anthropic para gerar a resposta. O cofre de senhas e dados de saúde de alunos nunca são enviados.</div>
      </div>
    </Modal>
  );
}


const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const plain = (t) => t.replace(/\*\*/g, '').replace(/^#{1,4}\s+/gm, '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '').replace(/[`_>]/g, '');
function speak(text, onEnd) {
  const synth = window.speechSynthesis;
  if (!synth) return false;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(plain(text));
  u.lang = 'pt-BR';
  const voices = synth.getVoices();
  const pt = voices.filter((x) => x.lang?.toLowerCase().replace('_', '-').startsWith('pt-br'));
  // Prefere uma voz feminina e natural (nomes comuns nos navegadores), depois qualquer voz em português.
  const v = pt.find((x) => /luciana|francisca|thalita|vit[oó]ria|maria|female|feminina|google portugu/i.test(x.name)) || pt[0] || voices.find((x) => x.lang?.toLowerCase().startsWith('pt'));
  if (v) u.voice = v;
  u.rate = 1.05;
  u.onend = onEnd;
  u.onerror = onEnd;
  synth.speak(u);
  return true;
}

/** Conversa com o agente de IA da sala. */
// Itens que o agente apagou nesta resposta, com botão para desfazer cada um.
function DeletedCard({ items, onRestored }) {
  const toast = useToast();
  const [back, setBack] = useState({});
  const undo = async (it) => {
    try {
      await api(`/agentes/lixeira/${it.trash_id}/desfazer`, { method: 'POST' });
      setBack((b) => ({ ...b, [it.trash_id]: true }));
      toast(`Restaurado: ${it.kind} "${it.title}".`);
      onRestored?.();
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <div className="ag-deleted">
      {items.map((it) => (
        <div key={it.trash_id} className="ag-deleted-row">
          <span>{back[it.trash_id] ? '↩' : '🗑'} <span className="muted small">{it.kind}:</span> <span style={back[it.trash_id] ? undefined : { textDecoration: 'line-through' }}>{it.title}</span></span>
          {back[it.trash_id] ? <span className="muted small">restaurado</span> : <button className="btn sm" onClick={() => undo(it)}>↩ Desfazer</button>}
        </div>
      ))}
    </div>
  );
}

// Cartões do topo da conversa com a Sol: Hoje, Contas e Agenda (clique = pergunta pronta).
function useSaudacao() {
  const [g, setG] = useState(null);
  useEffect(() => {
    const load = () => api('/agentes/saudacao').then(setG).catch(() => setG(false));
    load();
    window.addEventListener('weekly', load); window.addEventListener('weekly-sync', load);
    return () => { window.removeEventListener('weekly', load); window.removeEventListener('weekly-sync', load); };
  }, []);
  return g;
}
function SolCards({ compact, disabled, onAsk }) {
  const g = useSaudacao();
  if (!g) return null;
  const hoje = (g.tasksToday || 0) + (g.tasksLate || 0);
  const cards = [
    ['📋', 'Semana', g.weekly ? `${g.weekly} pra fazer` : 'tudo em dia', !!g.weekly, 'O que falta na minha semana?'],
    ['💰', 'Contas', g.bills ? `${g.bills} vencendo` : 'nada vencendo', !!g.bills, 'Quais contas estão vencendo?'],
    ['📅', 'Agenda', g.next ? `${g.next.time} ${g.next.title}` : g.events ? 'hoje já passou' : 'livre hoje', !!g.next, 'Como está minha agenda hoje?'],
  ];
  if (hoje) cards.splice(1, 0, ['⏰', 'Tarefas', `${hoje} hoje`, true, 'Quais tarefas tenho para hoje?']);
  return (
    <div className={`sc-cards ${compact ? 'mini' : ''}`}>
      {cards.slice(0, 3).map(([ic, label, val, hot, q]) => (
        <button key={label} className={`sc-card ${hot ? 'hot' : ''}`} disabled={disabled} onClick={() => onAsk(q)} title={q}>
          <span className="sc-card-ic" aria-hidden="true">{ic}</span>
          <span className="sc-card-txt"><span className="sc-card-l">{label}</span><span className="sc-card-v">{val}</span></span>
        </button>
      ))}
    </div>
  );
}
function SolHello({ agent }) {
  if (agent.key !== 'secretaria') {
    return (
      <div className="agent-msg assistant sc-hello">
        <strong>Oi! Aqui é o {agent.short || agent.name}.</strong> Eu leio os dados do sistema e crio tarefas, compromissos e anotações quando você pedir. Escolha uma sugestão abaixo ou escreva.
      </div>
    );
  }
  return <SolGreetMsg agent={agent} />;
}
function SolGreetMsg() {
  const g = useSaudacao();
  const nome = g?.firstName ? `, ${g.firstName.charAt(0).toUpperCase()}${g.firstName.slice(1)}` : '';
  const ola = !g ? 'Oi' : g.hour < 12 ? 'Bom dia' : g.hour < 18 ? 'Boa tarde' : 'Boa noite';
  return (
    <div className="agent-msg assistant sc-hello">
      <strong>{ola}{nome}!</strong> Me conta o que você precisa, ou toque num quadrinho acima. Para guardar algo na semana, é só dizer "anota pra mim…".
    </div>
  );
}

// Saudação da Sol (sem IA): resumo do dia com jeito de conversa.
function Greeting({ agent }) {
  const [g, setG] = useState(null);
  useEffect(() => { api('/agentes/saudacao').then(setG).catch(() => setG(false)); }, []);
  if (!g) return <div className="sol-greet"><div className="sol-av" aria-hidden="true">👩‍💼</div><p>Oi! Aqui é a {agent.short || agent.name}. Me conta, em que posso te ajudar?</p></div>;
  const nome = g.firstName ? `, ${g.firstName}` : '';
  const ola = g.hour < 12 ? 'Bom dia' : g.hour < 18 ? 'Boa tarde' : 'Boa noite';
  const parts = [];
  if (g.events) parts.push(g.next ? `você tem ${g.events} compromisso${g.events > 1 ? 's' : ''} hoje, o próximo às ${g.next.time} (${g.next.title})` : `seus ${g.events} compromisso${g.events > 1 ? 's' : ''} de hoje já passaram`);
  if (g.tasksToday) parts.push(`${g.tasksToday} tarefa${g.tasksToday > 1 ? 's' : ''} para hoje`);
  if (g.tasksLate) parts.push(`${g.tasksLate} atrasada${g.tasksLate > 1 ? 's' : ''}`);
  if (g.bills) parts.push(`${g.bills} conta${g.bills > 1 ? 's' : ''} vencendo`);
  if (g.weekly) parts.push(`${g.weekly} afazer${g.weekly > 1 ? 'es' : ''} na sua lista da semana`);
  const calm = ['Hoje tá tranquilo por aqui, nada pegando fogo. ☕', 'Dia leve hoje, nada atrasado. Aproveita!', 'Tudo em ordem por aqui, pode respirar.'];
  const resumo = parts.length ? `Já dei uma olhada: ${parts.join(', ')}.` : calm[new Date().getDate() % calm.length];
  return (
    <div className="sol-greet">
      <div className="sol-av" aria-hidden="true">👩‍💼</div>
      <div>
        <p><strong>{ola}{nome}!</strong> {resumo}</p>
        <p className="muted small">Me chama do seu jeito, por texto, 🎤 ou 📞. Se quiser que eu guarde algo pra semana, é só falar "guarda pra mim…".</p>
      </div>
    </div>
  );
}

export function RoomChat({ agent, ai, onChanged, compact = false }) {
  const toast = useToast();
  const nav = useNavigate();
  const ms = useMsgStatus();
  const [chatId, setChatId] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(null);
  const end = useRef(null);
  const rec = useRef(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(null);
  const [voiceReply, setVoiceReply] = useState(() => localStorage.getItem('agent_voice') === '1');
  const [convo, setConvo] = useState(false); // conversa por voz, mãos livres
  const [menu, setMenu] = useState(false);
  const convoRef = useRef(false);
  const silent = useRef(0);
  const sendRef = useRef(null);
  const who = agent.short || agent.name;
  const inputRef = useRef(null);
  useEffect(() => { setChatId(null); setMsgs([]); setText(''); }, [agent.key]);
  useEffect(() => () => { convoRef.current = false; rec.current?.abort(); window.speechSynthesis?.cancel(); }, []);
  // Escuta uma fala (para sozinha na pausa) e envia; usada na conversa por voz.
  function listenOnce() {
    if (!convoRef.current || rec.current) return;
    const r = new SR();
    r.lang = 'pt-BR';
    r.continuous = false;
    r.interimResults = true;
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      setText(finalText + interim);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { toast('Libere o microfone para o site nas permissões do navegador.', 'error'); stopConvo(); }
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      if (!convoRef.current) return;
      const q = finalText.trim();
      if (q) { silent.current = 0; sendRef.current?.(q, true); return; }
      silent.current += 1;
      if (silent.current >= 3) { stopConvo(); toast(`Encerrei a conversa por voz. É só tocar no 📞 para falar com a ${who} de novo.`); return; }
      setTimeout(listenOnce, 300);
    };
    rec.current = r;
    setListening(true);
    try { r.start(); } catch { setListening(false); rec.current = null; }
  }
  function startConvo() {
    if (!SR) { toast('A conversa por voz funciona no Chrome, Edge ou Safari.', 'error'); return; }
    window.speechSynthesis?.cancel(); setSpeaking(null);
    rec.current?.abort(); rec.current = null;
    convoRef.current = true; silent.current = 0; setConvo(true);
    listenOnce();
  }
  function stopConvo() {
    convoRef.current = false; setConvo(false);
    rec.current?.abort(); rec.current = null; setListening(false);
    window.speechSynthesis?.cancel(); setSpeaking(null);
  }
  const say = (i, t) => {
    if (speaking === i) { window.speechSynthesis?.cancel(); setSpeaking(null); return; }
    if (speak(t, () => setSpeaking((x) => (x === i ? null : x)))) setSpeaking(i);
    else toast('Este navegador não consegue ler em voz alta.', 'error');
  };
  const toggleVoice = () => { const v = !voiceReply; setVoiceReply(v); localStorage.setItem('agent_voice', v ? '1' : '0'); if (!v) { window.speechSynthesis?.cancel(); setSpeaking(null); } };
  function mic() {
    if (listening) { rec.current?.stop(); return; }
    if (!SR) { toast('Ditado por voz não funciona neste navegador. Use o Chrome, Edge ou Safari.', 'error'); return; }
    window.speechSynthesis?.cancel(); setSpeaking(null);
    const r = new SR();
    r.lang = 'pt-BR';
    r.continuous = true;
    r.interimResults = true;
    const base = text ? `${text.trim()} ` : '';
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      setText(base + finalText + interim);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Libere o microfone para o site nas permissões do navegador.', 'error');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Não consegui ouvir. Tente de novo.', 'error');
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      const q = (base + finalText).trim();
      if (finalText.trim() && q) send(q, true);
    };
    rec.current = r;
    setListening(true);
    r.start();
  }
  useEffect(() => { end.current?.parentElement?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [msgs, busy]);
  const chats = ai.chats.filter((c) => c.agent === agent.key);
  const configured = ai.status.configured;

  const openChat = async (id) => {
    if (!id) { setChatId(null); setMsgs([]); return; }
    try { const d = await api(`/agentes/chats/${id}`); setChatId(Number(id)); setMsgs(d.messages); } catch (e) { toast(e.message, 'error'); }
  };
  const delChat = async () => {
    if (!chatId || !confirm('Apagar esta conversa?')) return;
    await api(`/agentes/chats/${chatId}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'error'));
    setChatId(null); setMsgs([]); onChanged();
  };
  async function send(q, byVoice = false) {
    const question = (q ?? text).trim();
    if (!question || busy) return;
    setText('');
    setMsgs((m) => [...m, { role: 'user', text: question }]);
    setBusy(agent.humano ? 'digitando…' : 'pensando…');
    const wasNew = !chatId;
    const tools = new Set();
    try {
      await ask(agent.key, { chatId, text: question }, (ev, d) => {
        if (ev === 'start') setChatId(d.chatId);
        if (ev === 'step') { tools.add(d.tool); setBusy(agent.humano ? 'digitando…' : `${TOOL_LABEL[d.tool] || 'trabalhando'}…`); }
        if (ev === 'done') {
          setChatId(d.chatId);
          setMsgs((m) => {
            const idx = m.length;
            const after = () => { setSpeaking((x) => (x === idx ? null : x)); if (convoRef.current) setTimeout(listenOnce, 250); };
            if ((byVoice || voiceReply || convoRef.current) && d.text) { if (speak(d.text, after)) setSpeaking(idx); else after(); } else if (convoRef.current) after();
            if (d.weekly) setTimeout(() => window.dispatchEvent(new Event('weekly')), 0);
            return [...m, { role: 'assistant', text: d.text, tools: [...tools], drafts: d.drafts, deleted: d.deleted }];
          });
          if (d.created?.length) toast(`Criado: ${d.created.map((c) => `${c.kind} "${c.title}"`).join(', ')}.`);
          if (d.deleted?.length) toast(`Excluído: ${d.deleted.map((c) => `${c.kind} "${c.title}"`).join(', ')}. Dá para desfazer na conversa.`);
        }
        if (ev === 'error') throw new Error(d.message);
      });
    } catch (e) {
      toast(e.message, 'error');
      if (convoRef.current) stopConvo();
      if (wasNew) setChatId(null);
      setMsgs((m) => [...m, { role: 'error', text: e.message }]);
    } finally {
      setBusy(null);
      onChanged();
    }
  }

  sendRef.current = send;
  const convoState = listening ? 'Ouvindo… pode falar' : busy ? `${who} está ${agent.humano ? 'pensando no que dizer' : 'pensando'}…` : speaking !== null ? `${who} está falando…` : 'Um instante…';

  if (compact) {
    const starters = (agent.starters || []).filter((st) => !st.endsWith('…')).slice(0, agent.key === 'secretaria' ? 3 : 4);
    const curTitle = chatId ? (chats.find((c) => c.id === chatId)?.title || 'Conversa') : 'Nova conversa';
    return (
      <div className="ro-chat sc">
        <div className="sc-bar">
          <label className="sc-pick" title="Abrir uma conversa antiga">
            <span className="sc-pick-label">{curTitle}</span><span aria-hidden="true">▾</span>
            <select value={chatId || ''} onChange={(e) => openChat(e.target.value)} aria-label="Conversas">
              <option value="">Nova conversa</option>
              {chats.map((c) => <option key={c.id} value={c.id}>{c.title} · {brDateTime(c.updated_at)}</option>)}
            </select>
          </label>
          {chatId && <button className="sc-ic" onClick={() => openChat('')} title="Nova conversa" aria-label="Nova conversa">＋</button>}
          <div className="sc-menu-wrap">
            <button className="sc-ic" onClick={() => setMenu((v) => !v)} title="Mais opções" aria-label="Mais opções" aria-expanded={menu}>⋯</button>
            {menu && (
              <div className="sc-menu" role="menu" onMouseLeave={() => setMenu(false)}>
                <button role="menuitem" onClick={() => { toggleVoice(); setMenu(false); }}>{voiceReply ? '🔇 Parar de ler as respostas' : '🔊 Ler as respostas em voz alta'}</button>
                {chatId && <button role="menuitem" onClick={() => { setMenu(false); delChat(); }}>🗑 Apagar esta conversa</button>}
              </div>
            )}
          </div>
        </div>
        {agent.key === 'secretaria' && <SolCards compact={msgs.length > 0} disabled={!configured || !!busy} onAsk={(q) => send(q)} />}
        {convo && (
          <div className={`convo-bar ${listening ? 'listening' : ''}`} role="status">
            <span className="convo-wave" aria-hidden="true"><i /><i /><i /><i /></span>
            <span className="grow">{convoState}</span>
            <button className="btn sm" onClick={stopConvo}>Encerrar</button>
          </div>
        )}
        <div className="agent-msgs sc-msgs">
          {!msgs.length && <SolHello agent={agent} />}
          {msgs.map((m, i) => (
            <div key={i} className={`agent-msg ${m.role}`}>
              {m.role === 'assistant' ? <Rich text={m.text} /> : <div className="pre">{m.text}</div>}
              {m.role === 'assistant' && <button className={`msg-say ${speaking === i ? 'on' : ''}`} onClick={() => say(i, m.text)} title={speaking === i ? 'Parar' : 'Ouvir a resposta'}>{speaking === i ? '⏹' : '🔊'}</button>}
              {m.drafts?.map((dr, j) => <DraftCard key={j} draft={dr} connected={ms.data} />)}
              {m.deleted?.length > 0 && <DeletedCard items={m.deleted} onRestored={onChanged} />}
              {m.role === 'assistant' && (m.tools?.includes('criar_tarefa') || m.tools?.includes('agendar_compromisso')) && (
                <div className="row" style={{ marginTop: 6 }}>
                  {m.tools.includes('criar_tarefa') && <button className="btn sm" onClick={() => nav('/tarefas')}>Ver tarefas</button>}
                  {m.tools.includes('agendar_compromisso') && <button className="btn sm" onClick={() => nav('/agenda')}>Ver agenda</button>}
                </div>
              )}
            </div>
          ))}
          {busy && <div className="agent-msg assistant muted"><span className="agent-dots" /> {who} está {busy}</div>}
          <div ref={end} />
        </div>
        {!msgs.length && starters.length > 0 && (
          <div className="sc-chips">
            {starters.map((st) => <button key={st} disabled={!configured || !!busy} onClick={() => send(st)}>{st.replace(/^Oi Sol, /, '').replace(/^./, (c) => c.toUpperCase())}</button>)}
          </div>
        )}
        <form className="sc-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea ref={inputRef} rows={1} value={text} placeholder={!configured ? 'A IA ainda não está ligada.' : listening ? 'Ouvindo… toque em ■ para enviar' : `Mensagem para ${who}…`} disabled={!configured}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          {text.trim()
            ? <button className="sc-send" disabled={!!busy || !configured} title="Enviar" aria-label="Enviar">➤</button>
            : (
              <>
                <button type="button" className={`sc-ic ${listening ? 'on' : ''}`} onClick={mic} disabled={!configured || !!busy || convo} title={listening ? 'Parar e enviar' : 'Ditar a mensagem'} aria-label={listening ? 'Parar e enviar' : 'Ditar a mensagem'}>{listening ? '■' : '🎤'}</button>
                <button type="button" className={`sc-ic ${convo ? 'on' : ''}`} onClick={convo ? stopConvo : startConvo} disabled={!configured} title={convo ? 'Encerrar a conversa por voz' : `Conversar por voz com ${who}, sem tocar em nada`} aria-label="Conversa por voz">📞</button>
              </>
            )}
        </form>
      </div>
    );
  }

  return (
    <div className="ro-chat">
      <div className="ro-chat-bar">
        <select value={chatId || ''} onChange={(e) => openChat(e.target.value)}>
          <option value="">+ Nova conversa</option>
          {chats.map((c) => <option key={c.id} value={c.id}>{c.title} · {brDateTime(c.updated_at)}</option>)}
        </select>
        {chatId && <button className="btn sm ghost" onClick={delChat} title="Apagar conversa">🗑</button>}
        <button className={`btn sm ${voiceReply ? 'primary' : ''}`} onClick={toggleVoice} title="Ler as respostas em voz alta">{voiceReply ? '🔊 Voz ligada' : '🔈 Voz'}</button>
        <button className={`btn sm ${convo ? 'danger' : ''}`} onClick={convo ? stopConvo : startConvo} disabled={!configured} title={convo ? 'Encerrar a conversa por voz' : `Conversar por voz com ${who}, sem precisar tocar em nada`}>{convo ? '⏹ Encerrar' : '📞 Conversar'}</button>
      </div>
      {convo && (
        <div className={`convo-bar ${listening ? 'listening' : ''}`} role="status">
          <span className="convo-wave" aria-hidden="true"><i /><i /><i /><i /></span>
          <span className="grow">{convoState}</span>
          <button className="btn sm" onClick={stopConvo}>Encerrar</button>
        </div>
      )}
      <div className="agent-msgs">
        {!msgs.length && (
          <div className="agent-empty">
            {agent.humano ? <Greeting agent={agent} /> : <div className="muted small">Converse com: <strong>{agent.name}</strong>. Lê os dados do sistema e cria tarefas, compromissos e anotações quando você pedir.</div>}
            <div className="agent-starters">
              {agent.starters.map((st) => <button key={st} className="btn sm" disabled={!configured || !!busy} onClick={() => (st.endsWith('…') ? (setText(st.replace(/\s*…$/, ' ')), inputRef.current?.focus()) : send(st))}>{st}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`agent-msg ${m.role}`}>
            {m.role === 'assistant' ? <Rich text={m.text} /> : <div className="pre">{m.text}</div>}
            {m.role === 'assistant' && <button className={`msg-say ${speaking === i ? 'on' : ''}`} onClick={() => say(i, m.text)} title={speaking === i ? 'Parar' : 'Ouvir a resposta'}>{speaking === i ? '⏹ Parar' : '🔊 Ouvir'}</button>}
            {m.drafts?.map((dr, j) => <DraftCard key={j} draft={dr} connected={ms.data} />)}
            {m.deleted?.length > 0 && <DeletedCard items={m.deleted} onRestored={onChanged} />}
            {m.tools?.length > 0 && !agent.humano && <div className="small muted" style={{ marginTop: 6 }}>Consultou: {m.tools.map((t) => TOOL_LABEL[t] || t).join(', ')}</div>}
            {m.role === 'assistant' && (m.tools?.includes('criar_tarefa') || m.tools?.includes('agendar_compromisso')) && (
              <div className="row" style={{ marginTop: 6 }}>
                {m.tools.includes('criar_tarefa') && <button className="btn sm" onClick={() => nav('/tarefas')}>Ver tarefas</button>}
                {m.tools.includes('agendar_compromisso') && <button className="btn sm" onClick={() => nav('/agenda')}>Ver agenda</button>}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="agent-msg assistant muted"><span className="agent-dots" /> {who} está {busy}</div>}
        <div ref={end} />
      </div>
      <form className="agent-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <button type="button" className={`mic-btn ${listening ? 'on' : ''}`} onClick={mic} disabled={!configured || !!busy || convo} title={listening ? 'Parar e enviar' : 'Falar com o agente'} aria-label={listening ? 'Parar e enviar' : 'Falar com o agente'}>
          {listening ? '■' : '🎤'}
        </button>
        <textarea ref={inputRef} rows={2} value={text} placeholder={!configured ? 'A IA ainda não está ligada.' : listening ? (convo ? 'Ouvindo…' : 'Ouvindo… fale e clique em ■ para enviar') : `Escreva para ${who} ou toque no 🎤 para falar…`} disabled={!configured}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn primary" disabled={!text.trim() || !!busy || !configured}>Enviar</button>
      </form>
    </div>
  );
}


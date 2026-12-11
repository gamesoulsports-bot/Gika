// Conversa com um agente de IA (texto, microfone e leitura em voz alta).
// Usada nas salas de Agentes de IA e no botão flutuante da Secretária.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, brDateTime } from '../api.js';
import { Modal, useToast } from './ui.jsx';
import { DraftCard, useMsgStatus } from './Messaging.jsx';

export const TOOL_LABEL = { listar_registros: 'consultando cadastros', resumir_registros: 'calculando totais', criar_tarefa: 'criando tarefa', agendar_compromisso: 'agendando', criar_anotacao: 'salvando anotação', criar_registro: 'registrando', atualizar_registro: 'atualizando', preparar_mensagem: 'escrevendo mensagem', ver_agenda: 'consultando a agenda e o Google Agenda', excluir_registro: 'excluindo' };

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
  const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith('pt-br')) || synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith('pt'));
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

export function RoomChat({ agent, ai, onChanged }) {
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
  useEffect(() => { setChatId(null); setMsgs([]); setText(''); }, [agent.key]);
  useEffect(() => () => { rec.current?.abort(); window.speechSynthesis?.cancel(); }, []);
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
    setBusy('pensando…');
    const wasNew = !chatId;
    const tools = new Set();
    try {
      await ask(agent.key, { chatId, text: question }, (ev, d) => {
        if (ev === 'start') setChatId(d.chatId);
        if (ev === 'step') { tools.add(d.tool); setBusy(`${TOOL_LABEL[d.tool] || 'trabalhando'}…`); }
        if (ev === 'done') {
          setChatId(d.chatId);
          setMsgs((m) => {
            if ((byVoice || voiceReply) && d.text) { const idx = m.length; if (speak(d.text, () => setSpeaking((x) => (x === idx ? null : x)))) setSpeaking(idx); }
            return [...m, { role: 'assistant', text: d.text, tools: [...tools], drafts: d.drafts, deleted: d.deleted }];
          });
          if (d.created?.length) toast(`Criado: ${d.created.map((c) => `${c.kind} "${c.title}"`).join(', ')}.`);
          if (d.deleted?.length) toast(`Excluído: ${d.deleted.map((c) => `${c.kind} "${c.title}"`).join(', ')}. Dá para desfazer na conversa.`);
        }
        if (ev === 'error') throw new Error(d.message);
      });
    } catch (e) {
      toast(e.message, 'error');
      if (wasNew) setChatId(null);
      setMsgs((m) => [...m, { role: 'error', text: e.message }]);
    } finally {
      setBusy(null);
      onChanged();
    }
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
      </div>
      <div className="agent-msgs">
        {!msgs.length && (
          <div className="agent-empty">
            <div className="muted small">Converse com: <strong>{agent.name}</strong>. Lê os dados do sistema e cria tarefas, compromissos e anotações quando você pedir.</div>
            <div className="agent-starters">
              {agent.starters.map((st) => <button key={st} className="btn sm" disabled={!configured || !!busy} onClick={() => send(st)}>{st}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`agent-msg ${m.role}`}>
            {m.role === 'assistant' ? <Rich text={m.text} /> : <div className="pre">{m.text}</div>}
            {m.role === 'assistant' && <button className={`msg-say ${speaking === i ? 'on' : ''}`} onClick={() => say(i, m.text)} title={speaking === i ? 'Parar' : 'Ouvir a resposta'}>{speaking === i ? '⏹ Parar' : '🔊 Ouvir'}</button>}
            {m.drafts?.map((dr, j) => <DraftCard key={j} draft={dr} connected={ms.data} />)}
            {m.deleted?.length > 0 && <DeletedCard items={m.deleted} onRestored={onChanged} />}
            {m.tools?.length > 0 && <div className="small muted" style={{ marginTop: 6 }}>Consultou: {m.tools.map((t) => TOOL_LABEL[t] || t).join(', ')}</div>}
            {m.role === 'assistant' && (m.tools?.includes('criar_tarefa') || m.tools?.includes('agendar_compromisso')) && (
              <div className="row" style={{ marginTop: 6 }}>
                {m.tools.includes('criar_tarefa') && <button className="btn sm" onClick={() => nav('/tarefas')}>Ver tarefas</button>}
                {m.tools.includes('agendar_compromisso') && <button className="btn sm" onClick={() => nav('/agenda')}>Ver agenda</button>}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="agent-msg assistant muted"><span className="agent-dots" /> {agent.name} está {busy}</div>}
        <div ref={end} />
      </div>
      <form className="agent-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <button type="button" className={`mic-btn ${listening ? 'on' : ''}`} onClick={mic} disabled={!configured || !!busy} title={listening ? 'Parar e enviar' : 'Falar com o agente'} aria-label={listening ? 'Parar e enviar' : 'Falar com o agente'}>
          {listening ? '■' : '🎤'}
        </button>
        <textarea rows={2} value={text} placeholder={!configured ? 'A IA ainda não está ligada.' : listening ? 'Ouvindo… fale e clique em ■ para enviar' : `Escreva para ${agent.name} ou toque no 🎤 para falar…`} disabled={!configured}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn primary" disabled={!text.trim() || !!busy || !configured}>Enviar</button>
      </form>
    </div>
  );
}


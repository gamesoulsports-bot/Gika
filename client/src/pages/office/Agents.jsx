import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, brDateTime } from '../../api.js';
import { Link } from 'react-router-dom';
import { Modal, useLoad, useToast } from '../../components/ui.jsx';
import { Desk, Floor, LOOK, Person, ROOMS, roomOf } from '../VirtualOffice.jsx';
import { AuthCtx } from '../../auth.js';
import { DraftCard, useMsgStatus } from '../../components/Messaging.jsx';

const TOOL_LABEL = { listar_registros: 'consultando cadastros', resumir_registros: 'calculando totais', criar_tarefa: 'criando tarefa', agendar_compromisso: 'agendando', criar_anotacao: 'salvando anotação', criar_registro: 'registrando', atualizar_registro: 'atualizando', preparar_mensagem: 'escrevendo mensagem', ver_agenda: 'consultando a agenda e o Google Agenda' };

// Markdown simples e seguro (sem HTML): títulos, listas, negrito.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
}
function Rich({ text }) {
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

async function ask(agent, body, onEvent) {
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

function KeyModal({ status, onClose, onSaved }) {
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
        <div className="small">Os agentes usam o Claude, da Anthropic. Para ligar:</div>
        <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Crie uma conta em <a href="https://console.anthropic.com" target="_blank" rel="noreferrer">console.anthropic.com</a> e adicione créditos (o uso é cobrado por pergunta).</li>
          <li>Em <strong>API Keys</strong>, crie uma chave e cole abaixo.</li>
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
function RoomChat({ agent, ai, onChanged }) {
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
            return [...m, { role: 'assistant', text: d.text, tools: [...tools], drafts: d.drafts }];
          });
          if (d.created?.length) toast(`Criado: ${d.created.map((c) => `${c.kind} "${c.title}"`).join(', ')}.`);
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
            <div className="muted small">Pergunte ao <strong>{agent.name}</strong>. Ele lê os dados do sistema e pode criar tarefas e compromissos quando você pedir.</div>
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
        <textarea rows={2} value={text} placeholder={!configured ? 'A IA ainda não está ligada.' : listening ? 'Ouvindo… fale e clique em ■ para enviar' : `Pergunte ao ${agent.name} ou toque no 🎤 para falar…`} disabled={!configured}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn primary" disabled={!text.trim() || !!busy || !configured}>Enviar</button>
      </form>
    </div>
  );
}

/** Painel lateral da sala: equipe, fila de cada bonequinho e conversa com a IA. */
function RoomPanel({ room, people, aiAgent, ai, focus, setFocus, onClose, onMin, onChanged, isAdmin, openKey }) {
  const [, label, icon] = room;
  const [view, setView] = useState(aiAgent ? 'chat' : 'fila');
  const total = people.reduce((n, a) => n + a.items.length, 0);
  useEffect(() => { if (focus) setView('fila'); }, [focus]);
  const shown = focus ? people.filter((p) => p.key === focus) : people;
  return (
    <aside className="ro-panel">
      <div className="ro-head">
        <div className="ro-title"><span className="ro-icon">{icon}</span><div><div className="ro-kicker">Sala</div><h2>{label}</h2></div></div>
        <div className="row" style={{ gap: 2 }}>
          <button className="btn sm ghost" onClick={onMin} aria-label="Minimizar" title="Minimizar">—</button>
          <button className="btn sm ghost" onClick={onClose} aria-label="Fechar" title="Fechar">✕</button>
        </div>
      </div>
      <div className="ro-team">
        {people.map((a) => {
          const urgent = a.items.some((i) => i.urgent);
          return (
            <button key={a.key} className={`ro-mate ${focus === a.key ? 'on' : ''}`} onClick={() => setFocus(focus === a.key ? null : a.key)} title={a.role}>
              <span className="ro-face"><Person look={LOOK[a.key]} busy={false} /></span>
              <span className="ro-mate-txt"><strong>{a.name}</strong><span>{a.role}</span></span>
              <span className={`lamp ${urgent ? 'red' : a.items.length ? 'amber' : 'green'}`} />
            </button>
          );
        })}
        {aiAgent && <div className="ro-mate ai"><span className="ro-face ai">✨</span><span className="ro-mate-txt"><strong>{aiAgent.name}</strong><span>Inteligência artificial</span></span></div>}
      </div>
      <div className="seg ro-seg">
        <button className={view === 'fila' ? 'on' : ''} onClick={() => setView('fila')}>📋 Fila{total ? ` (${total})` : ''}</button>
        {aiAgent && <button className={view === 'chat' ? 'on' : ''} onClick={() => setView('chat')}>💬 Conversar com a IA</button>}
      </div>
      {view === 'fila' && (
        <div className="ro-queue">
          {focus && <button className="btn sm ghost" onClick={() => setFocus(null)}>← Ver a sala toda</button>}
          {shown.map((a) => (
            <div key={a.key} className="ro-q">
              <div className="ro-q-head"><strong>{a.name}</strong> · <span className="muted">{a.role}</span><Link className="small" to={a.link} style={{ marginLeft: 'auto' }}>Abrir setor →</Link></div>
              {!a.items.length && <div className="ro-ok">☕ Tudo em dia</div>}
              {a.items.map((it, n) => (
                <Link key={n} to={it.link} className={`ro-item ${it.urgent ? 'urgent' : ''}`}>
                  <span className={`lamp ${it.urgent ? 'red' : 'amber'}`} />
                  <span><span className="ro-item-t">{it.text}</span>{it.detail && <span className="muted small">{it.detail}</span>}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
      {view === 'chat' && aiAgent && (
        <>
          {!ai.status.configured && (
            <div className="alert" style={{ margin: '0 14px' }}>A IA ainda não está ligada. {isAdmin ? <button className="btn sm" onClick={openKey}>Ligar a IA</button> : 'Peça ao administrador para configurar a chave.'}</div>
          )}
          <RoomChat agent={aiAgent} ai={ai} onChanged={onChanged} />
        </>
      )}
    </aside>
  );
}

export default function Agents() {
  const { user } = useContext(AuthCtx);
  const [params, setParams] = useSearchParams();
  const office = useLoad(() => api('/escritorio-virtual'), []);
  const ai = useLoad(() => api('/agentes').catch(() => ({ agents: [], chats: [], status: { configured: false } })), []);
  const [focus, setFocus] = useState(null);
  const [keyModal, setKeyModal] = useState(false);
  const sala = params.get('sala') || params.get('agente');
  const [heroMin, setHeroMin] = useState(() => localStorage.getItem('ao_hero_min') === '1');
  const [panelMin, setPanelMin] = useState(false);
  const toggleHero = () => { const v = !heroMin; setHeroMin(v); localStorage.setItem('ao_hero_min', v ? '1' : '0'); };
  useEffect(() => {
    const t = setInterval(office.reload, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openRoom = (key, who = null) => { setFocus(who); setPanelMin(false); setParams(key ? { sala: key } : {}); };

  const od = office.data;
  const ad = ai.data;
  if (office.error) return <div className="alert">{office.error.message}</div>;
  if (!od || !ad) return <div className="muted">Carregando o escritório…</div>;

  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const working = od.agents.filter((a) => a.items.length).length;
  const total = od.agents.reduce((n, a) => n + a.items.length, 0);
  const urgent = od.agents.reduce((n, a) => n + a.items.filter((i) => i.urgent).length, 0);
  const rooms = ROOMS.map((r) => ({ r, people: od.agents.filter((a) => r[3].includes(a.key)), aiAgent: ad.agents.find((x) => x.key === r[0]) }))
    .filter((x) => x.people.length || x.aiAgent);
  const loose = od.agents.filter((a) => !roomOf(a.key));
  const current = rooms.find((x) => x.r[0] === sala);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className={`ao-hero ${heroMin ? 'min' : ''}`}>
        <button className="ao-min" onClick={toggleHero} title={heroMin ? 'Expandir' : 'Minimizar'} aria-label={heroMin ? 'Expandir' : 'Minimizar'}>{heroMin ? '▾' : '—'}</button>
        {heroMin ? (
          <div className="ao-mini">
            <strong>{hello}, {user.name.split(' ')[0]} 👋</strong>
            <span>{working}/{od.agents.length} trabalhando</span><span>{total} na fila</span><span className={urgent ? 'hot' : ''}>{urgent} urgentes</span>
            <span className={`ao-ia ${ad.status.configured ? 'on' : ''}`}>IA {ad.status.configured ? 'ligada' : 'desligada'}</span>
          </div>
        ) : (
          <>
            <div>
              <div className="ao-kicker">Agentes de IA · Gika, GFIT, Game Soul e Grupo</div>
              <h1>{hello}, {user.name.split(' ')[0]} 👋</h1>
              <div className="ao-sub">Cada sala tem a equipe que organiza as pendências e um agente de IA para conversar. Abra uma sala pelos botões abaixo ou clicando no escritório.</div>
            </div>
            <div className="ao-stats">
              <div><strong>{working}<small>/{od.agents.length}</small></strong><span>trabalhando</span></div>
              <div><strong>{total}</strong><span>na fila</span></div>
              <div className={urgent ? 'hot' : ''}><strong>{urgent}</strong><span>urgentes</span></div>
              <div><strong className={`ao-ia ${ad.status.configured ? 'on' : ''}`}>{ad.status.configured ? 'Ligada' : 'Desligada'}</strong><span>IA</span></div>
            </div>
          </>
        )}
        <div className="ao-rooms">
          {rooms.map(({ r: [key, label, icon], people }) => {
            const n = people.reduce((x, a) => x + a.items.length, 0);
            const hot = people.some((a) => a.items.some((i) => i.urgent));
            return (
              <button key={key} className={`ao-room ${sala === key ? 'on' : ''}`} onClick={() => openRoom(sala === key && !panelMin ? null : key)}>
                <span>{icon}</span>{label}{n > 0 && <b className={hot ? 'hot' : ''}>{n}</b>}
              </button>
            );
          })}
          <span className="grow" />
          <button className="btn sm" onClick={() => { office.reload(); ai.reload(); }}>↻ Atualizar</button>
          {user.role === 'admin' && <button className="btn sm" onClick={() => setKeyModal(true)}>{ad.status.configured ? '⚙ Configurar IA' : '⚡ Ligar a IA'}</button>}
        </div>
      </div>

      <div className={`office-wrap ${current && !panelMin ? 'with-room' : ''}`}>
        <div className="office">
          <div className="wall">
            <div className="window" /><div className="clock">🕒</div><div className="window" />
            <div className="board">
              <strong>Mural</strong>
              {od.feed.length === 0 && <div className="muted small">Sem movimentações recentes.</div>}
              {od.feed.slice(0, 5).map((f) => (
                <div key={f.id} className="note">{brDateTime(f.at)} · {f.user_name}: {f.summary || `${f.action} ${f.entity}`}</div>
              ))}
            </div>
          </div>
          <div className="rooms">
            {!rooms.length && <div className="empty">Nenhum setor liberado para o seu usuário.</div>}
            {rooms.map(({ r: [key, label, icon], people, aiAgent }) => {
              const n = people.reduce((x, a) => x + a.items.length, 0);
              const hot = people.some((a) => a.items.some((i) => i.urgent));
              return (
                <section key={key} className={`room span-${Math.max(1, Math.min(people.length, 3))} ${sala === key ? 'on' : ''}`}>
                  <button className="room-head" onClick={() => openRoom(sala === key ? null : key)}>
                    <span className="room-name">{icon} <strong>{label}</strong></span>
                    {n > 0 && <span className={`room-count ${hot ? 'hot' : ''}`}>{n}</span>}
                    {aiAgent && <span className="room-ai">💬 IA</span>}
                  </button>
                  {people.length ? (
                    <Floor people={people} selectedKey={sala === key ? focus : null} onSelect={(who) => openRoom(key, who)} />
                  ) : <div className="floor"><div className="room-empty">✨ Só o agente de IA trabalha aqui</div></div>}
                </section>
              );
            })}
            {loose.map((a) => <Desk key={a.key} agent={a} selected={false} onSelect={() => {}} />)}
          </div>
        </div>
        {current && panelMin && (
          <button className="ro-dock" onClick={() => setPanelMin(false)} title="Abrir a sala">
            <span>{current.r[2]}</span> Sala {current.r[1]} <b>▴</b>
            <i role="button" aria-label="Fechar" onClick={(e) => { e.stopPropagation(); openRoom(null); }}>✕</i>
          </button>
        )}
        {current && !panelMin && (
          <RoomPanel key={current.r[0]} room={current.r} people={current.people} aiAgent={current.aiAgent} ai={ad}
            focus={focus} setFocus={setFocus} onClose={() => openRoom(null)} onMin={() => setPanelMin(true)} onChanged={ai.reload}
            isAdmin={user.role === 'admin'} openKey={() => setKeyModal(true)} />
        )}
      </div>
      <div className="muted small">Os bonequinhos organizam o que o sistema já calcula. Os agentes de IA leem os dados conforme as suas permissões e podem errar: confira números importantes. Eles só criam tarefas, compromissos ou anotações quando você pede.</div>
      {keyModal && <KeyModal status={ad.status} onClose={() => setKeyModal(false)} onSaved={() => { setKeyModal(false); ai.reload(); }} />}
    </div>
  );
}

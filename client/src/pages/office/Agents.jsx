import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, brDateTime } from '../../api.js';
import { Loading, Modal, PageHead, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import VirtualOffice, { roomTeam } from '../VirtualOffice.jsx';
import { AuthCtx } from '../../auth.js';
import { DraftCard, useMsgStatus } from '../../components/Messaging.jsx';

const TOOL_LABEL = { listar_registros: 'consultando cadastros', resumir_registros: 'calculando totais', criar_tarefa: 'criando tarefa', agendar_compromisso: 'agendando', criar_anotacao: 'salvando anotação', criar_registro: 'registrando', atualizar_registro: 'atualizando', preparar_mensagem: 'escrevendo mensagem' };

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

function AgentsChat() {
  const { user } = useContext(AuthCtx);
  const toast = useToast();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const st = useLoad(() => api('/agentes'), []);
  const ms = useMsgStatus();
  const [agentKey, setAgentKey] = useState(params.get('agente') || 'secretaria');
  const [chatId, setChatId] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(null);
  const [keyModal, setKeyModal] = useState(false);
  const end = useRef(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [msgs, busy]);

  const pick = (k) => { setAgentKey(k); setChatId(null); setMsgs([]); setParams({ agente: k }); };
  const openChat = async (c) => {
    try {
      const d = await api(`/agentes/chats/${c.id}`);
      setAgentKey(c.agent); setChatId(c.id); setMsgs(d.messages);
    } catch (e) { toast(e.message, 'error'); }
  };
  const delChat = async (c) => {
    if (!confirm('Apagar esta conversa?')) return;
    await api(`/agentes/chats/${c.id}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'error'));
    if (c.id === chatId) { setChatId(null); setMsgs([]); }
    st.reload();
  };
  async function send(q) {
    const question = (q ?? text).trim();
    if (!question || busy) return;
    setText('');
    setMsgs((m) => [...m, { role: 'user', text: question }]);
    setBusy('pensando…');
    const wasNew = !chatId;
    const tools = new Set();
    try {
      await ask(agentKey, { chatId, text: question }, (ev, d) => {
        if (ev === 'start') setChatId(d.chatId);
        if (ev === 'step') { tools.add(d.tool); setBusy(`${TOOL_LABEL[d.tool] || 'trabalhando'}…`); }
        if (ev === 'done') {
          setChatId(d.chatId);
          setMsgs((m) => [...m, { role: 'assistant', text: d.text, tools: [...tools], drafts: d.drafts }]);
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
      st.reload();
    }
  }

  return (
    <Loading state={st}>
      {(d) => {
        const agent = d.agents.find((a) => a.key === agentKey) || d.agents[0];
        if (!agent) return <div className="card">Você não tem acesso a nenhum cadastro usado pelos agentes.</div>;
        const chats = d.chats.filter((c) => c.agent === agent.key);
        return (
          <div className="stack">
            {user.role === 'admin' && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setKeyModal(true)}>{d.status.configured ? 'Configurar IA' : 'Ligar a IA'}</button></div>}
            {!d.status.configured && (
              <div className="alert">A IA ainda não está ligada. {user.role === 'admin' ? <>Clique em <strong>Ligar a IA</strong> e informe a chave da Anthropic.</> : 'Peça ao administrador para configurar a chave da IA.'}</div>
            )}
            <div className="agent-grid">
              {d.agents.map((a) => (
                <button key={a.key} className={`agent-card ${a.key === agent.key ? 'on' : ''}`} onClick={() => pick(a.key)}>
                  <span className="agent-ic">{a.icon}</span>
                  <span><strong>{a.name}</strong><span className="small muted">{a.role}</span>{roomTeam(a.key) && <span className="agent-team">Na sala: {roomTeam(a.key)}</span>}</span>
                </button>
              ))}
            </div>
            <div className="agent-wrap">
              <aside className="card agent-side">
                <button className="btn primary" style={{ width: '100%' }} onClick={() => { setChatId(null); setMsgs([]); }}>+ Nova conversa</button>
                <div className="small muted" style={{ margin: '10px 0 4px' }}>Conversas com o {agent.name}</div>
                {!chats.length && <div className="small muted">Nenhuma ainda.</div>}
                {chats.map((c) => (
                  <div key={c.id} className={`agent-hist ${c.id === chatId ? 'on' : ''}`}>
                    <button className="grow" onClick={() => openChat(c)} title={c.title}>{c.title}<span className="small muted">{brDateTime(c.updated_at)}</span></button>
                    <button className="btn sm ghost" onClick={() => delChat(c)} aria-label="Apagar conversa">✕</button>
                  </div>
                ))}
              </aside>
              <section className="card agent-chat">
                <div className="agent-msgs">
                  {!msgs.length && (
                    <div className="agent-empty">
                      <div style={{ fontSize: 34 }}>{agent.icon}</div>
                      <strong>{agent.name}</strong>
                      <div className="muted small">{agent.role}</div>
                      <div className="agent-starters">
                        {agent.starters.map((s) => <button key={s} className="btn sm" disabled={!d.status.configured || !!busy} onClick={() => send(s)}>{s}</button>)}
                      </div>
                    </div>
                  )}
                  {msgs.map((m, i) => (
                    <div key={i} className={`agent-msg ${m.role}`}>
                      {m.role === 'assistant' ? <Rich text={m.text} /> : <div className="pre">{m.text}</div>}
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
                  <textarea rows={2} value={text} placeholder={d.status.configured ? `Pergunte ao ${agent.name}…` : 'A IA ainda não está ligada.'} disabled={!d.status.configured}
                    onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
                  <button className="btn primary" disabled={!text.trim() || !!busy || !d.status.configured}>Enviar</button>
                </form>
              </section>
            </div>
            <div className="muted small">Os agentes leem os dados do sistema conforme as suas permissões e podem errar: confira números importantes. Eles só criam tarefas, compromissos ou anotações quando você pede.</div>
            {keyModal && <KeyModal status={d.status} onClose={() => setKeyModal(false)} onSaved={() => { setKeyModal(false); st.reload(); }} />}
          </div>
        );
      }}
    </Loading>
  );
}

export default function Agents() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || (params.get('agente') ? 'conversar' : 'escritorio');
  return (
    <div className="stack">
      <PageHead title="Agentes de IA" sub="O escritório com os agentes de todas as empresas (Gika, GFIT, Game Soul e financeiro do grupo) e as conversas com a IA." />
      <Tabs tabs={[['escritorio', 'Escritório'], ['conversar', 'Conversar com a IA']]} value={tab} onChange={(t) => setParams({ tab: t })} />
      {tab === 'escritorio' ? <VirtualOffice embedded /> : <AgentsChat />}
    </div>
  );
}

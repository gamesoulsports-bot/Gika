import { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, brDateTime } from '../api.js';
import { Loading, useLoad } from '../components/ui.jsx';
import { AuthCtx } from '../auth.js';

// Aparência de cada agente (pele, cabelo, roupa) e um objeto na mesa.
const LOOK = {
  comercial: { skin: '#f1c7a5', hair: '#3b2416', shirt: '#b88a2e', long: true, prop: '📞' },
  relacionamento: { skin: '#8d5a3b', hair: '#1d1310', shirt: '#2f7d6b', prop: '💬' },
  avaliacoes: { skin: '#e8b48f', hair: '#7a3d1c', shirt: '#5b6fb5', long: true, prop: '📏' },
  treinos: { skin: '#c68a62', hair: '#2a2a2a', shirt: '#c2543a', prop: '🏋️' },
  consultoria: { skin: '#f3d0b5', hair: '#d9a441', shirt: '#7a4fa0', long: true, prop: '📱' },
  agenda: { skin: '#a8714e', hair: '#3a1f12', shirt: '#d17a9a', long: true, prop: '📅' },
  processos: { skin: '#ecc19c', hair: '#5a5a5a', shirt: '#3d6e9c', prop: '📋' },
  financeiro: { skin: '#d9a17a', hair: '#26180f', shirt: '#0f766e', prop: '💰' },
  financeiro_grupo: { skin: '#f1c7a5', hair: '#111111', shirt: '#111111', long: true, prop: '🧾' },
  gfit: { skin: '#c68a62', hair: '#1d1310', shirt: '#9bbf1f', prop: '📲' },
  gamesoul: { skin: '#e8b48f', hair: '#8a6238', shirt: '#3c5a2a', long: true, prop: '📦' },
  ceo: { skin: '#f3d0b5', hair: '#111111', shirt: '#111111', long: true, prop: '🧭' },
  marketing: { skin: '#c68a62', hair: '#d9a441', shirt: '#e8c547', long: true, prop: '📣' },
};

// Cada bonequinho fica na sala do agente de IA que cuida do mesmo assunto.
const ROOMS = [
  ['secretaria', 'Secretária Pessoal', '🗂️', ['agenda']],
  ['ceo', 'CEO 360', '🧭', ['ceo']],
  ['financeiro', 'Financeiro', '💰', ['financeiro', 'financeiro_grupo']],
  ['marketing', 'Marketing', '📣', ['marketing']],
  ['comercial', 'Comercial', '🤝', ['comercial', 'relacionamento']],
  ['operacional', 'Operacional', '⚙️', ['avaliacoes', 'treinos', 'consultoria', 'processos']],
  ['gfit', 'GFIT Trainer', '📱', ['gfit']],
  ['gamesoul', 'Game Soul Sports', '🛒', ['gamesoul']],
];
const roomOf = (key) => ROOMS.find((r) => r[3].includes(key));
const NAMES = { agenda: 'Sol', ceo: 'Cora', financeiro: 'Léo', financeiro_grupo: 'Nina', marketing: 'Mel', comercial: 'Bia', relacionamento: 'Rafa', avaliacoes: 'Ana', treinos: 'Téo', consultoria: 'Clara', processos: 'Davi', gfit: 'Gui', gamesoul: 'Duda' };
/** Quem trabalha na sala de cada agente de IA (ex.: "Bia e Rafa"). */
export const roomTeam = (ai) => {
  const n = (ROOMS.find((r) => r[0] === ai)?.[3] || []).map((k) => NAMES[k]);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0] || '';
};


function Person({ look, busy }) {
  return (
    <svg className={`person ${busy ? 'busy' : 'idle'}`} viewBox="0 0 80 90" aria-hidden="true">
      {look.long && <rect x="21" y="16" width="38" height="40" rx="14" fill={look.hair} />}
      <rect x="18" y="56" width="44" height="34" rx="14" fill={look.shirt} />
      <rect x="35" y="48" width="10" height="10" fill={look.skin} />
      <circle cx="40" cy="32" r="17" fill={look.skin} />
      <path d={`M23 30 Q24 13 40 13 Q56 13 57 30 Q50 21 40 22 Q30 21 23 30Z`} fill={look.hair} />
      <g className="eyes">
        <circle cx="34" cy="33" r="2" fill="#1c2529" />
        <circle cx="46" cy="33" r="2" fill="#1c2529" />
      </g>
      <path d={busy ? 'M35 41 Q40 43 45 41' : 'M34 40 Q40 45 46 40'} stroke="#1c2529" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <g className="arms">
        <rect className="arm l" x="12" y="62" width="10" height="22" rx="5" fill={look.shirt} />
        <rect className="arm r" x="58" y="62" width="10" height="22" rx="5" fill={look.shirt} />
      </g>
    </svg>
  );
}

function Desk({ agent, selected, onSelect }) {
  const look = LOOK[agent.key];
  const busy = agent.items.length > 0;
  const urgent = agent.items.filter((i) => i.urgent).length;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (agent.items.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % agent.items.length), 3800 + Math.random() * 1500);
    return () => clearInterval(t);
  }, [agent.items.length]);
  const say = busy ? agent.items[i % agent.items.length].text : 'Tudo em dia ☕';
  return (
    <button className={`desk ${busy ? 'busy' : 'idle'} ${urgent ? 'urgent' : ''} ${selected ? 'selected' : ''}`} onClick={onSelect} aria-label={`${agent.name}, ${agent.role}: ${agent.items.length} tarefa(s)`}>
      <div className="bubble" key={say}>{say}</div>
      <div className="seat">
        <Person look={look} busy={busy} />
        <div className="monitor"><div className="screen">{busy && <><i /><i /><i /></>}</div></div>
        <div className="table"><span className="prop">{look.prop}</span>{busy && <span className="papers" style={{ height: Math.min(4 + agent.items.length * 3, 26) }} />}</div>
      </div>
      <div className="plate">
        <span className={`lamp ${urgent ? 'red' : busy ? 'amber' : 'green'}`} />
        <strong>{agent.name}</strong> · {agent.role}
        {busy && <span className={`badge ${urgent ? 'danger' : 'warn'}`}>{agent.items.length}</span>}
      </div>
    </button>
  );
}

function Panel({ agent, onClose }) {
  return (
    <aside className="office-panel">
      <div className="spread">
        <h2 style={{ margin: 0 }}>{agent.name} · {agent.role}</h2>
        <button className="btn sm" onClick={onClose} aria-label="Fechar">✕</button>
      </div>
      <p className="muted small">
        {agent.items.length ? `${agent.items.length} item(ns) na fila, levantados a partir dos registros do sistema.` : 'Nenhuma pendência neste setor.'}
      </p>
      <ul className="plist">
        {agent.items.map((it, n) => (
          <li key={n}>
            <Link to={it.link}>{it.urgent && <span className="lamp red" />} {it.text}</Link>
            <span className="muted small">{it.detail}</span>
          </li>
        ))}
      </ul>
      <div className="row" style={{ marginTop: 12 }}>
        <Link className="btn primary" to={agent.link}>Ir para o setor</Link>
        {roomOf(agent.key) && <Link className="btn" to={`/agentes?agente=${roomOf(agent.key)[0]}`}>💬 Conversar na sala {roomOf(agent.key)[1]}</Link>}
      </div>
    </aside>
  );
}

export default function VirtualOffice({ embedded = false }) {
  const { user } = useContext(AuthCtx);
  const state = useLoad(() => api('/escritorio-virtual'));
  const [sel, setSel] = useState(null);
  const nav = useNavigate();
  useEffect(() => {
    const t = setInterval(state.reload, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  return (
    <Loading state={state}>
      {(d) => {
        const working = d.agents.filter((a) => a.items.length).length;
        const total = d.agents.reduce((n, a) => n + a.items.length, 0);
        const current = d.agents.find((a) => a.key === sel);
        return (
          <div className="stack" style={{ gap: 16 }}>
            <div className="spread">
              <div>
                <h1>{hello}, {user.name.split(' ')[0]}</h1>
                <div className="muted small">
                  {working ? `${working} de ${d.agents.length} agentes trabalhando · ${total} item(ns) na fila.` : 'Todos os agentes estão com o trabalho em dia.'} Clique numa mesa para ver a fila.
                </div>
              </div>
              <button className="btn sm" onClick={state.reload}>Atualizar</button>
            </div>
            <div className={`office-wrap ${current ? 'with-panel' : ''}`}>
              <div className="office">
                <div className="wall">
                  <div className="window" /><div className="clock">🕒</div><div className="window" />
                  <div className="board">
                    <strong>Mural</strong>
                    {d.feed.length === 0 && <div className="muted small">Sem movimentações recentes.</div>}
                    {d.feed.slice(0, 5).map((f) => (
                      <div key={f.id} className="note">{brDateTime(f.at)} · {f.user_name}: {f.summary || `${f.action} ${f.entity}`}</div>
                    ))}
                  </div>
                </div>
                <div className="rooms">
                  {d.agents.length === 0 && <div className="empty">Nenhum setor liberado para o seu usuário.</div>}
                  {ROOMS.map(([ai, label, icon, keys]) => {
                    const people = d.agents.filter((a) => keys.includes(a.key));
                    if (!people.length) return null;
                    const n = people.reduce((x, a) => x + a.items.length, 0);
                    return (
                      <section key={ai} className={`room span-${Math.min(people.length, 3)}`}>
                        <div className="room-head">
                          <span>{icon} <strong>Sala {label}</strong>{n > 0 && <span className="muted small"> · {n} na fila</span>}</span>
                          <button className="btn sm" onClick={() => nav(`/agentes?agente=${ai}`)} title={`Conversar com o agente de IA da sala ${label}`}>💬 Conversar</button>
                        </div>
                        <div className="floor">
                          {people.map((a) => <Desk key={a.key} agent={a} selected={sel === a.key} onSelect={() => setSel(sel === a.key ? null : a.key)} />)}
                        </div>
                      </section>
                    );
                  })}
                  {d.agents.filter((a) => !roomOf(a.key)).map((a) => <Desk key={a.key} agent={a} selected={sel === a.key} onSelect={() => setSel(sel === a.key ? null : a.key)} />)}
                </div>
              </div>
              {current && <Panel agent={current} onClose={() => setSel(null)} />}
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

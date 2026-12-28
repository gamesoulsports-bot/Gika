import { useContext, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { Link } from 'react-router-dom';
import { useLoad } from '../../components/ui.jsx';
import { LOOK, Person, ROOMS } from '../VirtualOffice.jsx';
import Office3D from './Office3D.jsx';
import { AuthCtx } from '../../auth.js';
import { KeyModal, RoomChat } from '../../components/AgentChat.jsx';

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
        <div className="ro-title"><span className="ro-icon">{icon}</span><div><h2>{label}</h2><div className="ro-sub">{aiAgent ? (ai.status.configured ? <><i className="ro-online" />Online</> : 'IA desligada') : `${people.length} na sala`}</div></div></div>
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
      <div className="sec-tabs ro-tabs" role="tablist">
        {aiAgent && <button role="tab" aria-selected={view === 'chat'} className={view === 'chat' ? 'on' : ''} onClick={() => setView('chat')}>💬 Conversa</button>}
        <button role="tab" aria-selected={view === 'fila'} className={view === 'fila' ? 'on' : ''} onClick={() => setView('fila')}>📋 Fila {total > 0 && <span className="ro-count">{total}</span>}</button>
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
            <div className="sec-off ro-off"><div>A IA ainda não está ligada, então o agente ainda não consegue responder.</div>{isAdmin ? <button className="btn primary sm" onClick={openKey}>⚡ Ligar a IA</button> : <div className="small muted">Peça para a administradora ligar a IA.</div>}</div>
          )}
          <RoomChat agent={aiAgent} ai={ai} onChanged={onChanged} compact />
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
  const current = rooms.find((x) => x.r[0] === sala);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className={`ao-hero ${heroMin ? 'min' : ''}`}>
        <button className="ao-min" onClick={toggleHero} title={heroMin ? 'Expandir' : 'Minimizar'} aria-label={heroMin ? 'Expandir' : 'Minimizar'}>{heroMin ? '▾' : '—'}</button>
        {heroMin ? (
          <div className="ao-mini">
            <strong>{hello}, {user.name.split(' ')[0]} 👋</strong>
            <span>{working}/{od.agents.length} com pendências</span><span>{total} na fila</span><span className={urgent ? 'hot' : ''}>{urgent} urgentes</span>
            <span className={`ao-ia ${ad.status.configured ? 'on' : ''}`}>IA {ad.status.configured ? 'ligada' : 'desligada'}</span>
          </div>
        ) : (
          <>
            <div>
              <div className="ao-kicker">Agentes de IA · Gika, GFIT, Game Soul e Grupo</div>
              <h1>{hello}, {user.name.split(' ')[0]} 👋</h1>
              <div className="ao-sub">Abra uma sala para ver a fila e conversar com a IA, ou clique num personagem no escritório.</div>
            </div>
            <div className="ao-stats">
              <div><strong>{working}<small>/{od.agents.length}</small></strong><span>com pendências</span></div>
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
          {user.role === 'admin' && <a className="btn sm" href="https://console.anthropic.com/settings/billing" target="_blank" rel="noreferrer">💳 Créditos da IA ↗</a>}
        </div>
      </div>

      <Office3D embedded aiButton={null} focusRoom={sala && !panelMin ? sala : null} onChat={(k) => openRoom(k)} onCloseRoom={() => sala && openRoom(null)}
        roomPanel={current && !panelMin ? (
          <RoomPanel key={current.r[0]} room={current.r} people={current.people} aiAgent={current.aiAgent} ai={ad}
            focus={focus} setFocus={setFocus} onClose={() => openRoom(null)} onMin={() => setPanelMin(true)} onChanged={ai.reload}
            isAdmin={user.role === 'admin'} openKey={() => setKeyModal(true)} />
        ) : null} />
      {current && panelMin && (
        <button className="ro-dock" onClick={() => setPanelMin(false)} title="Abrir a sala">
          <span>{current.r[2]}</span> Sala {current.r[1]} <b>▴</b>
          <i role="button" aria-label="Fechar" onClick={(e) => { e.stopPropagation(); openRoom(null); }}>✕</i>
        </button>
      )}
      <div className="muted small">Clique num personagem para ver e atribuir tarefas, ou numa sala (botões acima) para ver a fila do setor e conversar com a IA. Os personagens organizam o que o sistema já calcula. Os agentes de IA leem os dados conforme as suas permissões e podem errar: confira números importantes. Eles só criam tarefas, compromissos ou anotações quando você pede.</div>
      {keyModal && <KeyModal status={ad.status} onClose={() => setKeyModal(false)} onSaved={() => { setKeyModal(false); ai.reload(); }} />}
    </div>
  );
}

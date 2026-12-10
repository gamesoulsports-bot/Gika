import { useEffect, useRef, useState } from 'react';

// Aparência de cada agente (pele, cabelo, roupa) e um objeto na mesa.
export const LOOK = {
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
export const ROOMS = [
  ['secretaria', 'Secretária Pessoal', '🗂️', ['agenda']],
  ['ceo', 'CEO 360', '🧭', ['ceo']],
  ['financeiro', 'Financeiro', '💰', ['financeiro', 'financeiro_grupo']],
  ['marketing', 'Marketing', '📣', ['marketing']],
  ['comercial', 'Comercial', '🤝', ['comercial', 'relacionamento']],
  ['operacional', 'Operacional', '⚙️', ['avaliacoes', 'treinos', 'consultoria', 'processos']],
  ['gfit', 'GFIT Trainer', '📱', ['gfit']],
  ['gamesoul', 'Game Soul Sports', '🛒', ['gamesoul']],
];
export const roomOf = (key) => ROOMS.find((r) => r[3].includes(key));
export const NAMES = { agenda: 'Sol', ceo: 'Cora', financeiro: 'Léo', financeiro_grupo: 'Nina', marketing: 'Mel', comercial: 'Bia', relacionamento: 'Rafa', avaliacoes: 'Ana', treinos: 'Téo', consultoria: 'Clara', processos: 'Davi', gfit: 'Gui', gamesoul: 'Duda' };
/** Quem trabalha na sala de cada agente de IA (ex.: "Bia e Rafa"). */
export const roomTeam = (ai) => {
  const n = (ROOMS.find((r) => r[0] === ai)?.[3] || []).map((k) => NAMES[k]);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0] || '';
};


export function Person({ look, busy }) {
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

export function Desk({ agent, selected, onSelect, away = false, innerRef }) {
  const look = LOOK[agent.key];
  const busy = agent.items.length > 0;
  const urgent = agent.items.filter((i) => i.urgent).length;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (agent.items.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % agent.items.length), 3800 + Math.random() * 1500);
    return () => clearInterval(t);
  }, [agent.items.length]);
  const say = busy ? agent.items[i % agent.items.length].text : away ? 'Fui dar uma volta 🚶' : 'Tudo em dia ☕';
  return (
    <button ref={innerRef} className={`desk ${busy ? 'busy' : 'idle'} ${urgent ? 'urgent' : ''} ${selected ? 'selected' : ''} ${away ? 'away' : ''}`} onClick={onSelect} aria-label={`${agent.name}, ${agent.role}: ${agent.items.length} tarefa(s)`}>
      <div className="bubble" key={say}>{say}</div>
      <div className="seat">
        <Person look={look} busy={busy} />
        <div className="monitor"><div className="screen">{busy && <><i /><i /><i /></>}</div></div>
        <div className="table"><span className="prop">{look.prop}</span>{busy && <span className="papers" style={{ height: Math.min(4 + agent.items.length * 3, 26) }} />}</div>
      </div>
      <div className="plate">
        <span className={`lamp ${urgent ? 'red' : busy ? 'amber' : 'green'}`} />
        <strong>{agent.name}</strong><span className="plate-role">· {agent.role}</span>
        {busy && <span className={`badge ${urgent ? 'danger' : 'warn'}`}>{agent.items.length}</span>}
      </div>
    </button>
  );
}


/** Bonequinho de corpo inteiro, para andar pela sala. */
export function Walker({ look, walking }) {
  return (
    <svg className={`walker-svg ${walking ? 'walking' : ''}`} viewBox="0 0 60 112" aria-hidden="true">
      <g className="leg l"><rect x="22" y="72" width="7" height="30" rx="3" fill="#2b2b2b" /><rect x="19" y="99" width="12" height="6" rx="3" fill="#111" /></g>
      <g className="leg r"><rect x="31" y="72" width="7" height="30" rx="3" fill="#2b2b2b" /><rect x="30" y="99" width="12" height="6" rx="3" fill="#111" /></g>
      <g className="arm l"><rect x="10" y="45" width="7" height="25" rx="3.5" fill={look.shirt} /><circle cx="13.5" cy="71" r="3.5" fill={look.skin} /></g>
      {look.long && <rect x="15" y="10" width="30" height="34" rx="12" fill={look.hair} />}
      <rect x="16" y="42" width="28" height="34" rx="10" fill={look.shirt} />
      <rect x="26" y="35" width="8" height="9" fill={look.skin} />
      <circle cx="30" cy="24" r="13" fill={look.skin} />
      <path d="M17 22 Q18 9 30 9 Q42 9 43 22 Q37 15 30 16 Q23 15 17 22Z" fill={look.hair} />
      <circle cx="27" cy="25" r="1.7" fill="#1c2529" />
      <circle cx="35" cy="25" r="1.7" fill="#1c2529" />
      <path d="M27 30 Q31 33 35 30" stroke="#1c2529" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <g className="arm r"><rect x="43" y="45" width="7" height="25" rx="3.5" fill={look.shirt} /><circle cx="46.5" cy="71" r="3.5" fill={look.skin} /></g>
    </svg>
  );
}

const rnd = (a, b) => a + Math.random() * (b - a);
const STOP_SAY = ['☕', '💬', '📄', '🙂', '📱'];

/**
 * Chão de uma sala: as mesas e os bonequinhos que se levantam, andam pela sala
 * (até o café, o bebedouro ou a mesa de um colega) e voltam para a mesa.
 * Quem está sem pendência passeia mais; quem tem fila sai de vez em quando.
 */
export function Floor({ people, selectedKey, onSelect }) {
  const floorRef = useRef(null);
  const deskRefs = useRef({});
  const pos = useRef({});
  const [walk, setWalk] = useState({});
  const keys = people.map((a) => a.key).join(',');
  const busyRef = useRef({});
  people.forEach((a) => { busyRef.current[a.key] = a.items.length > 0; });

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timers = new Set();
    let alive = true;
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (alive) fn(); }, ms); timers.add(t); };
    const set = (k, v) => setWalk((w) => ({ ...w, [k]: v ? { ...w[k], ...v } : null }));
    const home = (k) => {
      const el = deskRefs.current[k];
      return el ? { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + 150 } : null;
    };
    const go = (k, p, then) => {
      const cur = pos.current[k];
      const dist = Math.hypot(p.x - cur.x, p.y - cur.y);
      const dur = Math.max(700, (dist / 60) * 1000);
      pos.current[k] = p;
      set(k, { x: p.x, y: p.y, walking: true, flip: p.x < cur.x, dur, say: null });
      later(() => { set(k, { walking: false }); then(); }, dur);
    };
    const schedule = (k, first) => {
      const busy = busyRef.current[k];
      const wait = first ? rnd(1500, 9000) : busy ? rnd(18000, 40000) : rnd(5000, 12000);
      later(() => trip(k), wait);
    };
    const trip = (k) => {
      const fl = floorRef.current;
      const h = home(k);
      if (!fl || !h || document.hidden) { schedule(k); return; }
      const W = fl.clientWidth;
      const H = fl.clientHeight;
      const aisle = () => ({ x: rnd(30, W - 30), y: rnd(H - 22, H - 8) });
      const spots = [{ x: W - 44, y: H - 10, say: '☕' }, { x: 44, y: H - 10, say: '🪴' }];
      Object.keys(deskRefs.current).filter((o) => o !== k).forEach((o) => { const oh = home(o); if (oh) spots.push({ x: oh.x + 40, y: oh.y + 4, say: '💬' }); });
      const stops = busyRef.current[k] ? 1 : 1 + Math.floor(Math.random() * 2);
      const route = [];
      for (let n = 0; n < stops; n++) route.push(Math.random() < 0.6 ? spots[Math.floor(Math.random() * spots.length)] : { ...aisle(), say: STOP_SAY[Math.floor(Math.random() * STOP_SAY.length)] });
      pos.current[k] = h;
      set(k, { x: h.x, y: h.y, walking: false, flip: false, dur: 0, away: true });
      const step = (n) => {
        if (n >= route.length) {
          go(k, home(k) || h, () => { set(k, null); schedule(k); });
          return;
        }
        go(k, route[n], () => {
          set(k, { say: route[n].say });
          later(() => step(n + 1), rnd(1800, 4000));
        });
      };
      later(() => step(0), 60);
    };
    keys.split(',').filter(Boolean).forEach((k) => schedule(k, true));
    return () => { alive = false; timers.forEach(clearTimeout); setWalk({}); };
  }, [keys]);

  return (
    <div className="floor" ref={floorRef}>
      {people.map((a) => (
        <Desk key={a.key} agent={a} away={!!walk[a.key]} innerRef={(el) => { deskRefs.current[a.key] = el; }}
          selected={selectedKey === a.key} onSelect={() => onSelect(a.key)} />
      ))}
      <div className="decor plant" aria-hidden="true">🪴</div>
      <div className="decor water" aria-hidden="true"><span>💧</span></div>
      <div className="decor coffee" aria-hidden="true"><span>☕</span></div>
      {people.map((a) => {
        const w = walk[a.key];
        if (!w) return null;
        return (
          <div key={a.key} className="walker" style={{ left: w.x, top: w.y, transitionDuration: `${w.dur || 0}ms` }}>
            {w.say && !w.walking && <span className="walker-say">{w.say}</span>}
            <div style={{ transform: w.flip ? 'scaleX(-1)' : 'none' }}><Walker look={LOOK[a.key]} walking={w.walking} /></div>
            <span className="walker-tag">{a.name}</span>
          </div>
        );
      })}
    </div>
  );
}

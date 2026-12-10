import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, br, data, todayStr } from '../../api.js';
import { useToast } from '../../components/ui.jsx';
import { CHARS, SECTORS, STATUS, TASK_STATUS } from './office3d/roster.js';

const ST = Object.fromEntries(STATUS.map((s) => [s.key, s]));
const TS = Object.fromEntries(TASK_STATUS.map((s) => [s.key, s]));
const SEC = Object.fromEntries(SECTORS.map((s) => [s.key, s]));
const CH = Object.fromEntries(CHARS.map((c) => [c.key, c]));
const PRIO = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const XP_TASK = 50;
const XP_LEVEL = 150;

function xpOf(tasks) {
  const done = tasks.filter((t) => t.status === 'concluida').length;
  const partial = tasks.filter((t) => t.status !== 'concluida').reduce((n, t) => n + (Number(t.progress) || 0), 0);
  return done * XP_TASK + Math.round(partial / 4);
}
const levelOf = (xp) => 1 + Math.floor(xp / XP_LEVEL);

/** Rostinho do personagem (retratos da barra inferior e do painel). */
function Face({ c, size = 44, status }) {
  const l = c.look;
  return (
    <span className="o3-face" style={{ width: size, height: size, background: SEC[c.sector].color }}>
      <svg viewBox="0 0 60 60" width={size} height={size} aria-hidden="true">
        {l.long && <rect x="14" y="14" width="32" height="34" rx="12" fill={l.hair} />}
        <rect x="12" y="46" width="36" height="20" rx="10" fill={l.shirt} />
        <circle cx="30" cy="28" r="14" fill={l.skin} />
        <path d="M16 26 Q17 12 30 12 Q43 12 44 26 Q37 18 30 19 Q23 18 16 26Z" fill={l.hair} />
        {l.bun && <circle cx="30" cy="11" r="5" fill={l.hair} />}
        <circle cx="25" cy="29" r="1.8" fill="#1c2529" />
        <circle cx="35" cy="29" r="1.8" fill="#1c2529" />
        {l.glasses && <g stroke="#222" strokeWidth="1.2" fill="none"><circle cx="25" cy="29" r="4" /><circle cx="35" cy="29" r="4" /></g>}
        <path d="M25 35 Q30 39 35 35" stroke="#1c2529" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
      {status && <i className="o3-dot" style={{ background: ST[status].color }} />}
    </span>
  );
}

function XpBar({ xp, small }) {
  const lvl = levelOf(xp);
  const pct = ((xp % XP_LEVEL) / XP_LEVEL) * 100;
  return (
    <div className={`o3-xp ${small ? 'small' : ''}`}>
      <span className="o3-lvl">Nv {lvl}</span>
      <span className="o3-xpbar"><i style={{ width: `${pct}%` }} /></span>
      <span className="o3-xpn">{xp % XP_LEVEL}/{XP_LEVEL} XP</span>
    </div>
  );
}

function TaskForm({ agent, projects, onSave, compact }) {
  const [f, setF] = useState({ agent: agent || CHARS[0].key, title: '', project: '', priority: 'media', status: 'em_andamento', due_date: '' });
  useEffect(() => { if (agent) setF((x) => ({ ...x, agent })); }, [agent]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    const ok = await onSave({ ...f, title: f.title.trim(), progress: 0, due_date: f.due_date || null });
    if (ok) setF({ ...f, title: '' });
  };
  return (
    <form className={`o3-form ${compact ? 'compact' : ''}`} onSubmit={submit}>
      {!agent && (
        <select value={f.agent} onChange={set('agent')} aria-label="Agente">
          {SECTORS.map((s) => <optgroup key={s.key} label={s.label}>{CHARS.filter((c) => c.sector === s.key).map((c) => <option key={c.key} value={c.key}>{c.name} · {c.role}</option>)}</optgroup>)}
        </select>
      )}
      <input value={f.title} onChange={set('title')} placeholder="O que essa IA deve fazer?" aria-label="Tarefa" />
      <div className="o3-form-row">
        <input value={f.project} onChange={set('project')} placeholder="Projeto" list="o3-projects" aria-label="Projeto" />
        <select value={f.priority} onChange={set('priority')} aria-label="Prioridade">{Object.entries(PRIO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      <div className="o3-form-row">
        <select value={f.status} onChange={set('status')} aria-label="Começar como">
          <option value="em_andamento">Começar trabalhando</option>
          <option value="em_analise">Começar analisando</option>
          <option value="a_fazer">Deixar na fila</option>
        </select>
        <input type="date" value={f.due_date} onChange={set('due_date')} aria-label="Prazo" />
      </div>
      <datalist id="o3-projects">{projects.map((p) => <option key={p} value={p} />)}</datalist>
      <button className="o3-btn primary" disabled={!f.title.trim()}>＋ Atribuir tarefa</button>
    </form>
  );
}

function TaskRow({ t, onPatch, onDelete }) {
  const [p, setP] = useState(Number(t.progress) || 0);
  useEffect(() => setP(Number(t.progress) || 0), [t.progress]);
  const done = t.status === 'concluida';
  const late = t.due_date && !done && t.due_date < todayStr();
  return (
    <div className={`o3-task ${done ? 'done' : ''}`} style={{ borderLeftColor: TS[t.status]?.color }}>
      <div className="o3-task-top">
        <strong>{t.title}</strong>
        <button className="o3-icon" onClick={() => onDelete(t)} title="Excluir tarefa" aria-label="Excluir tarefa">🗑</button>
      </div>
      <div className="o3-task-meta">
        {t.project && <span className="o3-chip">📁 {t.project}</span>}
        <span className={`o3-chip prio-${t.priority}`}>{PRIO[t.priority] || 'Média'}</span>
        {t.due_date && <span className={`o3-chip ${late ? 'late' : ''}`}>📅 {br(t.due_date)}</span>}
      </div>
      <div className="o3-task-ctl">
        <select value={t.status} onChange={(e) => onPatch(t, { status: e.target.value })} aria-label="Situação">
          {TASK_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <input type="range" min="0" max="100" step="10" value={p} disabled={done} onChange={(e) => setP(Number(e.target.value))}
          onPointerUp={() => p !== Number(t.progress) && onPatch(t, { progress: p })} onKeyUp={() => p !== Number(t.progress) && onPatch(t, { progress: p })} aria-label="Progresso" />
        <span className="o3-pct">{done ? 100 : p}%</span>
      </div>
      {!done && (
        <div className="o3-task-actions">
          {t.status === 'a_fazer' || t.status === 'aguardando' ? <button className="o3-btn sm" onClick={() => onPatch(t, { status: 'em_andamento' })}>▶ Começar</button> : <button className="o3-btn sm" onClick={() => onPatch(t, { progress: Math.min(100, (Number(t.progress) || 0) + 25) })}>⏩ +25%</button>}
          <button className="o3-btn sm ok" onClick={() => onPatch(t, { status: 'concluida' })}>✓ Concluir</button>
        </div>
      )}
    </div>
  );
}

function AgentPanel({ c, info, tasks, queue, projects, onClose, onPatch, onDelete, onCreate, onChat }) {
  const nav = useNavigate();
  const [tab, setTab] = useState('tarefas');
  const mine = tasks.filter((t) => t.agent === c.key);
  const open = mine.filter((t) => t.status !== 'concluida');
  const done = mine.filter((t) => t.status === 'concluida');
  const st = ST[info.status];
  return (
    <aside className="o3-panel">
      <div className="o3-panel-head" style={{ background: `linear-gradient(135deg, ${SEC[c.sector].accent}, #111 70%)` }}>
        <Face c={c} size={68} />
        <div className="grow">
          <div className="o3-kicker">{SEC[c.sector].icon} {SEC[c.sector].label}</div>
          <h2>{c.name}</h2>
          <div className="o3-role">{c.role}</div>
        </div>
        <button className="o3-close" onClick={onClose} aria-label="Fechar">✕</button>
      </div>
      <div className="o3-panel-body">
        <div className="o3-status-line">
          <span className="o3-status" style={{ background: st.color }}>{st.icon} {st.label}</span>
          <span className="muted small">{info.task || 'Sem tarefa em andamento'}</span>
        </div>
        <div className="o3-spec">⭐ <strong>Especialidade:</strong> {c.specialty}</div>
        <XpBar xp={info.xp} />
        <div className="o3-mini-stats">
          <div><b>{open.length}</b><span>em aberto</span></div>
          <div><b>{done.length}</b><span>concluídas</span></div>
          <div><b>{queue.length}</b><span>pendências</span></div>
        </div>
        <div className="o3-tabs">
          <button className={tab === 'tarefas' ? 'on' : ''} onClick={() => setTab('tarefas')}>🗂 Tarefas ({open.length})</button>
          <button className={tab === 'nova' ? 'on' : ''} onClick={() => setTab('nova')}>＋ Atribuir</button>
          <button className={tab === 'sistema' ? 'on' : ''} onClick={() => setTab('sistema')}>🔔 Sistema ({queue.length})</button>
        </div>
        {tab === 'tarefas' && (
          <div className="o3-list">
            {!mine.length && <div className="o3-empty">Nenhuma tarefa ainda. Clique em <b>＋ Atribuir</b> para dar trabalho para {c.name}.</div>}
            {open.map((t) => <TaskRow key={t.id} t={t} onPatch={onPatch} onDelete={onDelete} />)}
            {done.length > 0 && <div className="o3-sub">Concluídas</div>}
            {done.slice(0, 8).map((t) => <TaskRow key={t.id} t={t} onPatch={onPatch} onDelete={onDelete} />)}
          </div>
        )}
        {tab === 'nova' && <TaskForm agent={c.key} projects={projects} onSave={async (f) => { const ok = await onCreate(f); if (ok) setTab('tarefas'); return ok; }} />}
        {tab === 'sistema' && (
          <div className="o3-list">
            {!c.queue && <div className="o3-empty">{c.name} não tem uma fila automática do sistema. As tarefas dela(e) vêm do que você atribui.</div>}
            {c.queue && !queue.length && <div className="o3-empty">☕ Tudo em dia no setor.</div>}
            {queue.map((it, i) => (
              <Link key={i} to={it.link} className={`o3-q ${it.urgent ? 'urgent' : ''}`}>
                <span>{it.urgent ? '🔴' : '🟡'}</span><span><b>{it.text}</b>{it.detail && <small>{it.detail}</small>}</span>
              </Link>
            ))}
          </div>
        )}
        <div className="o3-panel-actions">
          <button className="o3-btn primary" onClick={() => (onChat ? onChat(c.ai) : nav(`/agentes?sala=${c.ai}`))}>💬 Conversar com a IA</button>
          <button className="o3-btn" onClick={() => nav(c.link)}>Abrir setor →</button>
        </div>
      </div>
    </aside>
  );
}

function BoardPanel({ tasks, projects, onClose, onPatch, onCreate, onPickAgent }) {
  const [proj, setProj] = useState('');
  const [adding, setAdding] = useState(false);
  const list = proj ? tasks.filter((t) => (t.project || 'Sem projeto') === proj) : tasks;
  const projStats = projects.map((p) => {
    const ts = tasks.filter((t) => (t.project || 'Sem projeto') === p);
    const pct = ts.length ? Math.round(ts.reduce((n, t) => n + (t.status === 'concluida' ? 100 : Number(t.progress) || 0), 0) / ts.length) : 0;
    return { p, n: ts.length, pct };
  });
  const move = (t, dir) => {
    const i = TASK_STATUS.findIndex((s) => s.key === t.status);
    const next = TASK_STATUS[Math.max(0, Math.min(TASK_STATUS.length - 1, i + dir))];
    if (next.key !== t.status) onPatch(t, { status: next.key });
  };
  return (
    <div className="o3-board">
      <div className="o3-board-head">
        <h2>📋 Quadro de tarefas e projetos</h2>
        <div className="row">
          <button className="o3-btn primary" onClick={() => setAdding((x) => !x)}>{adding ? 'Fechar' : '＋ Nova tarefa'}</button>
          <button className="o3-close dark" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
      </div>
      {adding && <div className="o3-board-form"><TaskForm projects={projects} compact onSave={async (f) => { const ok = await onCreate(f); if (ok) setAdding(false); return ok; }} /></div>}
      <div className="o3-projects">
        <button className={`o3-proj ${!proj ? 'on' : ''}`} onClick={() => setProj('')}><b>Todos</b><span>{tasks.length} tarefas</span></button>
        {projStats.map((s) => (
          <button key={s.p} className={`o3-proj ${proj === s.p ? 'on' : ''}`} onClick={() => setProj(proj === s.p ? '' : s.p)}>
            <b>{s.p}</b><span>{s.n} · {s.pct}%</span><i><em style={{ width: `${s.pct}%` }} /></i>
          </button>
        ))}
      </div>
      <div className="o3-cols">
        {TASK_STATUS.map((col) => {
          const items = list.filter((t) => t.status === col.key);
          return (
            <div key={col.key} className="o3-col">
              <div className="o3-col-head"><i style={{ background: col.color }} />{col.label}<span>{items.length}</span></div>
              {items.map((t) => {
                const c = CH[t.agent];
                return (
                  <div key={t.id} className="o3-card" style={{ borderTopColor: col.color }}>
                    <div className="o3-card-t">{t.title}</div>
                    {t.project && <div className="o3-card-p">📁 {t.project}</div>}
                    <div className="o3-card-bar"><i style={{ width: `${t.status === 'concluida' ? 100 : Number(t.progress) || 0}%`, background: col.color }} /></div>
                    <div className="o3-card-foot">
                      {c ? <button className="o3-who" onClick={() => onPickAgent(c.key)} title={`Abrir ${c.name}`}><Face c={c} size={24} />{c.name}</button> : <span className="muted small">{t.agent}</span>}
                      <span className="grow" />
                      <button className="o3-icon" disabled={col.key === TASK_STATUS[0].key} onClick={() => move(t, -1)} aria-label="Voltar etapa">◀</button>
                      <button className="o3-icon" disabled={col.key === 'concluida'} onClick={() => move(t, 1)} aria-label="Avançar etapa">▶</button>
                    </div>
                  </div>
                );
              })}
              {!items.length && <div className="o3-col-empty">—</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Office3D({ embedded = false, roomPanel = null, onChat, onCloseRoom, focusRoom = null }) {
  const toast = useToast();
  const mount = useRef(null);
  const wrap = useRef(null);
  // Embutido: o escritório ocupa exatamente o resto da tela, sem passar do fim da página.
  useLayoutEffect(() => {
    if (!embedded) return;
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const box = el.closest('.content');
      const pb = box ? parseFloat(getComputedStyle(box).paddingBottom) || 0 : 16;
      let after = 0;
      for (let n = el.nextElementSibling; n; n = n.nextElementSibling) {
        if (getComputedStyle(n).position === 'fixed') continue;
        const cs = getComputedStyle(n);
        after += n.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
      }
      const h = Math.max(420, Math.floor(window.innerHeight - top - pb - after));
      if (el.style.height !== `${h}px`) el.style.height = `${h}px`;
      // ajuste fino: o que ainda sobrar além da tela sai da altura do escritório
      const extra = document.documentElement.scrollHeight - window.innerHeight;
      if (extra > 0 && h - extra >= 420) el.style.height = `${h - extra}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (el.parentElement) ro.observe(el.parentElement);
    for (let n = el.previousElementSibling; n; n = n.previousElementSibling) ro.observe(n);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [embedded]);
  const world = useRef(null);
  const [tasks, setTasks] = useState(null);
  const [queues, setQueues] = useState({});
  const [sel, setSel] = useState(null);
  const [board, setBoard] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState('');
  const [feed, setFeed] = useState([]);
  const [err, setErr] = useState(null);
  const [ready, setReady] = useState(false);
  const lastMin = useRef(-1);
  const closeRoom = useRef(onCloseRoom);
  closeRoom.current = onCloseRoom;
  useEffect(() => {
    if (!focusRoom || !ready) return;
    setSel(null);
    setBoard(false);
    world.current?.focusChars(CHARS.filter((x) => x.ai === focusRoom).map((x) => x.key));
  }, [focusRoom, ready]);

  const pushFeed = useCallback((text) => {
    const id = Math.random();
    setFeed((f) => [{ id, text }, ...f].slice(0, 5));
    setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 9000);
  }, []);

  const load = useCallback(async () => {
    try {
      const [ts, office] = await Promise.all([data.list('agent_tasks', { limit: 2000 }), api('/escritorio-virtual').catch(() => null)]);
      setTasks(ts);
      setQueues(Object.fromEntries((office?.agents || []).map((a) => [a.key, a.items])));
    } catch (e) {
      setErr(e.message);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  // cria o mundo 3D
  useEffect(() => {
    let w;
    let alive = true;
    import('./office3d/world.js').then(({ OfficeWorld }) => {
      if (!alive || !mount.current) return;
      try {
        w = new OfficeWorld(mount.current, {
          onSelect: (k) => { setSel(k); setBoard(false); closeRoom.current?.(); },
          onBoard: () => { setBoard(true); setSel(null); closeRoom.current?.(); },
          onMeetingRoom: () => pushFeed('🤝 Sala de reunião: clique em "Reunião agora" para chamar a equipe.'),
          onEvent: (t) => pushFeed(t),
          onTick: (m) => {
            const mm = Math.floor(m) % 1440;
            if (mm !== lastMin.current) {
              lastMin.current = mm;
              setClock(`${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`);
            }
          },
        });
        world.current = w;
        setReady(true);
      } catch (e) {
        setErr('Não foi possível abrir o 3D neste navegador (WebGL desativado).');
      }
    });
    return () => { alive = false; w?.dispose(); world.current = null; };
  }, [pushFeed]);

  const info = useMemo(() => {
    const out = {};
    CHARS.forEach((c) => {
      const mine = (tasks || []).filter((t) => t.agent === c.key);
      const q = c.queue ? queues[c.queue] || [] : [];
      const working = mine.find((t) => t.status === 'em_andamento');
      const analysing = mine.find((t) => t.status === 'em_analise');
      const waiting = mine.find((t) => t.status === 'a_fazer' || t.status === 'aguardando');
      const done = mine.filter((t) => t.status === 'concluida');
      let status = 'aguardando';
      let task = '';
      if (working) { status = 'trabalhando'; task = working.title; }
      else if (analysing) { status = 'analisando'; task = analysing.title; }
      else if (q.length) { status = 'trabalhando'; task = `${q.length} pendência(s) do setor`; }
      else if (waiting) { status = 'aguardando'; task = `Na fila: ${waiting.title}`; }
      else if (done.length) { status = 'concluido'; task = 'Tudo entregue!'; }
      out[c.key] = { status, task, xp: xpOf(mine), load: mine.filter((t) => t.status !== 'concluida').length + q.length };
    });
    return out;
  }, [tasks, queues]);

  const projects = useMemo(() => [...new Set((tasks || []).map((t) => t.project || 'Sem projeto'))].sort(), [tasks]);

  useEffect(() => {
    if (!ready || !world.current) return;
    world.current.setStates(info);
    const cols = TASK_STATUS.map((s) => {
      const items = (tasks || []).filter((t) => t.status === s.key);
      return { ...s, n: items.length, items: items.map((t) => ({ title: t.title, who: CH[t.agent]?.name || t.agent })) };
    });
    world.current.setBoard({ cols, projects });
  }, [info, ready, tasks, projects]);

  useEffect(() => { world.current?.setSpeed(speed); }, [speed, ready]);
  useEffect(() => { if (ready) world.current?.select(sel); }, [sel, ready]);
  const pickChar = (k) => { setSel(sel === k ? null : k); setBoard(false); if (k) onCloseRoom?.(); };

  const teamXp = Object.values(info).reduce((n, i) => n + i.xp, 0);
  const counts = STATUS.map((s) => ({ ...s, n: Object.values(info).filter((i) => i.status === s.key).length }));
  const openTasks = (tasks || []).filter((t) => t.status !== 'concluida').length;
  const doneTasks = (tasks || []).filter((t) => t.status === 'concluida').length;

  async function patch(t, body) {
    const before = levelOf(xpOf((tasks || []).filter((x) => x.agent === t.agent)));
    const next = { ...body };
    if (next.status === 'concluida') next.progress = 100;
    if (next.progress === 100 && t.status !== 'concluida') next.status = 'concluida';
    if (next.status && next.status !== 'concluida' && t.status === 'concluida') next.progress = Math.min(Number(t.progress) || 0, 90);
    try {
      const saved = await data.update('agent_tasks', t.id, next);
      const all = (tasks || []).map((x) => (x.id === t.id ? { ...x, ...saved } : x));
      setTasks(all);
      const c = CH[t.agent];
      if (next.status === 'concluida' && t.status !== 'concluida') {
        world.current?.celebrate(t.agent, `+${XP_TASK} XP`);
        pushFeed(`✅ ${c?.name || t.agent} concluiu "${t.title}" (+${XP_TASK} XP)`);
        const after = levelOf(xpOf(all.filter((x) => x.agent === t.agent)));
        if (after > before) setTimeout(() => pushFeed(`🎉 ${c?.name} subiu para o nível ${after}!`), 900);
      } else if (next.status && next.status !== t.status) {
        pushFeed(`${TS[next.status]?.label === 'Trabalhando' ? '💻' : '🔁'} ${c?.name}: "${t.title}" → ${TS[next.status]?.label}`);
      }
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function create(f) {
    try {
      const saved = await data.create('agent_tasks', f);
      setTasks((ts) => [saved, ...(ts || [])]);
      const c = CH[f.agent];
      pushFeed(`📌 Nova tarefa para ${c?.name}: "${f.title}"`);
      toast(`Tarefa atribuída a ${c?.name}.`);
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    }
  }
  async function remove(t) {
    if (!confirm(`Excluir a tarefa "${t.title}"?`)) return;
    try {
      await data.remove('agent_tasks', t.id);
      setTasks((ts) => ts.filter((x) => x.id !== t.id));
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const full = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.current?.requestFullscreen?.();
  };

  const c = sel ? CH[sel] : null;
  return (
    <div className={`o3 ${embedded ? 'embedded' : ''}`} ref={wrap}>
      <div className="o3-canvas" ref={mount} />
      {!ready && !err && <div className="o3-loading"><div className="o3-spin" />Montando o escritório…</div>}
      {err && <div className="o3-loading">{err}</div>}

      <div className="o3-hud">
        {!embedded && <div className="o3-brand">
          <span className="o3-logo">🏢</span>
          <div><b>Escritório Virtual de IA</b><span>🕒 {clock || '--:--'} · {CHARS.length} agentes · {SECTORS.length} setores</span></div>
        </div>}
        {embedded && <span className="o3-pill o3-clock">🕒 {clock || '--:--'}</span>}
        <div className="o3-team">
          {counts.map((s) => <span key={s.key} className="o3-pill" title={s.label}><i style={{ background: s.color }} />{s.icon} {s.n}</span>)}
          <span className="o3-pill">🗂 {openTasks} abertas</span>
          <span className="o3-pill">✅ {doneTasks}</span>
          <div className="o3-teamxp"><span>Equipe</span><XpBar xp={teamXp} small /></div>
        </div>
        <div className="o3-ctrl">
          <div className="o3-speed" role="group" aria-label="Velocidade">
            {[[0, '⏸'], [1, '▶'], [2, '▶▶'], [3, '▶▶▶']].map(([v, l]) => <button key={v} className={speed === v ? 'on' : ''} onClick={() => setSpeed(v)} title={v ? `Velocidade ${v}x` : 'Pausar'}>{l}</button>)}
          </div>
          <button className="o3-btn" onClick={() => { setBoard(true); setSel(null); onCloseRoom?.(); }}>📋 Quadro</button>
          <button className="o3-btn" onClick={() => world.current?.startMeeting()}>🤝 Reunião agora</button>
          <button className="o3-btn" onClick={() => { setSel(null); world.current?.focusAll(); }} title="Ver o escritório inteiro">🎯</button>
          <button className="o3-btn" onClick={full} title="Tela cheia">⛶</button>
        </div>
      </div>

      <div className="o3-feed">
        {feed.map((f) => <div key={f.id} className="o3-feed-item">{f.text}</div>)}
      </div>

      <div className="o3-bar">
        {SECTORS.map((s) => (
          <div key={s.key} className="o3-bar-sec">
            <span className="o3-bar-label">{s.icon} {s.label}</span>
            <div className="o3-bar-people">
              {CHARS.filter((x) => x.sector === s.key).map((x) => (
                <button key={x.key} className={`o3-portrait ${sel === x.key ? 'on' : ''}`} onClick={() => pickChar(x.key)} title={`${x.name} · ${x.role} · ${ST[info[x.key].status].label}`}>
                  <Face c={x} size={40} status={info[x.key].status} />
                  <span>{x.name}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {!sel && !board && !roomPanel && ready && <div className="o3-hint">🖱️ Arraste para mover · role para aproximar · clique num personagem ou no quadro de tarefas</div>}

      {roomPanel && <div className="o3-room">{roomPanel}</div>}
      {!roomPanel && c && tasks && (
        <AgentPanel onChat={onChat} c={c} info={info[c.key]} tasks={tasks} queue={c.queue ? queues[c.queue] || [] : []} projects={projects}
          onClose={() => setSel(null)} onPatch={patch} onDelete={remove} onCreate={create} />
      )}
      {!roomPanel && board && tasks && <BoardPanel tasks={tasks} projects={projects} onClose={() => setBoard(false)} onPatch={patch} onCreate={create} onPickAgent={(k) => { setBoard(false); setSel(k); }} />}
    </div>
  );
}

// Onboarding Equipe → Equipe: cadastro dos funcionários reais, etapas da integração de cada um
// e as tarefas que estão com cada pessoa. (Funcionários humanos; os agentes de IA ficam em outro lugar.)
import { useMemo, useState } from 'react';
import { BUSINESSES, EMPLOYEE_STATUS, NOTE_AREAS, ONBOARDING_STATUS, SECTORS, TEAM_STEPS, optionLabel } from '@shared/schema.js';
import { api, data, todayStr } from '../api.js';
import { can, useAuth } from '../auth.js';
import { Badge, EntityForm, Kpi, Loading, Modal, RefSelect, useLoad, useToast } from '../components/ui.jsx';
import { Progress } from '../components/office.jsx';
import { AccessModal, accessState } from './Admin.jsx';

const br = (d) => (d ? d.split('-').reverse().join('/') : '—');
const initials = (n) => String(n || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const stepsPct = (e) => Math.round(((e.steps_done || []).filter((k) => TEAM_STEPS.some((s) => s[0] === k)).length / TEAM_STEPS.length) * 100);
const STATUS_TONE = { integracao: 'warn', ativo: 'ok', afastado: '', desligado: 'danger' };
const openTask = (t) => t.status !== 'concluida';

/** Botão destacado: a administradora cadastra com acesso ao sistema; quem só pode cadastrar, cadastra a ficha. */
export function AddEmployeeButton({ onClick }) {
  return <button className="btn primary adm-add" onClick={onClick}>＋ Adicionar Funcionário</button>;
}

function EmployeeDetail({ emp, account, tasks, tracks, isAdmin, onClose, onChanged, onEdit, onAccess, onCreateTrack }) {
  const toast = useToast();
  const { user } = useAuth();
  const canEdit = can(user, 'onboarding', 'editar');
  const done = new Set(emp.steps_done || []);
  const mine = tasks.filter((t) => t.employee_id === emp.id);
  const track = tracks.find((t) => t.employee_id === emp.id);
  const [st, stl, tone] = accessState(account);
  async function toggle(k) {
    const next = done.has(k) ? [...done].filter((x) => x !== k) : [...done, k];
    try {
      const allDone = TEAM_STEPS.every(([s]) => next.includes(s));
      await data.update('employees', emp.id, { steps_done: next, ...(allDone && emp.status === 'integracao' ? { status: 'ativo' } : {}) });
      if (allDone && emp.status === 'integracao') toast(`${emp.name} concluiu a integração e passou para Ativo. 🎉`);
      onChanged();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <Modal title={emp.name} onClose={onClose} wide footer={
      <>
        {canEdit && <button className="btn" style={{ marginRight: 'auto' }} onClick={onEdit}>✎ Editar cadastro</button>}
        {isAdmin && <button className="btn" onClick={onAccess}>{account ? '🔐 Acesso e permissões' : '🔐 Dar acesso ao sistema'}</button>}
        <button className="btn primary" onClick={onClose}>Fechar</button>
      </>
    }>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="stack" style={{ gap: 10 }}>
          <div className="team-head">
            <div className="team-avatar">{initials(emp.name)}</div>
            <div>
              <div><strong>{emp.job_title}</strong> · {optionLabel(SECTORS, emp.sector)}</div>
              <div className="muted small">{optionLabel(BUSINESSES, emp.business)} · desde {br(emp.start_date)}{emp.manager ? ` · gestor(a): ${emp.manager}` : ''}</div>
            </div>
          </div>
          <div className="small">{emp.email || '—'} {emp.phone ? `· ${emp.phone}` : ''}</div>
          <div className="row" style={{ gap: 6 }}>
            <Badge tone={STATUS_TONE[emp.status]}>{optionLabel(EMPLOYEE_STATUS, emp.status)}</Badge>
            {isAdmin && <span className={`badge ${tone}`}>{st === 'sem' ? 'Sem acesso ao sistema' : `Sistema: ${stl}`}</span>}
          </div>
          {emp.specialty && <div><div className="muted small">Especialidade</div>{emp.specialty}</div>}
          {!!(emp.responsibilities || []).length && (
            <div><div className="muted small">Responsabilidades</div><ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{emp.responsibilities.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
          )}
          {!!(emp.projects || []).length && (
            <div><div className="muted small">Projetos</div><div className="chips">{emp.projects.map((p, i) => <span key={i} className="chip-soft">{p}</span>)}</div></div>
          )}
          <div>
            <div className="spread"><span className="muted small">Tarefas com {emp.name.split(' ')[0]}</span><span className="small">{mine.filter(openTask).length} em aberto</span></div>
            {mine.length ? mine.slice(0, 8).map((t) => (
              <div key={t.id} className="spread small" style={{ padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{t.status === 'concluida' ? '✅' : t.due_date && t.due_date < todayStr() ? '⏰' : '•'} {t.title}</span>
                <span className="muted">{optionLabel(ONBOARDING_STATUS, t.status)}{t.due_date ? ` · ${br(t.due_date)}` : ''}</span>
              </div>
            )) : <div className="muted small">Nenhuma tarefa atribuída ainda.</div>}
            <div style={{ marginTop: 8 }}>
              {track
                ? <span className="small">Trilha: <strong>{track.name}</strong></span>
                : can(user, 'onboarding', 'cadastrar') && <button className="btn sm" onClick={onCreateTrack}>+ Criar trilha de tarefas para {emp.name.split(' ')[0]}</button>}
            </div>
          </div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <div className="spread"><strong>Integração</strong><span className="small muted">{stepsPct(emp)}% concluída</span></div>
          <Progress value={stepsPct(emp)} />
          <div className="team-steps">
            {TEAM_STEPS.map(([k, l]) => (
              <label key={k} className={done.has(k) ? 'done' : ''}>
                <input type="checkbox" checked={done.has(k)} disabled={!canEdit} onChange={() => toggle(k)} />
                <span>{l}</span>
              </label>
            ))}
          </div>
          {emp.notes && <div className="small"><div className="muted">Observações</div>{emp.notes}</div>}
        </div>
      </div>
    </Modal>
  );
}

export default function OnboardingTeam({ biz, onOpenTrack, reloadAll }) {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';
  const [rk, setRk] = useState(0);
  const reload = () => { setRk((x) => x + 1); reloadAll?.(); };
  const accState = useLoad(() => (isAdmin ? api('/admin/users') : Promise.resolve([])), [isAdmin, rk]);
  // A proprietária aparece no topo da equipe de todas as empresas.
  const ownerEmpId = (accState.data || []).find((u) => u.is_owner)?.employee_id || (user.is_owner ? user.employee_id : null);
  const empState = useLoad(async () => {
    const rows = await data.list('employees', biz === 'grupo' ? {} : { business: biz });
    if (ownerEmpId && !rows.some((e) => e.id === ownerEmpId)) {
      const own = await data.get('employees', ownerEmpId).catch(() => null);
      if (own) rows.unshift(own);
    }
    return rows;
  }, [biz, rk, ownerEmpId]);
  const tasksState = useLoad(() => data.list('onboarding_tasks', {}), [rk]);
  const tracksState = useLoad(() => data.list('onboarding_tracks', {}), [rk]);
  const [sector, setSector] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [edit, setEdit] = useState(null);
  const [access, setAccess] = useState(null);
  const emps = empState.data || [];
  const accounts = useMemo(() => new Map((accState.data || []).filter((u) => u.employee_id).map((u) => [u.employee_id, u])), [accState.data]);
  const tasks = tasksState.data || [];
  const isOwnerEmp = (e) => !!accounts.get(e.id)?.is_owner || (user.is_owner && user.employee_id === e.id);
  const shown = emps
    .filter((e) => (!sector || e.sector === sector) && (!q || `${e.name} ${e.job_title} ${e.specialty || ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => isOwnerEmp(b) - isOwnerEmp(a));
  const current = open ? emps.find((e) => e.id === open) : null;

  async function createTrack(emp) {
    try {
      const area = NOTE_AREAS.some((a) => a[0] === emp.sector) ? emp.sector : 'geral';
      const row = await data.create('onboarding_tracks', {
        business: emp.business === 'pessoal' ? 'grupo' : emp.business, name: emp.job_title, collaborator: emp.name, employee_id: emp.id, sector: area,
        start_date: emp.start_date || todayStr(), responsibilities: emp.responsibilities || [], status: 'ativo',
      });
      const steps = new Set(emp.steps_done || []);
      if (!steps.has('trilha')) await data.update('employees', emp.id, { steps_done: [...steps, 'trilha'] });
      toast('Trilha criada. Agora é só adicionar as tarefas nela.');
      setOpen(null);
      onOpenTrack?.(row);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  const add = () => (isAdmin ? setAccess({ new: true }) : setEdit({}));
  const stats = {
    total: emps.filter((e) => e.status !== 'desligado').length,
    integ: emps.filter((e) => e.status === 'integracao').length,
    noAccess: emps.filter((e) => e.status !== 'desligado' && !accounts.get(e.id)).length,
    openTasks: tasks.filter((t) => t.employee_id && openTask(t)).length,
  };

  return (
    <div className="stack">
      <div className="spread" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0 }}>Equipe</h2>
          <div className="muted small">Cadastro dos funcionários, função, responsabilidades e etapas da integração de cada pessoa.</div>
        </div>
        {can(user, 'onboarding', 'cadastrar') && <AddEmployeeButton onClick={add} />}
      </div>
      <div className="grid g4">
        <Kpi label="Na equipe" value={stats.total} />
        <Kpi label="Em integração" value={stats.integ} tone={stats.integ ? 'warn' : undefined} />
        <Kpi label="Tarefas em aberto com a equipe" value={stats.openTasks} />
        {isAdmin && <Kpi label="Sem acesso ao sistema" value={stats.noAccess} sub="Abra a pessoa para dar acesso" />}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <input placeholder="Buscar por nome, cargo ou especialidade…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320 }} />
        <div className="seg">
          <button className={!sector ? 'on' : ''} onClick={() => setSector('')}>Todos os setores</button>
          {SECTORS.filter(([k]) => emps.some((e) => e.sector === k)).map(([k, l]) => <button key={k} className={sector === k ? 'on' : ''} onClick={() => setSector(k)}>{l}</button>)}
        </div>
      </div>
      <Loading state={empState}>
        {() => (
          <>
            {!shown.length && <div className="empty">{emps.length ? 'Ninguém com esse filtro.' : 'Nenhum funcionário cadastrado ainda. Clique em "＋ Adicionar Funcionário".'}</div>}
            <div className="grid g3">
              {shown.map((e) => {
                const acc = accounts.get(e.id);
                const [, stl, tone] = accessState(acc);
                const mine = tasks.filter((t) => t.employee_id === e.id);
                const late = mine.filter((t) => openTask(t) && t.due_date && t.due_date < todayStr()).length;
                return (
                  <div key={e.id} className={`card stack team-card ${isOwnerEmp(e) ? 'owner' : ''}`} onClick={() => setOpen(e.id)}>
                    <div className="team-head">
                      <div className="team-avatar">{initials(e.name)}</div>
                      <div style={{ minWidth: 0 }}>
                        <strong>{e.name}</strong>{isOwnerEmp(e) && <span className="badge owner" style={{ marginLeft: 6 }}>👑 Proprietária</span>}
                        <div className="muted small">{e.job_title} · {optionLabel(SECTORS, e.sector)}</div>
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      <Badge tone={STATUS_TONE[e.status]}>{optionLabel(EMPLOYEE_STATUS, e.status)}</Badge>
                      {isAdmin && <span className={`badge ${tone}`}>{acc ? stl : 'Sem acesso'}</span>}
                      {late > 0 && <span className="badge danger">{late} atrasada(s)</span>}
                    </div>
                    <Progress value={stepsPct(e)} />
                    <div className="small muted">Integração {stepsPct(e)}% · {mine.filter(openTask).length} tarefa(s) em aberto</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Loading>

      {current && (
        <EmployeeDetail emp={current} account={accounts.get(current.id)} tasks={tasks} tracks={tracksState.data || []} isAdmin={isAdmin}
          onClose={() => setOpen(null)} onChanged={reload} onEdit={() => { setEdit(current); setOpen(null); }}
          onAccess={() => { setAccess(accounts.get(current.id) ? { user: accounts.get(current.id) } : { employee: current }); setOpen(null); }}
          onCreateTrack={() => createTrack(current)} />
      )}
      {edit && (
        <EntityForm entity="employees" initial={edit.id ? edit : null} fixed={edit.id ? {} : { business: biz }} hide={['steps_done']}
          title={edit.id ? `Editar ${edit.name}` : '＋ Adicionar Funcionário'}
          onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
      )}
      {access && (
        <AccessModal initial={access.user || null} employee={access.employee || null} defaultBusiness={biz === 'pessoal' ? 'grupo' : biz}
          onClose={() => setAccess(null)} onDone={() => { setAccess(null); reload(); }} />
      )}
    </div>
  );
}

/** Minhas tarefas: o que está com o funcionário que está logado. */
// A administradora liga o próprio usuário a um cadastro da equipe (existente ou novo) sem sair da tela.
function LinkSelf() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  async function link(employeeId) {
    const u = await api(`/admin/users/${user.id}`, { method: 'PUT', body: { employee_id: employeeId } });
    setUser({ ...user, ...u });
  }
  async function run(fn, msg) {
    setBusy(true);
    try { await fn(); toast(msg); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }
  const createMine = () => run(async () => {
    const emp = await data.create('employees', {
      business: 'grupo', name: user.name, email: user.email, phone: user.phone || null,
      job_title: user.job_title || (user.is_owner ? 'Proprietária / CEO' : 'Administradora'), sector: user.sector || 'gestao', status: 'ativo', steps_done: TEAM_STEPS.map(([k]) => k),
    });
    await link(emp.id);
  }, 'Pronto! Seu cadastro na equipe foi criado e ligado ao seu usuário.');
  return (
    <div className="card stack" style={{ maxWidth: 620, gap: 12 }}>
      <h3 style={{ margin: 0 }}>Ligar seu usuário à equipe</h3>
      <div className="muted small">Para ver aqui as tarefas que são suas, seu usuário precisa estar ligado a um cadastro de funcionário.</div>
      <button className="btn primary" disabled={busy} onClick={createMine}>＋ Criar meu cadastro na equipe e vincular</button>
      <div className="muted small">ou, se você já está cadastrada na equipe:</div>
      <div className="row" style={{ gap: 8 }}>
        <div style={{ flex: 1 }}><RefSelect entity="employees" value={pick} onChange={setPick} placeholder="Escolha seu cadastro…" /></div>
        <button className="btn" disabled={!pick || busy} onClick={() => run(() => link(pick), 'Usuário vinculado.')}>Vincular</button>
      </div>
    </div>
  );
}

const COLS = [['pendente', 'A fazer'], ['andamento', 'Em andamento'], ['aguardando', 'Aguardando confirmação'], ['concluida', 'Concluída']];
const PRIO = { alta: ['Alta', 'danger'], media: ['Média', 'warn'], baixa: ['Baixa', ''] };

// Minhas tarefas: quadro Kanban (arrastar entre colunas) ou lista. A administradora pode ver a equipe toda.
export function MyTasks() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';
  const [rk, setRk] = useState(0);
  const [mode, setMode] = useState(() => localStorage.getItem('tasks.mode') || 'quadro');
  const [scope, setScope] = useState('minhas');
  const [q, setQ] = useState('');
  const [prio, setPrio] = useState('');
  const [over, setOver] = useState(null);
  const [edit, setEdit] = useState(null);
  const [quick, setQuick] = useState('');
  const team = isAdmin && scope === 'equipe';
  const state = useLoad(
    () => (team ? data.list('onboarding_tasks', { limit: 1000 }) : user.employee_id ? data.list('onboarding_tasks', { employee_id: user.employee_id }) : Promise.resolve(null)),
    [user.employee_id, rk, team],
  );
  if (!user.employee_id && !team) {
    return (
      <>
        {isAdmin && <div className="row" style={{ marginBottom: 12 }}><div className="seg"><button className="on">Minhas</button><button onClick={() => setScope('equipe')}>Equipe toda</button></div></div>}
        {isAdmin ? <LinkSelf /> : <div className="empty">Seu usuário ainda não está ligado a um cadastro de funcionário. Peça à administradora para vincular.</div>}
      </>
    );
  }
  const reload = () => setRk((x) => x + 1);
  const pickMode = (m) => { setMode(m); localStorage.setItem('tasks.mode', m); };
  async function setStatus(t, status) {
    if (t.status === status) return;
    let st = status;
    // Só a administradora confirma a conclusão; quem executa manda para "aguardando confirmação".
    if (st === 'concluida' && !isAdmin) st = 'aguardando';
    const body = { status: st };
    if (t.status === 'concluida' && st !== 'concluida') Object.assign(body, { confirmed_by: null, confirmed_at: null });
    if (st === 'concluida') Object.assign(body, { confirmed_by: user.name, confirmed_at: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) });
    try {
      await data.update('onboarding_tasks', t.id, body);
      toast(st !== status ? 'Enviada para confirmação da administradora.' : st === 'concluida' ? 'Tarefa concluída. 🎉' : 'Tarefa movida.');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function addQuick(e) {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    try {
      let track = (await data.list('onboarding_tracks', { employee_id: user.employee_id }))?.[0];
      if (!track) {
        track = await data.create('onboarding_tracks', { business: 'grupo', name: user.job_title || 'Minhas tarefas', collaborator: user.name, employee_id: user.employee_id, sector: 'geral', mentor: user.name, status: 'ativo' });
      }
      await data.create('onboarding_tasks', { track_id: track.id, stage: '3', sector: 'geral', title, priority: 'media', responsible: user.name, employee_id: user.employee_id, status: 'pendente', due_date: todayStr() });
      setQuick('');
      toast('Tarefa criada.');
      reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  const canAdd = !!user.employee_id && can(user, 'onboarding', 'cadastrar');
  const canMove = can(user, 'onboarding', 'editar');
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="tb-bar">
        {isAdmin && (
          <div className="seg">
            <button className={scope === 'minhas' ? 'on' : ''} onClick={() => setScope('minhas')}>Minhas</button>
            <button className={scope === 'equipe' ? 'on' : ''} onClick={() => setScope('equipe')}>Equipe toda</button>
          </div>
        )}
        <input placeholder="Buscar tarefa…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 240 }} />
        <select value={prio} onChange={(e) => setPrio(e.target.value)} style={{ maxWidth: 170 }}>
          <option value="">Todas as prioridades</option>
          {Object.entries(PRIO).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        {canAdd && (
          <form className="tb-quick" onSubmit={addQuick}>
            <input placeholder="＋ Nova tarefa para mim (Enter)" value={quick} onChange={(e) => setQuick(e.target.value)} />
          </form>
        )}
        <div className="seg" style={{ marginLeft: 'auto' }}>
          <button className={mode === 'quadro' ? 'on' : ''} onClick={() => pickMode('quadro')}>▦ Quadro</button>
          <button className={mode === 'lista' ? 'on' : ''} onClick={() => pickMode('lista')}>☰ Lista</button>
        </div>
      </div>
      <Loading state={state}>
        {(rows) => {
          const term = q.trim().toLowerCase();
          const list = (rows || [])
            .filter((t) => (!prio || t.priority === prio) && (!term || `${t.title} ${t.track_id_label || ''} ${t.employee_id_label || ''}`.toLowerCase().includes(term)))
            .sort((a, b) => String(a.due_date || '9').localeCompare(String(b.due_date || '9')) || (a.sort || 0) - (b.sort || 0));
          const isLate = (t) => openTask(t) && t.due_date && t.due_date < todayStr();
          const total = list.length;
          const done = list.filter((t) => t.status === 'concluida').length;
          const late = list.filter(isLate).length;
          const summary = (
            <div className="tb-sum">
              <span><strong>{total}</strong> tarefa(s)</span>
              <span><strong>{list.filter((t) => t.status === 'andamento').length}</strong> em andamento</span>
              {late > 0 && <span className="txt-danger"><strong>{late}</strong> atrasada(s) ⏰</span>}
              <span className="tb-prog"><Progress value={total ? Math.round((done / total) * 100) : 0} /> {total ? Math.round((done / total) * 100) : 0}% concluído</span>
            </div>
          );
          if (!rows?.length) return <div className="empty">Nenhuma tarefa {team ? 'na equipe' : 'com você'} agora. {canAdd ? 'Escreva uma no campo "Nova tarefa para mim".' : '🎉'}</div>;
          const card = (t) => {
            const [pl, pt] = PRIO[t.priority] || ['—', ''];
            const steps = Array.isArray(t.checklist) ? t.checklist.length : 0;
            const ticked = Array.isArray(t.done) ? t.done.length : 0;
            return (
              <div key={t.id} className={`kcard tb-card ${isLate(t) ? 'late' : ''} ${t.status === 'concluida' ? 'done' : ''}`} draggable={canMove}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', String(t.id))} onClick={() => setEdit(t)}>
                <div className="t">{t.title}</div>
                <div className="muted small">{team ? (t.employee_id_label || t.responsible || 'Sem responsável') : t.track_id_label}</div>
                <div className="tb-meta">
                  <Badge tone={pt}>{pl}</Badge>
                  {t.due_date && <span className={isLate(t) ? 'txt-danger' : 'muted'}>📅 {br(t.due_date).slice(0, 5)}{isLate(t) ? ' ⏰' : ''}</span>}
                  {steps > 0 && <span className="muted">☑ {ticked}/{steps}</span>}
                </div>
                {canMove && (
                  <div className="tb-actions" onClick={(e) => e.stopPropagation()}>
                    {t.status === 'pendente' && <button className="btn sm" onClick={() => setStatus(t, 'andamento')}>▶ Começar</button>}
                    {t.status === 'andamento' && <button className="btn sm primary" onClick={() => setStatus(t, isAdmin ? 'concluida' : 'aguardando')}>✓ Terminei</button>}
                    {t.status === 'aguardando' && isAdmin && <button className="btn sm primary" onClick={() => setStatus(t, 'concluida')}>✓ Confirmar</button>}
                    {t.status === 'concluida' && <button className="btn sm ghost" onClick={() => setStatus(t, 'andamento')}>↺ Reabrir</button>}
                  </div>
                )}
              </div>
            );
          };
          return (
            <>
              {summary}
              {mode === 'quadro' ? (
                <div className="kanban tb-board">
                  {COLS.map(([k, label]) => {
                    const items = list.filter((t) => t.status === k);
                    return (
                      <div key={k} className={`kcol tb-col tb-${k} ${over === k ? 'over' : ''}`}
                        onDragOver={(e) => { if (canMove) { e.preventDefault(); setOver(k); } }}
                        onDragLeave={() => setOver(null)}
                        onDrop={(e) => { e.preventDefault(); setOver(null); const t = list.find((x) => x.id === Number(e.dataTransfer.getData('text/plain'))); if (t) setStatus(t, k); }}>
                        <div className="kcol-head"><span>{label}</span><span>{items.length}</span></div>
                        {items.map(card)}
                        {!items.length && <div className="tb-empty">Arraste uma tarefa para cá</div>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="card flush">
                  <div className="table-wrap">
                    <table className="table">
                      <thead><tr><th>Tarefa</th>{team && <th>Responsável</th>}<th>Prazo</th><th>Prioridade</th><th>Situação</th><th /></tr></thead>
                      <tbody>
                        {COLS.flatMap(([k]) => list.filter((t) => t.status === k)).map((t) => {
                          const [pl, pt] = PRIO[t.priority] || ['—', ''];
                          return (
                            <tr key={t.id} className={isLate(t) ? 'row-late' : ''}>
                              <td className="clickable" style={{ cursor: 'pointer' }} onClick={() => setEdit(t)}><strong style={t.status === 'concluida' ? { textDecoration: 'line-through', color: 'var(--muted)' } : null}>{t.title}</strong><div className="muted small">{t.track_id_label}</div></td>
                              {team && <td className="small">{t.employee_id_label || t.responsible || '—'}</td>}
                              <td className={isLate(t) ? 'txt-danger' : ''}>{br(t.due_date)}{isLate(t) ? ' ⏰' : ''}</td>
                              <td><Badge tone={pt}>{pl}</Badge></td>
                              <td>
                                {canMove ? (
                                  <select value={t.status} onChange={(e) => setStatus(t, e.target.value)} style={{ maxWidth: 210 }}>
                                    {COLS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                  </select>
                                ) : optionLabel(ONBOARDING_STATUS, t.status)}
                              </td>
                              <td className="actions">
                                {canMove && t.status === 'pendente' && <button className="btn sm" onClick={() => setStatus(t, 'andamento')}>▶ Começar</button>}
                                {canMove && t.status === 'andamento' && <button className="btn sm primary" onClick={() => setStatus(t, isAdmin ? 'concluida' : 'aguardando')}>✓ Terminei</button>}
                                {canMove && t.status === 'aguardando' && isAdmin && <button className="btn sm primary" onClick={() => setStatus(t, 'concluida')}>✓ Confirmar</button>}
                              </td>
                            </tr>
                          );
                        })}
                        {!list.length && <tr><td colSpan={team ? 6 : 5} className="empty">Nenhuma tarefa com esses filtros.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          );
        }}
      </Loading>
      {edit && <EntityForm entity="onboarding_tasks" initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} onDeleted={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

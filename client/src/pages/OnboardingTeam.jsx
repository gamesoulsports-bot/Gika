// Onboarding de Tarefas → Equipe: cadastro dos funcionários reais, etapas da integração de cada um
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

export function MyTasks() {
  const { user } = useAuth();
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const state = useLoad(() => (user.employee_id ? data.list('onboarding_tasks', { employee_id: user.employee_id }) : Promise.resolve(null)), [user.employee_id, rk]);
  if (!user.employee_id) {
    return user.role === 'admin' ? <LinkSelf /> : <div className="empty">Seu usuário ainda não está ligado a um cadastro de funcionário. Peça à administradora para vincular.</div>;
  }
  async function setStatus(t, status) {
    try {
      await data.update('onboarding_tasks', t.id, { status });
      toast(status === 'aguardando' ? 'Marcada como feita: aguardando confirmação.' : 'Situação atualizada.');
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <Loading state={state}>
      {(rows) => {
        const order = { andamento: 0, pendente: 1, aguardando: 2, concluida: 3 };
        const list = [...(rows || [])].sort((a, b) => order[a.status] - order[b.status] || String(a.due_date || '9').localeCompare(String(b.due_date || '9')));
        if (!list.length) return <div className="empty">Nenhuma tarefa com você agora. 🎉</div>;
        return (
          <div className="card flush">
            <table className="table">
              <thead><tr><th>Tarefa</th><th>Prazo</th><th>Prioridade</th><th>Situação</th><th /></tr></thead>
              <tbody>
                {list.map((t) => {
                  const late = openTask(t) && t.due_date && t.due_date < todayStr();
                  return (
                    <tr key={t.id}>
                      <td><strong>{t.title}</strong><div className="muted small">{t.track_id_label}</div></td>
                      <td className={late ? 'txt-danger' : ''}>{br(t.due_date)}{late ? ' ⏰' : ''}</td>
                      <td>{{ alta: 'Alta', media: 'Média', baixa: 'Baixa' }[t.priority] || '—'}</td>
                      <td>{optionLabel(ONBOARDING_STATUS, t.status)}</td>
                      <td className="actions">
                        {t.status === 'pendente' && <button className="btn sm" onClick={() => setStatus(t, 'andamento')}>▶ Começar</button>}
                        {t.status === 'andamento' && <button className="btn sm primary" onClick={() => setStatus(t, 'aguardando')}>✓ Terminei</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      }}
    </Loading>
  );
}

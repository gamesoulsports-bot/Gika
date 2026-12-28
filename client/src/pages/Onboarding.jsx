import ClientEmails from './ClientEmails.jsx';
import Crm from './Crm.jsx';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BUSINESSES, NOTE_AREAS, ONBOARDING_STAGES, ONBOARDING_STATUS, PRIORITIES, SYSTEM_PAGES, optionLabel } from '@shared/schema.js';
import { data, todayStr } from '../api.js';
import { useAuth, can } from '../auth.js';
import { Badge, EntityForm, Kpi, Loading, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';
import OnboardingTeam, { MyTasks } from './OnboardingTeam.jsx';
import AppOnboarding from './AppOnboarding.jsx';
import { BusinessTabs, Progress, useBusiness } from '../components/office.jsx';
import { companyTourSteps, taskTourSteps, useTour } from '../components/Tour.jsx';

const COMPANIES = ['grupo', 'gika', 'gfit', 'gamesoul'];
const bizName = (k) => optionLabel(BUSINESSES, k);
const br = (d) => (d ? d.split('-').reverse().join('/') : '—');
const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const isDone = (t) => t.status === 'concluida';
const isLate = (t) => !isDone(t) && t.due_date && t.due_date < todayStr();
const doneSet = (t) => new Set((t.done || []).map(String));
const STATUS_TONE = { pendente: '', andamento: 'brand', aguardando: 'warn', concluida: 'ok' };

export default function Onboarding() {
  const [business, setBusiness] = useBusiness();
  const biz = COMPANIES.includes(business) ? business : 'gika';
  const [params, setParams] = useSearchParams();
  const only = params.get('so') === '1'; // aberto pelo menu da empresa: só ela
  const { user } = useAuth();
  const tour = useTour();
  const [rk, setRk] = useState(0);
  const [editTrack, setEditTrack] = useState(null);
  const reload = () => setRk((x) => x + 1);
  const tracksState = useLoad(() => data.list('onboarding_tracks', { business: biz }), [biz, rk]);
  const tracks = tracksState.data || [];
  const trackId = Number(params.get('trilha')) || null;
  const track = tracks.find((t) => t.id === trackId) || tracks.find((t) => t.status !== 'modelo') || tracks[0];
  const tasksState = useLoad(() => (track ? data.list('onboarding_tasks', { track_id: track.id }) : Promise.resolve([])), [track?.id, rk]);
  const allTasksState = useLoad(() => data.list('onboarding_tasks', { business: biz }), [biz, rk]);

  const selectTrack = (id) => {
    const n = new URLSearchParams(params);
    n.set('trilha', id);
    setParams(n, { replace: true });
  };
  const isCompany = ['gika', 'gfit', 'gamesoul'].includes(biz);
  const canCrm = can(user, 'crm');
  const view = (only ? ['equipe', 'app', 'clientes', 'crm'] : ['equipe', 'minhas', 'app', 'clientes']).includes(params.get('aba')) && (params.get('aba') !== 'crm' || (biz === 'gika' && canCrm)) && (params.get('aba') !== 'app' || biz === 'gfit') && (params.get('aba') !== 'clientes' || isCompany) ? params.get('aba') : 'tarefas';
  const setView = (v) => {
    const n = new URLSearchParams(params);
    n.delete('crm_aba');
    if (v === 'tarefas') n.delete('aba');
    else n.set('aba', v);
    setParams(n, { replace: true });
  };
  const startCompanyTour = () => tour.start(companyTourSteps(biz, bizName(biz), (m) => !m || can(user, m)));

  return (
    <div className="stack">
      <PageHead title={only ? `Onboarding — ${bizName(biz)}` : 'Onboarding Equipe'} sub="Cada colaborador entende a função, as responsabilidades e exatamente o que fazer, como fazer e quando entregar." />
      <Tabs tabs={[['tarefas', '📋 Trilhas e tarefas'], ['equipe', '👥 Equipe'], ...(only ? [] : [['minhas', '✅ Minhas tarefas']]), ...(biz === 'gfit' ? [['app', '📱 Onboarding do app']] : []), ...(isCompany ? [['clientes', '✉️ Onboarding de clientes']] : []), ...(only && biz === 'gika' && canCrm ? [['crm', '💼 CRM e Vendas']] : [])]} value={view} onChange={setView} />
      {!only && <BusinessTabs value={biz} onChange={(v) => { setBusiness(v); const n = new URLSearchParams(params); n.delete('trilha'); n.set('empresa', v); setParams(n, { replace: true }); }} include={COMPANIES} />}

      {view === 'app' && <AppOnboarding />}
      {view === 'clientes' && <ClientEmails biz={biz} />}
      {view === 'crm' && <Crm embedded />}
      {view === 'equipe' && <OnboardingTeam biz={biz} reloadAll={reload} onOpenTrack={(row) => { const n = new URLSearchParams(params); n.delete('aba'); n.set('trilha', row.id); n.set('empresa', row.business); setParams(n, { replace: true }); if (row.business !== biz) setBusiness(row.business); }} />}
      {view === 'minhas' && <MyTasks />}
      {view === 'tarefas' && (
        <>
      <div className="tour-cta">
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>👉 Tour guiado — {bizName(biz)}</div>
          <div style={{ opacity: 0.85 }}>A setinha te leva página por página, mostra onde clicar no menu e o que fazer em cada tela.</div>
        </div>
        <button className="btn" onClick={startCompanyTour}>▶ Iniciar tour</button>
      </div>

      <Loading state={tracksState}>
        {() => (
          <>
            <div className="spread">
              <h2 style={{ margin: 0 }}>Trilhas de onboarding ({bizName(biz)})</h2>
              <button className="btn sm primary" onClick={() => setEditTrack({ business: biz })}>+ Nova trilha</button>
            </div>
            {!tracks.length && <div className="empty">Nenhuma trilha de onboarding para esta empresa. Clique em "+ Nova trilha" para criar a primeira.</div>}
            <div className="grid g3">
              {tracks.map((t) => {
                const list = (allTasksState.data || []).filter((x) => x.track_id === t.id);
                const pct = list.length ? Math.round((list.filter(isDone).length / list.length) * 100) : 0;
                return (
                  <div key={t.id} className={`card stack onb-track ${track?.id === t.id ? 'active' : ''}`} style={{ gap: 6 }} onClick={() => selectTrack(t.id)}>
                    <div className="spread"><strong>{t.name}</strong>{t.status !== 'ativo' && <Badge value={t.status}>{t.status === 'concluido' ? 'Concluído' : 'Modelo'}</Badge>}</div>
                    <div className="small muted">{t.collaborator ? `Colaborador(a): ${t.collaborator}` : 'Colaborador(a) não definido(a)'} · {optionLabel(NOTE_AREAS, t.sector)}</div>
                    <Progress value={pct} />
                    <div className="small muted">{pct}% concluído · {list.length} tarefas</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Loading>

      {track && <TrackView key={track.id} track={track} tasksState={tasksState} user={user} onEditTrack={() => setEditTrack(track)} reload={reload} onSelect={selectTrack} />}

        </>
      )}
      {editTrack && (
        <EntityForm entity="onboarding_tracks" initial={editTrack.id ? editTrack : null} fixed={editTrack.id ? {} : { business: editTrack.business }}
          onClose={() => setEditTrack(null)} onSaved={(row) => { setEditTrack(null); reload(); if (row?.id) selectTrack(row.id); }} />
      )}
    </div>
  );
}

function TrackView({ track, tasksState, user, onEditTrack, reload, onSelect }) {
  const toast = useToast();
  const [stage, setStage] = useState('todas');
  const [sector, setSector] = useState('');
  const [editTask, setEditTask] = useState(null);
  const tasks = tasksState.data || [];
  const total = tasks.length;
  const concluded = tasks.filter(isDone).length;
  const waiting = tasks.filter((t) => t.status === 'aguardando').length;
  const late = tasks.filter(isLate).length;
  const next = tasks.filter((t) => !isDone(t) && t.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  const sectors = [...new Set(tasks.map((t) => t.sector).filter(Boolean))];
  const shown = tasks.filter((t) => (stage === 'todas' || t.stage === stage) && (!sector || t.sector === sector));
  // Abre por padrão a primeira tarefa ainda não concluída.
  const firstOpen = useMemo(() => tasks.find((t) => !isDone(t))?.id, [tasks]);

  async function duplicate() {
    const who = window.prompt('Nome do(a) novo(a) colaborador(a) para esta trilha:');
    if (!who) return;
    try {
      const start = todayStr();
      const base = track.start_date ? new Date(track.start_date) : new Date();
      const shift = (d) => {
        if (!d) return null;
        const n = new Date(start);
        n.setDate(n.getDate() + Math.round((new Date(d) - base) / 86400000));
        return n.toISOString().slice(0, 10);
      };
      const { id, created_at, updated_at, ...rest } = track; // eslint-disable-line no-unused-vars
      const nt = await data.create('onboarding_tracks', { ...rest, collaborator: who, start_date: start, status: 'ativo' });
      for (const t of tasks) {
        await data.create('onboarding_tasks', {
          business: t.business, track_id: nt.id, stage: t.stage, sector: t.sector, title: t.title, description: t.description, page: t.page,
          how_to: t.how_to, checklist: t.checklist, done: [], due_date: shift(t.due_date), priority: t.priority,
          responsible: t.responsible === 'Colaborador(a)' || t.responsible === track.collaborator ? who : t.responsible, status: 'pendente', sort: t.sort,
        });
      }
      toast(`Trilha criada para ${who}.`);
      reload();
      onSelect(nt.id);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  return (
    <div className="stack">
      <div className="card stack" style={{ gap: 10 }}>
        <div className="spread">
          <div>
            <div className="small muted">Apresentação da função</div>
            <h2 style={{ margin: '2px 0 0' }}>{track.name}</h2>
          </div>
          <div className="row">
            <button className="btn sm" onClick={duplicate}>Duplicar para novo colaborador</button>
            <button className="btn sm ghost" onClick={onEditTrack}>Editar</button>
          </div>
        </div>
        <div className="small muted">
          Colaborador(a): <strong>{track.collaborator || '—'}</strong> · Setor: {optionLabel(NOTE_AREAS, track.sector) || '—'} · Acompanhamento: {track.mentor || '—'} · Início: {br(track.start_date)}
        </div>
        {track.presentation && <div className="pre">{track.presentation}</div>}
        <div className="grid g2">
          <div>
            <h3 style={{ margin: '0 0 6px' }}>Objetivos</h3>
            {track.objectives?.length ? <ul className="onb-howto">{track.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul> : <span className="muted">—</span>}
          </div>
          <div>
            <h3 style={{ margin: '0 0 6px' }}>Responsabilidades</h3>
            {track.responsibilities?.length ? <ul className="onb-howto">{track.responsibilities.map((o, i) => <li key={i}>{o}</li>)}</ul> : <span className="muted">—</span>}
          </div>
        </div>
      </div>

      <div className="grid g4" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <Kpi label="Progresso" value={`${total ? Math.round((concluded / total) * 100) : 0}%`} sub={`${concluded} de ${total} tarefas concluídas`} />
        <Kpi label="Aguardando confirmação" value={waiting} tone={waiting ? 'warn' : ''} sub="marcadas como feitas" />
        <Kpi label="Atrasadas" value={late} tone={late ? 'danger' : ''} sub="prazo vencido" />
        <Kpi label="Próxima entrega" value={next ? br(next.due_date) : '—'} sub={next?.title} />
      </div>
      <Progress value={total ? (concluded / total) * 100 : 0} />

      <div className="onb-stages">
        {ONBOARDING_STAGES.map(([k, l]) => {
          const list = tasks.filter((t) => t.stage === k);
          const d = list.filter(isDone).length;
          return (
            <button key={k} className={`onb-stage ${stage === k ? 'active' : ''} ${list.length && d === list.length ? 'done' : ''}`} onClick={() => setStage(stage === k ? 'todas' : k)}>
              <strong>{l}</strong>
              <div className="small muted">{d}/{list.length} concluídas{list.length && d === list.length ? ' ✓' : ''}</div>
              <Progress value={list.length ? (d / list.length) * 100 : 0} />
            </button>
          );
        })}
      </div>

      <div className="spread">
        <div className="row">
          <h2 style={{ margin: 0 }}>{stage === 'todas' ? 'Todas as tarefas' : optionLabel(ONBOARDING_STAGES, stage)}</h2>
          <select style={{ width: 'auto' }} value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Filtrar por setor">
            <option value="">Todos os setores</option>
            {sectors.map((s) => <option key={s} value={s}>{optionLabel(NOTE_AREAS, s)}</option>)}
          </select>
          {stage !== 'todas' && <button className="btn sm ghost" onClick={() => setStage('todas')}>Ver todas</button>}
        </div>
        <button className="btn sm primary" onClick={() => setEditTask({})}>+ Nova tarefa</button>
      </div>

      <Loading state={tasksState}>
        {() => (
          <div className="stack onb-tasks">
            {!shown.length && <div className="empty">Nenhuma tarefa aqui. Clique em "+ Nova tarefa".</div>}
            {shown.map((t) => <TaskCard key={t.id} task={t} track={track} user={user} defaultOpen={t.id === firstOpen} onEdit={() => setEditTask(t)} reload={reload} />)}
          </div>
        )}
      </Loading>

      {editTask && (
        <EntityForm entity="onboarding_tasks" initial={editTask.id ? editTask : null}
          fixed={editTask.id ? {} : { business: track.business, track_id: track.id }}
          hide={['business', 'track_id', 'done', 'confirmed_by', 'confirmed_at', 'sort']}
          onClose={() => setEditTask(null)} onSaved={() => { setEditTask(null); reload(); }} />
      )}
    </div>
  );
}

function TaskCard({ task: t, track, user, defaultOpen, onEdit, reload }) {
  const toast = useToast();
  const tour = useTour();
  const [open, setOpen] = useState(defaultOpen);
  const [notes, setNotes] = useState({ doubts: t.doubts || '', feedback: t.feedback || '' });
  useEffect(() => setNotes({ doubts: t.doubts || '', feedback: t.feedback || '' }), [t.doubts, t.feedback]);
  const checked = doneSet(t);
  const items = t.checklist || [];
  const allChecked = items.length > 0 && items.every((_, i) => checked.has(String(i)));
  const isAdmin = user?.role === 'admin';

  async function save(patch, msg) {
    try {
      await data.update('onboarding_tasks', t.id, patch);
      if (msg) toast(msg);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const toggle = (i) => {
    const s = doneSet(t);
    if (s.has(String(i))) s.delete(String(i));
    else s.add(String(i));
    const patch = { done: [...s] };
    if (t.status === 'pendente') patch.status = 'andamento';
    save(patch);
  };
  const finish = () => {
    if (items.length && !allChecked && !window.confirm('Ainda há itens do checklist sem marcar. Marcar a tarefa como feita mesmo assim?')) return;
    save({ status: 'aguardando' }, 'Tarefa enviada para confirmação.');
  };
  const confirm = () => save({ status: 'concluida', confirmed_by: user?.name || 'Gestão', confirmed_at: nowLocal() }, 'Conclusão confirmada.');
  const showOnScreen = () => tour.start(taskTourSteps(t, `/onboarding?empresa=${track.business}&trilha=${track.id}`));
  const canShow = t.page || t.how_to?.length;

  return (
    <div className={`card stack onb-task ${t.priority} ${t.status}`} data-task={t.id} style={{ gap: 8 }}>
      <div className="spread" style={{ alignItems: 'flex-start' }}>
        <div style={{ cursor: 'pointer', flex: 1, minWidth: 0 }} onClick={() => setOpen((o) => !o)}>
          <div className="row" style={{ gap: 8 }}>
            <span className="small muted">{open ? '▾' : '▸'}</span>
            <strong style={{ textDecoration: isDone(t) ? 'line-through' : 'none' }}>{t.title}</strong>
          </div>
          <div className="row small" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <Badge tone={STATUS_TONE[t.status]}>{optionLabel(ONBOARDING_STATUS, t.status)}</Badge>
            <Badge tone={t.priority === 'alta' ? 'danger' : t.priority === 'media' ? 'warn' : ''}>Prioridade {optionLabel(PRIORITIES, t.priority).toLowerCase()}</Badge>
            <Badge tone={isLate(t) ? 'danger' : ''}>{isLate(t) ? '⚠ Atrasada · ' : '📅 '}Prazo {br(t.due_date)}</Badge>
            <span className="muted">· {optionLabel(NOTE_AREAS, t.sector)} · Responsável: {t.employee_id_label || t.responsible || '—'}{items.length ? ` · Checklist ${checked.size}/${items.length}` : ''}</span>
          </div>
        </div>
        <div className="row">
          {canShow && <button className="btn sm primary" onClick={showOnScreen} title="A setinha leva até a página e mostra cada passo">👉 Mostrar na tela</button>}
          <button className="btn sm ghost" onClick={onEdit}>Editar</button>
        </div>
      </div>

      {open && (
        <div className="stack" style={{ gap: 12, paddingLeft: 18 }}>
          {t.description && <div className="pre">{t.description}</div>}
          {t.page && <div className="small muted">Página no sistema: <strong>{optionLabel(SYSTEM_PAGES, t.page)}</strong></div>}
          {t.how_to?.length > 0 && (
            <div>
              <h3 style={{ margin: '0 0 6px' }}>Como fazer — passo a passo</h3>
              <ol className="onb-howto">{t.how_to.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </div>
          )}
          {items.length > 0 && (
            <div className="onb-checklist stack" style={{ gap: 6 }}>
              <h3 style={{ margin: 0 }}>Checklist de conclusão</h3>
              <Progress value={(checked.size / items.length) * 100} />
              {items.map((it, i) => (
                <label key={i} className={checked.has(String(i)) ? 'done' : ''}>
                  <input type="checkbox" checked={checked.has(String(i))} onChange={() => toggle(i)} disabled={isDone(t)} />
                  <span>{it}</span>
                </label>
              ))}
            </div>
          )}
          <div className="grid g2">
            <label className="field">
              <span>❓ Dúvidas</span>
              <textarea rows={3} placeholder="Escreva aqui o que não ficou claro…" value={notes.doubts} onChange={(e) => setNotes({ ...notes, doubts: e.target.value })} />
            </label>
            <label className="field">
              <span>💬 Observações e feedback</span>
              <textarea rows={3} placeholder="Sugestões, dificuldades, o que poderia melhorar…" value={notes.feedback} onChange={(e) => setNotes({ ...notes, feedback: e.target.value })} />
            </label>
          </div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {(notes.doubts !== (t.doubts || '') || notes.feedback !== (t.feedback || '')) && <button className="btn sm" onClick={() => save(notes, 'Dúvidas e feedback salvos.')}>Salvar dúvidas e feedback</button>}
            {t.status === 'pendente' && <button className="btn sm" onClick={() => save({ status: 'andamento' })}>Começar</button>}
            {(t.status === 'pendente' || t.status === 'andamento') && <button className="btn sm primary" onClick={finish}>✓ Marcar como feita</button>}
            {t.status === 'aguardando' && (isAdmin ? (
              <>
                <button className="btn sm primary" onClick={confirm}>✓ Confirmar conclusão</button>
                <button className="btn sm" onClick={() => save({ status: 'andamento' }, 'Tarefa devolvida para ajustes.')}>Devolver para ajustes</button>
              </>
            ) : <span className="small muted">Aguardando a confirmação de {track.mentor || 'quem acompanha'}.</span>)}
            {isDone(t) && <span className="small" style={{ color: 'var(--ok)' }}>✓ Concluída{t.confirmed_by ? ` · confirmada por ${t.confirmed_by}` : ''}{t.confirmed_at ? ` em ${br(t.confirmed_at.slice(0, 10))}` : ''}</span>}
            {isDone(t) && isAdmin && <button className="btn sm ghost" onClick={() => save({ status: 'andamento', confirmed_by: null, confirmed_at: null })}>Reabrir</button>}
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { api, data, br, brDateTime, todayStr } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, Modal, PageHead, RefSelect, Tabs, useLoad, useRefOptions, useToast } from '../components/ui.jsx';

const PLAN_STATUS = ENTITIES.training_plans.fields.find((f) => f.name === 'status').options;

function AddItem({ planId, weeks, days, onAdded }) {
  const toast = useToast();
  const exercises = useRefOptions('exercises');
  const [f, setF] = useState({ exercise_id: null, week: weeks[weeks.length - 1] || 1, day_label: days[0] || 'Treino A', sets: '', reps: '', load: '', rest: '', duration: '', notes: '' });
  async function add(e) {
    e.preventDefault();
    try {
      const ex = exercises.find((x) => x[0] === f.exercise_id)?.[2];
      await data.create('plan_items', { ...f, plan_id: planId, sets: f.sets || ex?.default_sets, reps: f.reps || ex?.default_reps, position: Date.now() % 100000 });
      setF({ ...f, exercise_id: null, sets: '', reps: '', load: '', rest: '', duration: '', notes: '' });
      onAdded();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="card stack" onSubmit={add} style={{ gap: 8 }}>
      <h3 style={{ margin: 0 }}>Adicionar exercício</h3>
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}>
        <label className="field" style={{ gridColumn: 'span 2' }}>Exercício *<RefSelect entity="exercises" value={f.exercise_id} onChange={(v) => setF({ ...f, exercise_id: v })} /></label>
        <label className="field">Semana<input type="number" min="1" value={f.week} onChange={set('week')} /></label>
        <label className="field">Dia / sessão<input list="days" value={f.day_label} onChange={set('day_label')} /></label>
        <label className="field">Séries<input value={f.sets} onChange={set('sets')} /></label>
        <label className="field">Repetições<input value={f.reps} onChange={set('reps')} /></label>
        <label className="field">Carga<input value={f.load} onChange={set('load')} /></label>
        <label className="field">Tempo<input value={f.duration} onChange={set('duration')} /></label>
        <label className="field">Intervalo<input value={f.rest} onChange={set('rest')} /></label>
        <label className="field" style={{ gridColumn: 'span 2' }}>Observações<input value={f.notes} onChange={set('notes')} /></label>
      </div>
      <datalist id="days">{['Treino A', 'Treino B', 'Treino C', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', ...days].map((d) => <option key={d} value={d} />)}</datalist>
      <div><button className="btn primary" disabled={!f.exercise_id}>Adicionar</button></div>
    </form>
  );
}

function PlanHistory({ planId, onClose }) {
  const state = useLoad(() => api(`/training_plans/${planId}/history`), [planId]);
  return (
    <Modal title="Histórico de alterações do programa" onClose={onClose} wide>
      <Loading state={state}>
        {(rows) => (
          <ul className="plist">
            {rows.map((h) => (
              <li key={h.id}>
                <span>{h.summary}{h.after_json && h.action === 'update' && <span className="muted small"> — {Object.entries(JSON.parse(h.after_json)).filter(([k]) => k !== 'plan_id').map(([k, v]) => `${k}: ${v ?? '—'}`).join(', ')}</span>}</span>
                <span className="muted small nowrap">{h.user_name} · {brDateTime(h.at.replace(' ', 'T'))}</span>
              </li>
            ))}
            {!rows.length && <li className="muted">Sem alterações registradas.</li>}
          </ul>
        )}
      </Loading>
    </Modal>
  );
}

export function PlanEditor({ planId, onClose }) {
  const toast = useToast();
  const state = useLoad(() => Promise.all([data.get('training_plans', planId), data.list('plan_items', { plan_id: planId })]), [planId]);
  const [editPlan, setEditPlan] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [history, setHistory] = useState(false);
  const [week, setWeek] = useState('all');

  async function setStatus(plan, status) {
    try {
      await data.update('training_plans', plan.id, { status, ...(status === 'entregue' && !plan.delivered_at ? { delivered_at: todayStr() } : {}) });
      toast('Status atualizado.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function duplicate(plan) {
    const phase = window.prompt('Nome da nova fase (o programa será copiado com todos os exercícios):', plan.phase ? `${plan.phase} (próxima)` : 'Fase 2');
    if (phase === null) return;
    try {
      const copy = await api(`/training_plans/${plan.id}/duplicate`, { method: 'POST', body: { phase, name: `${plan.name.replace(/ \(cópia\)$/, '')} — ${phase}` } });
      toast('Nova fase criada.');
      onClose(copy.id);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function copyWeek(items, from) {
    const to = Math.max(...items.map((i) => i.week || 1)) + 1;
    if (!window.confirm(`Copiar a semana ${from} para a semana ${to}? Ajuste depois cargas e repetições para a progressão.`)) return;
    try {
      for (const it of items.filter((i) => i.week === from)) {
        const { id, created_at, updated_at, exercise_id_label, plan_id_label, ...rest } = it;
        await data.create('plan_items', { ...rest, week: to });
      }
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function removeItem(id) {
    if (!window.confirm('Remover este exercício do treino?')) return;
    await data.remove('plan_items', id).catch((e) => toast(e.message, 'error'));
    state.reload();
  }

  return (
    <Loading state={state}>
      {([plan, items]) => {
        const weeks = [...new Set(items.map((i) => i.week || 1))].sort((a, b) => a - b);
        const days = [...new Set(items.map((i) => i.day_label || ''))];
        const shown = week === 'all' ? items : items.filter((i) => i.week === Number(week));
        const groups = new Map();
        for (const it of shown) {
          const k = `Semana ${it.week || 1} · ${it.day_label || 'Sessão'}`;
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push(it);
        }
        return (
          <div className="stack">
            <div className="muted small"><button className="btn sm ghost" onClick={() => onClose()}>← Programas de treino</button></div>
            <div className="card">
              <div className="spread">
                <div>
                  <h2 style={{ margin: 0 }}>{plan.name}</h2>
                  <div className="muted" style={{ marginTop: 4 }}>
                    <Link to={`/alunos/${plan.student_id}?tab=treinos`}>{plan.student_id_label}</Link>
                    {plan.phase && ` · Fase: ${plan.phase}`}{plan.objective && ` · ${plan.objective}`}{plan.cycle_weeks && ` · Ciclo de ${plan.cycle_weeks} semanas`}
                    {` · ${br(plan.start_date)} a ${br(plan.end_date)}`}
                  </div>
                </div>
                <div className="row">
                  <Badge value={plan.status}>{optionLabel(PLAN_STATUS, plan.status)}</Badge>
                  {plan.status === 'rascunho' && <button className="btn" onClick={() => setStatus(plan, 'revisao')}>Enviar para revisão</button>}
                  {['rascunho', 'revisao'].includes(plan.status) && <button className="btn primary" onClick={() => setStatus(plan, 'entregue')}>Marcar como entregue</button>}
                  {plan.status === 'entregue' && <button className="btn" onClick={() => setStatus(plan, 'encerrado')}>Encerrar</button>}
                  <button className="btn" onClick={() => duplicate(plan)}>Nova fase a partir deste</button>
                  <button className="btn" onClick={() => setEditPlan(true)}>Editar dados</button>
                  <button className="btn" onClick={() => setHistory(true)}>Histórico</button>
                </div>
              </div>
              {plan.review_date && <div className="small" style={{ marginTop: 8 }}>Revisar / atualizar em <strong>{br(plan.review_date)}</strong>{plan.delivered_at && ` · Entregue em ${br(plan.delivered_at)}`}</div>}
            </div>

            <div className="row">
              <span className="muted small">Semana:</span>
              <select style={{ width: 'auto' }} value={week} onChange={(e) => setWeek(e.target.value)}>
                <option value="all">Todas</option>
                {weeks.map((w) => <option key={w} value={w}>Semana {w}</option>)}
              </select>
              {weeks.length > 0 && <button className="btn sm" onClick={() => copyWeek(items, week === 'all' ? weeks[weeks.length - 1] : Number(week))}>Copiar semana {week === 'all' ? weeks[weeks.length - 1] : week} para a próxima</button>}
            </div>

            {[...groups.entries()].map(([k, list]) => (
              <div className="card flush" key={k}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>{k}</div>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Exercício</th><th>Séries</th><th>Repetições</th><th>Carga</th><th>Tempo</th><th>Intervalo</th><th>Observações</th><th /></tr></thead>
                    <tbody>
                      {list.map((it) => (
                        <tr key={it.id}>
                          <td><strong>{it.exercise_id_label}</strong></td>
                          <td>{it.sets || '—'}</td><td>{it.reps || '—'}</td><td>{it.load || '—'}</td><td>{it.duration || '—'}</td><td>{it.rest || '—'}</td>
                          <td className="muted">{it.notes}</td>
                          <td className="actions">
                            <button className="btn sm ghost" onClick={() => setEditItem(it)}>Editar</button>
                            <button className="btn sm ghost danger" onClick={() => removeItem(it.id)}>Remover</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            {!items.length && <div className="card empty">Nenhum exercício adicionado. Use o formulário abaixo, buscando na biblioteca de exercícios.</div>}
            <AddItem planId={plan.id} weeks={weeks} days={days} onAdded={state.reload} />

            {editPlan && <EntityForm entity="training_plans" initial={plan} onClose={() => setEditPlan(false)} onSaved={() => { setEditPlan(false); state.reload(); }} />}
            {editItem && <EntityForm entity="plan_items" initial={editItem} fixed={{ plan_id: plan.id }} onClose={() => setEditItem(null)} onSaved={() => { setEditItem(null); state.reload(); }} />}
            {history && <PlanHistory planId={plan.id} onClose={() => setHistory(false)} />}
          </div>
        );
      }}
    </Loading>
  );
}

function ExerciseDetail({ ex, onClose }) {
  const embed = useMemo(() => {
    const m = String(ex.video_url || '').match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
    return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
  }, [ex.video_url]);
  return (
    <Modal title={ex.name} onClose={onClose}>
      <div className="stack" style={{ gap: 8 }}>
        {[['Grupo muscular', ex.muscle_group], ['Categoria', optionLabel(ENTITIES.exercises.fields.find((f) => f.name === 'category').options, ex.category)], ['Objetivo', ex.objective], ['Equipamentos', ex.equipment], ['Séries/repetições padrão', [ex.default_sets, ex.default_reps].filter(Boolean).join(' × ')], ['Progressão', ex.progression], ['Regressão', ex.regression], ['Observações', ex.notes]]
          .filter(([, v]) => v)
          .map(([k, v]) => <div key={k}><div className="muted small">{k}</div><div className="pre">{v}</div></div>)}
        {ex.video_url && !embed && <a href={ex.video_url} target="_blank" rel="noreferrer">Abrir vídeo demonstrativo</a>}
        {embed && <a href={ex.video_url} target="_blank" rel="noreferrer">Abrir vídeo demonstrativo (YouTube)</a>}
      </div>
    </Modal>
  );
}

export default function Trainings() {
  const [params, setParams] = useSearchParams();
  const planId = params.get('plan');
  const [tab, setTab] = useState('planos');
  const [ex, setEx] = useState(null);
  if (planId) return <PlanEditor key={planId} planId={Number(planId)} onClose={(newId) => setParams(newId ? { plan: newId } : {})} />;
  return (
    <div>
      <PageHead title="Treinamentos" sub="Montagem de programas individuais por dia, semana, fase, objetivo e ciclo, a partir da biblioteca de exercícios." />
      <Tabs tabs={[['planos', 'Programas de treino'], ['biblioteca', 'Biblioteca de exercícios']]} value={tab} onChange={setTab} />
      {tab === 'planos' && <EntityTable entity="training_plans" onRowClick={(r) => setParams({ plan: r.id })} createLabel="Novo programa de treino" />}
      {tab === 'biblioteca' && <EntityTable entity="exercises" onRowClick={setEx} createLabel="Novo exercício" />}
      {ex && <ExerciseDetail ex={ex} onClose={() => setEx(null)} />}
    </div>
  );
}

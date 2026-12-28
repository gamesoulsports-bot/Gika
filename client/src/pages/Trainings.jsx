import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { api, data, br, brDateTime, todayStr } from '../api.js';
import { useMsgStatus } from '../components/Messaging.jsx';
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
      await data.create('plan_exercises', { ...f, plan_id: planId, sets: f.sets || ex?.default_sets, reps: f.reps || ex?.default_reps, position: Date.now() % 100000 });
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

function TrainingLog({ planId }) {
  const toast = useToast();
  const state = useLoad(() => data.list('training_logs', { plan_id: planId }), [planId]);
  const [date, setDate] = useState(todayStr());
  const [notes, setNotes] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!notes.trim()) return toast('Escreva o que foi feito no treino.', 'error');
    setBusy(true);
    try {
      await data.create('training_logs', { plan_id: planId, date, notes: notes.trim() });
      setNotes('');
      toast('Observação salva.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  async function remove(r) {
    if (!window.confirm(`Excluir a observação de ${br(r.date)}?`)) return;
    await data.remove('training_logs', r.id).catch((e) => toast(e.message, 'error'));
    state.reload();
  }
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Observações do treino</h3>
      <div className="muted small" style={{ marginBottom: 8 }}>Registre o que foi feito em cada sessão: exercícios, cargas, como o aluno respondeu, dores e ajustes.</div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <input type="date" style={{ width: 'auto' }} value={date} onChange={(e) => setDate(e.target.value)} />
        <textarea style={{ flex: 1, minWidth: 260, minHeight: 80 }} placeholder="Ex.: Fez o treino A completo. Agachamento subiu para 40 kg, sem dor. Reduzir o intervalo na próxima." value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button className="btn primary" disabled={busy} onClick={save}>Salvar observação</button>
      </div>
      <Loading state={state}>
        {(rows) => rows.length ? (
          <ul className="plist" style={{ marginTop: 12 }}>
            {rows.map((r) => (
              <li key={r.id} style={{ alignItems: 'flex-start' }}>
                <span><strong>{br(r.date)}</strong> — <span style={{ whiteSpace: 'pre-wrap' }}>{r.notes}</span></span>
                <span className="nowrap">
                  <button className="btn sm ghost" onClick={() => setEditing(r)}>Editar</button>
                  <button className="btn sm ghost danger" onClick={() => remove(r)}>Excluir</button>
                </span>
              </li>
            ))}
          </ul>
        ) : <div className="muted small" style={{ marginTop: 12 }}>Nenhuma observação registrada ainda.</div>}
      </Loading>
      {editing && <EntityForm entity="training_logs" initial={editing} fixed={{ plan_id: planId }} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </div>
  );
}

export function PlanEditor({ planId, onClose }) {
  const toast = useToast();
  const state = useLoad(() => Promise.all([data.get('training_plans', planId), data.list('plan_exercises', { plan_id: planId })]), [planId]);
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
        await data.create('plan_exercises', { ...rest, week: to });
      }
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function removeItem(id) {
    if (!window.confirm('Remover este exercício do treino?')) return;
    await data.remove('plan_exercises', id).catch((e) => toast(e.message, 'error'));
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
          const k = `Semana ${it.week || 1} · ${it.day_label || 'Treino'}`;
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
                    <Link to={`/alunos/${plan.student_id}`}>{plan.student_id_label}</Link>
                    {plan.phase && ` · Fase: ${plan.phase}`}{plan.objective && ` · ${plan.objective}`}{plan.cycle_weeks && ` · Ciclo de ${plan.cycle_weeks} semanas`}
                    {` · ${br(plan.start_date)} a ${br(plan.end_date)}`}
                  </div>
                </div>
                <div className="row">
                  <Badge value={plan.status}>{optionLabel(PLAN_STATUS, plan.status)}</Badge>
                  <button className="btn" onClick={() => setEditPlan(true)}>Editar dados</button>
                </div>
              </div>
              {plan.review_date && <div className="small" style={{ marginTop: 8 }}>Revisar / atualizar em <strong>{br(plan.review_date)}</strong>{plan.delivered_at && ` · Entregue em ${br(plan.delivered_at)}`}</div>}
            </div>

            <TrainingLog planId={plan.id} />

            {editPlan && <EntityForm entity="training_plans" initial={plan} onClose={() => setEditPlan(false)} onSaved={() => { setEditPlan(false); state.reload(); }} />}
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

const KCOLS = [
  ['vencido', 'Vencido'],
  ['rascunho', 'Em andamento'],
  ['revisao', 'Esperando aprovação'],
  ['entregue', 'Ativo'],
];
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const planDue = (p) => p.review_date || p.end_date || null;
/** Coluna do quadro: treino "ativo" com vencimento passado cai em Vencido automaticamente. */
function planColumn(p, today) {
  if (p.status === 'entregue' && planDue(p) && planDue(p) < today) return 'vencido';
  return p.status;
}

function PlansKanban({ onOpen }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [over, setOver] = useState(null);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const state = useLoad(() => data.list('training_plans', { limit: 5000 }), [rk]);
  const reload = () => setRk((x) => x + 1);
  const today = todayStr();

  async function move(plan, col) {
    if (!plan || planColumn(plan, today) === col) return;
    const patch = { status: col };
    if (col === 'entregue' && !plan.delivered_at) patch.delivered_at = today;
    try {
      await data.update('training_plans', plan.id, patch);
      if (col === 'entregue' && planDue(plan) && planDue(plan) < today) {
        toast('Treino ativado, mas o vencimento já passou — informe a nova data de vencimento.', 'error');
        setEditing({ ...plan, ...patch });
      }
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function remove(plan) {
    if (!window.confirm(`Excluir o treino "${plan.name}" de ${plan.student_id_label}? Os exercícios dele também serão removidos.`)) return;
    try {
      await data.remove('training_plans', plan.id);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  return (
    <Loading state={state}>
      {(rows) => {
        const term = q.trim().toLowerCase();
        const list = rows.filter((p) => !term || `${p.name} ${p.student_id_label}`.toLowerCase().includes(term));
        const active = list.filter((p) => p.status !== 'encerrado');
        const withDue = active.filter((p) => ['entregue', 'vencido'].includes(p.status) && planDue(p));
        const expired = active.filter((p) => planColumn(p, today) === 'vencido');
        const soon = withDue.filter((p) => planDue(p) >= today && daysBetween(today, planDue(p)) <= 7);
        const closed = list.filter((p) => p.status === 'encerrado');
        return (
          <div className="stack">
            <div className="card">
              <div className="spread">
                <div>
                  <h3 style={{ margin: 0 }}>Treinos que vão vencer</h3>
                  <div className="muted small" style={{ marginTop: 4 }}>
                    {withDue.length} com vencimento · <span className={expired.length ? 'money-neg' : ''}>{expired.length} vencidos</span> · {soon.length} vencendo em até 7 dias
                  </div>
                </div>
                <div className="row">
                  <input className="search" type="search" placeholder="Buscar treino ou aluno…" value={q} onChange={(e) => setQ(e.target.value)} />
                  <button className="btn primary" onClick={() => setEditing({})}>+ Adicionar treino</button>
                </div>
              </div>
            </div>
            <div className="muted small">Arraste os cartões entre as colunas para mudar o status. Clique no cartão para montar os exercícios.</div>
            <div className="kanban">
              {KCOLS.map(([col, label]) => {
                const items = active
                  .filter((p) => planColumn(p, today) === col)
                  .sort((a, b) => (planDue(a) || '9999').localeCompare(planDue(b) || '9999'));
                return (
                  <div key={col} className={`kcol ${over === col ? 'over' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setOver(col); }}
                    onDragLeave={() => setOver(null)}
                    onDrop={(e) => { e.preventDefault(); setOver(null); move(rows.find((r) => r.id === Number(e.dataTransfer.getData('text/plain'))), col); }}>
                    <div className="kcol-head"><span>{label}</span><span>{items.length}</span></div>
                    {items.map((p) => {
                      const due = planDue(p);
                      const late = due && due < today;
                      const left = due ? daysBetween(today, due) : null;
                      return (
                        <div key={p.id} className={`kcard ${late || p.status === 'vencido' ? 'alerted' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(p.id))} onClick={() => onOpen(p.id)}>
                          <div className="t">{p.name}</div>
                          <div className="muted">Aluno: {p.student_id_label}{p.phase ? ` · ${p.phase}` : ''}</div>
                          {due && (
                            <div className={late ? 'money-neg' : left <= 7 ? '' : 'muted'} style={{ marginTop: 4, color: !late && left <= 7 ? 'var(--warn)' : undefined }}>
                              {br(due)} · {late ? `vencido há ${-left}d` : left === 0 ? 'vence hoje' : `vence em ${left}d`}
                            </div>
                          )}
                          {p.notes && <div className="muted" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{p.notes.length > 120 ? p.notes.slice(0, 120) + '…' : p.notes}</div>}
                          <div style={{ marginTop: 6, display: 'flex', gap: 4, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                            <select className="small" style={{ padding: '2px 4px', fontSize: 11, flex: 1, minWidth: 0 }} value={planColumn(p, today)} onChange={(e) => move(p, e.target.value)} aria-label="Mover para coluna">
                              {KCOLS.map(([k, lb]) => <option key={k} value={k}>{lb}</option>)}
                            </select>
                            <button className="btn sm ghost" onClick={() => setEditing(p)}>Editar</button>
                            <button className="btn sm ghost danger" onClick={() => remove(p)}>Excluir</button>
                          </div>
                        </div>
                      );
                    })}
                    {!items.length && <div className="muted small" style={{ padding: 6 }}>Nenhum treino.</div>}
                  </div>
                );
              })}
            </div>
            {closed.length > 0 && (
              <div>
                <button className="btn sm ghost" onClick={() => setShowClosed(!showClosed)}>{showClosed ? 'Ocultar' : 'Mostrar'} encerrados ({closed.length})</button>
                {showClosed && (
                  <ul className="plist card" style={{ marginTop: 8 }}>
                    {closed.map((p) => <li key={p.id}><a href="#" onClick={(e) => { e.preventDefault(); onOpen(p.id); }}>{p.name} — {p.student_id_label}</a><span className="muted small">{br(planDue(p))}</span></li>)}
                  </ul>
                )}
              </div>
            )}
            {editing && (
              <EntityForm entity="training_plans" initial={editing.id ? editing : undefined} title={editing.id ? 'Editar treino' : 'Adicionar treino'}
                onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} onDeleted={() => { setEditing(null); reload(); }} />
            )}
          </div>
        );
      }}
    </Loading>
  );
}

const KIND_TXT = { checkin: 'Semanal', checkin_mensal: 'Mensal', checkin_semestral: 'Semestral' };
const SEND_TXT = { enviado: ['Enviado', 'ok'], link_gerado: ['Link gerado (envio à mão)', ''], para_enviar: ['Para enviar', 'warn'], erro: ['Erro no envio', 'danger'] };
const localDT = (v) => new Date(String(v).replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const thisMonth = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 7);
function CheckinHistory() {
  const [month, setMonth] = useState(thisMonth());
  const [kind, setKind] = useState('');
  const state = useLoad(() => api(`/protocol-links/checkin-historico?mes=${month}`), [month]);
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
        <strong>Histórico de envios do mês</strong>
        <div className="row">
          <select style={{ width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Todos os check-ins</option>
            {Object.entries(KIND_TXT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <input type="month" style={{ width: 'auto' }} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>
      </div>
      <Loading state={state}>
        {(d) => {
          const rows = d.rows.filter((r) => !kind || r.kind === kind);
          const answered = rows.filter((r) => r.answered_at).length;
          return rows.length ? (
            <>
              <div className="muted small" style={{ padding: '8px 14px' }}>{rows.length} envio(s) · {answered} respondido(s) · {rows.length - answered} sem resposta</div>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Data</th><th>Aluno</th><th>Check-in</th><th>Situação</th><th>Respondeu</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="nowrap">{localDT(r.sent_at)}</td>
                        <td><Link to={`/alunos/${r.student_id}`}>{r.full_name}</Link>{r.partner ? <span className="badge" style={{ marginLeft: 6 }}>dupla</span> : null}{r.origin === 'automacao' && <div className="muted small">automação</div>}</td>
                        <td>{KIND_TXT[r.kind] || r.kind}</td>
                        <td><span className={`badge ${SEND_TXT[r.status]?.[1] || ''}`} title={r.error || ''}>{SEND_TXT[r.status]?.[0] || r.status}</span>{r.channel && <div className="muted small">{r.channel === 'email' ? 'e-mail' : 'WhatsApp'}</div>}</td>
                        <td className="nowrap">{r.answered_at ? <span className="badge ok">{localDT(r.answered_at)}</span> : <span className="muted">Ainda não</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : <div className="muted small" style={{ padding: 14 }}>Nenhum check-in enviado em {month.split('-').reverse().join('/')}.</div>;
        }}
      </Loading>
    </div>
  );
}

const digitsOf = (v) => String(v || '').replace(/\D/g, '');
export function CheckinSender() {
  const toast = useToast();
  const ms = useMsgStatus();
  const state = useLoad(() => data.list('students', { status: 'ativo', limit: 500 }), []);
  const [freq, setFreq] = useState('semanal');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [histKey, setHistKey] = useState(0);
  const markSent = (l, channel) => { if (l.send_id) api(`/protocol-links/checkin-historico/${l.send_id}/enviado`, { method: 'POST', body: { channel } }).then(() => setHistKey((k) => k + 1)).catch(() => {}); };
  const emailOn = !!ms.data?.email?.connected;
  async function send() {
    if (!sel.size) return toast('Marque pelo menos um aluno.', 'error');
    setBusy(true);
    try {
      const r = await api('/protocol-links/checkin-envio', { method: 'POST', body: { student_ids: [...sel], frequency: freq } });
      setResult(r);
      setHistKey((k) => k + 1);
      toast(r.sent ? `${r.sent} e-mail(s) enviado(s).` : 'Links gerados. Envie pelos botões de cada aluno.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Loading state={state}>
      {(students) => {
        // Casal num cadastro só: a pessoa da dupla vira uma linha própria, com o link dela.
        const people = students.flatMap((x) => [
          { key: String(x.id), name: x.full_name, email: x.email, phone: x.phone },
          ...(x.partner_name ? [{ key: `${x.id}:p`, name: x.partner_name, email: x.partner_email, phone: x.partner_phone, dupla: x.full_name }] : []),
        ]);
        const list = people.filter((x) => !q || `${x.name} ${x.dupla || ''}`.toLowerCase().includes(q.toLowerCase()));
        const toggle = (id) => setSel((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; });
        const allOn = list.length > 0 && list.every((x) => sel.has(x.key));
        return (
          <div className="stack">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Check-in dos alunos</h3>
              <div className="muted small" style={{ marginBottom: 10 }}>Escolha o check-in (semanal, mensal ou semestral), marque os alunos e envie. O mensal é um resumo curto do mês; o semestral traz as perguntas completas e um balanço dos 6 meses. Cada aluno recebe o link dele; as respostas chegam no sino e ficam na ficha do aluno.</div>
              <div className="row">
                <div className="seg">
                  <button className={freq === 'semanal' ? 'on' : ''} onClick={() => setFreq('semanal')}>Semanal</button>
                  <button className={freq === 'mensal' ? 'on' : ''} onClick={() => setFreq('mensal')}>Mensal</button>
                  <button className={freq === 'semestral' ? 'on' : ''} onClick={() => setFreq('semestral')}>Semestral</button>
                </div>
                <input style={{ maxWidth: 280 }} placeholder="Buscar aluno..." value={q} onChange={(e) => setQ(e.target.value)} />
                <span className="muted small">{sel.size} aluno(s) marcado(s)</span>
                <span style={{ flex: 1 }} />
                <button className="btn primary" disabled={busy || !sel.size} onClick={send}>{emailOn ? `Enviar check-in ${freq} por e-mail` : `Gerar links do check-in ${freq}`}</button>
              </div>
              {!emailOn && <div className="muted small" style={{ marginTop: 8 }}>O e-mail ainda não está conectado (CRM e Comercial → Comunicação → Integrações). Por enquanto, o sistema gera o link de cada aluno e você envia pelo botão de e-mail ou WhatsApp.</div>}
            </div>

            {result && (
              <div className="card flush">
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>
                  Check-in {freq}: {result.sent} e-mail(s) enviado(s){result.failed.length ? ` · ${result.failed.length} com erro` : ''}
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Aluno</th><th>Situação</th><th /></tr></thead>
                    <tbody>
                      {result.links.map((l) => (
                        <tr key={`${l.id}${l.partner ? ':p' : ''}`}>
                          <td><strong>{l.name}</strong>{l.partner && <span className="badge" style={{ marginLeft: 6 }}>dupla</span>}<div className="muted small">{l.email || 'sem e-mail'}</div></td>
                          <td>{l.sent ? <span className="badge ok">E-mail enviado</span> : l.error ? <span className="badge danger" title={l.error}>Erro no envio</span> : <span className="badge">Enviar à mão</span>}</td>
                          <td className="actions">
                            {!l.sent && l.email && <a className="btn sm" onClick={() => markSent(l, 'email')} href={`mailto:${l.email}?subject=${encodeURIComponent(l.subject)}&body=${encodeURIComponent(l.text)}`}>E-mail</a>}
                            {!l.sent && l.phone && <a className="btn sm" onClick={() => markSent(l, 'whatsapp')} target="_blank" rel="noreferrer" href={`https://wa.me/${digitsOf(l.phone).length <= 11 ? '55' + digitsOf(l.phone) : digitsOf(l.phone)}?text=${encodeURIComponent(l.text)}`}>WhatsApp</a>}
                            <button className="btn sm ghost" onClick={() => navigator.clipboard.writeText(l.url).then(() => toast('Link copiado.'))}>Copiar link</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <CheckinHistory key={histKey} />

            <div className="card flush">
              <div className="table-wrap">
                <table className="table">
                  <thead><tr>
                    <th style={{ width: 36 }}><input type="checkbox" checked={allOn} onChange={() => setSel((cur) => { const n = new Set(cur); list.forEach((x) => (allOn ? n.delete(x.key) : n.add(x.key))); return n; })} /></th>
                    <th>Aluno</th><th>E-mail</th><th>Telefone</th>
                  </tr></thead>
                  <tbody>
                    {list.map((x) => (
                      <tr key={x.key} onClick={() => toggle(x.key)} style={{ cursor: 'pointer' }}>
                        <td><input type="checkbox" checked={sel.has(x.key)} onChange={() => toggle(x.key)} onClick={(e) => e.stopPropagation()} /></td>
                        <td><strong>{x.name}</strong>{x.dupla && <div className="muted small">dupla de {x.dupla}</div>}</td>
                        <td className={x.email ? '' : 'muted'}>{x.email || 'sem e-mail'}</td>
                        <td className={x.phone ? '' : 'muted'}>{x.phone || '—'}</td>
                      </tr>
                    ))}
                    {!list.length && <tr><td colSpan={4} className="muted">Nenhum aluno ativo encontrado.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

// Pastinhas da lista de programas: separa por situação (em montagem, entregues/ativos, vencidos, encerrados).
const FOLDERS = [ // mesmos nomes e mesma ordem do campo Status
  ['rascunho', '📂 Em andamento', 'rascunho'],
  ['revisao', '⏳ Esperando aprovação', 'revisao'],
  ['entregue', '📁 Ativo', 'entregue'],
  ['vencido', '⏰ Vencido', 'vencido'],
  ['encerrado', '🗄 Encerrado', 'encerrado'],
  ['todos', '🗂 Todos', ''],
];
function PlanFolders({ base = {}, onOpen, createLabel, emptyText }) {
  const [folder, setFolder] = useState(() => localStorage.getItem('plan_folder2') || 'entregue');
  const [rk] = useState(0);
  const all = useLoad(() => data.list('training_plans', base), [rk, folder, JSON.stringify(base)]);
  const rows = all.data || [];
  const count = (st) => (st ? rows.filter((r) => st.split(',').includes(r.status)).length : rows.length);
  const pick = (k) => { setFolder(k); localStorage.setItem('plan_folder2', k); };
  const cur = FOLDERS.find((f) => f[0] === folder) || FOLDERS[0];
  return (
    <div className="stack">
      <div className="pl-folders">
        {FOLDERS.map(([k, label, st]) => (
          <button key={k} className={`pl-folder ${folder === k ? 'on' : ''}`} onClick={() => pick(k)}>
            <span>{label}</span><strong>{all.data ? count(st) : '…'}</strong>
          </button>
        ))}
      </div>
      <EntityTable key={`${folder}-${rk}`} entity="training_plans" params={{ ...base, ...(cur[2] ? { status: cur[2] } : {}) }} reloadKey={rk} onRowClick={onOpen} createLabel={createLabel} emptyText={folder === 'todos' ? emptyText : 'Nenhum treino nesta pasta.'} />
    </div>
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
      <PageHead title="Treinamentos" sub="Montagem de programas individuais por dia, semana, fase, objetivo e ciclo, com a lista de programas e a lista de treinos personal." />
      <Tabs tabs={[['planos', 'Lista de programas'], ['personal', 'Lista de treinos personal'], ['checkin', 'Check-in']]} value={tab} onChange={setTab} />
      {tab === 'planos' && <PlanFolders onOpen={(r) => setParams({ plan: r.id })} createLabel="Novo programa de treino" />}
      {tab === 'checkin' && <CheckinSender />}
      {tab === 'personal' && <PlanFolders base={{ student_category: 'presencial' }} onOpen={(r) => setParams({ plan: r.id })} createLabel="Novo treino personal" emptyText="Nenhum treino de aluno presencial (personal) cadastrado." />}
      {ex && <ExerciseDetail ex={ex} onClose={() => setEx(null)} />}
    </div>
  );
}

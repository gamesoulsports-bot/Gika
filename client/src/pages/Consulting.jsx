import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CONSULTING_STEPS } from '@shared/schema.js';
import { api, data, br } from '../api.js';
import { EntityForm, EntityTable, Kpi, Loading, Modal, PageHead, Tabs, useLoad, useToast, Ic } from '../components/ui.jsx';
import { StudentLinkModal } from './Protocols.jsx';

function ReviewCheckins({ studentId, onClose, onDone }) {
  const toast = useToast();
  const state = useLoad(() => data.list('checkins', { student_id: studentId, status: 'pendente' }), [studentId]);
  const [adj, setAdj] = useState({});
  async function review(c) {
    try {
      await data.update('checkins', c.id, { status: 'analisado', adjustments: adj[c.id] ?? c.adjustments });
      toast('Check-in analisado.');
      state.reload();
      onDone();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <Modal title="Analisar check-ins" onClose={onClose} wide>
      <Loading state={state}>
        {(rows) => rows.length === 0 ? <div className="empty">Nenhum check-in aguardando análise.</div> : (
          <div className="stack">
            {rows.map((c) => (
              <div key={c.id} className="card stack" style={{ gap: 6 }}>
                <strong>{br(c.date)} — {c.sessions_done ?? '—'}{c.sessions_planned ? `/${c.sessions_planned}` : ''} sessões{c.effort != null ? ` · esforço ${c.effort}/10` : ''}</strong>
                {c.feedback && <div className="pre"><span className="muted">Feedback: </span>{c.feedback}</div>}
                {c.difficulties && <div className="pre"><span className="muted">Dificuldades: </span>{c.difficulties}</div>}
                <label className="field">Ajustes necessários<textarea value={adj[c.id] ?? c.adjustments ?? ''} onChange={(e) => setAdj({ ...adj, [c.id]: e.target.value })} /></label>
                <div><button className="btn primary sm" onClick={() => review(c)}>Marcar como analisado</button></div>
              </div>
            ))}
          </div>
        )}
      </Loading>
    </Modal>
  );
}

const PHASES = [
  ['entrada', 'Entrada', 1, 3],
  ['preparacao', 'Preparação do programa', 4, 7],
  ['acompanhamento', 'Acompanhamento', 8, 10],
  ['renovacao', 'Reavaliação e renovação', 11, 12],
];
const phaseOf = (step) => PHASES.find(([, , a, b]) => step >= a && step <= b) || PHASES[0];
// O que fazer para concluir cada etapa (e onde fazer).
const NEXT = {
  1: ['Cadastrar o aluno com todos os dados', 'aluno'],
  2: ['Enviar o onboarding ao aluno', 'whats'],
  3: ['Cobrar o preenchimento da anamnese', 'whats'],
  4: ['Fazer a avaliação inicial', 'aluno'],
  5: ['Planejar o programa (objetivo, fases, frequência)', 'editar'],
  6: ['Montar o treinamento', 'treinos'],
  7: ['Entregar o programa ao aluno', 'whats'],
  8: ['Começar os check-ins semanais', 'checkin'],
  9: ['Analisar os check-ins da semana', 'checkin'],
  10: ['Aplicar os ajustes no treino', 'treinos'],
  11: ['Fazer a reavaliação', 'aluno'],
  12: ['Propor a renovação do contrato', 'whats'],
};
const isLate = (a) => /atrasad|não entregue|não registrada/.test(a);
const waLink = (phone) => {
  const d = String(phone || '').replace(/\D/g, '');
  return d ? `https://wa.me/${d.length <= 11 ? '55' + d : d}` : null;
};

function StepBar({ c, onSet }) {
  return (
    <div className="cs-bar" role="list" aria-label="Etapas da consultoria">
      {CONSULTING_STEPS.map((st, i) => {
        const n = i + 1;
        return <button key={st} role="listitem" className={`cs-seg ${n < c.step ? 'done' : ''} ${n === c.step ? 'cur' : ''}`} title={`${n}. ${st}${n === c.step ? ' (etapa atual)' : ' — clique para definir como etapa atual'}`} onClick={() => onSet(c, n)} />;
      })}
    </div>
  );
}

function StudentCard({ c, compact, onSet, onCheckin, onReview, onEdit, onLink }) {
  const [what, where] = NEXT[c.step] || ['', ''];
  const wa = waLink(c.phone);
  const late = c.alerts.some(isLate);
  const action = where === 'whats' && wa ? <a className="btn sm" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
    : where === 'treinos' ? <Link className="btn sm" to="/treinamentos">Treinamentos</Link>
    : where === 'checkin' ? (c.checkins_pending > 0 ? <button className="btn sm" onClick={() => onReview(c.student_id)}>Analisar ({c.checkins_pending})</button> : <button className="btn sm" onClick={() => onCheckin(c.student_id)}>Registrar check-in</button>)
    : where === 'editar' ? <button className="btn sm" onClick={() => onEdit(c)}>Abrir planejamento</button>
    : <Link className="btn sm" to={`/alunos/${c.student_id}`}>Abrir aluno</Link>;
  return (
    <div className={`card cs-card ${late ? 'late' : c.alerts.length ? 'warn' : ''}`}>
      <div className="spread" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <Link to={`/alunos/${c.student_id}`} className="cs-name">{c.full_name}</Link>
          <div className="small muted">
            {c.program_name || <button className="linkish" onClick={() => onEdit(c)}>definir programa</button>}
            {' · '}desde {br(c.start_date)}{c.end_date ? ` até ${br(c.end_date)}` : ''}
          </div>
        </div>
        <div className="row" style={{ gap: 4 }}>
          {wa && !compact && <a className="btn sm ghost" href={wa} target="_blank" rel="noreferrer" title="Conversar no WhatsApp">WhatsApp</a>}
          <button className="btn sm ghost" title="Link do check-in para enviar ao aluno" onClick={() => onLink(c)}><Ic n="link" /></button>
          <button className="btn sm ghost" onClick={() => onEdit(c)}>Editar</button>
        </div>
      </div>
      <StepBar c={c} onSet={onSet} />
      <div className="cs-now">
        <div style={{ minWidth: 0 }}>
          <div className="small muted">Etapa {c.step} de {CONSULTING_STEPS.length} · {phaseOf(c.step)[1]}</div>
          <strong>{CONSULTING_STEPS[c.step - 1]}</strong>
          {what && <div className="small">Próximo passo: {what}</div>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          {action}
          {c.step < CONSULTING_STEPS.length
            ? <button className="btn sm primary" onClick={() => onSet(c, c.step + 1)} title={`Avançar para: ${CONSULTING_STEPS[c.step]}`}>Concluir etapa</button>
            : <button className="btn sm primary" onClick={() => onSet(c, 9)} title="Volta para os check-ins semanais">↻ Novo ciclo</button>}
        </div>
      </div>
      {!compact && (
        <div className="cs-facts small">
          <span><span className="muted">Treino atual:</span> {c.plan_name || '—'}</span>
          <span><span className="muted">Último check-in:</span> {br(c.last_checkin) || '—'}</span>
          <span><span className="muted">Próx. reavaliação:</span> {br(c.next_reassessment) || '—'}</span>
          {c.checkins_pending > 0 && <button className="linkish" onClick={() => onReview(c.student_id)}>{c.checkins_pending} check-in(s) para analisar</button>}
        </div>
      )}
      {c.alerts.length > 0 && (
        <div className="cs-alerts">{c.alerts.map((a) => <span key={a} className={`badge ${isLate(a) ? 'danger' : 'warn'}`}>{a}</span>)}</div>
      )}
    </div>
  );
}

function NextAction({ c, onCheckin, onReview, onEdit }) {
  const [, where] = NEXT[c.step] || ['', ''];
  const wa = waLink(c.phone);
  if (where === 'whats' && wa) return <a className="btn sm" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>;
  if (where === 'treinos') return <Link className="btn sm" to="/treinamentos">Treinamentos</Link>;
  if (where === 'checkin') return c.checkins_pending > 0
    ? <button className="btn sm" onClick={() => onReview(c.student_id)}>Analisar ({c.checkins_pending})</button>
    : <button className="btn sm" onClick={() => onCheckin(c.student_id)}>Registrar check-in</button>;
  if (where === 'editar') return <button className="btn sm" onClick={() => onEdit(c)}>Planejamento</button>;
  return <Link className="btn sm" to={`/alunos/${c.student_id}`}>Abrir aluno</Link>;
}

const COLS = [
  ['full_name', 'Aluno'],
  ['student_status', 'Situação'],
  ['start_date', 'Início'],
  ['end_date', 'Renovação'],
];
const STATUS_LABEL = { ativo: 'Ativo', pausado: 'Pausado', cancelado: 'Cancelado', inativo: 'Inativo' };
const daysTo = (d) => (d ? Math.round((new Date(d + 'T00:00:00') - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / 864e5) : null);
const FILTERS = [
  ['todos', 'Todos'],
  ['ativos', 'Alunos ativos'],
  ['renova30', 'Renovam em até 30 dias'],
  ['sem_data', 'Sem data de renovação'],
];
const matchFilter = (r, f) => {
  if (f === 'ativos') return r.student_status === 'ativo';
  if (f === 'renova30') { const n = daysTo(r.end_date); return n != null && n <= 30; }
  if (f === 'sem_data') return !r.end_date;
  return true;
};

function Renewal({ d }) {
  const n = daysTo(d);
  if (n == null) return <span className="muted">—</span>;
  const when = n > 1 ? `em ${n} dias` : n === 1 ? 'amanhã' : n === 0 ? 'hoje' : `há ${-n} dias`;
  return <span className="nowrap">{br(d)} <span className="small muted">· {when}</span></span>;
}

function StudentRow({ c, onReview, onEdit, onLink }) {
  const nav = useNavigate();
  const wa = waLink(c.phone);
  const stop = (e) => e.stopPropagation();
  return (
    <tr className="clickable cs-lean" onClick={() => nav(`/alunos/${c.student_id}`)}>
      <td className="cs-who">
        <strong>{c.full_name}</strong>
        <div className="small muted">{c.program_name || <button className="linkish" onClick={(e) => { stop(e); onEdit(c); }}>definir plano</button>}</div>
      </td>
      <td><span className={`badge ${c.student_status === 'ativo' ? 'ok' : ''}`}>{STATUS_LABEL[c.student_status] || c.student_status}</span></td>
      <td className="nowrap">{br(c.start_date) || <span className="muted">—</span>}</td>
      <td><Renewal d={c.end_date} /></td>
      <td className="actions" onClick={stop}>
        <div className="cs-acts">
          {c.checkins_pending > 0 && <button className="btn sm" onClick={() => onReview(c.student_id)}>Analisar</button>}
          {wa && <a className="icon-btn" href={wa} target="_blank" rel="noreferrer" title="WhatsApp"><Ic n="chat" /></a>}
          <button className="icon-btn" title="Link do check-in para enviar ao aluno" onClick={() => onLink(c)}><Ic n="link" /></button>
          <button className="icon-btn" title="Editar (plano, data de renovação…)" onClick={() => onEdit(c)}>Editar</button>
        </div>
      </td>
    </tr>
  );
}

function Board() {
  const toast = useToast();
  const state = useLoad(() => api('/consulting-board'), []);
  const [checkinFor, setCheckinFor] = useState(null);
  const [reviewFor, setReviewFor] = useState(null);
  const [edit, setEdit] = useState(null);
  const [linkFor, setLinkFor] = useState(null);
  const [filter, setFilter] = useState('todos');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(['full_name', 1]);
  async function setStep(c, step) {
    try {
      await api(`/consulting/${c.id}/step`, { method: 'POST', body: { step } });
      toast(`${c.full_name}: ${CONSULTING_STEPS[step - 1]}`);
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const cardProps = { onReview: setReviewFor, onEdit: setEdit, onLink: setLinkFor };
  return (
    <>
    <Loading state={state}>
      {(rows) => {
        let list = rows.filter((r) => matchFilter(r, filter));
        if (q.trim()) {
          const k = q.trim().toLowerCase();
          const digits = k.replace(/\D/g, '');
          list = list.filter((r) => r.full_name.toLowerCase().includes(k) || String(r.program_name || '').toLowerCase().includes(k) || (digits.length >= 3 && String(r.phone || '').replace(/\D/g, '').includes(digits)));
        }
        const [sk, sd] = sort;
        const val = (r) => r[sk] ?? '';
        list = [...list].sort((a, b) => {
          const va = val(a), vb = val(b);
          if (va === vb) return a.full_name.localeCompare(b.full_name);
          if (va === '') return 1;
          if (vb === '') return -1;
          return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))) * sd;
        });
                return (
          <div className="stack">
            <div className="kpi-row">
              <Kpi label="Alunos na consultoria" value={rows.length} onClick={() => setFilter('todos')} />
              <Kpi label="Alunos ativos" value={rows.filter((r) => matchFilter(r, 'ativos')).length} onClick={() => setFilter('ativos')} />
              <Kpi label="Renovam em até 30 dias" value={rows.filter((r) => matchFilter(r, 'renova30')).length} onClick={() => setFilter('renova30')} />
            </div>
            <div className="card flush">
              <div className="st-toolbar">
                <input className="st-search" placeholder="Buscar por nome, telefone ou programa…" value={q} onChange={(e) => setQ(e.target.value)} />
                <select className="st-select" value={filter} onChange={(e) => setFilter(e.target.value)} title="Mostrar">
                  {FILTERS.map(([k, l]) => <option key={k} value={k}>{l} ({rows.filter((r) => matchFilter(r, k)).length})</option>)}
                </select>
              </div>
              {!rows.length ? <div className="empty">Nenhum aluno com consultoria ativa. Todo aluno cadastrado com a classificação "Consultoria online" aparece aqui automaticamente (presenciais ficam de fora).</div> : (
                <div className="table-wrap">
                  <table className="table st-table cs-table">
                    <thead>
                      <tr>
                        {COLS.map(([k, l]) => (
                          <th key={k} className="sortable" onClick={() => setSort(([x, d]) => [k, x === k ? -d : 1])}>
                            {l}{sk === k ? (sd > 0 ? ' ▲' : ' ▼') : ''}
                          </th>
                        ))}
                        <th />
                      </tr>
                    </thead>
                    <tbody>{list.map((c) => <StudentRow key={c.id} c={c} {...cardProps} />)}</tbody>
                  </table>
                  {!list.length && <div className="empty">Nenhum aluno com esses filtros.</div>}
                </div>
              )}
              <div className="st-foot small muted">{list.length} aluno(s) na lista</div>
            </div>
          </div>
        );
      }}
    </Loading>
      {checkinFor && <EntityForm entity="checkins" fixed={{ student_id: checkinFor }} onClose={() => setCheckinFor(null)} onSaved={() => { setCheckinFor(null); state.reload(); }} />}
      {linkFor && <StudentLinkModal s={{ id: linkFor.student_id, full_name: linkFor.full_name, phone: linkFor.phone, email: linkFor.email }} kind="checkin" onClose={() => setLinkFor(null)} />}
      {reviewFor && <ReviewCheckins studentId={reviewFor} onClose={() => setReviewFor(null)} onDone={state.reload} />}
      {edit && <EntityForm entity="consulting" initial={edit} fixed={{ student_id: edit.student_id }} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); state.reload(); }} />}
    </>
  );
}

export default function Consulting() {
  const [tab, setTab] = useState('pendencias');
  return (
    <div>
      <PageHead title="Consultoria online" sub="Seus alunos da consultoria online, se estão ativos e quando renovam." />
      <Tabs tabs={[['pendencias', 'Painel'], ['checkins', 'Check-ins'], ['cadastro', 'Contratos de consultoria']]} value={tab} onChange={setTab} />
      {tab === 'pendencias' && <Board />}
      {tab === 'checkins' && <EntityTable entity="checkins" createLabel="Novo check-in" />}
      {tab === 'cadastro' && <EntityTable entity="consulting" createLabel="Nova consultoria" />}
    </div>
  );
}

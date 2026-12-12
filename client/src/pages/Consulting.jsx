import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CONSULTING_STEPS } from '@shared/schema.js';
import { api, data, br } from '../api.js';
import { EntityForm, EntityTable, Kpi, Loading, Modal, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';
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
          <button className="btn sm ghost" title="Link do check-in para enviar ao aluno" onClick={() => onLink(c)}>🔗</button>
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
            ? <button className="btn sm primary" onClick={() => onSet(c, c.step + 1)} title={`Avançar para: ${CONSULTING_STEPS[c.step]}`}>✓ Concluir etapa</button>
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
  ['flags_n', 'Situação'],
  ['last_checkin', 'Último check-in'],
  ['next_checkin', 'Próximo check-in'],
  ['plan_end', 'Treino'],
  ['end_date', 'Contrato até'],
  ['next_reassessment', 'Reavaliação'],
];
const FILTERS = [
  ['todos', 'Todos'],
  ['atencao', 'Precisam de atenção'],
  ['analisar', 'Check-in para analisar'],
  ['ck_atrasado', 'Check-in atrasado'],
  ['treino', 'Treino vencido ou vencendo'],
  ['contrato', 'Contrato vencido ou vencendo'],
  ['reavaliacao', 'Reavaliação próxima'],
  ['sem_treino', 'Sem treino entregue'],
];
const matchFilter = (r, f) => {
  const ks = r.flags.map((x) => x.k);
  if (f === 'todos') return true;
  if (f === 'atencao') return ks.length > 0;
  if (f === 'treino') return ks.includes('treino_vencido') || ks.includes('treino_vencendo');
  if (f === 'contrato') return ks.includes('contrato_vencido') || ks.includes('contrato_vencendo');
  return ks.includes(f);
};
const brs = (d) => (d ? br(d).slice(0, 5) : '');

function Situation({ c }) {
  if (!c.flags.length) return <span className="badge ok">Em dia</span>;
  const f = c.flags[0];
  return (
    <span title={c.flags.map((x) => x.l).join('\n')} className="nowrap">
      <span className={`badge ${f.tone}`}>{f.l}</span>
      {c.flags.length > 1 && <span className="cs-more">+{c.flags.length - 1}</span>}
    </span>
  );
}

function StudentRow({ c, onReview, onEdit, onLink }) {
  const nav = useNavigate();
  const t = new Date().toISOString().slice(0, 10);
  const wa = waLink(c.phone);
  const stop = (e) => e.stopPropagation();
  const late = (d) => (d && d < t ? 'txt-danger' : '');
  return (
    <tr className="clickable cs-lean" onClick={() => nav(`/alunos/${c.student_id}`)}>
      <td className="cs-who">
        <strong>{c.full_name}</strong>
        <div className="small muted">{c.program_name || <button className="linkish" onClick={(e) => { stop(e); onEdit(c); }}>definir plano</button>}</div>
      </td>
      <td><Situation c={c} /></td>
      <td className="nowrap">{brs(c.last_checkin) || <span className="muted">—</span>}{c.checkins_pending > 0 && <span className="cs-more" title="Check-ins aguardando análise"> · {c.checkins_pending} novo(s)</span>}</td>
      <td className={`nowrap ${late(c.next_checkin)}`}>{brs(c.next_checkin) || <span className="muted">—</span>}</td>
      <td className="cs-plan">
        {c.plan_name
          ? <><div className="cs-ell" title={c.plan_name}>{c.plan_name}</div><div className={`small ${late(c.plan_end) || 'muted'}`}>{c.plan_end ? `vence ${brs(c.plan_end)}` : c.plan_delivered ? `entregue ${brs(c.plan_delivered)}` : ''}</div></>
          : <span className="muted">—</span>}
      </td>
      <td className={`nowrap ${late(c.end_date)}`}>{brs(c.end_date) || <span className="muted">—</span>}</td>
      <td className="nowrap">{brs(c.next_reassessment) || <span className="muted">—</span>}</td>
      <td className="actions" onClick={stop}>
        <div className="cs-acts">
          {c.checkins_pending > 0 && <button className="btn sm primary" onClick={() => onReview(c.student_id)}>Analisar</button>}
          {wa && <a className="icon-btn" href={wa} target="_blank" rel="noreferrer" title="WhatsApp">💬</a>}
          <button className="icon-btn" title="Link do check-in para enviar ao aluno" onClick={() => onLink(c)}>🔗</button>
          <button className="icon-btn" title="Editar consultoria (plano, contrato, frequência do check-in…)" onClick={() => onEdit(c)}>✎</button>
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
  const [sort, setSort] = useState(['flags_n', -1]);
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
        const att = rows.filter((r) => r.flags.length);
        const toReview = rows.reduce((n, r) => n + (r.checkins_pending || 0), 0);
        const lateCk = rows.filter((r) => matchFilter(r, 'ck_atrasado')).length;
        const treino = rows.filter((r) => matchFilter(r, 'treino')).length;
        const contrato = rows.filter((r) => matchFilter(r, 'contrato')).length;
        let list = rows.filter((r) => matchFilter(r, filter));
        if (q.trim()) {
          const k = q.trim().toLowerCase();
          const digits = k.replace(/\D/g, '');
          list = list.filter((r) => r.full_name.toLowerCase().includes(k) || String(r.program_name || '').toLowerCase().includes(k) || (digits.length >= 3 && String(r.phone || '').replace(/\D/g, '').includes(digits)));
        }
        const [sk, sd] = sort;
        const val = (r) => (sk === 'flags_n' ? r.flags.filter((x) => x.tone === 'danger').length * 10 + r.flags.length : r[sk] ?? '');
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
              <Kpi label="Precisam de atenção" value={att.length} tone={att.length ? 'warn' : ''} onClick={() => setFilter('atencao')} />
              <Kpi label="Check-ins para analisar" value={toReview} tone={toReview ? 'warn' : ''} sub={lateCk ? `${lateCk} com check-in atrasado` : null} onClick={() => setFilter(toReview ? 'analisar' : 'ck_atrasado')} />
              <Kpi label="Treino para trocar" value={treino} tone={treino ? 'warn' : ''} onClick={() => setFilter('treino')} />
              <Kpi label="Contratos para renovar" value={contrato} tone={contrato ? 'warn' : ''} onClick={() => setFilter('contrato')} />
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
                  {!list.length && <div className="empty">{filter === 'atencao' ? 'Nenhum aluno precisa de atenção agora. ✓' : 'Nenhum aluno com esses filtros.'}</div>}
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
      <PageHead title="Consultoria online" sub="Seus alunos da consultoria online: situação, check-ins, treino e contrato de cada um." />
      <Tabs tabs={[['pendencias', 'Painel'], ['checkins', 'Check-ins'], ['cadastro', 'Contratos de consultoria']]} value={tab} onChange={setTab} />
      {tab === 'pendencias' && <Board />}
      {tab === 'checkins' && <EntityTable entity="checkins" createLabel="Novo check-in" />}
      {tab === 'cadastro' && <EntityTable entity="consulting" createLabel="Nova consultoria" />}
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CONSULTING_STEPS } from '@shared/schema.js';
import { api, data, br } from '../api.js';
import { EntityForm, EntityTable, Loading, Modal, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';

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

function Board({ onlyAlerts }) {
  const toast = useToast();
  const state = useLoad(() => api('/consulting-board'), []);
  const [checkinFor, setCheckinFor] = useState(null);
  const [reviewFor, setReviewFor] = useState(null);
  const [edit, setEdit] = useState(null);
  async function setStep(c, step) {
    try {
      await api(`/consulting/${c.id}/step`, { method: 'POST', body: { step } });
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <>
    <Loading state={state}>
      {(rows) => {
        const list = onlyAlerts ? rows.filter((r) => r.alerts.length) : rows;
        if (!list.length) return <div className="card empty">{onlyAlerts ? 'Nenhum aluno da consultoria precisa de atenção no momento.' : 'Nenhum aluno com consultoria ativa. Todo aluno cadastrado com a classificação "Consultoria online" aparece aqui automaticamente (presenciais ficam de fora).'}</div>;
        return (
          <div className="stack">
            {list.map((c) => (
              <div key={c.id} className="card stack" style={{ gap: 10 }}>
                <div className="spread">
                  <div>
                    <Link to={`/alunos/${c.student_id}`}><strong style={{ fontSize: 15 }}>{c.full_name}</strong></Link>
                    <div className="muted small">
                      {c.program_name || 'Programa não definido'} · {br(c.start_date)} a {br(c.end_date)} · Treino atual: {c.plan_name || '—'} · Último check-in: {br(c.last_checkin)} · Próx. reavaliação: {br(c.next_reassessment)}
                    </div>
                  </div>
                  <div className="row">
                    <button className="btn sm" onClick={() => setCheckinFor(c.student_id)}>Registrar check-in</button>
                    {c.checkins_pending > 0 && <button className="btn sm primary" onClick={() => setReviewFor(c.student_id)}>Analisar ({c.checkins_pending})</button>}
                    <button className="btn sm ghost" onClick={() => setEdit(c)}>Editar</button>
                  </div>
                </div>
                <div className="steps" role="list" aria-label="Fluxo operacional">
                  {CONSULTING_STEPS.map((s, i) => (
                    <button key={s} className={`s ${i + 1 < c.step ? 'done' : ''} ${i + 1 === c.step ? 'cur' : ''}`} onClick={() => setStep(c, i + 1)} title="Definir etapa atual">
                      {i + 1}. {s}
                    </button>
                  ))}
                </div>
                {c.alerts.length > 0 && <div className="alert warn">{c.alerts.join(' · ')}</div>}
              </div>
            ))}
          </div>
        );
      }}
    </Loading>
      {checkinFor && <EntityForm entity="checkins" fixed={{ student_id: checkinFor }} onClose={() => setCheckinFor(null)} onSaved={() => { setCheckinFor(null); state.reload(); }} />}
      {reviewFor && <ReviewCheckins studentId={reviewFor} onClose={() => setReviewFor(null)} onDone={state.reload} />}
      {edit && <EntityForm entity="consulting" initial={edit} fixed={{ student_id: edit.student_id }} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); state.reload(); }} />}
    </>
  );
}

export default function Consulting() {
  const [tab, setTab] = useState('pendencias');
  return (
    <div>
      <PageHead title="Consultoria online" sub="Integrada ao cadastro de alunos: só entram os alunos da consultoria online. Fluxo: venda → cadastro → onboarding → anamnese → avaliação → planejamento → montagem → entrega → check-ins → ajustes → reavaliação → renovação." />
      <Tabs tabs={[['pendencias', 'Painel de pendências'], ['alunos', 'Todos os alunos'], ['checkins', 'Check-ins'], ['cadastro', 'Contratos de consultoria']]} value={tab} onChange={setTab} />
      {tab === 'pendencias' && <Board onlyAlerts />}
      {tab === 'alunos' && <Board />}
      {tab === 'checkins' && <EntityTable entity="checkins" createLabel="Novo check-in" />}
      {tab === 'cadastro' && <EntityTable entity="consulting" createLabel="Nova consultoria" />}
    </div>
  );
}

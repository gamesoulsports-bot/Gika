import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, br, num } from '../api.js';
import { EntityTable, Loading, PageHead, RefSelect, Tabs, useLoad } from '../components/ui.jsx';
import { LineChart } from '../components/Charts.jsx';

/** Comparação entre avaliação inicial e reavaliações, por teste/medida. */
export function AssessmentCompare({ studentId, person }) {
  const state = useLoad(() => api(`/students/${studentId}/assessments/compare${person === 'dupla' ? '?pessoa=dupla' : ''}`), [studentId, person]);
  const [metric, setMetric] = useState('');
  return (
    <div className="card">
      <h3>Comparação entre avaliações</h3>
      <Loading state={state}>
        {({ assessments, matrix }) =>
          assessments.length < 1 || !matrix.length ? (
            <div className="muted small">Registre medições nas avaliações para visualizar a comparação.</div>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Teste / medida</th>
                      {assessments.map((a) => <th key={a.id} className="right">{br(a.date)}<div className="small" style={{ textTransform: 'none' }}>{a.type === 'inicial' ? 'inicial' : 'reavaliação'}</div></th>)}
                      {assessments.length > 1 && <th className="right">Variação total</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {matrix.map((m) => {
                      const vals = m.values.filter((v) => v !== null);
                      const delta = vals.length > 1 ? vals[vals.length - 1] - vals[0] : null;
                      return (
                        <tr key={m.metric} className="clickable" onClick={() => setMetric(m.metric)}>
                          <td>{m.metric} <span className="muted small">{m.unit}</span></td>
                          {m.values.map((v, i) => <td key={i} className="right">{num(v)}</td>)}
                          {assessments.length > 1 && (
                            <td className="right">
                              {delta === null ? '—' : <span>{delta > 0 ? '+' : ''}{num(Math.round(delta * 100) / 100)}{vals[0] ? <span className="muted small"> ({delta > 0 ? '+' : ''}{Math.round((delta / Math.abs(vals[0])) * 1000) / 10}%)</span> : null}</span>}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {assessments.length > 1 && (
                <div style={{ marginTop: 12 }}>
                  <div className="row" style={{ marginBottom: 6 }}>
                    <span className="muted small">Gráfico:</span>
                    <select style={{ width: 'auto' }} value={metric || matrix[0].metric} onChange={(e) => setMetric(e.target.value)}>
                      {matrix.map((m) => <option key={m.metric}>{m.metric}</option>)}
                    </select>
                  </div>
                  {(() => {
                    const m = matrix.find((x) => x.metric === (metric || matrix[0].metric));
                    return <LineChart labels={assessments.map((a) => br(a.date))} series={[{ label: m.metric, data: m.values }]} />;
                  })()}
                </div>
              )}
              <div className="muted small" style={{ marginTop: 8 }}>
                Os valores indicam variação numérica. A interpretação (melhora ou piora) depende do teste e cabe à avaliação profissional.
              </div>
            </>
          )
        }
      </Loading>
    </div>
  );
}

function Pending() {
  const state = useLoad(() => api('/pendencies'), []);
  return (
    <Loading state={state}>
      {(p) => (
        <div className="grid g2">
          <div className="card">
            <h3>Alunos ativos sem avaliação realizada ({p.pendingAssessments.length})</h3>
            <ul className="plist">
              {p.pendingAssessments.map((s) => <li key={s.id}><Link to={`/alunos/${s.id}?tab=avaliacoes`}>{s.full_name}</Link><span className="muted small">{s.scheduled ? `agendada ${br(s.scheduled)}` : `início ${br(s.start_date)}`}</span></li>)}
              {!p.pendingAssessments.length && <li className="muted small">Nenhuma pendência.</li>}
            </ul>
          </div>
          <div className="card">
            <h3>Reavaliações vencidas ou nos próximos 7 dias ({p.reassessments.length})</h3>
            <ul className="plist">
              {p.reassessments.map((s) => <li key={s.id}><Link to={`/alunos/${s.id}?tab=avaliacoes`}>{s.full_name}</Link><span className="muted small">última {br(s.last_date)} · prevista {br(s.due)}</span></li>)}
              {!p.reassessments.length && <li className="muted small">Nenhuma pendência.</li>}
            </ul>
          </div>
        </div>
      )}
    </Loading>
  );
}

export default function Assessments() {
  const [tab, setTab] = useState('registros');
  const [student, setStudent] = useState(null);
  return (
    <div>
      <PageHead title="Avaliações físicas e funcionais" sub="Registro e acompanhamento profissional. O sistema não emite diagnósticos." />
      <Tabs tabs={[['registros', 'Avaliações'], ['pendencias', 'Pendências'], ['comparar', 'Comparar avaliações'], ['anamneses', 'Anamneses']]} value={tab} onChange={setTab} />
      {tab === 'registros' && (
        <EntityTable entity="assessments" createLabel="Nova avaliação"
          rowActions={(r) => <a className="btn sm ghost" href={`/api/reports/assessment/${r.id}`} target="_blank" rel="noreferrer">PDF</a>} />
      )}
      {tab === 'pendencias' && <Pending />}
      {tab === 'comparar' && (
        <div className="stack">
          <div className="row"><span>Aluno:</span><div style={{ minWidth: 280 }}><RefSelect entity="students" value={student} onChange={setStudent} /></div></div>
          {student && <AssessmentCompare studentId={student} />}
        </div>
      )}
      {tab === 'anamneses' && <EntityTable entity="anamneses" createLabel="Nova anamnese" />}
    </div>
  );
}

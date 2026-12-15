import { useMemo, useState } from 'react';
import { data, br, num, todayStr, addDays } from '../api.js';
import { EntityTable, Loading, PageHead, RefSelect, useLoad } from '../components/ui.jsx';
import { LineChart } from '../components/Charts.jsx';

function summary(rows) {
  if (!rows.length) return null;
  const first = rows[0];
  const last = rows[rows.length - 1];
  return { first, last, delta: first.value != null && last.value != null ? last.value - first.value : null };
}

/** Gráficos de evolução por indicador, com comparação entre dois períodos. */
export function ProgressCharts({ studentId, person }) {
  const state = useLoad(() => data.list('progress', { student_id: studentId, person: person || 'titular', limit: 5000 }), [studentId, person]);
  const [metric, setMetric] = useState('');
  const [pa, setPa] = useState({ from: addDays(todayStr(), -60), to: addDays(todayStr(), -31) });
  const [pb, setPb] = useState({ from: addDays(todayStr(), -30), to: todayStr() });
  const metrics = useMemo(() => [...new Set((state.data || []).filter((r) => r.value != null).map((r) => r.metric))], [state.data]);
  return (
    <Loading state={state}>
      {(rows) => {
        if (!metrics.length) return <div className="card muted small">Registre indicadores numéricos (cargas, testes, medidas, frequência) para gerar os gráficos de evolução.</div>;
        const m = metric || metrics[0];
        const series = rows.filter((r) => r.metric === m && r.value != null).sort((a, b) => a.date.localeCompare(b.date));
        const unit = series[0]?.unit || '';
        const inRange = (p) => series.filter((r) => r.date >= p.from && r.date <= p.to);
        const avg = (arr) => (arr.length ? Math.round((arr.reduce((s, r) => s + r.value, 0) / arr.length) * 100) / 100 : null);
        const A = inRange(pa);
        const B = inRange(pb);
        const s = summary(series);
        return (
          <div className="grid g2">
            <div className="card">
              <div className="card-head">
                <h3 style={{ margin: 0 }}>Evolução</h3>
                <select style={{ width: 'auto' }} value={m} onChange={(e) => setMetric(e.target.value)}>
                  {metrics.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
              <LineChart labels={series.map((r) => br(r.date))} series={[{ label: `${m} (${unit})`, data: series.map((r) => r.value) }]} />
              {s && <div className="small muted" style={{ marginTop: 6 }}>Primeiro: {num(s.first.value)} {unit} ({br(s.first.date)}) · Último: {num(s.last.value)} {unit} ({br(s.last.date)}) · Variação: {s.delta == null ? '—' : `${s.delta > 0 ? '+' : ''}${num(Math.round(s.delta * 100) / 100)} ${unit}`}</div>}
            </div>
            <div className="card stack">
              <h3>Comparar períodos — {m}</h3>
              {[['Período A', pa, setPa, A], ['Período B', pb, setPb, B]].map(([label, p, setP, arr]) => (
                <div key={label} className="row">
                  <strong style={{ width: 70 }}>{label}</strong>
                  <input type="date" style={{ width: 'auto' }} value={p.from} onChange={(e) => setP({ ...p, from: e.target.value })} />
                  <input type="date" style={{ width: 'auto' }} value={p.to} onChange={(e) => setP({ ...p, to: e.target.value })} />
                  <span className="small">{arr.length} registro(s) · média {num(avg(arr))} {unit} · melhor {num(arr.length ? Math.max(...arr.map((r) => r.value)) : null)}</span>
                </div>
              ))}
              {avg(A) != null && avg(B) != null && (
                <div className="alert">Diferença entre médias (B − A): <strong>{avg(B) - avg(A) > 0 ? '+' : ''}{num(Math.round((avg(B) - avg(A)) * 100) / 100)} {unit}</strong></div>
              )}
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

export default function Evolution() {
  const [student, setStudent] = useState(null);
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  return (
    <div className="stack">
      <PageHead title="Acompanhamento e evolução" sub="Frequência, cargas, desempenho, evolução funcional, testes, medidas, feedbacks e observações técnicas." />
      <div className="card row">
        <span>Aluno:</span>
        <div style={{ minWidth: 280 }}><RefSelect entity="students" value={student} onChange={setStudent} placeholder="Todos os alunos" /></div>
        {student && (
          <>
            <span className="muted small" style={{ marginLeft: 12 }}>Relatório mensal:</span>
            <input type="month" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
            <a className="btn" href={`/api/reports/monthly/${student}?month=${month}`} target="_blank" rel="noreferrer">Gerar PDF</a>
          </>
        )}
      </div>
      {student && <ProgressCharts studentId={student} />}
      <EntityTable key={student || 'all'} entity="progress" params={student ? { student_id: student } : {}} createLabel="Novo registro" />
    </div>
  );
}

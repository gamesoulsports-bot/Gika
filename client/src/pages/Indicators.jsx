import { useState } from 'react';
import { api, todayStr } from '../api.js';
import { Loading, PageHead, useLoad } from '../components/ui.jsx';
import { BarChart, DoughnutChart, LineChart } from '../components/Charts.jsx';

const monthBounds = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
};
const prevMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

const GROUPS = [
  ['Comerciais', [['leads_received', 'Leads recebidos'], ['leads_qualified', 'Leads qualificados'], ['proposals_sent', 'Propostas enviadas'], ['conversions', 'Vendas fechadas'], ['conversion_rate', 'Taxa de conversão', '%']]],
  ['Operacionais', [['active_end', 'Alunos ativos (fim do período)'], ['new_students', 'Novos alunos'], ['accompanied', 'Alunos acompanhados'], ['checkins_done', 'Check-ins realizados'], ['assessments_done', 'Avaliações realizadas'], ['plans_delivered', 'Treinos entregues']]],
  ['Relacionamento', [['renewals', 'Renovações'], ['inactivated', 'Alunos que ficaram inativos'], ['feedbacks', 'Feedbacks recebidos'], ['retention_rate', 'Retenção de alunos', '%']]],
];

function Delta({ a, b, suffix }) {
  if (a == null || b == null) return <span className="muted">—</span>;
  const d = Math.round((a - b) * 10) / 10;
  if (d === 0) return <span className="muted">=</span>;
  return <span className={d > 0 ? 'delta-up' : 'delta-down'}>{d > 0 ? '+' : ''}{d.toLocaleString('pt-BR')}{suffix || ''}</span>;
}

export default function Indicators() {
  const [mode, setMode] = useState('mes');
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [custom, setCustom] = useState({ from: monthBounds(todayStr().slice(0, 7)).from, to: todayStr(), compareFrom: monthBounds(prevMonth(todayStr().slice(0, 7))).from, compareTo: monthBounds(prevMonth(todayStr().slice(0, 7))).to });
  const q = mode === 'mes'
    ? { ...monthBounds(month), compareFrom: monthBounds(prevMonth(month)).from, compareTo: monthBounds(prevMonth(month)).to }
    : custom;
  const state = useLoad(() => api(`/indicators?from=${q.from}&to=${q.to}&compareFrom=${q.compareFrom}&compareTo=${q.compareTo}`), [JSON.stringify(q)]);
  const fmt = (v, suffix) => (v == null ? '—' : `${Number(v).toLocaleString('pt-BR')}${suffix || ''}`);

  function exportCsv(d) {
    const rows = [['Indicador', 'Período atual', 'Período de comparação']];
    for (const [, items] of GROUPS) for (const [k, label] of items) rows.push([label, d.current[k] ?? '', d.previous?.[k] ?? '']);
    rows.push([], ['Mês', ...GROUPS.flatMap(([, items]) => items.map(([, l]) => l))]);
    for (const m of d.monthly) rows.push([m.label, ...GROUPS.flatMap(([, items]) => items.map(([k]) => m[k] ?? ''))]);
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `indicadores-${q.from}-a-${q.to}.csv`;
    a.click();
  }

  return (
    <div className="stack">
      <PageHead title="Indicadores e relatórios" sub="Indicadores comerciais, operacionais e de relacionamento calculados a partir dos registros." />
      <div className="card row">
        <select style={{ width: 'auto' }} value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="mes">Mensal (compara com o mês anterior)</option>
          <option value="custom">Períodos personalizados</option>
        </select>
        {mode === 'mes' ? (
          <input type="month" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
        ) : (
          <>
            <span className="small">Atual:</span>
            <input type="date" style={{ width: 'auto' }} value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <input type="date" style={{ width: 'auto' }} value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            <span className="small">Comparar com:</span>
            <input type="date" style={{ width: 'auto' }} value={custom.compareFrom} onChange={(e) => setCustom({ ...custom, compareFrom: e.target.value })} />
            <input type="date" style={{ width: 'auto' }} value={custom.compareTo} onChange={(e) => setCustom({ ...custom, compareTo: e.target.value })} />
          </>
        )}
        {state.data && <button className="btn" onClick={() => exportCsv(state.data)}>Exportar CSV</button>}
      </div>
      <Loading state={state}>
        {(d) => (
          <>
            <div className="grid g3">
              {GROUPS.map(([title, items]) => (
                <div key={title} className="card flush">
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}><h3 style={{ margin: 0 }}>{title}</h3></div>
                  <table className="table">
                    <thead><tr><th>Indicador</th><th className="right">Atual</th><th className="right">Anterior</th><th className="right">Δ</th></tr></thead>
                    <tbody>
                      {items.map(([k, label, suffix]) => (
                        <tr key={k}>
                          <td>{label}</td>
                          <td className="right"><strong>{fmt(d.current[k], suffix)}</strong></td>
                          <td className="right muted">{fmt(d.previous?.[k], suffix)}</td>
                          <td className="right"><Delta a={d.current[k]} b={d.previous?.[k]} suffix={suffix === '%' ? ' p.p.' : ''} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <div className="kpis">
              {[['Alunos ativos hoje', d.snapshot.active_students], ['Alunos inativos/pausados', d.snapshot.inactive_students], ['Reavaliações pendentes', d.snapshot.pending_reassessments], ['Tarefas e compromissos atrasados', d.snapshot.overdue_tasks]].map(([l, v]) => (
                <div key={l} className="kpi"><div className="label">{l}</div><div className="value">{v}</div></div>
              ))}
            </div>
            <div className="grid g2">
              <div className="card"><h3>Leads e vendas — últimos 12 meses</h3><BarChart labels={d.monthly.map((m) => m.label)} series={[{ label: 'Leads', data: d.monthly.map((m) => m.leads_received) }, { label: 'Vendas', data: d.monthly.map((m) => m.conversions) }]} /></div>
              <div className="card"><h3>Taxa de conversão (%)</h3><LineChart yPercent labels={d.monthly.map((m) => m.label)} series={[{ label: 'Conversão', data: d.monthly.map((m) => m.conversion_rate) }]} /></div>
              <div className="card"><h3>Alunos ativos e retenção</h3><LineChart labels={d.monthly.map((m) => m.label)} series={[{ label: 'Alunos ativos', data: d.monthly.map((m) => m.active_end) }, { label: 'Retenção (%)', data: d.monthly.map((m) => m.retention_rate) }]} /></div>
              <div className="card"><h3>Entregas operacionais</h3><BarChart labels={d.monthly.map((m) => m.label)} series={[{ label: 'Check-ins', data: d.monthly.map((m) => m.checkins_done) }, { label: 'Avaliações', data: d.monthly.map((m) => m.assessments_done) }, { label: 'Treinos entregues', data: d.monthly.map((m) => m.plans_delivered) }]} /></div>
              <div className="card"><h3>Origem das vendas no período</h3><DoughnutChart items={d.salesBySource} /></div>
              <div className="card"><h3>Origem dos leads no período</h3><DoughnutChart items={d.leadsBySource} /></div>
            </div>
          </>
        )}
      </Loading>
    </div>
  );
}

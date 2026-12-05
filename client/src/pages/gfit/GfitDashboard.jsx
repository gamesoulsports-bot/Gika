import { useNavigate } from 'react-router-dom';
import { GFIT_STAGES, ROADMAP_STATUS, optionLabel } from '@shared/schema.js';
import { api, br } from '../../api.js';
import { Kpi, Loading, PageHead, useLoad } from '../../components/ui.jsx';
import { BarChart, DoughnutChart } from '../../components/Charts.jsx';
import { money } from '../../components/office.jsx';

const PLAN = { mensal: 'Mensal', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual' };

export default function GfitDashboard() {
  const nav = useNavigate();
  const state = useLoad(() => api('/office/gfit'), []);
  return (
    <div>
      <PageHead title="Painel GFIT Trainer" sub="Assinantes, receita recorrente, funil comercial e evolução do produto." />
      <Loading state={state}>
        {(d) => (
          <div className="stack" style={{ gap: 18 }}>
            <div className="kpi-row">
              <Kpi label="Assinantes ativos" value={d.kpis.active} sub={`${d.kpis.trial} em teste · ${d.kpis.overdue} inadimplente(s)`} onClick={() => nav('/gfit-assinantes')} />
              <Kpi label="Receita recorrente (MRR)" value={money(d.kpis.mrr)} sub={`por ano: ${money(d.kpis.arr)}`} />
              <Kpi label="Ticket médio" value={money(d.kpis.ticket)} sub="por assinante/mês" />
              <Kpi label="Novos no mês" value={d.kpis.new_month} sub={`${d.kpis.canceled_month} cancelamento(s)`} />
              <Kpi label="Churn do mês" value={`${d.kpis.churn}%`} tone={d.kpis.churn > 5 ? 'danger' : ''} />
              <Kpi label="Leads em aberto" value={d.kpis.open_leads} onClick={() => nav('/gfit-comercial')} />
              <Kpi label="Bugs em aberto" value={d.kpis.open_bugs} tone={d.kpis.open_bugs ? 'warn' : ''} onClick={() => nav('/gfit-produto')} />
              {d.finance && <Kpi label="Resultado financeiro do mês" value={money(d.finance.resultado)} sub={`receitas ${money(d.finance.receitas)}`} tone={d.finance.resultado < 0 ? 'danger' : ''} onClick={() => nav('/financeiro?empresa=gfit')} />}
            </div>
            <div className="grid g2">
              <div className="card">
                <h2>Novos x cancelados — 6 meses</h2>
                <BarChart labels={d.series.map((s) => s.month.slice(5) + '/' + s.month.slice(2, 4))} series={[{ label: 'Novos', data: d.series.map((s) => s.novos) }, { label: 'Cancelados', data: d.series.map((s) => s.cancelados) }]} />
              </div>
              <div className="card">
                <h2>Assinantes ativos por plano</h2>
                <DoughnutChart items={d.plans.map((p) => ({ label: PLAN[p.plan], value: p.c }))} />
              </div>
            </div>
            <div className="grid g3">
              <div className="card">
                <h2>Renovações (próximos 15 dias)</h2>
                {d.renewals.length ? d.renewals.map((c) => <div key={c.id} className="spread small" style={{ padding: '4px 0' }}><span>{c.name} · {PLAN[c.plan]}</span><span className={c.renewal_date < new Date().toISOString().slice(0, 10) ? 'money-neg' : 'muted'}>{br(c.renewal_date)}</span></div>) : <div className="muted">Nenhuma renovação próxima.</div>}
              </div>
              <div className="card">
                <h2>Funil comercial</h2>
                {GFIT_STAGES.map(([k, l]) => <div key={k} className="spread small" style={{ padding: '3px 0' }}><span>{l}</span><strong>{d.leads.find((x) => x.stage === k)?.c || 0}</strong></div>)}
                {d.followups.length > 0 && <><h3 style={{ marginTop: 12 }}>Retornos para fazer</h3>{d.followups.map((l) => <div key={l.id} className="small">{br(l.next_contact)} — {l.name} ({optionLabel(GFIT_STAGES, l.stage)})</div>)}</>}
              </div>
              <div className="card">
                <h2>Produto (roadmap)</h2>
                {ROADMAP_STATUS.map(([k, l]) => <div key={k} className="spread small" style={{ padding: '3px 0' }}><span>{l}</span><strong>{d.roadmap.find((x) => x.status === k)?.c || 0}</strong></div>)}
              </div>
            </div>
          </div>
        )}
      </Loading>
    </div>
  );
}

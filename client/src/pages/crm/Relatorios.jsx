import { useState } from 'react';
import { api, qs, todayStr } from '../../api.js';
import { useLoad } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, NEUTRAL, CoTag, money, pct, dt } from './common.jsx';

const SUMMARY = [
  ['leads', 'Leads no período'],
  ['deals_created', 'Oportunidades criadas'],
  ['sales', 'Vendas (conversões)'],
  ['conversion', 'Taxa de conversão', pct],
  ['revenue', 'Receita comercial registrada', money],
  ['avg_ticket', 'Ticket médio', (v) => (v == null ? '—' : money(v))],
  ['avg_cycle_days', 'Ciclo médio de venda (dias)', (v) => (v == null ? '—' : String(v).replace('.', ','))],
  ['avg_response_min', 'Tempo médio de 1ª resposta no WhatsApp', (v) => (v == null ? '—' : v < 60 ? `${v} min` : `${Math.floor(v / 60)} h ${v % 60} min`)],
  ['lost', 'Oportunidades perdidas'],
  ['reactivated', 'Clientes reativados'],
  ['clients_active', 'Clientes ativos'],
  ['retention', 'Retenção (clientes ativos ÷ clientes que já compraram)', pct],
  ['repeat_buyers', 'Clientes com 2+ compras (recompra)'],
];

function Relatorios() {
  const meta = useMeta();
  const { user } = useAuth();
  const [co, setCo] = useCompany();
  const t = todayStr();
  const start = new Date(`${t}T12:00:00`);
  start.setDate(1);
  start.setMonth(start.getMonth() - 11);
  const [p, setP] = useState({ from: start.toISOString().slice(0, 10), to: t, group: 'month' });
  const st = useLoad(() => api(`/crm/reports${qs({ business: co, ...p })}`), [co, p.from, p.to, p.group]);
  const r = st.data;
  const colors = co !== 'todas' ? coOf(meta, co).colors : NEUTRAL;
  const exportUrl = (format, section) => `/api/crm/reports/export${qs({ business: co, ...p, format, section })}`;
  const name = (b) => coOf(meta, b).short;
  return (
    <div className="crm" style={themeStyle(colors)}>
      <CrmHead title="Relatórios" co={co} setCo={setCo} counts={meta.unread}>
        {can(user, 'crm_relatorios', 'administrar') && <a className="btn" href={exportUrl('xlsx')}>Exportar Excel</a>}
      </CrmHead>
      <div className="g3-filters">
        <label>De<input type="date" value={p.from} onChange={(e) => setP({ ...p, from: e.target.value })} /></label>
        <label>Até<input type="date" value={p.to} onChange={(e) => setP({ ...p, to: e.target.value })} /></label>
        <label>Agrupar por<select value={p.group} onChange={(e) => setP({ ...p, group: e.target.value })}><option value="month">Mês</option><option value="day">Dia</option></select></label>
      </div>
      {st.error && <div className="alert danger">{st.error.message}</div>}
      {!r ? <div className="empty">Carregando…</div> : (
        <div className="stack" style={{ gap: 18 }}>
          <Section title="Resumo por empresa" csv={can(user, 'crm_relatorios', 'administrar') && exportUrl('csv', 'Resumo por empresa')}>
            <table className="table compare">
              <thead><tr><th>Indicador</th>{r.summary.map((s) => <th key={s.business} className="co" style={themeStyle(coOf(meta, s.business).colors)}>{name(s.business)}</th>)}</tr></thead>
              <tbody>{SUMMARY.map(([k, l, fmt]) => <tr key={k}><td>{l}</td>{r.summary.map((s) => <td key={s.business} className="n">{(fmt || ((x) => x ?? '—'))(s[k])}</td>)}</tr>)}</tbody>
            </table>
          </Section>
          <Section title={`Leads, conversões e vendas por ${p.group === 'day' ? 'dia' : 'mês'}`} csv={can(user, 'crm_relatorios', 'administrar') && exportUrl('csv', 'Por período')}>
            <table className="table">
              <thead><tr><th>Período</th><th>Empresa</th><th className="n">Leads</th><th className="n">Oportunidades</th><th className="n">Vendas</th><th className="n">Receita</th><th className="n">Conversão</th></tr></thead>
              <tbody>
                {!r.timeline.length && <tr><td colSpan={7} className="muted">Sem movimento no período.</td></tr>}
                {r.timeline.map((x) => <tr key={x.period + x.business}><td>{x.period.split('-').reverse().join('/')}</td><td><CoTag co={x.business} /></td><td className="n">{x.leads}</td><td className="n">{x.deals_created}</td><td className="n">{x.sales}</td><td className="n">{money(x.revenue)}</td><td className="n">{pct(x.conversion)}</td></tr>)}
              </tbody>
            </table>
          </Section>
          <div className="grid g2">
            <Section title="Origem dos leads" csv={can(user, 'crm_relatorios', 'administrar') && exportUrl('csv', 'Origem dos leads')}>
              <table className="table"><tbody>
                {!r.sources.length && <tr><td className="muted">Sem leads no período.</td></tr>}
                {r.sources.map((x) => <tr key={x.business + x.source}><td><CoTag co={x.business} /></td><td>{x.source_label}</td><td className="n">{x.n}</td></tr>)}
              </tbody></table>
            </Section>
            <Section title="Motivos de perda" csv={can(user, 'crm_relatorios', 'administrar') && exportUrl('csv', 'Oportunidades perdidas')}>
              <table className="table"><tbody>
                {!r.lostReasons.length && <tr><td className="muted">Nenhuma oportunidade perdida no período.</td></tr>}
                {r.lostReasons.map((x) => <tr key={x.business + x.reason}><td><CoTag co={x.business} /></td><td>{x.reason}</td><td className="n">{x.n}</td><td className="n">{money(x.value)}</td></tr>)}
              </tbody></table>
            </Section>
          </div>
          <Section title="Desempenho dos responsáveis" csv={can(user, 'crm_relatorios', 'administrar') && exportUrl('csv', 'Responsáveis')}>
            <table className="table">
              <thead><tr><th>Empresa</th><th>Responsável</th><th className="n">Leads</th><th className="n">Vendas</th><th className="n">Receita</th><th className="n">Perdidas</th><th className="n">Tarefas concluídas</th><th className="n">Conversão (vendas ÷ leads)</th></tr></thead>
              <tbody>
                {!r.owners.length && <tr><td colSpan={8} className="muted">Sem movimento no período.</td></tr>}
                {r.owners.map((x) => <tr key={`${x.business}-${x.owner_id}`}><td><CoTag co={x.business} /></td><td>{x.owner_name}</td><td className="n">{x.leads}</td><td className="n">{x.won}</td><td className="n">{money(x.revenue)}</td><td className="n">{x.lost}</td><td className="n">{x.tasks_done}</td><td className="n">{pct(x.conversion)}</td></tr>)}
              </tbody>
            </table>
          </Section>
          <Section title="Clientes reativados" csv={can(user, 'crm_relatorios', 'administrar') && exportUrl('csv', 'Clientes reativados')}>
            <table className="table"><tbody>
              {!r.reactivatedList.length && <tr><td className="muted">Nenhum cliente reativado no período.</td></tr>}
              {r.reactivatedList.map((x, i) => <tr key={i}><td><CoTag co={x.business} /></td><td>{x.full_name}</td><td>{dt(x.reactivated_at)}</td></tr>)}
            </tbody></table>
          </Section>
          <p className="small muted">Receita = valores das oportunidades marcadas como ganhas no CRM (registro comercial; não substitui o Financeiro). Conversão = vendas ÷ oportunidades criadas no período. Cada empresa é calculada separadamente.</p>
        </div>
      )}
    </div>
  );
}

function Section({ title, csv, children }) {
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '12px 16px 0' }}><h2 style={{ margin: 0 }}>{title}</h2>{csv && <a className="btn sm" href={csv}>CSV</a>}</div>
      <div className="table-wrap" style={{ padding: '8px 0' }}>{children}</div>
    </div>
  );
}

export default function RelatoriosPage() {
  return <CrmProvider><Relatorios /></CrmProvider>;
}

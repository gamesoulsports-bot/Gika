import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, br } from '../api.js';
import { Badge, EditButton, Kpi, Loading, PageHead, useLoad, useToast } from '../components/ui.jsx';
import { money } from '../components/office.jsx';
import { STUDENT_STATUS, optionLabel } from '@shared/schema.js';
import { BarChart, DoughnutChart, LineChart } from '../components/Charts.jsx';

const PERIODS = [['semanal', 'Semanal'], ['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['anual', 'Anual']];
const PERIOD_WORD = { semanal: 'na semana', mensal: 'no mês', trimestral: 'no trimestre', anual: 'no ano' };

const addDaysStr = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

function PendingList({ title, items, render, empty = 'Nada pendente.', link }) {
  return (
    <div className="card">
      <div className="card-head">
        <h3 style={{ margin: 0 }}>{title} <span className="badge">{items.length}</span></h3>
        {link && <Link className="small" to={link}>Abrir</Link>}
      </div>
      {items.length === 0 ? (
        <div className="muted small">{empty}</div>
      ) : (
        <ul className="plist">
          {items.slice(0, 6).map(render)}
          {items.length > 6 && <li className="muted small">+ {items.length - 6} item(ns)</li>}
        </ul>
      )}
    </div>
  );
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const PERIOD_LABEL = { mensal: 'Mensal', bimestral: 'Bimestral', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual', avulso: 'Avulso' };

/** Planos/mensalidades do mês, integrados ao Financeiro da Gika: dar baixa aqui marca como recebido lá. */
function BillingCard({ items, onChange }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [all, setAll] = useState(false);
  const now = new Date();
  const title = `Planos que vencem em ${MONTHS[now.getMonth()]}/${now.getFullYear()}`;
  const list = all ? items : items.filter((b) => !b.paid);
  async function pay(b) {
    if (!window.confirm(`Dar baixa no pagamento de ${b.full_name}?\n\n${money(b.amount)} · vencimento ${br(b.due_date)}\n\nFica como recebido no Financeiro da Gika e a próxima cobrança é criada pelo plano (${PERIOD_LABEL[b.billing_period] || 'Mensal'}).`)) return;
    setBusy(b.entry_id);
    try {
      await api(`/students/${b.student_id}/payment`, { method: 'POST', body: {} });
      toast(`Pagamento de ${b.full_name} registrado.`);
      onChange();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  }
  const tag = (b) => {
    if (b.paid) return <Badge tone="ok">Pago{b.paid_date ? ` em ${br(b.paid_date)}` : ''}</Badge>;
    if (b.situation === 'vencido') return <Badge tone="danger">Vencido há {-b.days}d</Badge>;
    if (b.situation === 'vencendo') return <Badge tone="warn">{b.days === 0 ? 'Vence hoje' : `Vence em ${b.days}d`}</Badge>;
    return <Badge tone="">Em aberto</Badge>;
  };
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <div className="row small">
          <label className="row small" style={{ gap: 4 }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> mostrar os já pagos</label>
          <span className="muted">{list.length} plano(s)</span>
          <Link to="/financeiro?empresa=gika">Financeiro Gika</Link>
        </div>
      </div>
      {list.length === 0 ? (
        <div className="empty">Nenhum plano vencido ou em aberto neste mês.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Aluno</th><th>Plano</th><th>Vencimento</th><th className="right">Mensalidade</th><th>Pagamento</th><th>Situação</th><th /></tr></thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.entry_id}>
                  <td><Link to={`/alunos/${b.student_id}`}><strong>{b.full_name}</strong></Link></td>
                  <td>{PERIOD_LABEL[b.billing_period] || '—'}{b.recurring_billing ? <span className="muted small"> · recorrente</span> : null}{b.category === 'online' ? <span className="muted small"> · consultoria</span> : null}</td>
                  <td>{br(b.due_date)}{!b.paid && b.days >= 0 && b.days <= 7 && <span className="small" style={{ color: 'var(--warn)' }}> ({b.days}d)</span>}</td>
                  <td className="right">{money(b.amount)}</td>
                  <td>{tag(b)}</td>
                  <td><Badge value={b.status}>{optionLabel(STUDENT_STATUS, b.status)}</Badge></td>
                  <td className="actions">{!b.paid && <button className="btn sm primary" disabled={busy === b.entry_id} onClick={() => pay(b)}>Dar baixa</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState('mensal');
  const nav = useNavigate();
  const state = useLoad(() => api(`/dashboard?period=${period}`), [period]);
  return (
    <div className="stack" style={{ gap: 18 }}>
      <PageHead title="Visão geral da operação">
        <div className="tabs" style={{ margin: 0, border: 0 }}>
          {PERIODS.map(([k, l]) => (
            <button key={k} className={period === k ? 'active' : ''} onClick={() => setPeriod(k)}>{l}</button>
          ))}
        </div>
      </PageHead>
      <Loading state={state}>
        {(d) => {
          const k = d.kpis;
          const p = d.pendencies;
          const w = PERIOD_WORD[d.period];
          return (
            <>
              <div className="muted small">Período atual: {br(d.range.start)} a {br(d.range.end)}. Indicadores calculados a partir dos registros do sistema.</div>
              <div className="kpis">
                <Kpi label="Mensalidades vencidas" value={k.payments_overdue} tone={k.payments_overdue ? 'danger' : ''} />
                <Kpi label="Vencem em até 7 dias" value={k.payments_due_soon} tone={k.payments_due_soon ? 'warn' : ''} />
                <Kpi label="Recebido no mês" value={money(k.payments_received_month)} onClick={() => nav('/financeiro?empresa=gika')} />
                <Kpi label="A receber no mês" value={money(k.payments_open_month)} onClick={() => nav('/financeiro?empresa=gika')} />
              </div>
              <BillingCard items={p.billing} onChange={state.reload} />
              <div className="kpis">
                <Kpi label="Alunos ativos" value={k.active_students} onClick={() => nav('/alunos')} />
                <Kpi label="Novos alunos no mês" value={k.new_students_month} sub={d.period !== 'mensal' ? `${k.new_students_period} ${w}` : null} />
                <Kpi label="Presenciais" value={k.presencial} />
                <Kpi label="Consultoria online" value={k.online} onClick={() => nav('/consultoria')} />
                <Kpi label="Performance esportiva" value={k.performance} />
                <Kpi label="Em reabilitação" value={k.reabilitacao} />
              </div>
              <div className="kpis">
                <Kpi label={`Leads recebidos ${w}`} value={k.leads_received} onClick={() => nav('/crm')} />
                <Kpi label="Leads em negociação" value={k.leads_negotiation} onClick={() => nav('/crm')} />
                <Kpi label={`Propostas enviadas ${w}`} value={k.proposals_sent} />
                <Kpi label={`Conversões ${w}`} value={k.conversions} />
                <Kpi label="Taxa de conversão" value={`${k.conversion_rate.toLocaleString('pt-BR')}%`} sub="conversões ÷ leads recebidos" />
              </div>
              <div className="kpis">
                <Kpi label="Próximos da renovação" value={k.renewals_soon} tone={k.renewals_soon ? 'warn' : ''} />
                <Kpi label="Avaliações pendentes" value={k.pending_assessments} tone={k.pending_assessments ? 'warn' : ''} onClick={() => nav('/alunos')} />
                <Kpi label="Reavaliações pendentes" value={k.pending_reassessments} tone={k.pending_reassessments ? 'warn' : ''} onClick={() => nav('/alunos')} />
                <Kpi label="Treinos vencidos" value={k.plans_expired} sub={`${k.plans_expiring} vencendo em até 7 dias`} tone={k.plans_expired ? 'danger' : k.plans_expiring ? 'warn' : ''} onClick={() => nav('/treinamentos')} />
                <Kpi label="Treinos para atualizar" value={k.plans_to_update} tone={k.plans_to_update ? 'warn' : ''} onClick={() => nav('/treinamentos')} />
                <Kpi label="Tarefas pendentes" value={k.pending_tasks} sub={k.overdue_tasks ? `${k.overdue_tasks} atrasada(s)` : 'nenhuma atrasada'} tone={k.overdue_tasks ? 'danger' : ''} />
              </div>

              <h2 style={{ marginTop: 8 }}>Prioridades</h2>
              <div className="grid g3">
                <PendingList title={`Treinos vencidos${k.plans_expired ? ` (${k.plans_expired})` : ''}`} items={p.plansToUpdate.filter((x) => x.expired || (x.due && x.due <= addDaysStr(7)))} link="/treinamentos" empty="Nenhum treino vencido ou vencendo nos próximos 7 dias." render={(x) => <li key={'v' + x.id}><Link to={`/alunos/${x.student_id}?tab=treinos`}>{x.full_name}</Link><span className={`small ${x.expired ? 'money-neg' : 'muted'}`}>{x.name}{x.due ? ` · ${br(x.due)}` : ''}{x.expired ? (x.days_overdue ? ` · vencido há ${x.days_overdue}d` : ' · vencido') : ' · vence em breve'}</span></li>} />
                <PendingList title="Leads sem retorno" items={p.leadsNoReply} link="/crm" render={(l) => <li key={l.id}><span>{l.name} <EditButton entity="leads" id={l.id} onSaved={state.reload} /></span><span className="muted small">{l.reason}</span></li>} />
                <PendingList title="Negociações paradas" items={p.stalledNegotiations} link="/crm" render={(l) => <li key={l.id}><span>{l.name} <EditButton entity="leads" id={l.id} onSaved={state.reload} /></span><span className="muted small">desde {br(l.stage_changed_at)}</span></li>} />
                <PendingList title="Renovações próximas" items={p.renewals} link="/alunos" render={(s) => <li key={s.id}><Link to={`/alunos/${s.id}`}>{s.full_name}</Link><span className="muted small">{br(s.contract_end_date)}</span></li>} />
                <PendingList title="Avaliações pendentes" items={p.pendingAssessments} empty="Todos os alunos ativos possuem avaliação." render={(s) => <li key={s.id}><Link to={`/alunos/${s.id}?tab=avaliacoes`}>{s.full_name}</Link><span className="muted small">{s.scheduled ? `agendada ${br(s.scheduled)}` : 'não agendada'}</span></li>} />
                <PendingList title="Reavaliações" items={p.reassessments} render={(s) => <li key={s.id}><Link to={`/alunos/${s.id}?tab=avaliacoes`}>{s.full_name}</Link><span className="muted small">prevista {br(s.due)}</span></li>} />
                <PendingList title="Treinos para atualizar / entregar" items={[...p.plansToUpdate, ...p.studentsWithoutPlan.map((s) => ({ ...s, noPlan: true }))]} link="/treinamentos" render={(x) => <li key={(x.noPlan ? 's' : 'p') + x.id}><span>{x.full_name}</span><span className="muted small">{x.noPlan ? 'sem programa de treino' : !['entregue', 'vencido'].includes(x.status) ? 'em montagem' : `revisar ${br(x.review_date || x.end_date)}`}</span></li>} />
                <PendingList title="Check-ins para analisar" items={p.checkinsToReview} link="/consultoria" render={(c) => <li key={c.id}><span>{c.full_name}</span><span className="muted small">{br(c.date)}</span></li>} />
                <PendingList title="Compromissos atrasados" items={p.overdueEvents} link="/agenda" render={(e) => <li key={e.id}><span>{e.title}</span><span className="muted small">{br(e.start_at)}</span></li>} />
                <PendingList title="Tarefas atrasadas" items={p.overdueTasks} render={(t) => <li key={t.id}><span>{t.title}</span><span className="muted small">{br(t.due_date)}</span></li>} />
              </div>

              <div className="grid g2" style={{ marginTop: 8 }}>
                <div className="card">
                  <h3>Evolução de alunos ativos</h3>
                  <LineChart labels={d.series.map((s) => s.label)} series={[{ label: 'Alunos ativos', data: d.series.map((s) => s.active) }]} />
                </div>
                <div className="card">
                  <h3>Novos alunos por período</h3>
                  <BarChart labels={d.series.map((s) => s.label)} series={[{ label: 'Novos alunos', data: d.series.map((s) => s.new_students) }]} />
                </div>
                <div className="card">
                  <h3>Conversão comercial</h3>
                  <BarChart labels={d.series.map((s) => s.label)} series={[{ label: 'Leads', data: d.series.map((s) => s.leads) }, { label: 'Conversões', data: d.series.map((s) => s.conversions) }]} />
                </div>
                <div className="card">
                  <h3>Funil comercial atual</h3>
                  <BarChart horizontal labels={d.funnel.map((f) => f.label)} series={[{ label: 'Leads', data: d.funnel.map((f) => f.value) }]} />
                </div>
                <div className="card">
                  <h3>Alunos ativos por modalidade</h3>
                  <DoughnutChart items={d.distribution} />
                </div>
                <div className="card">
                  <h3>Origem dos clientes</h3>
                  <DoughnutChart items={d.origins} />
                </div>
              </div>
            </>
          );
        }}
      </Loading>
    </div>
  );
}

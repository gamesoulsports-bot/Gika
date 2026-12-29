import { useNavigate, useSearchParams } from 'react-router-dom';
import { BUSINESSES, optionLabel } from '@shared/schema.js';
import { api, br, brDateTime, data } from '../../api.js';
import { EditButton, Kpi, Loading, PageHead, Tabs, useLoad } from '../../components/ui.jsx';
import { BarChart } from '../../components/Charts.jsx';
import { BizMark, BizTag, BusinessTabs, Progress, money } from '../../components/office.jsx';
import ParaFechar, { Greeting } from '../../components/ParaFechar.jsx';
import { useEffect, useState } from 'react';

const HORIZON = { semana: 'Semana', mes: 'Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Ano' };
const MK = [['ideia', 'Ideias'], ['producao', 'Em produção'], ['agendado', 'Agendados'], ['publicado', 'Publicados']];

function Shortcuts() {
  const state = useLoad(() => data.list('links', { area: 'geral' }).catch(() => []), []);
  if (!state.data?.length) return null;
  return (
    <div className="row" style={{ marginBottom: 14 }}>
      <span className="small muted">Painéis:</span>
      {state.data.map((l) => (
        <a key={l.id} className="btn sm" href={l.url} target="_blank" rel="noreferrer noopener">{l.title} ↗</a>
      ))}
    </div>
  );
}

// Painel de cada empresa lado a lado (Dashboard geral do Grupo / Ecossistema)
const BIZ_CARDS = [['gika', 'Gika Treinadora', '/gika'], ['gfit', 'GFIT Trainer', '/gfit'], ['gamesoul', 'Game Soul Sports', '/gamesoul']];
function CompanyCards({ d, nav }) {
  const fin = (b) => d.finance?.byBusiness.find((x) => x.business === b) || { receitas: 0, despesas: 0, resultado: 0 };
  const line = (label, value, tone) => <div className="spread small" style={{ padding: '3px 0' }}><span className="muted">{label}</span><strong className={tone || ''}>{value}</strong></div>;
  return (
    <div className="grid g3">
      {BIZ_CARDS.map(([b, name, to]) => {
        const f = fin(b);
        return (
          <div key={b} className={`card co-card co-${b}`} onClick={() => nav(to)} role="button">
            <div className="co-head"><span className="co-logo"><BizMark value={b} size={26} /></span><div><strong>{name}</strong><div className="small muted">Mês atual</div></div></div>
            {b === 'gika' && d.gika && <>{line('Alunos ativos', d.gika.active_students)}{line('Leads em aberto', d.gika.open_leads)}</>}
            {b === 'gfit' && d.gfit && <>{line('Assinantes ativos', d.gfit.active)}{line('Em teste', d.gfit.trial)}{line('Receita recorrente', money(d.gfit.mrr))}</>}
            {b === 'gamesoul' && d.gamesoul && <>{line('Pedidos no mês', d.gamesoul.orders)}{line('A enviar', d.gamesoul.to_ship, d.gamesoul.to_ship ? 'money-neg' : '')}{line('Vendas do mês', money(d.gamesoul.revenue))}</>}
            {d.finance && <div className="co-fin">{line('Receitas', money(f.receitas))}{line('Despesas', money(f.despesas))}{line('Resultado', money(f.resultado), f.resultado < 0 ? 'money-neg' : 'money-pos')}</div>}
          </div>
        );
      })}
    </div>
  );
}

export default function Ceo() {
  const nav = useNavigate();
  // O dashboard sempre abre no Grupo / Ecossistema; os botões trocam a empresa só nesta tela
  const [business, setBusiness] = useState('grupo');
  const biz = business || 'grupo';
  const state = useLoad(() => api(`/office/overview?business=${biz}`), [biz]);
  const [params] = useSearchParams();
  const [view, setView] = useState(() => (params.get('ver') === 'dia' ? 'dia' : 'empresa'));
  const pick = (v) => { setView(v); if ((params.get('ver') || 'empresa') !== v) nav(`/?ver=${v}`, { replace: true }); };
  useEffect(() => { setView(params.get('ver') === 'dia' ? 'dia' : 'empresa'); }, [params]);
  return (
    <div>
      <PageHead title={view === 'dia' ? 'Meu dia' : 'CEO 360 — Dashboard geral'} sub={<Greeting />} />
      <Tabs tabs={[['dia', 'Meu dia'], ['empresa', 'Visão das empresas']]} value={view} onChange={pick} />
      {view === 'dia' && <ParaFechar />}
      {view === 'empresa' && <div className="small muted" style={{ marginBottom: 10 }}>{biz === 'grupo' ? 'Grupo / Ecossistema: Gika Treinadora, GFIT Trainer e Game Soul Sports somadas, mais as contas do grupo. O Pessoal fica separado.' : 'Visão executiva da empresa selecionada.'}</div>}
      {view === 'empresa' && <>
      <BusinessTabs value={biz} onChange={setBusiness} />
      <Shortcuts />
      <Loading state={state}>
        {(d) => (
          <div className="stack" style={{ gap: 18 }}>
            {biz === 'grupo' && <CompanyCards d={d} nav={nav} />}
            <div className="kpi-row">
              {d.finance && (
                <>
                  <Kpi label={`Receitas ${d.month.split('-').reverse().join('/')}`} value={money(d.finance.totals.receitas)} sub={`recebido ${money(d.finance.totals.recebido)}`} onClick={() => nav('/financeiro')} />
                  <Kpi label="Despesas do mês" value={money(d.finance.totals.despesas)} sub={`pago ${money(d.finance.totals.pago)}`} onClick={() => nav('/financeiro')} />
                  <Kpi label="Resultado do mês" value={money(d.finance.totals.resultado)} tone={d.finance.totals.resultado < 0 ? 'danger' : ''} onClick={() => nav('/financeiro')} />
                  <Kpi label="Contas em atraso" value={d.finance.overdue.length} sub={money(d.finance.overdue.reduce((a, x) => a + x.amount, 0))} tone={d.finance.overdue.length ? 'danger' : ''} onClick={() => nav('/financeiro')} />
                </>
              )}
              {d.tasks && <Kpi label="Tarefas pendentes" value={d.tasks.pending} sub={d.tasks.overdue.length ? `${d.tasks.overdue.length} atrasada(s)` : 'nenhuma atrasada'} tone={d.tasks.overdue.length ? 'danger' : ''} />}
              {d.gika && <Kpi label="Alunos ativos (Gika)" value={d.gika.active_students} sub={`${d.gika.open_leads} lead(s) em aberto`} onClick={() => nav('/gika')} />}
              {d.gfit && <Kpi label="GFIT — receita recorrente" value={money(d.gfit.mrr)} sub={`${d.gfit.active} assinante(s) · ${d.gfit.trial} em teste`} onClick={() => nav('/gfit')} />}
              {d.gamesoul && <Kpi label="Game Soul — vendas do mês" value={money(d.gamesoul.revenue)} sub={`${d.gamesoul.orders} pedido(s) · ${d.gamesoul.to_ship} a enviar`} onClick={() => nav('/gamesoul')} />}
            </div>

            {d.finance && (
              <div className="grid g2">
                <div className="card">
                  <h2>{biz === 'grupo' ? 'Resultado por empresa — mês atual' : 'Resultado da empresa — mês atual'}</h2>
                  <div className="table-wrap"><table className="table">
                    <thead><tr><th>Empresa</th><th className="right">Receitas</th><th className="right">Despesas</th><th className="right">Resultado</th></tr></thead>
                    <tbody>
                      {d.finance.byBusiness.filter((b) => b.receitas || b.despesas).map((b) => (
                        <tr key={b.business}>
                          <td><BizTag value={b.business} /></td>
                          <td className="right">{money(b.receitas)}</td>
                          <td className="right">{money(b.despesas)}</td>
                          <td className={`right ${b.resultado < 0 ? 'money-neg' : 'money-pos'}`}>{money(b.resultado)}</td>
                        </tr>
                      ))}
                      {!d.finance.byBusiness.some((b) => b.receitas || b.despesas) && <tr><td colSpan={4} className="muted">Nenhum lançamento neste mês.</td></tr>}
                    </tbody>
                  </table></div>
                </div>
                <div className="card">
                  <h2>Receitas x despesas — 12 meses</h2>
                  <BarChart labels={d.finance.series.map((s) => s.month.slice(5) + '/' + s.month.slice(2, 4))} series={[{ label: 'Receitas', data: d.finance.series.map((s) => s.receitas) }, { label: 'Despesas', data: d.finance.series.map((s) => s.despesas) }]} />
                </div>
              </div>
            )}

            <div className="grid g2">
              {d.goals && (
                <div className="card">
                  <div className="card-head"><h2 style={{ margin: 0 }}>Metas e prioridades em andamento</h2><button className="btn sm" onClick={() => nav('/estrategia')}>Ver todas</button></div>
                  {!d.goals.length && <div className="muted">Nenhuma meta em andamento.</div>}
                  <div className="stack" style={{ gap: 10 }}>
                    {d.goals.map((g) => (
                      <div key={g.id}>
                        <div className="spread small"><span><BizTag value={g.business} /> <strong>{g.title}</strong></span><span className="muted">{HORIZON[g.horizon]}{g.due_date ? ` · até ${br(g.due_date)}` : ''} <EditButton entity="goals" id={g.id} onSaved={state.reload} /></span></div>
                        <Progress value={g.progress} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {d.tasks && (
                <div className="card">
                  <div className="card-head"><h2 style={{ margin: 0 }}>Tarefas</h2></div>
                  {[...d.tasks.overdue.map((t) => ({ ...t, late: true })), ...d.tasks.next].slice(0, 12).map((t) => (
                    <div key={t.id} className="spread small" style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                      <span><BizTag value={t.business} /> {t.title}</span>
                      <span className={t.late ? 'money-neg' : 'muted'}>{t.due_date ? br(t.due_date) : 'sem prazo'} <EditButton entity="tasks" id={t.id} onSaved={state.reload} /></span>
                    </div>
                  ))}
                  {!d.tasks.pending && <div className="muted">Nenhuma tarefa pendente.</div>}
                </div>
              )}
            </div>

            <div className="grid g2">
              {d.meetings && (
                <div className="card">
                  <div className="card-head"><h2 style={{ margin: 0 }}>Próximas reuniões</h2><button className="btn sm" onClick={() => nav('/reunioes')}>Abrir</button></div>
                  {d.meetings.length ? d.meetings.map((m) => <div key={m.id} className="small" style={{ padding: '4px 0' }}><strong>{br(m.date)}</strong> — {m.title} <BizTag value={m.business} /> <EditButton entity="meetings" id={m.id} onSaved={state.reload} /></div>) : <div className="muted">Nenhuma reunião agendada.</div>}
                </div>
              )}
              {d.events && (
                <div className="card">
                  <div className="card-head"><h2 style={{ margin: 0 }}>Agenda — 7 dias</h2><button className="btn sm" onClick={() => nav('/agenda')}>Abrir</button></div>
                  {d.events.length ? d.events.map((e) => <div key={e.id} className="small" style={{ padding: '4px 0' }}><strong>{brDateTime(e.start_at)}</strong> — {e.title} <EditButton entity="events" id={e.id} onSaved={state.reload} /></div>) : <div className="muted">Nada agendado nos próximos 7 dias.</div>}
                </div>
              )}
            </div>

            {d.marketing && (
              <div className="card">
                <div className="card-head"><h2 style={{ margin: 0 }}>Marketing</h2><button className="btn sm" onClick={() => nav('/marketing')}>Abrir</button></div>
                <div className="table-wrap"><table className="table">
                  <thead><tr><th>Empresa</th>{MK.map(([k, l]) => <th key={k} className="right">{l}</th>)}</tr></thead>
                  <tbody>
                    {BUSINESSES.filter(([b]) => d.marketing.some((m) => m.business === b)).map(([b]) => (
                      <tr key={b}><td><BizTag value={b} /></td>{MK.map(([k]) => <td key={k} className="right">{d.marketing.find((m) => m.business === b && m.status === k)?.c || 0}</td>)}</tr>
                    ))}
                    {!d.marketing.length && <tr><td colSpan={5} className="muted">Nenhuma ação cadastrada.</td></tr>}
                  </tbody>
                </table></div>
              </div>
            )}

            {d.kpis.length > 0 && (
              <div className="card">
                <div className="card-head"><h2 style={{ margin: 0 }}>Indicadores das empresas (último registro)</h2><button className="btn sm" onClick={() => nav('/estrategia?tab=indicadores')}>Atualizar</button></div>
                <div className="kpi-row">
                  {d.kpis.map((k, i) => (
                    <div key={i} className="card" style={{ padding: 12 }}>
                      <div className="spread small muted"><span>{optionLabel(BUSINESSES, k.business)} · {k.month}</span><EditButton entity="business_kpis" id={k.id} onSaved={state.reload} /></div>
                      <div style={{ fontWeight: 600 }}>{k.metric}</div>
                      <div style={{ fontSize: 20, fontWeight: 700 }}>{k.value ?? '—'}{k.unit ? ` ${k.unit}` : ''}</div>
                      {k.target != null && <div className="small muted">meta: {k.target}{k.unit ? ` ${k.unit}` : ''}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Loading>
      </>}
    </div>
  );
}

import { useNavigate, useSearchParams } from 'react-router-dom';
import { BUSINESSES, optionLabel } from '@shared/schema.js';
import { api, br, brDateTime, data } from '../../api.js';
import { EditButton, Kpi, Loading, PageHead, Tabs, useLoad } from '../../components/ui.jsx';
import { BarChart } from '../../components/Charts.jsx';
import { BizMark, BizTag, BusinessTabs, money } from '../../components/office.jsx';
import ParaFechar, { Greeting } from '../../components/ParaFechar.jsx';
import { useEffect, useState } from 'react';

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

// Dashboard geral do ecossistema: prioridades das 3 empresas, um bloco completo por empresa e séries de 6 meses.
const CO = [['gika', 'Gika Treinadora', '/gika', '#e8c547'], ['gfit', 'GFIT Trainer', '/gfit', '#b5dc1c'], ['gamesoul', 'Game Soul Sports', '/gamesoul', '#1b7f3a']];
const TAG = { gika: 'Gika', gfit: 'GFIT', gamesoul: 'Game Soul', grupo: 'Grupo' };
const pctTxt = (v) => (v == null ? '—' : `${Number(v).toLocaleString('pt-BR')}%`);
const mny = (v) => (v == null ? null : money(v));
const monthLbl = (m) => ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m.slice(5)) - 1];

function Priorities({ items, nav }) {
  return (
    <div className="card eco-pri">
      <h2>Prioridades de hoje <span className="muted" style={{ fontWeight: 400 }}>· 3 empresas</span></h2>
      {!items.length && <div className="muted">Nada urgente hoje.</div>}
      {items.map((p, i) => (
        <button type="button" key={i} className="eco-pri-row" onClick={() => nav(p.to)}>
          <span className={`eco-dot ${p.level}`} />
          <span className={`eco-tag t-${p.business}`}>{TAG[p.business]}</span>
          <span className="grow">{p.text}</span>
          {p.amount != null && <span className="muted">{money(p.amount)}</span>}
        </button>
      ))}
    </div>
  );
}
function Tile({ label, value, tone }) {
  if (value == null) return null;
  return <div className="eco-tile"><small>{label}</small><b className={tone || ''}>{value}</b></div>;
}
function CompanyBlocks({ d, nav }) {
  const fin = (b) => d.finance?.byBusiness.find((x) => x.business === b);
  const c = d.companies || {};
  return (
    <div className="grid g3">
      {CO.filter(([b]) => c[b]).map(([b, name, to, color]) => {
        const x = c[b];
        const f = fin(b);
        return (
          <div key={b} className="card eco-co" style={{ '--co': color }} onClick={() => nav(to)} role="button">
            <div className="co-head"><span className="co-logo"><BizMark value={b} size={26} /></span><div><strong>{name}</strong><div className="small muted">{monthLbl(d.month)} · clique para abrir</div></div></div>
            <div className="eco-tiles">
              {b === 'gika' && <>
                <Tile label="Alunos ativos" value={x.active} /><Tile label="Novos no mês" value={x.new_month} />
                <Tile label="Presencial / Online" value={`${x.presencial} / ${x.online}`} /><Tile label="Conversão de leads" value={pctTxt(x.conversion)} />
                <Tile label="Leads em aberto" value={x.open_leads} /><Tile label="Recebido no mês" value={mny(x.received)} /><Tile label="A receber no mês" value={mny(x.to_receive)} />
              </>}
              {b === 'gfit' && <>
                <Tile label="Receita recorrente" value={mny(x.mrr)} /><Tile label="Assinantes ativos" value={x.active} />
                <Tile label="Em teste" value={x.trial} /><Tile label="Novos / cancelados" value={`${x.new_month} / ${x.canceled_month}`} />
                <Tile label="Taxa de cancelamento" value={pctTxt(x.churn)} tone={x.churn > 5 ? 'money-neg' : ''} /><Tile label="Alunos no app" value={x.students} />
              </>}
              {b === 'gamesoul' && <>
                <Tile label="Faturamento" value={mny(x.revenue)} /><Tile label="Pedidos no mês" value={x.orders} />
                <Tile label="Ticket médio" value={mny(x.ticket)} /><Tile label="Margem" value={x.margin == null ? null : pctTxt(x.margin)} />
                <Tile label="A enviar" value={x.to_ship} tone={x.to_ship ? 'money-neg' : ''} /><Tile label="Estoque baixo" value={x.low_stock} tone={x.low_stock ? 'money-neg' : ''} />
              </>}
            </div>
            {f && <div className="spread small" style={{ marginTop: 10 }}><span className="muted">Resultado do mês</span><strong className={f.resultado < 0 ? 'money-neg' : 'money-pos'}>{money(f.resultado)}</strong></div>}
          </div>
        );
      })}
    </div>
  );
}
function Delta({ now, before }) {
  if (!before) return null;
  const v = Math.round(((now - before) / Math.abs(before)) * 100);
  return <span className={v >= 0 ? 'money-pos' : 'money-neg'}>{v >= 0 ? '▲' : '▼'} {Math.abs(v)}% vs mês anterior</span>;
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
            {biz === 'grupo' && d.finance && (
              <div className="kpi-row">
                <Kpi label={`Receitas ${monthLbl(d.month)}`} value={money(d.finance.totals.receitas)} sub={<Delta now={d.finance.totals.receitas} before={d.finance.previous?.receitas} />} onClick={() => nav('/financeiro')} />
                <Kpi label="Despesas do mês" value={money(d.finance.totals.despesas)} sub={`pago ${money(d.finance.totals.pago)}`} onClick={() => nav('/financeiro')} />
                <Kpi label="Resultado do mês" value={money(d.finance.totals.resultado)} tone={d.finance.totals.resultado < 0 ? 'danger' : ''} sub={<Delta now={d.finance.totals.resultado} before={d.finance.previous?.resultado} />} onClick={() => nav('/financeiro')} />
                <Kpi label="A receber" value={money(d.finance.receber?.total)} sub={`a pagar ${money(d.finance.pagar?.total)}`} onClick={() => nav('/financeiro')} />
                <Kpi label="Contas em atraso" value={d.finance.overdue.length} sub={money(d.finance.overdue.reduce((a, x) => a + x.amount, 0))} tone={d.finance.overdue.length ? 'danger' : ''} onClick={() => nav('/financeiro')} />
              </div>
            )}
            {biz === 'grupo' && d.priorities && (
              <div className="grid g2">
                <Priorities items={d.priorities} nav={nav} />
                {d.series6?.revenue ? (
                  <div className="card"><h2>Receitas por empresa — 6 meses</h2>
                    <BarChart labels={d.series6.months.map(monthLbl)} series={CO.map(([b, n, , color]) => ({ label: n, data: d.series6.revenue[b], color }))} />
                  </div>
                ) : <div />}
              </div>
            )}
            {biz === 'grupo' && d.companies && <><div className="eco-sec">Cada empresa</div><CompanyBlocks d={d} nav={nav} /></>}
            {biz === 'grupo' && d.series6 && (
              <div className="card"><h2>Clientes ativos — 6 meses</h2>
                <BarChart labels={d.series6.months.map(monthLbl)} series={CO.filter(([b]) => d.series6.clients[b]).map(([b, , , color]) => ({ label: { gika: 'Alunos Gika', gfit: 'Assinantes GFIT', gamesoul: 'Pedidos Game Soul' }[b], data: d.series6.clients[b], color }))} />
              </div>
            )}
            {biz === 'grupo' && <div className="eco-sec">Mais detalhes</div>}
            {biz !== 'grupo' && <div className="kpi-row">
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
              {d.gfit && <Kpi label="GFIT — receita recorrente" value={d.gfit.mrr == null ? '—' : money(d.gfit.mrr)} sub={`${d.gfit.active} assinante(s) · ${d.gfit.trial} em teste`} onClick={() => nav('/gfit')} />}
              {d.gamesoul && <Kpi label="Game Soul — vendas do mês" value={d.gamesoul.revenue == null ? '—' : money(d.gamesoul.revenue)} sub={`${d.gamesoul.orders} pedido(s) · ${d.gamesoul.to_ship} a enviar`} onClick={() => nav('/gamesoul')} />}
            </div>}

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

            <div className="grid">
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

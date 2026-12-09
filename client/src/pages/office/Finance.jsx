import { useState } from 'react';
import { can, useAuth } from '../../auth.js';
import { api, br, data, todayStr } from '../../api.js';
import { EntityForm, EntityTable, Kpi, Loading, PageHead, Tabs, TrashIcon, useLoad, useToast } from '../../components/ui.jsx';
import { BarChart, DoughnutChart } from '../../components/Charts.jsx';
import { BizTag, BusinessTabs, NotesBoard, Progress, money, useBusiness } from '../../components/office.jsx';

const round2 = (v) => Math.round((v || 0) * 100) / 100;
import { ENTITIES, optionLabel } from '@shared/schema.js';

const CATS = ENTITIES.finance_entries.fields.find((f) => f.name === 'category').options;
const lastDay = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`;
};

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const monthName = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;
const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
const pct = (a, b) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : null);
const vs = (a, b, invert) => {
  const p = pct(a, b);
  if (p == null || !isFinite(p)) return 'sem comparação';
  const good = invert ? p <= 0 : p >= 0;
  return <span className={good ? 'money-pos' : 'money-neg'}>{p >= 0 ? '▲' : '▼'} {Math.abs(p)}% vs mês anterior</span>;
};

/** Lista de contas em aberto (a receber ou a pagar) com baixa, edição e exclusão. */
function OpenList({ title, kind, block, today, onPaid, onEdit, onDelete, showBiz }) {
  return (
    <div className="card">
      <div className="card-head">
        <h2 style={{ margin: 0 }}>{title}</h2>
        <strong className={kind === 'receita' ? 'money-pos' : 'money-neg'}>{money(block.total)}</strong>
      </div>
      {block.items.length ? (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Conta</th><th className="right">Valor</th><th /></tr></thead>
          <tbody>
            {block.items.map((x) => {
              const late = x.due_date < today;
              return (
                <tr key={x.id}>
                  <td>
                    <div>{x.description}</div>
                    <div className={`small ${late ? 'money-neg' : 'muted'}`}>{late ? 'venceu' : 'vence'} {br(x.due_date)}{showBiz && <> · <BizTag value={x.business} /></>}</div>
                  </td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>{money(x.amount)}</td>
                  <td className="actions" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn sm" onClick={() => onPaid(x)}>{kind === 'receita' ? 'Recebido' : 'Pago'}</button>
                    <button className="btn sm ghost" title="Editar" onClick={() => onEdit(x.id)}>✎</button>
                    <button className="btn sm ghost danger" title="Excluir" aria-label="Excluir" onClick={() => onDelete(x)}><TrashIcon /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      ) : <div className="muted small">{kind === 'receita' ? 'Nada a receber neste mês. ✓' : 'Nada a pagar neste mês. ✓'}</div>}
    </div>
  );
}

function Summary({ month, business, rk }) {
  const state = useLoad(() => api(`/office/finance?month=${month}${business ? `&business=${business}` : ''}`), [month, business, rk]);
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const run = (p) => p.then(state.reload).catch((e) => toast(e.message, 'error'));
  const edit = (id) => data.get('finance_entries', id).then(setEditing).catch((e) => toast(e.message, 'error'));
  const del = (x) => window.confirm(`Excluir o lançamento "${x.description}"?`) && run(data.remove('finance_entries', x.id));
  const paid = (x) => run(data.update('finance_entries', x.id, { paid: true, paid_date: todayStr() }));
  return (
    <>
    {editing && <EntityForm entity="finance_entries" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} onDeleted={() => { setEditing(null); state.reload(); }} />}
    <Loading state={state}>
      {(d) => {
        const t = d.totals;
        const margin = t.receitas ? Math.round((t.resultado / t.receitas) * 100) : null;
        const previsto = round2(t.recebido - t.pago + d.receber.total - d.pagar.total);
        const recPct = t.receitas ? Math.round((t.recebido / t.receitas) * 100) : 0;
        const pagPct = t.despesas ? Math.round((t.pago / t.despesas) * 100) : 0;
        const showBiz = !business;
        return (
        <div className="stack" style={{ gap: 16 }}>
          <div className="kpi-row">
            <Kpi label="Receitas do mês" value={money(t.receitas)} sub={vs(t.receitas, d.previous.receitas)} />
            <Kpi label="Despesas do mês" value={money(t.despesas)} sub={vs(t.despesas, d.previous.despesas, true)} />
            <Kpi label="Resultado" value={money(t.resultado)} sub={margin == null ? '—' : `margem ${margin}%`} tone={t.resultado < 0 ? 'danger' : ''} />
            <Kpi label="A receber" value={money(d.receber.total)} sub={`${d.receber.items.length} conta(s)`} tone={d.receber.items.some((x) => x.due_date < d.today) ? 'warn' : ''} />
            <Kpi label="A pagar" value={money(d.pagar.total)} sub={`${d.pagar.items.length} conta(s)`} tone={d.pagar.items.some((x) => x.due_date < d.today) ? 'danger' : ''} />
            <Kpi label="Saldo previsto do mês" value={money(previsto)} sub="recebido − pago + a receber − a pagar" tone={previsto < 0 ? 'danger' : ''} />
          </div>
          <div className="card">
            <div className="grid g2">
              <div>
                <div className="spread small"><span>Recebido <strong>{money(t.recebido)}</strong> de {money(t.receitas)}</span><span className="muted">{recPct}%</span></div>
                <Progress value={recPct} />
              </div>
              <div>
                <div className="spread small"><span>Pago <strong>{money(t.pago)}</strong> de {money(t.despesas)}</span><span className="muted">{pagPct}%</span></div>
                <Progress value={pagPct} />
              </div>
            </div>
          </div>
          <div className="grid g2" style={{ alignItems: 'start' }}>
            <OpenList title="Contas a receber" kind="receita" block={d.receber} today={d.today} onPaid={paid} onEdit={edit} onDelete={del} showBiz={showBiz} />
            <OpenList title="Contas a pagar" kind="despesa" block={d.pagar} today={d.today} onPaid={paid} onEdit={edit} onDelete={del} showBiz={showBiz} />
          </div>
          <div className="grid g2">
            <div className="card">
              <h2>Receitas x despesas — 12 meses</h2>
              <BarChart labels={d.series.map((s) => s.month.slice(5) + '/' + s.month.slice(2, 4))} series={[{ label: 'Receitas', data: d.series.map((s) => s.receitas) }, { label: 'Despesas', data: d.series.map((s) => s.despesas) }]} />
            </div>
            <div className="card">
              <h2>Despesas por categoria</h2>
              {d.byCategory.length ? <DoughnutChart items={d.byCategory.map((c) => ({ label: optionLabel(CATS, c.category) || 'Sem categoria', value: c.total }))} /> : <div className="muted">Sem despesas no mês.</div>}
            </div>
          </div>
          <div className="grid g2">
            {showBiz && (
              <div className="card">
                <h2>Por empresa</h2>
                <div className="table-wrap"><table className="table">
                  <thead><tr><th>Empresa</th><th className="right">Receitas</th><th className="right">Despesas</th><th className="right">Resultado</th><th className="right">Margem</th></tr></thead>
                  <tbody>
                    {d.byBusiness.map((b) => (
                      <tr key={b.business}><td><BizTag value={b.business} /></td><td className="right">{money(b.receitas)}</td><td className="right">{money(b.despesas)}</td><td className={`right ${b.resultado < 0 ? 'money-neg' : 'money-pos'}`}>{money(b.resultado)}</td><td className="right muted">{b.receitas ? `${Math.round((b.resultado / b.receitas) * 100)}%` : '—'}</td></tr>
                    ))}
                  </tbody>
                </table></div>
              </div>
            )}
            <div className="card">
              <h2>De onde vem a receita</h2>
              {d.byIncome.length ? (
                <div className="stack" style={{ gap: 8 }}>
                  {d.byIncome.map((c) => (
                    <div key={c.category || 'x'}>
                      <div className="spread small"><span>{optionLabel(CATS, c.category) || 'Sem categoria'}</span><strong>{money(c.total)}</strong></div>
                      <Progress value={t.receitas ? (c.total / t.receitas) * 100 : 0} />
                    </div>
                  ))}
                </div>
              ) : <div className="muted">Sem receitas no mês.</div>}
            </div>
          </div>
        </div>
        );
      }}
    </Loading>
    </>
  );
}

/** Visão do ano: mês a mês, por empresa e despesas por categoria. */
function Annual({ year, business, rk }) {
  const state = useLoad(() => api(`/office/finance/year?year=${year}${business ? `&business=${business}` : ''}`), [year, business, rk]);
  return (
    <Loading state={state}>
      {(d) => {
        const sum = (a) => a.reduce((x, y) => x + y, 0);
        const lbl = d.months.map((m) => MONTHS[Number(m) - 1].slice(0, 3));
        const Row = ({ label, values, cls, strong }) => (
          <tr>
            <td style={{ whiteSpace: 'nowrap' }}>{strong ? <strong>{label}</strong> : label}</td>
            {values.map((v, i) => <td key={i} className={`right ${cls ? cls(v) : ''}`} style={{ whiteSpace: 'nowrap' }}>{v ? money(v) : '—'}</td>)}
            <td className={`right ${cls ? cls(sum(values)) : ''}`} style={{ whiteSpace: 'nowrap' }}><strong>{money(sum(values))}</strong></td>
          </tr>
        );
        const res = (v) => (v < 0 ? 'money-neg' : v > 0 ? 'money-pos' : '');
        return (
          <div className="stack" style={{ gap: 16 }}>
            <div className="kpi-row">
              <Kpi label={`Receitas ${d.year}`} value={money(sum(d.receitas))} />
              <Kpi label={`Despesas ${d.year}`} value={money(sum(d.despesas))} />
              <Kpi label={`Resultado ${d.year}`} value={money(sum(d.resultado))} tone={sum(d.resultado) < 0 ? 'danger' : ''} />
              <Kpi label="Média mensal de resultado" value={money(sum(d.resultado) / Math.max(1, d.resultado.filter((v, i) => v || d.receitas[i] || d.despesas[i]).length))} />
            </div>
            <div className="card">
              <h2>Resultado mês a mês</h2>
              <BarChart labels={lbl} series={[{ label: 'Receitas', data: d.receitas }, { label: 'Despesas', data: d.despesas }]} />
            </div>
            <div className="card">
              <h2>Demonstrativo do ano</h2>
              <div className="table-wrap"><table className="table">
                <thead><tr><th />{lbl.map((m) => <th key={m} className="right">{m}</th>)}<th className="right">Total</th></tr></thead>
                <tbody>
                  <Row label="Receitas" values={d.receitas} strong />
                  <Row label="Despesas" values={d.despesas} strong />
                  <Row label="Resultado" values={d.resultado} cls={res} strong />
                  {!business && d.byBusiness.map((b) => <Row key={b.business} label={`Resultado ${b.label}`} values={b.resultado} cls={res} />)}
                </tbody>
              </table></div>
            </div>
            {d.byCategory.length > 0 && (
              <div className="card">
                <h2>Despesas por categoria no ano</h2>
                <div className="table-wrap"><table className="table">
                  <thead><tr><th />{lbl.map((m) => <th key={m} className="right">{m}</th>)}<th className="right">Total</th></tr></thead>
                  <tbody>{d.byCategory.map((c) => <Row key={c.category} label={optionLabel(CATS, c.category) || 'Outros'} values={c.values} />)}</tbody>
                </table></div>
              </div>
            )}
          </div>
        );
      }}
    </Loading>
  );
}

function Plans() {
  const [cat, setCat] = useState('presencial');
  return (
    <div className="stack">
      <Tabs tabs={[['presencial', 'Personal'], ['online', 'Online']]} value={cat} onChange={setCat} />
      <EntityTable
        key={cat}
        entity="programs"
        params={{ category: cat }}
        fixed={{ category: cat }}
        createLabel="Novo plano"
        sheet
        columns={['name', { name: 'cycles', label: 'Período' }, { name: 'price', label: 'Preço', render: (r) => <strong>{r.price != null ? money(r.price) : '—'}</strong> }, 'active']}
      />
    </div>
  );
}

export default function Finance() {
  const { user } = useAuth();
  const [business, setBusiness] = useBusiness();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [tab, setTab] = useState('resumo');
  const [year, setYear] = useState(Number(todayStr().slice(0, 4)));
  const [show, setShow] = useState('todos');
  const SHOW = { todos: {}, receitas: { kind: 'receita' }, despesas: { kind: 'despesa' }, aberto: { paid: 0 }, pagos: { paid: 1 } };
  const [rk, setRk] = useState(0);
  const toast = useToast();
  const params = { ...(business ? { business } : {}), from: `${month}-01`, to: lastDay(month), ...SHOW[show] };
  async function recurring() {
    try {
      const r = await api('/office/finance/recurring', { method: 'POST', body: { month } });
      toast(r.created ? `${r.created} lançamento(s) recorrente(s) criado(s).` : 'Nenhum recorrente novo para gerar.');
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div>
      <PageHead title="Financeiro" sub="Receitas, despesas e resultado de cada empresa e do pessoal.">
        {tab === 'anual' ? (
          <div className="row month-nav">
            <button className="btn sm" onClick={() => setYear((y) => y - 1)} aria-label="Ano anterior">‹</button>
            <strong>{year}</strong>
            <button className="btn sm" onClick={() => setYear((y) => y + 1)} aria-label="Próximo ano">›</button>
          </div>
        ) : (
          <div className="row month-nav">
            <button className="btn sm" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Mês anterior">‹</button>
            <label className="month-pick"><strong>{monthName(month)}</strong><input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
            <button className="btn sm" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Próximo mês">›</button>
            {month !== todayStr().slice(0, 7) && <button className="btn sm ghost" onClick={() => setMonth(todayStr().slice(0, 7))}>Hoje</button>}
          </div>
        )}
      </PageHead>
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['resumo', 'Resumo do mês'], ['lancamentos', 'Lançamentos'], ['anual', 'Visão do ano'], ...(can(user, 'programas') && business === 'gika' ? [['planos', 'Planos e preços']] : []), ['anotacoes', 'Anotações']]} value={tab} onChange={setTab} />
      {tab === 'planos' && business === 'gika' && <Plans />}
      {tab === 'resumo' && <Summary month={month} business={business} rk={rk} />}
      {tab === 'anual' && <Annual year={year} business={business} rk={rk} />}
      {tab === 'lancamentos' && (
        <div className="stack">
        <div className="biz-tabs" role="tablist" aria-label="Mostrar">
          {[['todos', 'Todos'], ['receitas', 'Receitas'], ['despesas', 'Despesas'], ['aberto', 'Em aberto'], ['pagos', 'Pagos / recebidos']].map(([k, l]) => (
            <button key={k} className={show === k ? 'active' : ''} onClick={() => setShow(k)}>{l}</button>
          ))}
        </div>
        <EntityTable
          key={show}
          entity="finance_entries"
          params={params}
          fixed={business ? { business } : {}}
          reloadKey={rk}
          createLabel="Novo lançamento"
          columns={[...(business ? [] : [{ name: 'business', label: 'Empresa', render: (r) => <BizTag value={r.business} /> }]), 'due_date', 'kind', 'description', 'category', { name: 'amount', label: 'Valor', render: (r) => <span className={r.kind === 'despesa' ? 'money-neg' : 'money-pos'}>{money(r.amount)}</span> }, 'paid']}
          toolbar={<button className="btn" onClick={recurring} title="A virada é automática todo dia 1º. Use para trazer agora os recorrentes do mês anterior (ex.: montar o próximo mês antes).">Trazer recorrentes do mês anterior</button>}
          rowActions={(r, reload) =>
            !r.paid && (
              <button className="btn sm" onClick={() => data.update('finance_entries', r.id, { paid: true, paid_date: todayStr() }).then(reload).catch((e) => toast(e.message, 'error'))}>{r.kind === 'receita' ? 'Recebido' : 'Pago'}</button>
            )
          }
        />
        </div>
      )}
      {tab === 'anotacoes' && <NotesBoard business={business} areas={['financeiro']} title="Anotações financeiras" />}
    </div>
  );
}

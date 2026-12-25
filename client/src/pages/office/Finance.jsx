import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { can, useAuth } from '../../auth.js';
import { api, br, data, todayStr } from '../../api.js';
import { EntityForm, EntityTable, Kpi, Loading, Modal, PageHead, Tabs, TrashIcon, useLoad, useToast } from '../../components/ui.jsx';
import { SheetTools } from '../../components/SheetTools.jsx';
import { BarChart, DoughnutChart } from '../../components/Charts.jsx';
import { BizTag, BusinessTabs, NotesBoard, Progress, money, useBusiness } from '../../components/office.jsx';

const round2 = (v) => Math.round((v || 0) * 100) / 100;
import { BUSINESSES, ENTITIES, optionLabel, SUBSCRIPTION_TYPES, SUBSCRIPTION_CYCLES, CYCLE_MONTHS } from '@shared/schema.js';

// Empresas somadas no Grupo / Ecossistema (o Pessoal fica de fora).
const ECOSYSTEM = ['grupo', 'gika', 'gfit', 'gamesoul'];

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
  const { user } = useAuth();
  const canEdit = can(user, 'financeiro', 'editar');
  const canDel = can(user, 'financeiro', 'excluir');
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
                    {canEdit && <button className="btn sm" onClick={() => onPaid(x)}>{kind === 'receita' ? 'Recebido' : 'Pago'}</button>}
                    {canEdit && <button className="btn sm ghost" title="Editar" onClick={() => onEdit(x.id)}>✎</button>}
                    {canDel && <button className="btn sm ghost danger" title="Excluir" aria-label="Excluir" onClick={() => onDelete(x)}><TrashIcon /></button>}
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

const pctTxt = (v) => (v == null ? '—' : `${String(v).replace('.', ',')}%`);
/** Ticket médio (mês e ano) e quanto do dinheiro movimentado foi entrada e quanto foi saída. */
function TicketCard({ d, showBiz }) {
  const t = d.ticket;
  const year = d.month.slice(0, 4);
  const mesNome = new Date(d.month + '-15').toLocaleDateString('pt-BR', { month: 'long' });
  const Split = ({ p }) => (
    <div className="io-split" title={`Entradas ${pctTxt(p.entrada)} · Saídas ${pctTxt(p.saida)}`}>
      <span className="io-in" style={{ width: `${p.entrada || 0}%` }} />
      <span className="io-out" style={{ width: `${p.saida || 0}%` }} />
    </div>
  );
  return (
    <div className="card">
      <div className="spread" style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Ticket médio e entradas x saídas</h2>
        <span className="small muted">ticket médio = receita ÷ nº de lançamentos de receita</span>
      </div>
      <div className="kpi-row">
        <Kpi label={`Ticket médio de ${mesNome}`} value={t.mes == null ? '—' : money(t.mes)} sub={`${t.vendas_mes} receita(s) no mês`} />
        <Kpi label={`Ticket médio de ${year}`} value={t.ano == null ? '—' : money(t.ano)} sub={`${t.vendas_ano} receita(s) de jan até ${mesNome}`} />
        <Kpi label="Entradas no mês" value={pctTxt(t.pct.entrada)} sub="do total movimentado" />
        <Kpi label="Saídas no mês" value={pctTxt(t.pct.saida)} sub={t.pct.comprometido == null ? 'sem receita no mês' : `despesas = ${pctTxt(t.pct.comprometido)} da receita`} tone={t.pct.comprometido > 100 ? 'danger' : ''} />
        <Kpi label={`Entradas x saídas ${year}`} value={`${pctTxt(t.pctAno.entrada)} / ${pctTxt(t.pctAno.saida)}`} sub={t.pctAno.comprometido == null ? '—' : `despesas = ${pctTxt(t.pctAno.comprometido)} da receita`} tone={t.pctAno.comprometido > 100 ? 'danger' : ''} />
      </div>
      <div className="grid g2" style={{ marginTop: 12 }}>
        <div><div className="spread small"><span>Mês</span><span className="muted"><span className="io-dot in" /> entradas <span className="io-dot out" /> saídas</span></div><Split p={t.pct} /></div>
        <div><div className="spread small"><span>Ano ({year})</span></div><Split p={t.pctAno} /></div>
      </div>
      {showBiz && (
        <div className="table-wrap" style={{ marginTop: 14 }}><table className="table">
          <thead><tr><th>Empresa</th><th className="right">Ticket médio do mês</th><th className="right">Ticket médio do ano</th><th className="right">Entradas (mês)</th><th className="right">Saídas (mês)</th><th className="right">Entradas (ano)</th><th className="right">Saídas (ano)</th></tr></thead>
          <tbody>
            {d.byBusiness.map((b) => (
              <tr key={b.business}>
                <td><BizTag value={b.business} /></td>
                <td className="right">{b.ticket.mes == null ? '—' : money(b.ticket.mes)} <span className="muted small">({b.ticket.vendas_mes})</span></td>
                <td className="right">{b.ticket.ano == null ? '—' : money(b.ticket.ano)} <span className="muted small">({b.ticket.vendas_ano})</span></td>
                <td className="right money-pos">{pctTxt(b.pct.entrada)}</td>
                <td className="right money-neg">{pctTxt(b.pct.saida)}</td>
                <td className="right money-pos">{pctTxt(b.pctAno.entrada)}</td>
                <td className="right money-neg">{pctTxt(b.pctAno.saida)}</td>
              </tr>
            ))}
            <tr>
              <td><strong>Total</strong></td>
              <td className="right"><strong>{t.mes == null ? '—' : money(t.mes)}</strong></td>
              <td className="right"><strong>{t.ano == null ? '—' : money(t.ano)}</strong></td>
              <td className="right"><strong>{pctTxt(t.pct.entrada)}</strong></td>
              <td className="right"><strong>{pctTxt(t.pct.saida)}</strong></td>
              <td className="right"><strong>{pctTxt(t.pctAno.entrada)}</strong></td>
              <td className="right"><strong>{pctTxt(t.pctAno.saida)}</strong></td>
            </tr>
          </tbody>
        </table></div>
      )}
    </div>
  );
}

function Summary({ month, business, rk }) {
  // No Grupo / Ecossistema o resumo soma, por padrão, as empresas (Gika + GFIT + Game Soul) e as contas do próprio grupo.
  const consolidado = business === 'grupo';
  // No Ecossistema: contas a pagar/receber só do próprio Ecossistema (padrão) ou de todas as empresas.
  const [contas, setContas] = useState(() => localStorage.getItem('fin_contas_grupo') || 'grupo');
  const pickContas = (v) => { localStorage.setItem('fin_contas_grupo', v); setContas(v); };
  const state = useLoad(() => api(`/office/finance?month=${month}${business ? `&business=${business}` : ''}${consolidado ? '&consolidado=1' : ''}`), [month, business, rk, consolidado]);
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
        const soGrupo = d.consolidado && contas === 'grupo';
        const only = (block) => {
          if (!soGrupo) return block;
          const items = block.items.filter((x) => x.business === 'grupo');
          return { items, total: round2(items.reduce((a, x) => a + x.amount, 0)) };
        };
        const receber = only(d.receber);
        const pagar = only(d.pagar);
        const g = soGrupo ? d.byBusiness.find((b) => b.business === 'grupo') || { recebido: 0, pago: 0, receitas: 0, despesas: 0 } : t;
        const margin = t.receitas ? Math.round((t.resultado / t.receitas) * 100) : null;
        const previsto = round2(g.recebido - g.pago + receber.total - pagar.total);
        const recPct = g.receitas ? Math.round((g.recebido / g.receitas) * 100) : 0;
        const pagPct = g.despesas ? Math.round((g.pago / g.despesas) * 100) : 0;
        const showBiz = !business || d.consolidado;
        return (
        <div className="stack" style={{ gap: 16 }}>
          {d.consolidado && (
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <span className="small muted">Contas a pagar e a receber:</span>
              <div className="seg">
                <button className={contas === 'grupo' ? 'on' : ''} onClick={() => pickContas('grupo')}>Só do Ecossistema</button>
                <button className={contas !== 'grupo' ? 'on' : ''} onClick={() => pickContas('todas')}>Todas as empresas</button>
              </div>
              {soGrupo && <span className="small muted">Receitas, despesas, resultado e ticket continuam somando as empresas. A receber, a pagar, recebido, pago e as listas mostram só as contas do Ecossistema.</span>}
            </div>
          )}
          <div className="kpi-row">
            <Kpi label="Receitas do mês" value={money(t.receitas)} sub={vs(t.receitas, d.previous.receitas)} />
            <Kpi label="Despesas do mês" value={money(t.despesas)} sub={vs(t.despesas, d.previous.despesas, true)} />
            <Kpi label="Resultado" value={money(t.resultado)} sub={margin == null ? '—' : `margem ${margin}%`} tone={t.resultado < 0 ? 'danger' : ''} />
            <Kpi label={soGrupo ? 'A receber (Ecossistema)' : 'A receber'} value={money(receber.total)} sub={`${receber.items.length} conta(s)`} tone={receber.items.some((x) => x.due_date < d.today) ? 'warn' : ''} />
            <Kpi label={soGrupo ? 'A pagar (Ecossistema)' : 'A pagar'} value={money(pagar.total)} sub={`${pagar.items.length} conta(s)`} tone={pagar.items.some((x) => x.due_date < d.today) ? 'danger' : ''} />
            <Kpi label="Saldo previsto do mês" value={money(previsto)} sub="recebido − pago + a receber − a pagar" tone={previsto < 0 ? 'danger' : ''} />
          </div>
          {d.ticket && <TicketCard d={d} showBiz={showBiz} />}
          <div className="card">
            <div className="grid g2">
              <div>
                <div className="spread small"><span>Recebido{soGrupo ? ' (Ecossistema)' : ''} <strong>{money(g.recebido)}</strong> de {money(g.receitas)}</span><span className="muted">{recPct}%</span></div>
                <Progress value={recPct} />
              </div>
              <div>
                <div className="spread small"><span>Pago{soGrupo ? ' (Ecossistema)' : ''} <strong>{money(g.pago)}</strong> de {money(g.despesas)}</span><span className="muted">{pagPct}%</span></div>
                <Progress value={pagPct} />
              </div>
            </div>
          </div>
          <div className="grid g2" style={{ alignItems: 'start' }}>
            <OpenList title={soGrupo ? 'Contas a receber — Ecossistema' : 'Contas a receber'} kind="receita" block={receber} today={d.today} onPaid={paid} onEdit={edit} onDelete={del} showBiz={showBiz && !soGrupo} />
            <OpenList title={soGrupo ? 'Contas a pagar — Ecossistema' : 'Contas a pagar'} kind="despesa" block={pagar} today={d.today} onPaid={paid} onEdit={edit} onDelete={del} showBiz={showBiz && !soGrupo} />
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
                  <thead><tr><th>Empresa</th><th className="right">Receitas</th><th className="right">Despesas</th><th className="right">A receber</th><th className="right">A pagar</th><th className="right">Resultado</th><th className="right">Margem</th></tr></thead>
                  <tbody>
                    {d.byBusiness.map((b) => (
                      <tr key={b.business}><td><BizTag value={b.business} /></td><td className="right">{money(b.receitas)}</td><td className="right">{money(b.despesas)}</td><td className="right">{money(b.receber)}</td><td className="right">{money(b.pagar)}</td><td className={`right ${b.resultado < 0 ? 'money-neg' : 'money-pos'}`}>{money(b.resultado)}</td><td className="right muted">{b.receitas ? `${Math.round((b.resultado / b.receitas) * 100)}%` : '—'}</td></tr>
                    ))}
                    <tr><td><strong>Total</strong></td><td className="right"><strong>{money(t.receitas)}</strong></td><td className="right"><strong>{money(t.despesas)}</strong></td><td className="right"><strong>{money(d.receber.total)}</strong></td><td className="right"><strong>{money(d.pagar.total)}</strong></td><td className={`right ${t.resultado < 0 ? 'money-neg' : 'money-pos'}`}><strong>{money(t.resultado)}</strong></td><td className="right muted">{margin == null ? '—' : `${margin}%`}</td></tr>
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
  const consol = business === 'grupo';
  const state = useLoad(() => api(`/office/finance/year?year=${year}${business ? `&business=${business}` : ''}${consol ? '&consolidado=1' : ''}`), [year, business, rk]);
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
                  {(!business || consol) && d.byBusiness.map((b) => <Row key={b.business} label={`Resultado ${b.label}`} values={b.resultado} cls={res} />)}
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


const KIND_OPTS = [['receita', 'Receita'], ['despesa', 'Despesa']];

/** Lançamentos do mês: filtros rápidos, totais, adicionar rápido, baixa em lote. */
function Ledger({ month, business, rk, onChanged, onlyGroup = false }) {
  const toast = useToast();
  const { user } = useAuth();
  const canAdd = can(user, 'financeiro', 'cadastrar');
  const canEdit = can(user, 'financeiro', 'editar');
  const canDel = can(user, 'financeiro', 'excluir');
  const [show, setShow] = useState(onlyGroup ? 'despesas' : 'todos');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sel, setSel] = useState(new Set());
  const [editing, setEditing] = useState(null);
  const [lrk, setLrk] = useState(0);
  const blank = { kind: 'despesa', description: '', amount: '', due_date: `${month}-${todayStr().slice(0, 7) === month ? todayStr().slice(8) : '01'}`, category: 'outros', recurring: false };
  const [quick, setQuick] = useState(blank);
  const query = { ...(business ? { business } : {}), from: `${month}-01`, to: lastDay(month) };
  // No Grupo / Ecossistema aparecem os lançamentos de todas as empresas (Gika, GFIT, Game Soul) + os do grupo.
  // Aba "Despesas do grupo": só os lançamentos do próprio Grupo / Ecossistema.
  const consol = business === 'grupo' && !onlyGroup;
  const [biz, setBiz] = useState('');
  const state = useLoad(() => (consol
    ? Promise.all(ECOSYSTEM.map((b) => data.list('finance_entries', { ...query, business: b, limit: 2000 }))).then((ls) => ls.flat())
    : data.list('finance_entries', { ...query, limit: 2000 })), [month, business, rk, lrk, onlyGroup]);
  const reload = () => { setLrk((x) => x + 1); setSel(new Set()); onChanged?.(); };
  const fail = (e) => toast(e.message, 'error');
  const today = todayStr();

  async function add(e) {
    e?.preventDefault();
    if (!quick.description.trim() || !(Number(quick.amount) > 0)) return toast('Informe descrição e valor.', 'error');
    try {
      await data.create('finance_entries', { ...quick, amount: Number(String(quick.amount).replace(',', '.')), business: business || 'grupo', paid: false });
      toast('Lançamento adicionado.');
      setQuick({ ...blank, kind: quick.kind, due_date: quick.due_date, category: quick.category });
      reload();
    } catch (err) { fail(err); }
  }
  const setPaid = (r, paid) => data.update('finance_entries', r.id, paid ? { paid: true, paid_date: today } : { paid: false, paid_date: null }).then(reload).catch(fail);
  const del = (r) => window.confirm(`Excluir "${r.description}"?`) && data.remove('finance_entries', r.id).then(reload).catch(fail);
  async function bulk(action, rows) {
    if (action === 'del' && !window.confirm(`Excluir ${rows.length} lançamento(s)?`)) return;
    try {
      for (const r of rows) {
        if (action === 'pay') await data.update('finance_entries', r.id, { paid: true, paid_date: today });
        else await data.remove('finance_entries', r.id);
      }
      toast(action === 'pay' ? `${rows.length} lançamento(s) baixado(s).` : `${rows.length} lançamento(s) excluído(s).`);
      reload();
    } catch (err) { fail(err); }
  }

  return (
    <div className="stack">
      {canAdd && <div className="card ledger-quick">
        <form className="ledger-add" onSubmit={add}>
          <div className="seg">
            {KIND_OPTS.map(([k, l]) => <button type="button" key={k} className={quick.kind === k ? `on ${k}` : ''} onClick={() => setQuick({ ...quick, kind: k, category: k === 'receita' ? 'servicos' : 'outros' })}>{l}</button>)}
          </div>
          <input placeholder="Descrição (ex.: Aluguel, Mensalidade João…)" value={quick.description} onChange={(e) => setQuick({ ...quick, description: e.target.value })} className="f-desc" />
          <input placeholder="Valor" inputMode="decimal" value={quick.amount} onChange={(e) => setQuick({ ...quick, amount: e.target.value })} className="f-val" />
          <input type="date" value={quick.due_date} onChange={(e) => setQuick({ ...quick, due_date: e.target.value })} className="f-date" />
          <select value={quick.category} onChange={(e) => setQuick({ ...quick, category: e.target.value })} className="f-cat">{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <label className="check small" title="Vira sozinho para o mês seguinte"><input type="checkbox" checked={quick.recurring} onChange={(e) => setQuick({ ...quick, recurring: e.target.checked })} /> Todo mês</label>
          <button className="btn primary" type="submit">Adicionar</button>
        </form>
      </div>}
      <Loading state={state}>
        {(all) => {
          const term = q.trim().toLowerCase();
          const rows = all
            .filter((r) => !consol || !biz || r.business === biz)
            .filter((r) => (show === 'receitas' ? r.kind === 'receita' : show === 'despesas' ? r.kind === 'despesa' : show === 'aberto' ? !r.paid : show === 'pagos' ? !!r.paid : true))
            .filter((r) => !cat || r.category === cat)
            .filter((r) => !term || `${r.description} ${r.notes || ''} ${r.student_id_label || ''}`.toLowerCase().includes(term))
            .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || '') || a.id - b.id);
          const sum = (l, k) => round2(l.filter((r) => r.kind === k).reduce((a, r) => a + Number(r.amount || 0), 0));
          const entradas = sum(rows, 'receita');
          const saidas = sum(rows, 'despesa');
          const open = rows.filter((r) => !r.paid);
          const late = open.filter((r) => r.due_date < today);
          const picked = rows.filter((r) => sel.has(r.id));
          const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
          const allOn = rows.length > 0 && rows.every((r) => sel.has(r.id));
          return (
            <div className="card flush">
              <div className="ledger-bar">
                <div className="row" style={{ flexWrap: 'wrap', gap: 6, flex: 1, minWidth: 0 }}>
                  <input type="search" className="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
                  {[['todos', 'Todos'], ['receitas', 'Receitas'], ['despesas', 'Despesas'], ['aberto', `Em aberto${open.length ? ` (${all.filter((r) => !r.paid).length})` : ''}`], ['pagos', 'Pagos']].map(([k, l]) => (
                    <button key={k} className={`chip${show === k ? ' on' : ''}`} onClick={() => setShow(k)}>{l}</button>
                  ))}
                  {consol && <select value={biz} onChange={(e) => setBiz(e.target.value)} style={{ width: 'auto' }}><option value="">Todas as empresas</option>{BUSINESSES.filter(([k]) => ECOSYSTEM.includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
                  <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ width: 'auto' }}><option value="">Todas as categorias</option>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  {canAdd && <RecurringButton month={month} onDone={reload} />}
                  <SheetTools entity="finance_entries" query={query} fixed={business ? { business } : {}} onImported={reload} />
                  {canAdd && <button className="btn" onClick={() => setEditing({ business: business || 'grupo', due_date: `${month}-01` })}>+ Completo</button>}
                </div>
              </div>
              <div className="ledger-totals">
                <span>Entradas <strong className="money-pos">{money(entradas)}</strong></span>
                <span>Saídas <strong className="money-neg">{money(saidas)}</strong></span>
                <span>Saldo <strong className={entradas - saidas < 0 ? 'money-neg' : 'money-pos'}>{money(entradas - saidas)}</strong></span>
                <span>Em aberto <strong>{money(open.reduce((a, r) => a + Number(r.amount || 0) * (r.kind === 'receita' ? 1 : -1), 0))}</strong> <span className="muted">({open.length})</span></span>
                {late.length > 0 && <span className="money-neg">⚠ {late.length} atrasado(s)</span>}
                <span className="muted" style={{ marginLeft: 'auto' }}>{rows.length} lançamento(s)</span>
              </div>
              {picked.length > 0 && (
                <div className="ledger-bulk">
                  <strong>{picked.length} selecionado(s)</strong>
                  <span>{money(sum(picked, 'receita') - sum(picked, 'despesa'))}</span>
                  {canEdit && <button className="btn sm primary" onClick={() => bulk('pay', picked.filter((r) => !r.paid))} disabled={!picked.some((r) => !r.paid)}>Dar baixa (pago/recebido)</button>}
                  {canDel && <button className="btn sm ghost danger" onClick={() => bulk('del', picked)}>Excluir</button>}
                  <button className="btn sm ghost" onClick={() => setSel(new Set())}>Limpar seleção</button>
                </div>
              )}
              {rows.length === 0 ? <div className="empty">Nenhum lançamento {show !== 'todos' || cat || term ? 'com esses filtros' : 'neste mês'}.</div> : (
                <div className="table-wrap">
                  <table className="table ledger">
                    <thead><tr>
                      <th style={{ width: 28 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.id)))} aria-label="Selecionar todos" /></th>
                      <th>Data</th><th>Descrição</th><th className="right">Valor</th><th>Situação</th><th />
                    </tr></thead>
                    <tbody>
                      {rows.map((r) => {
                        const isLate = !r.paid && r.due_date < today;
                        const isToday = !r.paid && r.due_date === today;
                        const rec = r.kind === 'receita';
                        return (
                          <tr key={r.id} className={`${isLate ? 'late' : ''} ${sel.has(r.id) ? 'picked' : ''}`}>
                            <td><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label="Selecionar" /></td>
                            <td style={{ whiteSpace: 'nowrap' }}>{br(r.due_date).slice(0, 5)}<div className="small muted">{['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(r.due_date + 'T12:00:00').getDay()]}</div></td>
                            <td className="clickable" style={{ cursor: 'pointer' }} onClick={() => setEditing(r)}>
                              <div>{r.description}</div>
                              <div className="small muted">
                                {optionLabel(CATS, r.category) || 'Sem categoria'}
                                {r.recurring ? ' · 🔁 todo mês' : ''}
                                {r.student_id_label ? ` · aluno: ${r.student_id_label}` : ''}
                                {(!business || consol) && <> · <BizTag value={r.business} /></>}
                              </div>
                            </td>
                            <td className={`right ${rec ? 'money-pos' : 'money-neg'}`} style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{rec ? '+' : '−'} {money(r.amount)}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {r.paid ? (
                                <button className="status ok" title="Clique para desfazer a baixa" disabled={!canEdit} onClick={() => window.confirm('Desfazer a baixa deste lançamento?') && setPaid(r, false)}>✓ {rec ? 'Recebido' : 'Pago'}{r.paid_date ? ` ${br(r.paid_date).slice(0, 5)}` : ''}</button>
                              ) : (
                                <button className={`status ${isLate ? 'late' : isToday ? 'today' : 'open'}`} title="Clique para dar baixa" disabled={!canEdit} onClick={() => setPaid(r, true)}>
                                  {isLate ? 'Atrasado' : isToday ? 'Vence hoje' : rec ? 'A receber' : 'A pagar'}{canEdit ? ' · dar baixa' : ''}
                                </button>
                              )}
                            </td>
                            <td className="actions" style={{ whiteSpace: 'nowrap' }}>
                              {canEdit && <button className="btn sm ghost" title="Editar" onClick={() => setEditing(r)}>✎</button>}
                              {canDel && <button className="btn sm ghost danger" title="Excluir" aria-label="Excluir" onClick={() => del(r)}><TrashIcon /></button>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        }}
      </Loading>
      {editing && <EntityForm entity="finance_entries" initial={editing} fixed={business && !consol ? { business } : {}} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} onDeleted={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

function RecurringButton({ month, onDone }) {
  const toast = useToast();
  async function run() {
    try {
      const r = await api('/office/finance/recurring', { method: 'POST', body: { month } });
      toast(r.created ? `${r.created} lançamento(s) recorrente(s) trazido(s).` : 'Nenhum recorrente novo para trazer.');
      onDone();
    } catch (e) { toast(e.message, 'error'); }
  }
  return <button className="btn" onClick={run} title="A virada é automática todo dia 1º. Use para trazer agora os recorrentes do mês anterior.">🔁 Trazer recorrentes</button>;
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

/** Transfere despesas em aberto do Pessoal para Dívidas (agrupa as de mesma descrição). */
function ImportDebts({ onClose, onDone }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState({});
  const state = useLoad(() => data.list('finance_entries', { business: 'pessoal', kind: 'despesa', limit: 5000 }), []);
  return (
    <Loading state={state}>
      {(rows) => {
        const open = rows.filter((r) => r.kind === 'despesa' && !r.paid);
        const groups = Object.values(open.reduce((a, r) => {
          const k = (r.description || '').trim().toLowerCase();
          (a[k] = a[k] || { key: k, title: (r.description || '').trim(), items: [] }).items.push(r);
          return a;
        }, {})).map((g) => ({ ...g, total: round2(g.items.reduce((a, r) => a + (r.amount || 0), 0)), dates: g.items.map((r) => r.due_date).sort() }))
          .sort((a, b) => b.total - a.total);
        const chosen = groups.filter((g) => sel[g.key]);
        const all = groups.length && chosen.length === groups.length;
        const go = async () => {
          if (!chosen.length) return;
          if (!window.confirm(`Transferir ${chosen.length} despesa(s) para Dívidas?\n\nCada uma vira uma dívida sem data limite, e os lançamentos em aberto saem das despesas (para não contar duas vezes).`)) return;
          setBusy(true);
          try {
            for (const g of chosen) {
              const notes = `Transferida das despesas do Pessoal. ${g.items.length > 1 ? `${g.items.length} lançamentos, de ${br(g.dates[0])} a ${br(g.dates[g.dates.length - 1])}.` : `Vencimento original: ${br(g.dates[0])}.`}${g.items.map((r) => r.notes).filter(Boolean).length ? `\n${g.items.map((r) => r.notes).filter(Boolean).join('\n')}` : ''}`;
              await data.create('debts', { business: 'pessoal', title: g.title || 'Dívida', kind: 'outros', total: g.total, paid_amount: 0, priority: 'media', status: 'aberta', notes });
              for (const r of g.items) await data.remove('finance_entries', r.id);
            }
            toast(`${chosen.length} dívida(s) criada(s) a partir das despesas.`);
            onDone();
          } catch (e) { toast(e.message, 'error'); setBusy(false); }
        };
        return (
          <Modal title="Trazer das despesas do Pessoal" onClose={onClose} wide footer={<>
            <button className="btn" onClick={onClose}>Cancelar</button>
            <button className="btn primary" disabled={!chosen.length || busy} onClick={go}>{busy ? 'Transferindo…' : `Transferir ${chosen.length || ''} para Dívidas`}</button>
          </>}>
            <p className="muted small" style={{ marginTop: 0 }}>Aparecem as despesas do Pessoal que ainda estão <strong>em aberto</strong> (não pagas). As de mesma descrição viram uma dívida só, com o valor somado. As já pagas ficam nos lançamentos.</p>
            {!groups.length ? <div className="empty">Nenhuma despesa em aberto no Pessoal.</div> : (
              <div className="table-wrap"><table className="table">
                <thead><tr>
                  <th style={{ width: 32 }}><input type="checkbox" checked={!!all} onChange={() => setSel(all ? {} : Object.fromEntries(groups.map((g) => [g.key, true])))} /></th>
                  <th>Despesa</th><th>Lançamentos</th><th className="right">Valor</th>
                </tr></thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.key} onClick={() => setSel({ ...sel, [g.key]: !sel[g.key] })} style={{ cursor: 'pointer' }}>
                      <td><input type="checkbox" checked={!!sel[g.key]} readOnly /></td>
                      <td><strong>{g.title || '(sem descrição)'}</strong><div className="small muted">{optionLabel(CATS, g.items[0].category) || 'Sem categoria'}</div></td>
                      <td className="small">{g.items.length > 1 ? `${g.items.length}× · ${br(g.dates[0])} a ${br(g.dates[g.dates.length - 1])}` : br(g.dates[0])}</td>
                      <td className="right money-neg" style={{ whiteSpace: 'nowrap' }}>{money(g.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </Modal>
        );
      }}
    </Loading>
  );
}

// Converte "1.234,56", "350,00", "350.5" ou "R$ 350" em número.
const parseMoney = (v) => {
  let t = String(v || '').replace(/[^\d.,]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return round2(Number(t));
};

/** Registrar pagamento de uma dívida: lança um pagamento novo ou liga um lançamento já pago. */
function PayDebt({ debt: d, onClose, onDone }) {
  const toast = useToast();
  const left = round2((d.total || 0) - (d.paid_amount || 0));
  const [mode, setMode] = useState('novo');
  const [value, setValue] = useState(d.monthly ? String(Math.min(d.monthly, left)).replace('.', ',') : '');
  const [date, setDate] = useState(todayStr());
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const recent = useLoad(() => data.list('finance_entries', { business: 'pessoal', kind: 'despesa', limit: 5000 })
    .then((rows) => rows.filter((e) => e.paid && !e.debt_id && !/^Pagamento: /.test(e.description || '')).sort((a, b) => (b.paid_date || b.due_date).localeCompare(a.paid_date || a.due_date)).slice(0, 60)), []);
  const save = async () => {
    try {
      setBusy(true);
      let val;
      if (mode === 'novo') {
        val = parseMoney(value);
        if (!(val > 0)) { setBusy(false); return toast('Informe o valor pago.', 'error'); }
        await data.create('finance_entries', { business: 'pessoal', kind: 'despesa', debt_id: d.id, description: `Pagamento: ${d.title}`, category: 'outros', amount: val, due_date: date, paid: true, paid_date: date, recurring: false });
      } else {
        const e = (recent.data || []).find((x) => String(x.id) === String(pick));
        if (!e) { setBusy(false); return toast('Escolha o lançamento que você já pagou.', 'error'); }
        val = round2(e.amount);
        await data.update('finance_entries', e.id, { debt_id: d.id });
      }
      const paidAmount = round2((d.paid_amount || 0) + val);
      await data.update('debts', d.id, { paid_amount: paidAmount, status: paidAmount >= (d.total || 0) ? 'quitada' : d.status });
      toast(paidAmount >= (d.total || 0) ? `🎉 "${d.title}" quitada!` : `Pagamento de ${money(val)} registrado.`);
      onDone();
    } catch (e) { toast(e.message, 'error'); setBusy(false); }
  };
  return (
    <Modal title={`Pagamento — ${d.title}`} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Cancelar</button>
      <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Registrar pagamento'}</button>
    </>}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="small">Falta pagar: <strong className="money-neg">{money(left)}</strong></div>
        <div className="seg">
          <button className={mode === 'novo' ? 'on' : ''} onClick={() => setMode('novo')}>Lançar pagamento</button>
          <button className={mode === 'ligar' ? 'on' : ''} onClick={() => setMode('ligar')}>Já marquei como pago nas despesas</button>
        </div>
        {mode === 'novo' ? (
          <div className="form-grid">
            <label className="field">Valor pago (R$)
              <input autoFocus inputMode="decimal" value={value} placeholder="Ex.: 350,00" onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
            </label>
            <label className="field">Data do pagamento<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <div className="field full"><button type="button" className="btn sm" onClick={() => setValue(String(left).replace('.', ','))}>Paguei tudo ({money(left)})</button></div>
            <div className="muted small full">O pagamento entra como despesa paga nos Lançamentos do Pessoal.</div>
          </div>
        ) : (
          <Loading state={recent}>
            {(rows) => rows.length ? (
              <label className="field">Qual lançamento pago é desta dívida?
                <select value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">Escolha…</option>
                  {rows.map((e) => <option key={e.id} value={e.id}>{br(e.paid_date || e.due_date)} · {e.description} · {money(e.amount)}</option>)}
                </select>
                <span className="muted small">O valor desse lançamento é descontado da dívida. Nada é lançado de novo.</span>
              </label>
            ) : <div className="empty">Nenhuma despesa paga do Pessoal para ligar. Use "Lançar pagamento".</div>}
          </Loading>
        )}
      </div>
    </Modal>
  );
}

/** Pessoal: dívidas e empréstimos, com plano de ação e sem data limite obrigatória. */
const DEBT_KIND = Object.fromEntries(ENTITIES.debts.fields.find((f) => f.name === 'kind').options);
const PRIO = { alta: ['Alta', 'danger'], media: ['Média', 'warn'], baixa: ['Baixa', ''] };
function Debts() {
  const { user } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [importing, setImporting] = useState(false);
  const state = useLoad(() => Promise.all([
    data.list('debts', { business: 'pessoal', limit: 500 }),
    data.list('finance_entries', { business: 'pessoal', kind: 'despesa', limit: 5000 }),
  ]).then(([debts, entries]) => {
    // Pagamentos de cada dívida: ligados pelo campo da dívida ou, nos antigos, pela descrição "Pagamento: …".
    const pays = entries.filter((e) => e.kind === 'despesa' && e.paid && (e.debt_id || /^Pagamento: /.test(e.description || '')));
    const of = (d) => pays.filter((e) => e.debt_id === d.id || (!e.debt_id && e.description === `Pagamento: ${d.title}`)).sort((a, b) => (b.paid_date || b.due_date).localeCompare(a.paid_date || a.due_date));
    return debts.map((d) => ({ ...d, payments: of(d) }));
  }), []);
  const canEdit = can(user, 'financeiro', 'editar');
  const [paying, setPaying] = useState(null);
  const pay = (d) => setPaying(d);
  return (
    <Loading state={state}>
      {(rows) => {
        const open = rows.filter((d) => d.status !== 'quitada');
        const done = rows.filter((d) => d.status === 'quitada');
        // Já pago e total contam também as dívidas quitadas; "falta" só as em aberto.
        const total = round2(rows.reduce((a, d) => a + (d.total || 0), 0));
        const pago = round2(rows.reduce((a, d) => a + Math.min(d.paid_amount || 0, d.total || 0), 0));
        const falta = round2(open.reduce((a, d) => a + Math.max(0, (d.total || 0) - (d.paid_amount || 0)), 0));
        const mensal = round2(open.reduce((a, d) => a + (d.monthly || 0), 0));
        const list = showDone ? done : open;
        return (
          <div className="stack" style={{ gap: 16 }}>
            <div className="kpi-row">
              <Kpi label="Falta pagar" value={money(falta)} tone={falta > 0 ? 'danger' : ''} sub={`${open.length} dívida(s) em aberto`} />
              <Kpi label="Já pago" value={money(pago)} tone={pago > 0 ? 'ok' : ''} sub={total ? `${Math.round((pago / total) * 100)}% do total${done.length ? ` · ${done.length} quitada(s)` : ''}` : '—'} />
              <Kpi label="Total das dívidas" value={money(total)} sub="em aberto + quitadas" />
              <Kpi label="Pagando por mês" value={money(mensal)} sub={mensal && falta ? `~${Math.ceil(falta / mensal)} mês(es) para quitar tudo` : 'defina em cada dívida'} />
            </div>
            <div className="card">
              <div className="spread" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0 }}>Dívidas e empréstimos</h2>
                <div className="row" style={{ gap: 8 }}>
                  <div className="seg">
                    <button className={!showDone ? 'on' : ''} onClick={() => setShowDone(false)}>Em aberto ({open.length})</button>
                    <button className={showDone ? 'on' : ''} onClick={() => setShowDone(true)}>Quitadas ({done.length})</button>
                  </div>
                  {can(user, 'financeiro', 'cadastrar') && can(user, 'financeiro', 'excluir') && <button className="btn" onClick={() => setImporting(true)}>⇄ Trazer das despesas</button>}
                  {can(user, 'financeiro', 'cadastrar') && <button className="btn primary" onClick={() => setEditing({ business: 'pessoal', status: 'aberta', priority: 'media', kind: 'emprestimo', paid_amount: 0 })}>＋ Nova dívida</button>}
                </div>
              </div>
              <p className="muted small" style={{ margin: '6px 0 12px' }}>Anote o que deve, para quem e como pretende pagar. A data para quitar é opcional. Em <strong>＋ Pagamento</strong>, o valor é descontado da dívida e entra como despesa paga nos lançamentos do Pessoal.</p>
              {!list.length ? <div className="empty">{showDone ? 'Nenhuma dívida quitada ainda.' : 'Nenhuma dívida em aberto. 🎉'}</div> : (
                <div className="debt-list">
                  {list.map((d) => {
                    const left = round2((d.total || 0) - (d.paid_amount || 0));
                    const pct = d.total ? Math.round(((d.paid_amount || 0) / d.total) * 100) : 0;
                    const months = d.monthly && left > 0 ? Math.ceil(left / d.monthly) : null;
                    const late = d.target_date && d.status !== 'quitada' && d.target_date < todayStr();
                    return (
                      <div key={d.id} className={`debt-card ${d.status === 'quitada' ? 'done' : ''}`}>
                        <div className="spread" style={{ alignItems: 'flex-start', gap: 10 }}>
                          <div style={{ minWidth: 0 }}>
                            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                              <strong>{d.title}</strong>
                              <span className="badge">{DEBT_KIND[d.kind] || 'Outros'}</span>
                              {d.status !== 'quitada' && PRIO[d.priority] && <span className={`badge ${PRIO[d.priority][1]}`}>Prioridade {PRIO[d.priority][0].toLowerCase()}</span>}
                              {d.status === 'quitada' && <span className="badge ok">✓ Quitada</span>}
                            </div>
                            <div className="small muted">{d.creditor ? `Com: ${d.creditor} · ` : ''}{d.target_date ? <span className={late ? 'money-neg' : ''}>Quitar até {br(d.target_date)}{late ? ' (passou da data)' : ''}</span> : 'Sem data limite'}{months ? ` · no ritmo de ${money(d.monthly)}/mês: ~${months} mês(es)` : ''}</div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div className="small muted">falta</div>
                            <strong className={left > 0 ? 'money-neg' : 'money-pos'} style={{ fontSize: 18 }}>{money(Math.max(0, left))}</strong>
                          </div>
                        </div>
                        <div style={{ margin: '8px 0 4px' }}><Progress value={pct} /></div>
                        <div className="small muted">Pago {money(d.paid_amount || 0)} de {money(d.total || 0)} ({pct}%)</div>
                        {d.plan && <div className="debt-plan"><strong>Plano de ação:</strong> {d.plan}</div>}
                        {(d.payments.length > 0 || (d.paid_amount || 0) > 0) && (() => {
                          const logged = round2(d.payments.reduce((a, e) => a + (e.amount || 0), 0));
                          const before = round2((d.paid_amount || 0) - logged);
                          return (
                            <details className="debt-pays" open={d.payments.length > 0 && d.payments.length <= 3}>
                              <summary>✓ Já pago: <strong>{money(d.paid_amount || 0)}</strong>{d.payments.length ? ` · ${d.payments.length} pagamento(s)` : ''}</summary>
                              <ul>
                                {d.payments.map((e) => <li key={e.id}><span>{br(e.paid_date || e.due_date)}</span><strong className="money-pos">{money(e.amount)}</strong></li>)}
                                {before > 0 && <li className="muted"><span>Pago antes de cadastrar a dívida</span><strong>{money(before)}</strong></li>}
                              </ul>
                            </details>
                          );
                        })()}
                        <div className="row" style={{ gap: 6, marginTop: 10, justifyContent: 'flex-end' }}>
                          {d.status !== 'quitada' && canEdit && <button className="btn sm primary" onClick={() => pay(d)}>＋ Pagamento</button>}
                          {canEdit && <button className="btn sm" onClick={() => setEditing(d)}>✎ Editar</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {(() => {
              const all = rows.flatMap((d) => d.payments.map((e) => ({ ...e, debt: d.title }))).sort((a, b) => (b.paid_date || b.due_date).localeCompare(a.paid_date || a.due_date));
              if (!all.length) return null;
              return (
                <div className="card">
                  <div className="spread"><h2 style={{ margin: 0 }}>O que já foi pago</h2><strong className="money-pos">{money(all.reduce((a, e) => a + (e.amount || 0), 0))}</strong></div>
                  <div className="table-wrap" style={{ marginTop: 10 }}><table className="table">
                    <thead><tr><th>Data</th><th>Dívida</th><th className="right">Valor pago</th></tr></thead>
                    <tbody>{all.map((e) => <tr key={e.id}><td>{br(e.paid_date || e.due_date)}</td><td>{e.debt}</td><td className="right money-pos" style={{ whiteSpace: 'nowrap' }}>{money(e.amount)}</td></tr>)}</tbody>
                  </table></div>
                </div>
              );
            })()}
            {paying && <PayDebt debt={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); state.reload(); }} />}
            {importing && <ImportDebts onClose={() => setImporting(false)} onDone={() => { setImporting(false); state.reload(); }} />}
            {editing && <EntityForm entity="debts" initial={editing} fixed={{ business: 'pessoal' }} title={editing.id ? 'Editar dívida' : 'Nova dívida / empréstimo'} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} onDeleted={() => { setEditing(null); state.reload(); }} />}
          </div>
        );
      }}
    </Loading>
  );
}

/** Assinaturas que a empresa paga (sistemas, IA, hospedagem…): custo por mês e por ano, próximas cobranças e registro do pagamento. */
function Subscriptions({ business }) {
  const { user } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [show, setShow] = useState('ativas');
  const [rk, setRk] = useState(0);
  const state = useLoad(() => Promise.all([data.list('subscriptions', { business, limit: 1000 }), api(`/office/subscriptions/status?business=${business}`)]), [business, rk]);
  const [syncing, setSyncing] = useState(false);
  async function sync() {
    setSyncing(true);
    try {
      const r = await api('/office/subscriptions/sync', { method: 'POST', body: { business } });
      toast(r.created ? `${r.created} assinatura(s) trazida(s) das despesas.` : 'Nenhuma assinatura nova nas despesas desta empresa.');
      setRk((x) => x + 1);
    } catch (e) { toast(e.message, 'error'); } finally { setSyncing(false); }
  }
  const canAdd = can(user, 'financeiro', 'cadastrar');
  const canEdit = can(user, 'financeiro', 'editar');
  const today = todayStr();
  const in7 = new Date(Date.parse(today) + 7 * 864e5).toISOString().slice(0, 10);
  const perMonth = (r) => (r.amount || 0) / (CYCLE_MONTHS[r.cycle] || 1);
  async function pay(r) {
    if (!window.confirm(`Registrar o pagamento de ${r.name} (${money(r.amount)}) da cobrança de ${br(r.next_charge || today)}?`)) return;
    try {
      const x = await api(`/office/subscriptions/${r.id}/pay`, { method: 'POST' });
      toast(x.used_existing ? 'Baixa dada na despesa que já estava lançada. Próxima cobrança atualizada.' : 'Pagamento lançado nas despesas. Próxima cobrança atualizada.');
      setRk((k) => k + 1);
    } catch (e) { toast(e.message, 'error'); }
  }
  return (
    <Loading state={state}>
      {([rows, stat]) => {
        const active = rows.filter((r) => r.status === 'ativa');
        const mes = round2(active.reduce((a, r) => a + perMonth(r), 0));
        const soon = active.filter((r) => r.next_charge && r.next_charge <= in7);
        const late = soon.filter((r) => r.next_charge < today);
        const list = show === 'ativas' ? active : show === 'outras' ? rows.filter((r) => r.status !== 'ativa') : rows;
        const byType = SUBSCRIPTION_TYPES.map(([k, l]) => [l, round2(active.filter((r) => r.category === k).reduce((a, r) => a + perMonth(r), 0))]).filter(([, v]) => v > 0);
        return (
          <div className="stack" style={{ gap: 16 }}>
            <div className="kpi-row">
              <Kpi label="Custo por mês" value={money(mes)} sub={`${active.length} assinatura(s) ativa(s)`} />
              <Kpi label="Custo por ano" value={money(round2(mes * 12))} sub="anuais e semestrais já divididas" />
              <Kpi label="Cobram nos próximos 7 dias" value={soon.length} tone={late.length ? 'danger' : soon.length ? 'warn' : ''} sub={late.length ? `${late.length} com a data já passada` : money(round2(soon.reduce((a, r) => a + (r.amount || 0), 0)))} />
              <Kpi label="Pausadas ou canceladas" value={rows.length - active.length} />
            </div>
            <div className="card">
              <div className="spread" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0 }}>Assinaturas pagas</h2>
                <div className="row" style={{ gap: 8 }}>
                  <div className="seg">
                    <button className={show === 'ativas' ? 'on' : ''} onClick={() => setShow('ativas')}>Ativas ({active.length})</button>
                    <button className={show === 'outras' ? 'on' : ''} onClick={() => setShow('outras')}>Pausadas / canceladas ({rows.length - active.length})</button>
                    <button className={show === 'todas' ? 'on' : ''} onClick={() => setShow('todas')}>Todas</button>
                  </div>
                  {canAdd && <button className="btn" disabled={syncing} onClick={sync} title="Cria uma assinatura para cada despesa da categoria Ferramentas / assinaturas que ainda não está aqui">⇄ Trazer das despesas</button>}
                  {canAdd && <button className="btn primary" onClick={() => setEditing({ business, status: 'ativa', cycle: 'mensal', category: 'sistemas', payment_method: 'cartao' })}>＋ Nova assinatura</button>}
                </div>
              </div>
              <p className="muted small" style={{ margin: '6px 0 12px' }}>Sistemas, apps e serviços que a empresa paga todo mês ou todo ano. Ligadas às despesas da categoria <strong>Ferramentas / assinaturas</strong> pelo nome. Em <strong>Paguei</strong>, a despesa do mês recebe a baixa (ou é lançada, se ainda não existir) e a próxima cobrança avança sozinha.</p>
              {!list.length ? <div className="empty">{show === 'ativas' ? 'Nenhuma assinatura ativa cadastrada. Clique em ＋ Nova assinatura.' : 'Nada aqui.'}</div> : (
                <div className="table-wrap"><table className="table">
                  <thead><tr><th>Serviço</th><th>Tipo</th><th>Cobrança</th><th style={{ textAlign: 'right' }}>Valor</th><th style={{ textAlign: 'right' }}>Por mês</th><th>Próxima cobrança</th><th>Este mês</th><th>Último pagamento</th><th>Situação</th><th></th></tr></thead>
                  <tbody>
                    {list.map((r) => {
                      const due = r.status === 'ativa' && r.next_charge;
                      const tone = due && r.next_charge < today ? 'txt-danger' : due && r.next_charge <= in7 ? 'txt-warn' : '';
                      return (
                        <tr key={r.id} className={canEdit ? 'clickable' : ''} onClick={canEdit ? () => setEditing(r) : undefined}>
                          <td><strong>{r.name}</strong>{business === 'grupo' && r.business !== 'grupo' ? <> <BizTag value={r.business} /></> : null}<div className="small muted">{[optionLabel(ENTITIES.subscriptions.fields.find((f) => f.name === 'payment_method').options, r.payment_method), r.card].filter(Boolean).join(' · ')}</div>{r.notes && <div className="small muted">{r.notes}</div>}</td>
                          <td className="small">{optionLabel(SUBSCRIPTION_TYPES, r.category)}</td>
                          <td className="small">{optionLabel(SUBSCRIPTION_CYCLES, r.cycle)}</td>
                          <td style={{ textAlign: 'right' }}>{money(r.amount)}</td>
                          <td style={{ textAlign: 'right' }} className="muted">{money(round2(perMonth(r)))}</td>
                          <td className={tone}>{r.next_charge ? br(r.next_charge) : '—'}</td>
                          <td>{(() => { const m = stat[r.id]?.month_state; return m === 'pago' ? <span className="badge ok">Pago</span> : m === 'em_aberto' ? <span className="badge warn">Em aberto</span> : <span className="muted small">sem lançamento</span>; })()}</td>
                          <td className="small">{stat[r.id]?.last_paid ? <>{br(stat[r.id].last_paid)}<div className="muted">{money(stat[r.id].last_amount)}</div></> : <span className="muted">—</span>}</td>
                          <td><span className={`badge ${r.status === 'ativa' ? 'ok' : r.status === 'pausada' ? 'warn' : ''}`}>{optionLabel(ENTITIES.subscriptions.fields.find((f) => f.name === 'status').options, r.status)}</span></td>
                          <td style={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                            {r.status === 'ativa' && canAdd && <button className="btn sm" onClick={() => pay(r)}>✓ Paguei</button>}
                            {r.url && <a className="btn sm ghost" href={/^https?:/i.test(r.url) ? r.url : `https://${r.url}`} target="_blank" rel="noreferrer" title="Abrir o site">↗</a>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table></div>
              )}
              {byType.length > 1 && (
                <div className="small muted" style={{ marginTop: 10 }}>Por mês, por tipo: {byType.map(([l, v]) => `${l} ${money(v)}`).join(' · ')}</div>
              )}
            </div>
            {editing && <EntityForm entity="subscriptions" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} onDeleted={() => { setEditing(null); setRk((x) => x + 1); }} />}
          </div>
        );
      }}
    </Loading>
  );
}

export default function Finance() {
  const { user } = useAuth();
  const [business, setBusiness] = useBusiness();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [tab0, setTab] = useState('resumo');
  const tab = tab0 === 'despesas_grupo' && business !== 'grupo' ? 'resumo' : tab0;
  const [year, setYear] = useState(Number(todayStr().slice(0, 4)));
  const [rk] = useState(0);
  // Aberto pelo menu de uma empresa (?empresa=…&so=1): só aquela empresa, sem trocar para as outras.
  const [sp] = useSearchParams();
  const only = sp.get('so') === '1' && ['gika', 'gfit', 'gamesoul'].includes(business);
  return (
    <div>
      <PageHead title={only ? `Financeiro — ${BUSINESSES.find((b) => b[0] === business)?.[1] || ''}` : 'Financeiro'} sub={only ? 'Receitas, despesas e resultado desta empresa.' : 'Receitas, despesas e resultado de cada empresa e do pessoal.'}>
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
      {!only && <BusinessTabs value={business} onChange={setBusiness} />}
      <Tabs tabs={[['resumo', 'Resumo do mês'], ['lancamentos', 'Lançamentos'], ...(business === 'grupo' ? [['despesas_grupo', 'Despesas / Grupo']] : []), ['anual', 'Visão do ano'], ...(can(user, 'programas') && business === 'gika' ? [['planos', 'Planos e preços']] : []), ...(business === 'pessoal' ? [['dividas', 'Dívidas e empréstimos']] : []), ['assinaturas', 'Assinaturas pagas'], ['anotacoes', 'Anotações']]} value={tab} onChange={setTab} />
      {tab === 'planos' && business === 'gika' && <Plans />}
      {tab === 'resumo' && <Summary month={month} business={business} rk={rk} />}
      {tab === 'anual' && <Annual year={year} business={business} rk={rk} />}
      {tab === 'lancamentos' && <Ledger month={month} business={business} rk={rk} />}
      {tab === 'despesas_grupo' && business === 'grupo' && <Ledger key="so-grupo" month={month} business="grupo" rk={rk} onlyGroup />}
      {tab === 'dividas' && business === 'pessoal' && <Debts />}
      {tab === 'assinaturas' && <Subscriptions key={business} business={business} />}
      {tab === 'anotacoes' && <NotesBoard business={business} areas={['financeiro']} title="Anotações financeiras" />}
    </div>
  );
}

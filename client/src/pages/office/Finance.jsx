import { useState } from 'react';
import { can, useAuth } from '../../auth.js';
import { api, br, data, todayStr } from '../../api.js';
import { EntityForm, EntityTable, Kpi, Loading, PageHead, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import { BarChart, DoughnutChart } from '../../components/Charts.jsx';
import { BizTag, BusinessTabs, NotesBoard, money, useBusiness } from '../../components/office.jsx';
import { ENTITIES, optionLabel } from '@shared/schema.js';

const CATS = ENTITIES.finance_entries.fields.find((f) => f.name === 'category').options;
const lastDay = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`;
};

function Summary({ month, business, rk }) {
  const state = useLoad(() => api(`/office/finance?month=${month}${business ? `&business=${business}` : ''}`), [month, business, rk]);
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const run = (p) => p.then(state.reload).catch((e) => toast(e.message, 'error'));
  const edit = (id) => data.get('finance_entries', id).then(setEditing).catch((e) => toast(e.message, 'error'));
  const del = (x) => window.confirm(`Excluir o lançamento "${x.description}"?`) && run(data.remove('finance_entries', x.id));
  return (
    <>
    {editing && <EntityForm entity="finance_entries" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} onDeleted={() => { setEditing(null); state.reload(); }} />}
    <Loading state={state}>
      {(d) => (
        <div className="stack" style={{ gap: 16 }}>
          <div className="kpi-row">
            <Kpi label="Receitas" value={money(d.totals.receitas)} sub={`recebido ${money(d.totals.recebido)}`} />
            <Kpi label="Despesas" value={money(d.totals.despesas)} sub={`pago ${money(d.totals.pago)}`} />
            <Kpi label="Resultado" value={money(d.totals.resultado)} tone={d.totals.resultado < 0 ? 'danger' : ''} />
            <Kpi label="Em atraso" value={d.overdue.length} sub={money(d.overdue.reduce((a, x) => a + x.amount, 0))} tone={d.overdue.length ? 'danger' : ''} />
            <Kpi label="Vencem em 15 dias" value={d.upcoming.length} sub={money(d.upcoming.reduce((a, x) => a + x.amount, 0))} tone={d.upcoming.length ? 'warn' : ''} />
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
          {!business && (
            <div className="card">
              <h2>Por empresa</h2>
              <table className="table">
                <thead><tr><th>Empresa</th><th className="right">Receitas</th><th className="right">Despesas</th><th className="right">Resultado</th></tr></thead>
                <tbody>
                  {d.byBusiness.map((b) => (
                    <tr key={b.business}><td><BizTag value={b.business} /></td><td className="right">{money(b.receitas)}</td><td className="right">{money(b.despesas)}</td><td className={`right ${b.resultado < 0 ? 'money-neg' : ''}`}>{money(b.resultado)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(d.overdue.length > 0 || d.upcoming.length > 0) && (
            <div className="card">
              <h2>Contas em aberto</h2>
              <table className="table">
                <thead><tr><th>Vencimento</th><th>Empresa</th><th>Descrição</th><th>Tipo</th><th className="right">Valor</th><th /></tr></thead>
                <tbody>
                  {[...d.overdue.map((x) => ({ ...x, late: true })), ...d.upcoming].map((x) => (
                    <tr key={x.id}><td className={x.late ? 'money-neg' : ''}>{br(x.due_date)}{x.late ? ' (atrasado)' : ''}</td><td><BizTag value={x.business} /></td><td>{x.description}</td><td>{x.kind === 'receita' ? 'A receber' : 'A pagar'}</td><td className="right">{money(x.amount)}</td>
                      <td className="actions">
                        <button className="btn sm" onClick={() => run(data.update('finance_entries', x.id, { paid: true, paid_date: todayStr() }))}>{x.kind === 'receita' ? 'Recebido' : 'Pago'}</button>
                        <button className="btn sm ghost" onClick={() => edit(x.id)}>Editar</button>
                        <button className="btn sm ghost danger" onClick={() => del(x)}>Excluir</button>
                      </td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Loading>
    </>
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
  const [rk, setRk] = useState(0);
  const toast = useToast();
  const params = { ...(business ? { business } : {}), from: `${month}-01`, to: lastDay(month) };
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
      <PageHead title="Financeiro" sub="Receitas, despesas e resultado de cada empresa e do pessoal. Todo dia 1º os lançamentos que repetem todo mês passam sozinhos para o mês novo — é só ajustar o necessário.">
        <label className="row small">Mês <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} style={{ width: 'auto' }} /></label>
      </PageHead>
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['resumo', 'Resumo'], ['lancamentos', 'Lançamentos do mês'], ...(can(user, 'programas') && business === 'gika' ? [['planos', 'Planos e preços']] : []), ['anotacoes', 'Anotações']]} value={tab} onChange={setTab} />
      {tab === 'planos' && business === 'gika' && <Plans />}
      {tab === 'resumo' && <Summary month={month} business={business} rk={rk} />}
      {tab === 'lancamentos' && (
        <EntityTable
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
      )}
      {tab === 'anotacoes' && <NotesBoard business={business} areas={['financeiro']} title="Anotações financeiras" />}
    </div>
  );
}

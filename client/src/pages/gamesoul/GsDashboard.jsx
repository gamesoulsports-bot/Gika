import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GS_CHANNELS, GS_ORDER_STATUS, optionLabel } from '@shared/schema.js';
import { api, br, todayStr } from '../../api.js';
import { Badge, Kpi, Loading, PageHead, useLoad } from '../../components/ui.jsx';
import { BarChart, DoughnutChart } from '../../components/Charts.jsx';
import { money } from '../../components/office.jsx';

export default function GsDashboard() {
  const nav = useNavigate();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const state = useLoad(() => api(`/office/gamesoul?month=${month}`), [month]);
  return (
    <div>
      <PageHead title="Painel Game Soul Sports" sub="Vendas, canais, produtos mais vendidos, estoque e pedidos a enviar.">
        <label className="row small">Mês <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} style={{ width: 'auto' }} /></label>
      </PageHead>
      <Loading state={state}>
        {(d) => (
          <div className="stack" style={{ gap: 18 }}>
            <div className="kpi-row">
              <Kpi label="Faturamento do mês" value={money(d.kpis.revenue)} sub={`${d.kpis.orders} pedido(s) · ${d.kpis.items} item(ns)`} onClick={() => nav('/gamesoul-pedidos')} />
              <Kpi label="Ticket médio" value={money(d.kpis.ticket)} />
              <Kpi label="Lucro bruto" value={money(d.kpis.gross_profit)} sub={`margem ${d.kpis.margin}% (após custo, frete e taxas)`} tone={d.kpis.gross_profit < 0 ? 'danger' : ''} />
              <Kpi label="Pedidos a enviar" value={d.kpis.to_ship} tone={d.kpis.to_ship ? 'warn' : ''} onClick={() => nav('/gamesoul-pedidos')} />
              <Kpi label="Estoque crítico" value={d.kpis.low_stock} sub="produtos no mínimo ou abaixo" tone={d.kpis.low_stock ? 'danger' : ''} onClick={() => nav('/gamesoul-produtos')} />
              {d.finance && <Kpi label="Resultado financeiro" value={money(d.finance.resultado)} sub="lançamentos do Financeiro" tone={d.finance.resultado < 0 ? 'danger' : ''} onClick={() => nav('/financeiro?empresa=gamesoul')} />}
            </div>
            <div className="grid g2">
              <div className="card">
                <h2>Faturamento — 6 meses</h2>
                <BarChart labels={d.series.map((s) => s.month.slice(5) + '/' + s.month.slice(2, 4))} series={[{ label: 'Faturamento', data: d.series.map((s) => s.revenue) }]} />
              </div>
              <div className="card">
                <h2>Vendas por canal</h2>
                <DoughnutChart items={d.byChannel.map((c) => ({ label: optionLabel(GS_CHANNELS, c.channel), value: c.v }))} />
              </div>
            </div>
            <div className="grid g3">
              <div className="card">
                <h2>Mais vendidos no mês</h2>
                {d.topProducts.length ? d.topProducts.map((p) => <div key={p.id} className="spread small" style={{ padding: '3px 0' }}><span>{p.name}</span><span><strong>{p.q}</strong> un · {money(p.v)}</span></div>) : <div className="muted">Nenhuma venda no mês.</div>}
              </div>
              <div className="card">
                <h2>Pedidos a enviar</h2>
                {d.toShip.length ? d.toShip.map((o) => <div key={o.id} className="spread small" style={{ padding: '3px 0' }}><span>{br(o.date)} — {o.customer} · {o.product}</span><Badge value={o.status}>{optionLabel(GS_ORDER_STATUS, o.status)}</Badge></div>) : <div className="muted">Nada pendente de envio.</div>}
              </div>
              <div className="card">
                <h2>Estoque crítico</h2>
                {d.lowStock.length ? d.lowStock.map((p) => <div key={p.id} className="spread small" style={{ padding: '3px 0' }}><span>{p.name}{p.sku ? ` (${p.sku})` : ''}</span><span className="money-neg">{p.stock ?? 0} / mín. {p.min_stock ?? 0}</span></div>) : <div className="muted">Estoque em dia.</div>}
              </div>
            </div>
          </div>
        )}
      </Loading>
    </div>
  );
}

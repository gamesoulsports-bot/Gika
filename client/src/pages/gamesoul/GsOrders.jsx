import { useState } from 'react';
import { data, todayStr } from '../../api.js';
import { EntityForm, Loading, PageHead, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import { money } from '../../components/office.jsx';
import { GS_CHANNELS, GS_ORDER_STATUS, GS_RETURN_REASONS, GS_RETURN_STATUS, optionLabel } from '@shared/schema.js';

const NEXT = { novo: ['pago', 'Marcar pago'], pago: ['enviado', 'Marcar enviado'], enviado: ['entregue', 'Marcar entregue'] };
const STEPS = GS_RETURN_STATUS.filter(([k]) => k !== 'recusada');
const OPEN = ['aberta', 'aguardando', 'recebida'];
const addDays = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const brDate = (d) => (d ? d.split('-').reverse().join('/') : '—');

function Steps({ status }) {
  if (status === 'recusada') return <span className="badge red">Recusada</span>;
  const idx = STEPS.findIndex(([k]) => k === status);
  return (
    <div className="rt-steps">
      {STEPS.map(([k, l], i) => <span key={k} className={i < idx ? 'd' : i === idx ? 'c' : ''} title={l}>{i + 1}. {l}</span>)}
    </div>
  );
}

function Deadline({ r }) {
  if (!r.deadline || !OPEN.includes(r.status)) return null;
  const days = Math.round((new Date(`${r.deadline}T12:00:00Z`) - new Date(`${todayStr()}T12:00:00Z`)) / 864e5);
  return <span className={`small ${days < 0 ? 'rt-late' : days <= 2 ? 'rt-warn' : 'muted'}`}>{days < 0 ? `prazo vencido há ${-days} dia(s)` : days === 0 ? 'prazo vence hoje' : `faltam ${days} dia(s) do prazo`}</span>;
}

function Returns({ rk, onEdit, onNew }) {
  const year = todayStr().slice(0, 4);
  const month = todayStr().slice(0, 7);
  const state = useLoad(() => Promise.all([data.list('gs_returns', { limit: 500 }), data.list('gs_orders', { from: `${year}-01-01`, limit: 2000 })]), [rk]);
  return (
    <Loading state={state}>
      {([rets, orders]) => {
        const open = rets.filter((r) => OPEN.includes(r.status));
        const doneYear = rets.filter((r) => r.status === 'resolvida' && r.opened_at.startsWith(year));
        const yearRets = rets.filter((r) => r.opened_at.startsWith(year));
        const rate = orders.length ? (yearRets.length / orders.length) * 100 : 0;
        const refunded = rets.filter((r) => r.status === 'resolvida' && r.resolution === 'reembolso' && (r.updated_at || '').startsWith(month)).reduce((s, r) => s + (Number(r.refund_amount) || 0), 0);
        const reasons = GS_RETURN_REASONS.map(([k, l]) => [l, rets.filter((r) => r.reason === k).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
        const max = Math.max(1, ...reasons.map(([, n]) => n));
        return (
          <div className="stack">
            <div className="spread"><span className="small muted">Clique numa troca para editar. O PDF é o formulário pronto para imprimir ou enviar ao cliente.</span><button className="btn primary" onClick={onNew}>+ Nova troca / devolução</button></div>
            <div className="rt-kpis">
              <div><b>{open.length}</b><span>em aberto</span></div>
              <div><b>{doneYear.length}</b><span>resolvidas no ano</span></div>
              <div><b>{rate.toFixed(1).replace('.', ',')}%</b><span>taxa de devolução no ano</span></div>
              <div><b>{money(refunded)}</b><span>reembolsado no mês</span></div>
            </div>
            <div className="rt-grid">
              <div className="card">
                {!rets.length && <div className="empty">Nenhuma troca ou devolução. Use o botão "Troca / devolução" no pedido.</div>}
                {rets.map((r) => (
                  <div key={r.id} className="rt-row" onClick={() => onEdit(r)}>
                    <div className="grow">
                      <div><b>{r.customer}</b> · {optionLabel([['troca', 'Troca'], ['devolucao', 'Devolução'], ['garantia', 'Garantia']], r.kind)} · {optionLabel(GS_RETURN_REASONS, r.reason)} <span className="small muted">· aberta em {brDate(r.opened_at)}</span></div>
                      <Steps status={r.status} />
                    </div>
                    <Deadline r={r} />
                    <a className="btn sm" href={`/api/gs-returns/${r.id}/pdf`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Baixar PDF</a>
                  </div>
                ))}
              </div>
              <div className="card">
                <h3 style={{ margin: '0 0 8px' }}>Motivos mais comuns</h3>
                {!reasons.length && <div className="small muted">Ainda sem dados.</div>}
                {reasons.map(([l, n]) => <div key={l} className="rt-bar"><i style={{ width: `${(n / max) * 100}%` }} /><span>{l} ({n})</span></div>)}
              </div>
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

const ORDER_STEPS = [['novo', 'Novo'], ['pago', 'Pago'], ['enviado', 'Enviado'], ['entregue', 'Entregue']];
function OrderSteps({ status }) {
  if (['cancelado', 'devolvido', 'em_troca'].includes(status)) return <span className={`badge ${status === 'em_troca' ? '' : 'red'}`}>{optionLabel(GS_ORDER_STATUS, status)}</span>;
  const idx = ORDER_STEPS.findIndex(([k]) => k === status);
  return <div className="rt-steps">{ORDER_STEPS.map(([k, l], i) => <span key={k} className={i < idx ? 'd' : i === idx ? 'c' : ''}>{i + 1}. {l}</span>)}</div>;
}

function Orders({ rk, rets, onEdit, onNew, onAdvance, onReturn }) {
  const year = todayStr().slice(0, 4);
  const month = todayStr().slice(0, 7);
  const [st, setSt] = useState('');
  const state = useLoad(() => Promise.all([data.list('gs_orders', { from: `${year}-01-01`, limit: 2000 }), data.list('gs_products', { limit: 500 })]), [rk]);
  return (
    <Loading state={state}>
      {([orders, products]) => {
        const pname = (id) => products.find((p) => p.id === id)?.name || '—';
        const valid = orders.filter((o) => !['cancelado', 'devolvido'].includes(o.status));
        const mon = valid.filter((o) => (o.date || '').startsWith(month));
        const revenue = mon.reduce((s, o) => s + (Number(o.total) || 0), 0);
        const toShip = orders.filter((o) => ['novo', 'pago'].includes(o.status)).length;
        const channels = GS_CHANNELS.map(([k, l]) => [l, valid.filter((o) => o.channel === k).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
        const max = Math.max(1, ...channels.map(([, n]) => n));
        const list = st ? orders.filter((o) => o.status === st) : orders;
        return (
          <div className="stack">
            <div className="spread"><span className="small muted">Clique num pedido para editar. O PDF é o pedido pronto para conferir, imprimir ou enviar ao cliente.</span><button className="btn primary" onClick={onNew}>+ Novo pedido</button></div>
            <div className="rt-kpis">
              <div><b>{toShip}</b><span>a enviar (novos e pagos)</span></div>
              <div><b>{mon.length}</b><span>pedidos no mês</span></div>
              <div><b>{money(revenue)}</b><span>faturado no mês</span></div>
              <div><b>{money(mon.length ? revenue / mon.length : 0)}</b><span>ticket médio no mês</span></div>
            </div>
            <div className="rt-grid">
              <div className="card">
                <div className="chips" style={{ marginBottom: 8 }}>
                  {[['', 'Todos'], ...GS_ORDER_STATUS].map(([k, l]) => <button key={k} className={`chip ${st === k ? 'on' : ''}`} onClick={() => setSt(k)}>{l}{k ? ` (${orders.filter((o) => o.status === k).length})` : ''}</button>)}
                </div>
                {!list.length && <div className="empty">Nenhum pedido{st ? ' nesta situação' : ' neste ano'}. Use o botão "+ Novo pedido".</div>}
                {list.map((o) => {
                  const t = rets.find((x) => x.order_id === o.id);
                  return (
                    <div key={o.id} className="rt-row" onClick={() => onEdit(o)}>
                      <div className="grow">
                        <div><b>{o.customer}</b> · {pname(o.product_id)} × {o.quantity} · {optionLabel(GS_CHANNELS, o.channel)} <span className="small muted">· {brDate(o.date)}</span></div>
                        <OrderSteps status={o.status} />
                      </div>
                      <b>{money(o.total)}</b>
                      <div className="row" style={{ gap: 6 }} onClick={(e) => e.stopPropagation()}>
                        {NEXT[o.status] && <button className="btn sm" onClick={() => onAdvance(o)}>{NEXT[o.status][1]}</button>}
                        {['pago', 'enviado', 'entregue', 'em_troca'].includes(o.status) && <button className="btn sm rt-btn" onClick={() => onReturn(o)}>{o.status === 'em_troca' ? 'Ver troca' : 'Troca / devolução'}</button>}
                        <a className="btn sm" href={`/api/gs-orders/${o.id}/pdf`} target="_blank" rel="noreferrer">Baixar PDF</a>
                        {t && <a className="btn sm" href={`/api/gs-returns/${t.id}/pdf`} target="_blank" rel="noreferrer">PDF da troca</a>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="card">
                <h3 style={{ margin: '0 0 8px' }}>Canais que mais vendem</h3>
                {!channels.length && <div className="small muted">Ainda sem dados.</div>}
                {channels.map(([l, n]) => <div key={l} className="rt-bar"><i style={{ width: `${(n / max) * 100}%` }} /><span>{l} ({n})</span></div>)}
              </div>
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

export default function GsOrders() {
  const toast = useToast();
  const [tab, setTab] = useState('pedidos');
  const [form, setForm] = useState(null);
  const [order, setOrder] = useState(null);
  const [rk, setRk] = useState(0);
  const retState = useLoad(() => data.list('gs_returns', { limit: 500 }), [rk]);
  const rets = Array.isArray(retState.data) ? retState.data : [];
  const openCount = rets.filter((r) => OPEN.includes(r.status)).length;
  const startReturn = (o) => {
    const existing = rets.find((r) => r.order_id === o.id && r.status !== 'resolvida' && r.status !== 'recusada');
    setForm(existing || { order_id: o.id, customer: o.customer, quantity: o.quantity, opened_at: todayStr(), deadline: addDays(todayStr(), 7), status: 'aberta' });
  };
  return (
    <div>
      <PageHead title="Pedidos Game Soul" sub="Pedidos de todos os canais. O estoque do produto é baixado automaticamente (e devolvido se o pedido for cancelado)." />
      <Tabs tabs={[['pedidos', 'Pedidos'], ['trocas', `Trocas e devoluções${openCount ? ` (${openCount})` : ''}`]]} value={tab} onChange={setTab} />
      {tab === 'pedidos' && <Orders rk={rk} rets={rets} onEdit={setOrder} onNew={() => setOrder({})} onReturn={startReturn}
        onAdvance={(o) => data.update('gs_orders', o.id, { status: NEXT[o.status][0] }).then(() => setRk((x) => x + 1)).catch((e) => toast(e.message, 'error'))} />}
      {tab === 'trocas' && <Returns rk={rk} onEdit={setForm} onNew={() => setForm({ opened_at: todayStr(), deadline: addDays(todayStr(), 7), status: 'aberta' })} />}
      {form?.id && <div className="rt-pdf-float"><a className="btn" href={`/api/gs-returns/${form.id}/pdf`} target="_blank" rel="noreferrer">Baixar PDF do formulário</a></div>}
      {order && <EntityForm entity="gs_orders" initial={order} onClose={() => setOrder(null)} onSaved={() => { setOrder(null); setRk((x) => x + 1); toast('Pedido salvo.'); }} onDeleted={() => { setOrder(null); setRk((x) => x + 1); }} />}
      {order?.id && <div className="rt-pdf-float"><a className="btn" href={`/api/gs-orders/${order.id}/pdf`} target="_blank" rel="noreferrer">Baixar PDF do pedido</a></div>}
      {form && <EntityForm entity="gs_returns" initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); setRk((x) => x + 1); toast('Troca / devolução salva.'); }} />}
    </div>
  );
}

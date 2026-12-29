import { useState } from 'react';
import { data, todayStr } from '../../api.js';
import { EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import { money } from '../../components/office.jsx';
import { GS_RETURN_REASONS, GS_RETURN_STATUS, optionLabel } from '@shared/schema.js';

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

export default function GsOrders() {
  const toast = useToast();
  const [tab, setTab] = useState('pedidos');
  const [form, setForm] = useState(null);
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
      {tab === 'pedidos' && (
        <EntityTable entity="gs_orders" createLabel="Novo pedido" reloadKey={rk} params={{ from: `${todayStr().slice(0, 4)}-01-01` }}
          columns={['date', 'customer', 'channel', 'product_id', 'quantity', { name: 'total', label: 'Total', render: (r) => money(r.total) }, 'status']}
          rowActions={(r, reload) => (
            <>
              {NEXT[r.status] && <button className="btn sm" onClick={() => data.update('gs_orders', r.id, { status: NEXT[r.status][0] }).then(reload).catch((e) => toast(e.message, 'error'))}>{NEXT[r.status][1]}</button>}
              {['pago', 'enviado', 'entregue', 'em_troca'].includes(r.status) && <button className="btn sm rt-btn" onClick={() => startReturn(r)}>{r.status === 'em_troca' ? 'Ver troca' : 'Troca / devolução'}</button>}
              {(() => { const t = rets.find((x) => x.order_id === r.id); return t ? <a className="btn sm" href={`/api/gs-returns/${t.id}/pdf`} target="_blank" rel="noreferrer">PDF</a> : null; })()}
            </>
          )} />
      )}
      {tab === 'trocas' && <Returns rk={rk} onEdit={setForm} onNew={() => setForm({ opened_at: todayStr(), deadline: addDays(todayStr(), 7), status: 'aberta' })} />}
      {form?.id && <div className="rt-pdf-float"><a className="btn" href={`/api/gs-returns/${form.id}/pdf`} target="_blank" rel="noreferrer">Baixar PDF do formulário</a></div>}
      {form && <EntityForm entity="gs_returns" initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); setRk((x) => x + 1); toast('Troca / devolução salva.'); }} />}
    </div>
  );
}

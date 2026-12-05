import { data, todayStr } from '../../api.js';
import { EntityTable, PageHead, useToast } from '../../components/ui.jsx';
import { money } from '../../components/office.jsx';

const NEXT = { novo: ['pago', 'Marcar pago'], pago: ['enviado', 'Marcar enviado'], enviado: ['entregue', 'Marcar entregue'] };

export default function GsOrders() {
  const toast = useToast();
  return (
    <div>
      <PageHead title="Pedidos Game Soul" sub="Pedidos de todos os canais. O estoque do produto é baixado automaticamente (e devolvido se o pedido for cancelado)." />
      <EntityTable entity="gs_orders" createLabel="Novo pedido" params={{ from: `${todayStr().slice(0, 4)}-01-01` }}
        columns={['date', 'customer', 'channel', 'product_id', 'quantity', { name: 'total', label: 'Total', render: (r) => money(r.total) }, 'status']}
        rowActions={(r, reload) => NEXT[r.status] && (
          <button className="btn sm" onClick={() => data.update('gs_orders', r.id, { status: NEXT[r.status][0] }).then(reload).catch((e) => toast(e.message, 'error'))}>{NEXT[r.status][1]}</button>
        )} />
    </div>
  );
}

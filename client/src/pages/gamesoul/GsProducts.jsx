import { EntityTable, PageHead } from '../../components/ui.jsx';
import { money } from '../../components/office.jsx';

export default function GsProducts() {
  return (
    <div>
      <PageHead title="Produtos e estoque" sub="Catálogo da Game Soul com custo, preço, margem e estoque." />
      <EntityTable entity="gs_products" createLabel="Novo produto"
        columns={['sku', 'name', 'category', { name: 'cost', label: 'Custo', render: (r) => (r.cost != null ? money(r.cost) : '—') }, { name: 'price', label: 'Preço', render: (r) => money(r.price) },
          { name: 'margin', label: 'Margem', render: (r) => (r.price && r.cost != null ? `${Math.round(((r.price - r.cost) / r.price) * 100)}%` : '—') },
          { name: 'stock', label: 'Estoque', render: (r) => <span className={(r.stock ?? 0) <= (r.min_stock ?? 0) ? 'money-neg' : ''}>{r.stock ?? 0}{(r.stock ?? 0) <= (r.min_stock ?? 0) ? ' ⚠' : ''}</span> }, 'status']} />
    </div>
  );
}

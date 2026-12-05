import { EntityTable, PageHead } from '../../components/ui.jsx';
import { money } from '../../components/office.jsx';

export default function GfitCustomers() {
  return (
    <div>
      <PageHead title="Assinantes GFIT" sub="Profissionais e empresas que usam a plataforma, com plano, valor e renovação." />
      <EntityTable entity="gfit_customers" createLabel="Novo assinante"
        columns={['name', 'email', 'plan', { name: 'amount', label: 'Valor/mês', render: (r) => (r.amount != null ? money(r.amount) : '—') }, 'status', 'start_date', 'renewal_date']} />
    </div>
  );
}

import { useState } from 'react';
import { EntityTable, PageHead, Tabs } from '../../components/ui.jsx';
import { money } from '../../components/office.jsx';

export default function GfitCustomers() {
  const [tab, setTab] = useState('personais');
  return (
    <div>
      <PageHead title="Assinantes GFIT" sub="Personais que usam a plataforma e os alunos de cada um." />
      <Tabs tabs={[['personais', 'Personais (assinantes)'], ['alunos', 'Alunos da plataforma']]} value={tab} onChange={setTab} />
      {tab === 'personais' && (
        <EntityTable entity="gfit_customers" createLabel="Novo personal"
          columns={['name', 'cref', 'email', 'plan', { name: 'amount', label: 'Valor/mês', render: (r) => (r.amount != null ? money(r.amount) : '—') }, 'status', 'start_date', { name: 'students_count', label: 'Alunos' }]} />
      )}
      {tab === 'alunos' && <EntityTable entity="gfit_students" createLabel="Novo aluno" />}
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, optionLabel } from '@shared/schema.js';
import { EntityTable, PageHead } from '../components/ui.jsx';

export default function Students() {
  const nav = useNavigate();
  const [archived, setArchived] = useState(false);
  return (
    <div>
      <PageHead title="Alunos" sub="Cadastro, classificação e acesso ao perfil individual de cada aluno." />
      <EntityTable
        entity="students"
        params={archived ? {} : { exclude_status: 'arquivado' }}
        onRowClick={(r) => nav(`/alunos/${r.id}`)}
        canEdit={false}
        canDelete={false}
        columns={[
          'full_name',
          { name: 'category', label: 'Classificação', render: (r) => optionLabel(CATEGORIES, r.category) },
          'program_id', 'phone', 'start_date', 'contract_end_date', 'status',
        ]}
        toolbar={
          <label className="check small">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Mostrar arquivados
          </label>
        }
        createLabel="Novo aluno"
      />
    </div>
  );
}

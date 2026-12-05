import { Navigate } from 'react-router-dom';
import { data } from '../../api.js';
import { EntityTable, useToast } from '../../components/ui.jsx';
import { NotesBoard } from '../../components/office.jsx';

export const OPERATIONAL_TABS = [['operacional', 'Operacional'], ['comercial', 'Comercial'], ['produto', 'Produto'], ['tarefas_op', 'Tarefas da operação']];

export function OperationalTab({ tab, business }) {
  const toast = useToast();
  const bp = business ? { business } : {};
  if (tab === 'operacional') return <NotesBoard business={business} areas={['operacional', 'geral']} title="Operacional" />;
  if (tab === 'comercial') return <NotesBoard business={business} areas={['comercial']} title="Comercial" />;
  if (tab === 'produto') return <NotesBoard business={business} areas={['produto']} title="Produto" />;
  return (
    <EntityTable entity="tasks" params={{ ...bp, area: 'operacional' }} fixed={bp} defaultFilters={{ status: 'pendente' }} createLabel="Nova tarefa"
      rowActions={(r, reload) => r.status === 'pendente' && <button className="btn sm" onClick={() => data.update('tasks', r.id, { status: 'concluida' }).then(reload).catch((e) => toast(e.message, 'error'))}>Concluir</button>} />
  );
}

// Endereço antigo: agora é uma aba de Processos.
export default function Operational() {
  return <Navigate to="/processos?tab=operacional" replace />;
}

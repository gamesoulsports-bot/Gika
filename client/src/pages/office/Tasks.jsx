import { data } from '../../api.js';
import { EntityTable, PageHead, useToast } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, useBusiness } from '../../components/office.jsx';

export default function Tasks() {
  const [business, setBusiness] = useBusiness();
  const toast = useToast();
  const params = business ? { business } : {};
  return (
    <div>
      <PageHead title="Tarefas" sub="Tarefas de todas as empresas, com prazo, prioridade e responsável." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <EntityTable
        entity="tasks"
        params={params}
        fixed={business ? { business } : {}}
        defaultFilters={{ status: 'pendente' }}
        createLabel="Nova tarefa"
        columns={[...(business ? [] : [{ name: 'business', label: 'Empresa', render: (r) => <BizTag value={r.business} /> }]), 'title', 'due_date', 'priority', 'status', 'responsible']}
        rowActions={(r, reload) =>
          r.status === 'pendente' && (
            <button className="btn sm" onClick={() => data.update('tasks', r.id, { status: 'concluida' }).then(reload).catch((e) => toast(e.message, 'error'))}>Concluir</button>
          )
        }
      />
    </div>
  );
}

import { useSearchParams } from 'react-router-dom';
import { data } from '../../api.js';
import { Checklists } from '../Processes.jsx';
import { EntityTable, PageHead, Tabs, useToast } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, useBusiness } from '../../components/office.jsx';

export default function Tasks() {
  const [business, setBusiness] = useBusiness();
  const toast = useToast();
  const params = business ? { business } : {};
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'tarefas';
  const setTab = (t) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }); };
  return (
    <div>
      <PageHead title="Tarefas e checklists" sub="Tarefas e rotinas (checklists diários, semanais e mensais) de todas as empresas." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['tarefas', 'Tarefas'], ['checklists', 'Checklists']]} value={tab} onChange={setTab} />
      {tab === 'checklists' && <Checklists business={business} />}
      {tab === 'tarefas' && <EntityTable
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
      />}
    </div>
  );
}

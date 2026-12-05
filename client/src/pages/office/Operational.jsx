import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { data } from '../../api.js';
import { EntityTable, PageHead, Tabs, useToast } from '../../components/ui.jsx';
import { BusinessTabs, NotesBoard, useBusiness } from '../../components/office.jsx';
import { useAuth, can } from '../../auth.js';

export default function Operational() {
  const [business, setBusiness] = useBusiness();
  const [tab, setTab] = useState('painel');
  const nav = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const bp = business ? { business } : {};
  return (
    <div>
      <PageHead title="Operacional & Comercial" sub="Operação, comercial e produto de cada empresa.">
        {can(user, 'crm') && <button className="btn" onClick={() => nav('/crm')}>CRM da Gika</button>}
        {can(user, 'processos') && <button className="btn" onClick={() => nav('/processos')}>Processos e checklists</button>}
      </PageHead>
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['painel', 'Operacional'], ['comercial', 'Comercial'], ['produto', 'Produto'], ['tarefas', 'Tarefas da operação']]} value={tab} onChange={setTab} />
      {tab === 'painel' && <NotesBoard business={business} areas={['operacional', 'geral']} title="Operacional" />}
      {tab === 'comercial' && <NotesBoard business={business} areas={['comercial']} title="Comercial" />}
      {tab === 'produto' && <NotesBoard business={business} areas={['produto']} title="Produto" />}
      {tab === 'tarefas' && (
        <EntityTable entity="tasks" params={{ ...bp, area: 'operacional' }} fixed={bp} defaultFilters={{ status: 'pendente' }} createLabel="Nova tarefa"
          rowActions={(r, reload) => r.status === 'pendente' && <button className="btn sm" onClick={() => data.update('tasks', r.id, { status: 'concluida' }).then(reload).catch((e) => toast(e.message, 'error'))}>Concluir</button>} />
      )}
    </div>
  );
}

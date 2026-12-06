import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, data } from '../../api.js';
import { EntityForm, EntityTable, Loading, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import { NotesBoard } from '../../components/office.jsx';

export const OPERATIONAL_TABS = [['operacional', 'Operacional'], ['comercial', 'Comercial'], ['produto', 'Produto'], ['tarefas_op', 'Tarefas da operação']];

const STAGES = [['venda', 'Venda'], ['pos_venda', 'Pós-venda'], ['cancelamento', 'Cancelamento']];

/** Checklists de atendimento comercial (venda, pós-venda, cancelamento) da empresa escolhida. */
function SalesChecklists({ business }) {
  const toast = useToast();
  const [stage, setStage] = useState('venda');
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => api('/checklist-runs'), [rk]);
  async function save(l, done) {
    try {
      await api(`/checklist-runs/${l.id}`, { method: 'PUT', body: { period_key: l.period_key, done } });
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="card stack" style={{ marginBottom: 16 }}>
      <div className="spread"><h2 style={{ margin: 0 }}>Checklist de atendimento</h2><button className="btn sm" onClick={() => setEditing({ business, frequency: 'atendimento', stage })}>+ Novo checklist</button></div>
      <Tabs tabs={STAGES} value={stage} onChange={setStage} />
      <Loading state={state}>
        {(lists) => {
          const mine = lists.filter((l) => l.frequency === 'atendimento' && l.business === business && (l.stage || 'venda') === stage);
          if (!mine.length) return <div className="empty">Nenhum checklist de {STAGES.find((s) => s[0] === stage)[1].toLowerCase()} para esta empresa.</div>;
          return mine.map((l) => (
            <div key={l.id} className="stack checklist" style={{ gap: 6 }}>
              <div className="spread">
                <strong>{l.name}</strong>
                <div className="row">
                  <span className="small muted">{l.done.length}/{l.items.length} concluídos</span>
                  {l.done.length > 0 && <button className="btn sm" onClick={() => save(l, [])}>Novo atendimento</button>}
                  <button className="btn sm ghost" onClick={() => setEditing(l)}>Editar</button>
                </div>
              </div>
              <div className="progress"><div style={{ width: (l.items.length ? Math.round((l.done.length / l.items.length) * 100) : 0) + '%' }} /></div>
              {l.items.map((it, i) => (
                <label key={i} className={l.done.includes(i) ? 'done' : ''}>
                  <input type="checkbox" checked={l.done.includes(i)} onChange={() => save(l, l.done.includes(i) ? l.done.filter((x) => x !== i) : [...l.done, i])} />
                  <span>{it}</span>
                </label>
              ))}
            </div>
          ));
        }}
      </Loading>
      {editing && <EntityForm entity="checklists" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export function OperationalTab({ tab, business }) {
  const toast = useToast();
  const bp = business ? { business } : {};
  if (tab === 'operacional') return <NotesBoard business={business} areas={['operacional', 'geral']} title="Operacional" />;
  if (tab === 'comercial') return <><SalesChecklists business={business} /><NotesBoard business={business} areas={['comercial']} title="Comercial" /></>;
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

import { useState } from 'react';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { br, data } from '../../api.js';
import { EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, NotesBoard, useBusiness } from '../../components/office.jsx';

const F = Object.fromEntries(ENTITIES.marketing_items.fields.map((f) => [f.name, f]));
const COLS = F.status.options;

function Board({ business }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const state = useLoad(() => data.list('marketing_items', business ? { business } : {}), [business, rk]);
  async function move(id, status) {
    try {
      await data.update('marketing_items', id, { status });
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEditing({ business: business || 'gika' })}>+ Nova ação</button></div>
      <Loading state={state}>
        {(rows) => (
          <div className="kanban">
            {COLS.map(([k, label]) => (
              <div key={k} className={`kcol ${over === k ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)} onDrop={() => { setOver(null); if (drag) move(drag, k); }}>
                <div className="spread small"><strong>{label}</strong><span className="muted">{rows.filter((r) => r.status === k).length}</span></div>
                {rows.filter((r) => r.status === k).map((r) => (
                  <div key={r.id} className="kcard" draggable onDragStart={() => setDrag(r.id)} onClick={() => setEditing(r)}>
                    <div style={{ fontWeight: 600 }}>{r.title}</div>
                    <div className="small muted">{optionLabel(F.type.options, r.type)}{r.channel ? ` · ${optionLabel(F.channel.options, r.channel)}` : ''}{r.date ? ` · ${br(r.date)}` : ''}</div>
                    {!business && <div style={{ marginTop: 4 }}><BizTag value={r.business} /></div>}
                    <select className="small" value={r.status} onClick={(e) => e.stopPropagation()} onChange={(e) => move(r.id, e.target.value)} aria-label="Mover para">
                      {COLS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Loading>
      {editing && <EntityForm entity="marketing_items" initial={editing.id ? editing : null} fixed={editing.id ? {} : business ? { business } : {}} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export default function Marketing() {
  const [business, setBusiness] = useBusiness();
  const [tab, setTab] = useState('quadro');
  const toast = useToast();
  return (
    <div>
      <PageHead title="Marketing" sub="Planejamento de conteúdo, campanhas, rotinas e links de marketing de cada empresa." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['quadro', 'Quadro'], ['lista', 'Lista'], ['tarefas', 'Tarefas de marketing'], ['anotacoes', 'Anotações e operação'], ['links', 'Links e ferramentas']]} value={tab} onChange={setTab} />
      {tab === 'quadro' && <Board business={business} />}
      {tab === 'lista' && <EntityTable entity="marketing_items" params={business ? { business } : {}} createLabel="Nova ação" />}
      {tab === 'tarefas' && (
        <EntityTable entity="tasks" params={{ ...(business ? { business } : {}), area: 'marketing' }} fixed={business ? { business } : {}} defaultFilters={{ status: 'pendente' }} createLabel="Nova tarefa"
          rowActions={(r, reload) => r.status === 'pendente' && <button className="btn sm" onClick={() => data.update('tasks', r.id, { status: 'concluida' }).then(reload).catch((e) => toast(e.message, 'error'))}>Concluir</button>} />
      )}
      {tab === 'anotacoes' && <NotesBoard business={business} areas={['marketing']} title="Anotações de marketing" />}
      {tab === 'links' && <EntityTable entity="links" params={{ ...(business ? { business } : {}), area: 'marketing' }} createLabel="Novo link" />}
    </div>
  );
}

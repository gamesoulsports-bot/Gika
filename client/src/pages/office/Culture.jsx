import { useState } from 'react';
import { ENTITIES } from '@shared/schema.js';
import { data } from '../../api.js';
import { EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, NotesBoard, useBusiness } from '../../components/office.jsx';

const SECTIONS = ENTITIES.culture_items.fields.find((f) => f.name === 'section').options;

function CultureBoard({ business }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('culture_items', business ? { business } : {}), [business, rk]);
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEditing({ business: business || 'grupo' })}>+ Novo item</button></div>
      <Loading state={state}>
        {(rows) =>
          rows.length === 0 ? (
            <div className="empty">Cadastre propósito, missão, visão, valores e regras de comunicação.</div>
          ) : (
            <div className="grid g2">
            {SECTIONS.filter(([k]) => rows.some((r) => r.section === k)).map(([k, label]) => (
              <div key={k} className="stack" style={{ gap: 8 }}>
                <h2 style={{ margin: '8px 0 0' }}>{label}</h2>
                <div className="stack" style={{ gap: 12, flex: 1 }}>
                  {rows.filter((r) => r.section === k).map((r) => (
                    <div key={r.id} className="card note" style={{ flex: 1 }}>
                      <div className="card-head" style={{ marginBottom: 6 }}>
                        <h3 style={{ margin: 0, minWidth: 0 }}>{r.title}</h3>
                        <div className="row" style={{ flexShrink: 0 }}><BizTag value={r.business} /><button className="btn sm ghost" onClick={() => setEditing(r)}>Editar</button></div>
                      </div>
                      <div className="pre">{r.content || <span className="muted">—</span>}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            </div>
          )
        }
      </Loading>
      {editing && <EntityForm entity="culture_items" initial={editing.id ? editing : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export default function Culture() {
  const [business, setBusiness] = useBusiness();
  const [tab, setTab] = useState('cultura');
  const bp = business ? { business } : {};
  return (
    <div>
      <PageHead title="Cultura & Pessoas" sub="Propósito, valores, comunicação e a equipe de todas as empresas." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['cultura', 'Cultura'], ['pessoas', 'Equipe e parceiros'], ['tarefas', 'Gestão de pessoas']]} value={tab} onChange={setTab} />
      {tab === 'cultura' && <CultureBoard business={business} />}
      {tab === 'pessoas' && <EntityTable entity="people" params={bp} createLabel="Nova pessoa" />}
      {tab === 'tarefas' && (
        <div className="stack">
          <NotesBoard business={business} areas={['pessoas']} title="Bloco de notas" />
          <EntityTable entity="tasks" params={{ ...bp, area: 'pessoas' }} fixed={bp} defaultFilters={{ status: 'pendente' }} createLabel="Nova tarefa" />
        </div>
      )}
    </div>
  );
}

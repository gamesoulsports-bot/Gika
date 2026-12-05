import { useState } from 'react';
import { ENTITIES, ROADMAP_STATUS, optionLabel } from '@shared/schema.js';
import { br } from '../../api.js';
import { Badge, EntityTable, PageHead, Tabs } from '../../components/ui.jsx';
import { Kanban, NotesBoard } from '../../components/office.jsx';

const F = Object.fromEntries(ENTITIES.product_items.fields.map((f) => [f.name, f]));

export default function GfitProduct() {
  const [tab, setTab] = useState('quadro');
  return (
    <div>
      <PageHead title="Produto GFIT" sub="Roadmap de funcionalidades, melhorias e bugs do app (web, Android e iOS)." />
      <Tabs tabs={[['quadro', 'Quadro'], ['lista', 'Lista'], ['anotacoes', 'Anotações de produto']]} value={tab} onChange={setTab} />
      {tab === 'quadro' && (
        <Kanban createLabel="+ Novo item" entity="product_items" field="status" columns={ROADMAP_STATUS}
          card={(r) => (<><div style={{ fontWeight: 600 }}>{r.title}</div><div className="row small" style={{ marginTop: 4 }}><Badge value={r.priority}>{optionLabel(F.priority.options, r.priority)}</Badge><span className="muted">{optionLabel(F.type.options, r.type)} · {optionLabel(F.platform.options, r.platform)}{r.due_date ? ` · ${br(r.due_date)}` : ''}</span></div></>)} />
      )}
      {tab === 'lista' && <EntityTable entity="product_items" createLabel="Novo item" />}
      {tab === 'anotacoes' && <NotesBoard business="gfit" areas={['produto']} title="Anotações de produto" />}
    </div>
  );
}

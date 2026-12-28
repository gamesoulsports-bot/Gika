import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ENTITIES, ROADMAP_STATUS, optionLabel } from '@shared/schema.js';
import { br } from '../../api.js';
import { Badge, EntityTable, PageHead, Tabs } from '../../components/ui.jsx';
import { Kanban, NotesBoard } from '../../components/office.jsx';

const F = Object.fromEntries(ENTITIES.product_items.fields.map((f) => [f.name, f]));
const NAMES = { gika: 'Gika Treinadora', gfit: 'GFIT Trainer', gamesoul: 'Game Soul Sports' };

/** Roadmap de ideias e melhorias de cada empresa (Gika, GFIT e Game Soul), separado por empresa. */
export default function GfitProduct() {
  const [sp] = useSearchParams();
  const business = NAMES[sp.get('empresa')] ? sp.get('empresa') : 'gfit';
  const [tab, setTab] = useState('quadro');
  const params = { business };
  const isGfit = business === 'gfit';
  return (
    <div>
      <PageHead title={`Roadmap · ${NAMES[business]}`} sub={isGfit ? 'Ideias, melhorias, funcionalidades e bugs do app (web, Android e iOS).' : 'Ideias e melhorias da empresa, da ideia até a entrega.'} />
      <Tabs tabs={[['quadro', 'Quadro'], ['lista', 'Lista'], ['anotacoes', 'Anotações']]} value={tab} onChange={setTab} />
      {tab === 'quadro' && (
        <Kanban key={business} createLabel="+ Nova ideia ou melhoria" entity="product_items" field="status" columns={ROADMAP_STATUS} params={params} newDefaults={{ business, type: isGfit ? 'funcionalidade' : 'ideia' }}
          card={(r) => (<><div style={{ fontWeight: 600 }}>{r.title}</div><div className="row small" style={{ marginTop: 4 }}><Badge value={r.priority}>{optionLabel(F.priority.options, r.priority)}</Badge><span className="muted">{optionLabel(F.type.options, r.type)}{isGfit ? ` · ${optionLabel(F.platform.options, r.platform)}` : ''}{r.due_date ? ` · ${br(r.due_date)}` : ''}</span></div></>)} />
      )}
      {tab === 'lista' && <EntityTable key={business} entity="product_items" params={params} createLabel="Nova ideia ou melhoria" />}
      {tab === 'anotacoes' && <NotesBoard key={business} business={business} areas={['produto']} title="Anotações" />}
    </div>
  );
}

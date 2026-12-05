import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { br, data } from '../../api.js';
import { EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, NotesBoard, Progress, useBusiness } from '../../components/office.jsx';

const GF = Object.fromEntries(ENTITIES.goals.fields.map((f) => [f.name, f]));

function Goals({ business }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const state = useLoad(() => data.list('goals', business ? { business } : {}), [business, rk]);
  return (
    <div className="stack">
      <div className="row">
        <button className="btn primary" onClick={() => setEditing({ business: business || 'grupo' })}>+ Nova meta</button>
        <label className="check small"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Mostrar concluídas/canceladas</label>
      </div>
      <Loading state={state}>
        {(rows) => {
          const list = rows.filter((g) => showDone || ['aberta', 'atrasada'].includes(g.status));
          if (!list.length) return <div className="empty">Nenhuma meta cadastrada.</div>;
          return GF.horizon.options.filter(([h]) => list.some((g) => g.horizon === h)).map(([h, label]) => (
            <div key={h} className="card">
              <h2>{label}</h2>
              <div className="stack" style={{ gap: 10 }}>
                {list.filter((g) => g.horizon === h).map((g) => (
                  <div key={g.id} className="clickable" onClick={() => setEditing(g)} style={{ cursor: 'pointer' }}>
                    <div className="spread small">
                      <span><BizTag value={g.business} /> <strong>{g.title}</strong>{g.target ? <span className="muted"> — {g.target}</span> : null}</span>
                      <span className="muted">{optionLabel(GF.status.options, g.status)}{g.due_date ? ` · até ${br(g.due_date)}` : ''} · {Math.round(g.progress || 0)}%</span>
                    </div>
                    <Progress value={g.progress} />
                  </div>
                ))}
              </div>
            </div>
          ));
        }}
      </Loading>
      {editing && <EntityForm entity="goals" initial={editing.id ? editing : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export default function Strategy() {
  const [business, setBusiness] = useBusiness();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'metas';
  const setTab = (t) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }); };
  const bp = business ? { business } : {};
  return (
    <div>
      <PageHead title="Estratégia" sub="Metas, planejamento, indicadores e ideias de todo o ecossistema." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['metas', 'Metas e planejamento'], ['indicadores', 'Indicadores'], ['ideias', 'Banco de ideias'], ['anotacoes', 'Anotações estratégicas']]} value={tab} onChange={setTab} />
      {tab === 'metas' && <Goals business={business} />}
      {tab === 'indicadores' && <EntityTable entity="business_kpis" params={bp} createLabel="Novo indicador" />}
      {tab === 'ideias' && <EntityTable entity="ideas" params={bp} createLabel="Nova ideia" />}
      {tab === 'anotacoes' && <NotesBoard business={business} areas={['estrategia']} title="Anotações estratégicas" />}
    </div>
  );
}

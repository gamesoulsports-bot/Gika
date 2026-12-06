import { useState } from 'react';
import { CATEGORIES, optionLabel } from '@shared/schema.js';
import { data } from '../api.js';
import { money } from '../components/office.jsx';
import { Badge, EntityForm, EntityTable, Loading, PageHead, useLoad } from '../components/ui.jsx';

export default function Programs() {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => Promise.all([data.list('programs'), data.list('students', { status: 'ativo' })]), [rk]);
  return (
    <div className="stack">
      <PageHead title="Programas e serviços" sub="Programas oferecidos, com componentes, ciclos e periodicidade de reavaliação. Novos programas podem ser cadastrados a qualquer momento." />
      <Loading state={state}>
        {([programs, students]) => (
          <div className="grid g3">
            {programs.filter((p) => p.active).map((p) => {
              const count = students.filter((s) => s.program_id === p.id).length;
              return (
                <div key={p.id} className="card stack" style={{ gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                    <h2 style={{ margin: 0, flex: 1, minWidth: 0 }}>{p.name}</h2>
                    <button className="btn sm ghost" style={{ flexShrink: 0 }} onClick={() => setEditing(p)}>Editar</button>
                  </div>
                  <div className="row">
                    <Badge tone="brand">{optionLabel(CATEGORIES, p.category)}</Badge>
                    <Badge tone="">{count} aluno(s) ativo(s)</Badge>
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>
                    {p.price != null && p.price !== '' ? money(p.price) : <button className="btn sm" onClick={() => setEditing(p)}>Informar valor</button>}
                  </div>
                  <div className="muted">{p.audience}</div>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {p.components.map((c) => <li key={c}>{c}</li>)}
                  </ul>
                  <div className="small muted">
                    Ciclos: {String(p.cycles || '').split(',').map((c) => (/^\d+$/.test(c.trim()) ? `${c.trim()} semanas` : c.trim())).join(' · ')}
                    {p.reassessment_weeks ? ` · Reavaliação a cada ${p.reassessment_weeks} semanas` : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Loading>
      <EntityTable entity="programs" title="Todos os programas" reloadKey={rk} createLabel="Novo programa" onRowClick={(r) => setEditing(r)} canEdit={false} />
      {editing && <EntityForm entity="programs" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

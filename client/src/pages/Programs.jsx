import { useState } from 'react';
import { PROGRAM_CATEGORIES, optionLabel } from '@shared/schema.js';
import { data } from '../api.js';
import { money } from '../components/office.jsx';
import { Badge, EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad } from '../components/ui.jsx';
import ServicePrograms from './ServicePrograms.jsx';

// Os planos separados em grupos: aula presencial, consultoria online e cursos.
const GROUPS = [
  ['presencial', '🏋️ Aula presencial', 'Personal no clube, na academia, em dupla e aulas avulsas.', ['presencial', 'performance', 'reabilitacao']],
  ['online', '💻 Consultoria online', 'Planos de acompanhamento a distância.', ['online']],
  ['curso', '🎓 Cursos', 'Cursos e formações (não contam como aluno de acompanhamento).', ['curso']],
];
const groupOf = (cat) => GROUPS.find((g) => g[3].includes(cat))?.[0] || 'presencial';

export default function Programs() {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [show, setShow] = useState('todos');
  const [view, setView] = useState(() => localStorage.getItem('programs_view') || 'planos');
  const pick = (v) => { setView(v); localStorage.setItem('programs_view', v); };
  const state = useLoad(() => Promise.all([data.list('programs'), data.list('students', { status: 'ativo' })]), [rk]);
  return (
    <div className="stack">
      <PageHead title="Programas e serviços" sub="Os planos que você vende (presencial, consultoria online e cursos) e os programas de serviço da metodologia Gika." />
      <Tabs tabs={[['planos', 'Planos e valores'], ['metodo', 'Programas de serviço (metodologia)']]} value={view} onChange={pick} />
      {view === 'metodo' && <ServicePrograms />}
      {view === 'planos' && <>
      <Loading state={state}>
        {([programs, students]) => {
          const active = programs.filter((p) => p.active);
          const count = (k) => active.filter((p) => groupOf(p.category) === k).length;
          return (
            <>
              <div className="seg prog-seg">
                <button className={show === 'todos' ? 'on' : ''} onClick={() => setShow('todos')}>Todos ({active.length})</button>
                {GROUPS.map(([k, t]) => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{t} ({count(k)})</button>)}
              </div>
              {GROUPS.filter(([k]) => show === 'todos' || show === k).map(([k, title, sub]) => {
                const list = active.filter((p) => groupOf(p.category) === k);
                return (
                  <section key={k} className="stack" style={{ gap: 10 }}>
                    <div className="spread prog-head">
                      <div>
                        <h2 style={{ margin: 0 }}>{title} <span className="muted small">({list.length})</span></h2>
                        <div className="muted small">{sub}</div>
                      </div>
                      <button className="btn sm" onClick={() => setEditing({ category: k === 'presencial' ? 'presencial' : k })}>+ Novo {k === 'curso' ? 'curso' : 'plano'}</button>
                    </div>
                    {list.length ? (
                      <div className="grid g3">
                        {list.map((p) => <ProgramCard key={p.id} p={p} count={students.filter((s) => s.program_id === p.id).length} onEdit={() => setEditing(p)} />)}
                      </div>
                    ) : <div className="card empty">Nenhum {k === 'curso' ? 'curso' : 'plano'} cadastrado ainda.</div>}
                  </section>
                );
              })}
            </>
          );
        }}
      </Loading>
      <EntityTable entity="programs" title="Todos os programas" reloadKey={rk} createLabel="Novo programa" onRowClick={(r) => setEditing(r)} canEdit={false} />
      </>}
      {editing && <EntityForm entity="programs" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} onDeleted={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

function ProgramCard({ p, count, onEdit }) {
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ margin: 0, flex: 1, minWidth: 0 }}>{p.name}</h2>
        <button className="btn sm ghost" style={{ flexShrink: 0 }} onClick={onEdit}>Editar</button>
      </div>
      <div className="row">
        <Badge tone="brand">{optionLabel(PROGRAM_CATEGORIES, p.category)}</Badge>
        {p.category !== 'curso' && <Badge tone="">{count} aluno(s) ativo(s)</Badge>}
        {p.service_program_id_label && <Badge tone="ok">{p.service_program_id_label}</Badge>}
      </div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>
        {p.price != null && p.price !== '' ? money(p.price) : <button className="btn sm" onClick={onEdit}>Informar valor</button>}
      </div>
      <div className="muted">{p.audience}</div>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {(p.components || []).map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className="small muted">
        Ciclos: {String(p.cycles || '').split(',').map((c) => (/^\d+$/.test(c.trim()) ? `${c.trim()} semanas` : c.trim())).join(' · ')}
        {p.reassessment_weeks ? ` · Reavaliação a cada ${p.reassessment_weeks} semanas` : ''}
      </div>
    </div>
  );
}

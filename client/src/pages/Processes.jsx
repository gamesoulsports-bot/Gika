import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { ENTITIES, optionLabel } from '@shared/schema.js';

const FREQ_OPTS = ENTITIES.processes.fields.find((f) => f.name === 'frequency').options;
import { BizTag, BusinessTabs, useBusiness } from '../components/office.jsx';
import { OPERATIONAL_TABS, OperationalTab } from './office/Operational.jsx';
import { CULTURE_TABS, CultureTab } from './office/Culture.jsx';
import { useAuth, can } from '../auth.js';
import { api, data, todayStr } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';

const FREQ_LABEL = { diario: 'Hoje', semanal: 'Esta semana', mensal: 'Este mês' };

function Checklists({ business }) {
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [rk, setRk] = useState(0);
  const state = useLoad(() => api(`/checklist-runs?date=${date}`), [date, rk]);
  const [editing, setEditing] = useState(null);
  async function toggle(l, idx) {
    const done = l.done.includes(idx) ? l.done.filter((i) => i !== idx) : [...l.done, idx];
    try {
      await api(`/checklist-runs/${l.id}`, { method: 'PUT', body: { period_key: l.period_key, done } });
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="stack">
      <div className="row">
        <span className="muted">Data de referência:</span>
        <input type="date" style={{ width: 'auto' }} value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="btn sm" onClick={() => setEditing({})}>+ Novo checklist</button>
      </div>
      <Loading state={state}>
        {(lists) => (
          <div className="grid g3">
            {lists.filter((l) => !business || l.business === business).map((l) => {
              const pct = l.items.length ? Math.round((l.done.length / l.items.length) * 100) : 0;
              return (
                <div key={l.id} className="card stack checklist" style={{ gap: 6 }}>
                  <div className="spread">
                    <h3 style={{ margin: 0 }}>{l.name} {!business && <BizTag value={l.business} />}</h3>
                    <button className="btn sm ghost" onClick={() => setEditing(l)}>Editar</button>
                  </div>
                  <div className="small muted">{FREQ_LABEL[l.frequency]} · {l.done.length}/{l.items.length} concluídos</div>
                  <div className="progress"><div style={{ width: pct + '%' }} /></div>
                  {l.items.map((it, i) => (
                    <label key={i} className={l.done.includes(i) ? 'done' : ''}>
                      <input type="checkbox" checked={l.done.includes(i)} onChange={() => toggle(l, i)} />
                      <span>{it}</span>
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </Loading>
      {editing && <EntityForm entity="checklists" initial={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

function ProcessCards({ business }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('processes', business ? { business } : {}), [rk, business]);
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEditing({})}>+ Novo processo</button></div>
      <Loading state={state}>
        {(rows) => (
          <div className="grid g2">
            {rows.map((p) => (
              <div key={p.id} className="card stack" style={{ gap: 8 }}>
                <div className="spread">
                  <h3 style={{ margin: 0 }}>{p.name} {!business && <BizTag value={p.business} />}</h3>
                  <div className="row"><Badge value={p.status}>{p.status === 'ativo' ? 'Ativo' : p.status === 'em_revisao' ? 'Em revisão' : 'Inativo'}</Badge><button className="btn sm ghost" onClick={() => setEditing(p)}>Editar</button></div>
                </div>
                <div className="muted">{p.objective}</div>
                <div className="steps">{p.steps.map((s, i) => <span key={i} className="s done">{i + 1}. {s}</span>)}</div>
                <div className="small muted">
                  Responsável: {p.owner || '—'} · Frequência: {optionLabel(FREQ_OPTS, p.frequency) || '—'} · Sistema: {p.system_used || '—'}<br />
                  Indicador: {p.indicator || '—'}{p.related_docs ? ` · Documentação: ${p.related_docs}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </Loading>
      {editing && <EntityForm entity="processes" initial={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

function Flow({ business }) {
  const state = useLoad(() => data.list('processes', business ? { business } : {}), [business]);
  return (
    <Loading state={state}>
      {(rows) => (
        <div className="stack">
          {!rows.length && <div className="empty">Cadastre processos com etapas para ver o fluxograma.</div>}
          {rows.map((p) => (
            <div key={p.id} className="card">
              <div className="spread" style={{ marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>{p.name}</h3>
                <span className="row small muted"><BizTag value={p.business} />Responsável: {p.owner || '—'}</span>
              </div>
              <div className="flow">
                <span className="node" style={{ background: 'var(--brand)', color: '#fff' }}>Início</span>
                {p.steps.map((st, i) => (
                  <span key={i} className="row" style={{ gap: 6 }}><span className="arrow">→</span><span className="node">{i + 1}. {st}</span></span>
                ))}
                <span className="arrow">→</span><span className="node" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>Concluído</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Loading>
  );
}

export default function Processes() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'processos';
  const [business, setBusiness] = useBusiness();
  const { user } = useAuth();
  if (tab === 'tarefas') return <Navigate to="/tarefas" replace />;
  const setTab = (t) => { const n = new URLSearchParams(params); n.set('tab', t); setParams(n, { replace: true }); };
  const tabs = [
    ['processos', 'Processos'], ['checklists', 'Checklists'], ['fluxograma', 'Fluxograma'],
    ...(can(user, 'operacional') ? OPERATIONAL_TABS : []),
    ...(can(user, 'cultura') ? CULTURE_TABS : []),
  ];
  const isOp = OPERATIONAL_TABS.some(([k]) => k === tab);
  const isCult = CULTURE_TABS.some(([k]) => k === tab);
  return (
    <div>
      <PageHead title="Processos, Operação & Cultura" sub="Processos, rotinas, fluxogramas, operação, comercial, produto, cultura e equipe de todas as empresas." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'processos' && <ProcessCards business={business} />}
      {tab === 'checklists' && <Checklists business={business} />}
      {tab === 'fluxograma' && <Flow business={business} />}
      {isOp && can(user, 'operacional') && <OperationalTab tab={tab} business={business} />}
      {isCult && can(user, 'cultura') && <CultureTab tab={tab} business={business} />}
    </div>
  );
}

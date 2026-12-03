import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, data, todayStr } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';

const FREQ_LABEL = { diario: 'Hoje', semanal: 'Esta semana', mensal: 'Este mês' };

function Checklists() {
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
            {lists.map((l) => {
              const pct = l.items.length ? Math.round((l.done.length / l.items.length) * 100) : 0;
              return (
                <div key={l.id} className="card stack checklist" style={{ gap: 6 }}>
                  <div className="spread">
                    <h3 style={{ margin: 0 }}>{l.name}</h3>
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

function ProcessCards() {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('processes'), [rk]);
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEditing({})}>+ Novo processo</button></div>
      <Loading state={state}>
        {(rows) => (
          <div className="grid g2">
            {rows.map((p) => (
              <div key={p.id} className="card stack" style={{ gap: 8 }}>
                <div className="spread">
                  <h3 style={{ margin: 0 }}>{p.name}</h3>
                  <div className="row"><Badge value={p.status}>{p.status === 'ativo' ? 'Ativo' : p.status === 'em_revisao' ? 'Em revisão' : 'Inativo'}</Badge><button className="btn sm ghost" onClick={() => setEditing(p)}>Editar</button></div>
                </div>
                <div className="muted">{p.objective}</div>
                <div className="steps">{p.steps.map((s, i) => <span key={i} className="s done">{i + 1}. {s}</span>)}</div>
                <div className="small muted">
                  Responsável: {p.owner || '—'} · Frequência: {p.frequency || '—'} · Sistema: {p.system_used || '—'}<br />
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

export default function Processes() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'processos';
  const toast = useToast();
  return (
    <div>
      <PageHead title="Processos operacionais" sub="Processos padronizados, rotinas recorrentes e tarefas da operação." />
      <Tabs tabs={[['processos', 'Processos'], ['checklists', 'Checklists'], ['tarefas', 'Tarefas']]} value={tab} onChange={(t) => setParams({ tab: t })} />
      {tab === 'processos' && <ProcessCards />}
      {tab === 'checklists' && <Checklists />}
      {tab === 'tarefas' && (
        <EntityTable entity="tasks" defaultFilters={{ status: 'pendente' }} createLabel="Nova tarefa"
          rowActions={(r, reload) => r.status === 'pendente' && (
            <button className="btn sm" onClick={() => data.update('tasks', r.id, { status: 'concluida' }).then(reload).catch((e) => toast(e.message, 'error'))}>Concluir</button>
          )} />
      )}
    </div>
  );
}

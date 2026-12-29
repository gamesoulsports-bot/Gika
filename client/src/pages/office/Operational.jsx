import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, data } from '../../api.js';
import { EntityForm, Loading, Tabs, useLoad, useToast, TrashIcon } from '../../components/ui.jsx';
import { NotesBoard } from '../../components/office.jsx';

export const OPERATIONAL_TABS = [['operacional', 'Operacional'], ['comercial', 'Checklist comercial'], ['tarefas_op', 'Checklist operacional']];

const STAGES = [['venda', 'Venda'], ['pos_venda', 'Pós-venda'], ['cancelamento', 'Cancelamento']];

/** Checklists de atendimento comercial (venda, pós-venda, cancelamento) da empresa escolhida. */
function SalesChecklists({ business }) {
  return (
    <ChecklistBoard business={business} title="Checklist de atendimento" tabs={STAGES} initialTab="venda"
      match={(l, t) => l.frequency === 'atendimento' && (l.stage || 'venda') === t}
      defaults={(t) => ({ frequency: 'atendimento', stage: t })} manualReset
      empty={(t) => `Nenhum checklist de ${STAGES.find((s) => s[0] === t)[1].toLowerCase()} para esta empresa.`} />
  );
}

// As rotinas (diária/semanal/mensal) ficam em Escritório 360 → Checklists; aqui só os checklists de operação, cada um com aba própria.
const isRoutine = (l) => /rotina/i.test(l.name || '');
const shortName = (n) => String(n || '').replace(/^.*?\s[—-]\s/, '');
const fmt = (d) => d.split('-').reverse().slice(0, 2).join('/');
/** Tarefas diárias e semanais da operação: marcadas no período e reiniciadas sozinhas no dia/semana seguinte. */
function RoutineChecklists({ business }) {
  return (
    <ChecklistBoard business={business} title="Checklist operacional" initialTab="diario"
      tabs={(lists) => [...lists.filter((l) => (!business || l.business === business) && l.frequency !== 'atendimento' && !isRoutine(l)).map((l) => [`id:${l.id}`, shortName(l.name)])]}
      match={(l, t) => t.startsWith('id:') && l.id === Number(t.slice(3))}
      defaults={(t) => ({ frequency: t.startsWith('id:') ? 'diario' : t })}
      periodLabel={(l) => ({ diario: 'Hoje · reinicia amanhã', mensal: 'Este mês · reinicia no dia 1º', trimestral: 'Este trimestre · reinicia no próximo trimestre' }[l.frequency] || `Semana de ${fmt(l.period_key.slice(1))} · reinicia na segunda`)}
      empty={() => 'Nenhum checklist de operação para esta empresa ainda. Use "+ Novo checklist" para criar (por exemplo: envio, suporte, cobrança). As rotinas diária, semanal e mensal ficam em Escritório 360 → Checklists.'} />
  );
}

function ChecklistBoard({ business, title, tabs, initialTab, match, defaults, manualReset, periodLabel, empty }) {
  const toast = useToast();
  const [stage, setStage] = useState(initialTab);
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => api('/checklist-runs'), [rk]);
  const [newItem, setNewItem] = useState({});
  const [editItem, setEditItem] = useState(null); // { id, idx, text }
  async function setItems(l, items, done) {
    try {
      await data.update('checklists', l.id, { items });
      if (done) await api(`/checklist-runs/${l.id}`, { method: 'PUT', body: { period_key: l.period_key, done } });
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const addItem = (l) => {
    const t = (newItem[l.id] || '').trim();
    if (!t) return;
    setNewItem((s) => ({ ...s, [l.id]: '' }));
    setItems(l, [...l.items, t]);
  };
  const delItem = (l, i) => {
    if (!window.confirm(`Excluir o item "${l.items[i]}"?`)) return;
    setItems(l, l.items.filter((_, k) => k !== i), l.done.filter((k) => k !== i).map((k) => (k > i ? k - 1 : k)));
  };
  const saveEdit = (l) => {
    const t = editItem.text.trim();
    if (t) setItems(l, l.items.map((x, k) => (k === editItem.idx ? t : x)));
    setEditItem(null);
  };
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
      <div className="spread"><h2 style={{ margin: 0 }}>{title}</h2>{business && <button className="btn sm" onClick={() => setEditing({ business, ...defaults(stage) })}>+ Novo checklist</button>}</div>
      <Loading state={state}>
        {(lists) => {
          const tabList = typeof tabs === 'function' ? tabs(lists) : tabs;
          const cur = tabList.some(([k]) => k === stage) ? stage : (tabList[0]?.[0] ?? initialTab);
          const mine = lists.filter((l) => (!business || l.business === business) && match(l, cur));
          return (<>
          {tabList.length > 0 && <Tabs tabs={tabList} value={cur} onChange={setStage} />}
          {!mine.length ? <div className="empty">{empty(cur)}</div> : null}
          {mine.map((l) => (
            <div key={l.id} className="stack checklist" style={{ gap: 6 }}>
              <div className="spread">
                <strong>{l.name}</strong>
                <div className="row">
                  {periodLabel && <span className="small muted">{periodLabel(l)}</span>}
                  <span className="small muted">{l.done.length}/{l.items.length} concluídos</span>
                  {manualReset && l.done.length > 0 && <button className="btn sm" onClick={() => save(l, [])}>Novo atendimento</button>}
                  <button className="btn sm ghost" onClick={() => setEditing(l)}>Editar</button>
                </div>
              </div>
              <div className="progress"><div style={{ width: (l.items.length ? Math.round((l.done.length / l.items.length) * 100) : 0) + '%' }} /></div>
              {l.items.map((it, i) => (
                editItem?.id === l.id && editItem.idx === i ? (
                  <div key={i} className="row">
                    <input autoFocus style={{ flex: 1, width: "auto" }} value={editItem.text} onChange={(e) => setEditItem({ ...editItem, text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(l); if (e.key === 'Escape') setEditItem(null); }} />
                    <button className="btn sm primary" onClick={() => saveEdit(l)}>Salvar</button>
                    <button className="btn sm" onClick={() => setEditItem(null)}>Cancelar</button>
                  </div>
                ) : (
                  <div key={i} className="spread">
                    <label className={l.done.includes(i) ? 'done' : ''} style={{ flex: 1 }}>
                      <input type="checkbox" checked={l.done.includes(i)} onChange={() => save(l, l.done.includes(i) ? l.done.filter((x) => x !== i) : [...l.done, i])} />
                      <span>{it}</span>
                    </label>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn sm ghost" title="Editar item" onClick={() => setEditItem({ id: l.id, idx: i, text: it })}>Editar</button>
                      <button className="btn sm ghost danger" title="Excluir item" aria-label="Excluir item" onClick={() => delItem(l, i)}><TrashIcon /></button>
                    </div>
                  </div>
                )
              ))}
              <div className="row">
                <input style={{ flex: 1, width: "auto" }} placeholder="Adicionar novo item…" value={newItem[l.id] || ''} onChange={(e) => setNewItem((s) => ({ ...s, [l.id]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && addItem(l)} />
                <button className="btn primary" onClick={() => addItem(l)}>+ Adicionar</button>
              </div>
            </div>
          ))}
          </>);
        }}
      </Loading>
      {editing && <EntityForm entity="checklists" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export function OperationalTab({ tab, business }) {
  if (tab === 'operacional') return <NotesBoard business={business} areas={['operacional', 'geral']} title="Operacional" />;
  if (tab === 'comercial') return <><SalesChecklists business={business} /><NotesBoard business={business} areas={['comercial']} title="Comercial" /></>;
  if (tab === 'produto') return <NotesBoard business={business} areas={['produto']} title="Produto" />;
  return <RoutineChecklists business={business} />;
}

// Endereço antigo: agora é uma aba de Processos.
export default function Operational() {
  return <Navigate to="/processos?tab=operacional" replace />;
}

import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { BUSINESSES, ENTITIES, PROCESS_AREAS, optionLabel } from '@shared/schema.js';

const FREQ_OPTS = ENTITIES.processes.fields.find((f) => f.name === 'frequency').options;
import { BizTag, BusinessTabs, useBusiness } from '../components/office.jsx';
import { OPERATIONAL_TABS, OperationalTab } from './office/Operational.jsx';
import AppOnboarding from './AppOnboarding.jsx';
import { useAuth, can } from '../auth.js';
import { api, data, todayStr } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad, useToast, TrashIcon } from '../components/ui.jsx';

const FREQ_LABEL = { diario: 'Hoje', semanal: 'Esta semana', mensal: 'Este mês', trimestral: 'Este trimestre', atendimento: 'Atendimento atual' };

export function Checklists({ business, routinesOnly = false }) {
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [rk, setRk] = useState(0);
  const state = useLoad(() => api(`/checklist-runs?date=${date}`), [date, rk]);
  const [editing, setEditing] = useState(null);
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
        <button className="btn sm" onClick={() => setEditing(business ? { business } : {})}>+ Novo checklist</button>
      </div>
      <Loading state={state}>
        {(lists) => (
          <div className="grid g3">
            {lists.filter((l) => l.frequency !== 'atendimento' && (!routinesOnly || /rotina/i.test(l.name || '')) && (!business || l.business === business)).sort((a, b) => ({ diario: 0, semanal: 1, mensal: 2, trimestral: 3 }[a.frequency] ?? 3) - ({ diario: 0, semanal: 1, mensal: 2, trimestral: 3 }[b.frequency] ?? 3)).map((l) => {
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
                    editItem?.id === l.id && editItem.idx === i ? (
                      <div key={i} className="row" style={{ gap: 4 }}>
                        <input autoFocus style={{ flex: 1, width: 'auto' }} value={editItem.text} onChange={(e) => setEditItem({ ...editItem, text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(l); if (e.key === 'Escape') setEditItem(null); }} />
                        <button className="btn sm primary" onClick={() => saveEdit(l)}>Salvar</button>
                        <button className="btn sm" onClick={() => setEditItem(null)}>×</button>
                      </div>
                    ) : (
                      <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                        <label className={l.done.includes(i) ? 'done' : ''} style={{ flex: 1, minWidth: 0 }}>
                          <input type="checkbox" checked={l.done.includes(i)} onChange={() => toggle(l, i)} />
                          <span>{it}</span>
                        </label>
                        <button className="btn sm ghost" title="Editar item" onClick={() => setEditItem({ id: l.id, idx: i, text: it })}>Editar</button>
                        <button className="btn sm ghost danger" title="Excluir item" aria-label="Excluir item" onClick={() => delItem(l, i)}><TrashIcon /></button>
                      </div>
                    )
                  ))}
                  <div className="row" style={{ gap: 4, marginTop: 4 }}>
                    <input style={{ flex: 1, width: 'auto' }} placeholder="Novo item…" value={newItem[l.id] || ''} onChange={(e) => setNewItem((s) => ({ ...s, [l.id]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && addItem(l)} />
                    <button className="btn sm primary" title="Adicionar item" onClick={() => addItem(l)}>+</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Loading>
      {editing && <EntityForm entity="checklists" initial={editing.id || editing.business ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Documentos ligados ao processo (pelo título): abrem direto no sistema. */
function ProcessDocs({ names, docs }) {
  const list = String(names || '').split(';').map((x) => x.trim()).filter(Boolean);
  if (!list.length) return null;
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
      {list.map((n) => {
        const d = docs.find((x) => norm(x.title) === norm(n)) || docs.find((x) => norm(x.title).includes(norm(n)) || norm(n).includes(norm(x.title)));
        return d
          ? <a key={n} className="proc-doc" href={`/api/documents/${d.id}/file?inline=1`} target="_blank" rel="noreferrer" title="Abrir o documento">{d.title}</a>
          : <span key={n} className="proc-doc missing" title="Documento não encontrado em Documentos">{n}</span>;
      })}
    </div>
  );
}

function ProcessCards({ business }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [area, setArea] = useState('');
  const state = useLoad(() => data.list('processes', business ? { business } : {}), [rk, business]);
  const docsState = useLoad(() => api(`/documents${business ? `?business=${business}` : ''}`).catch(() => []), [business]);
  const docs = Array.isArray(docsState.data) ? docsState.data : [];
  return (
    <div className="stack">
      <Loading state={state}>
        {(all) => {
          const used = PROCESS_AREAS.filter(([k]) => all.some((p) => p.area === k));
          const rows = area ? all.filter((p) => p.area === area) : all;
          return (
          <>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            <button className="btn primary" onClick={() => setEditing({})}>+ Novo processo</button>
            {used.length > 1 && <span className="muted small" style={{ marginLeft: 8 }}>Área:</span>}
            {used.length > 1 && <button className={`chip ${!area ? 'on' : ''}`} onClick={() => setArea('')}>Todas ({all.length})</button>}
            {used.length > 1 && used.map(([k, l]) => <button key={k} className={`chip ${area === k ? 'on' : ''}`} onClick={() => setArea(k)}>{l} ({all.filter((p) => p.area === k).length})</button>)}
          </div>
          <div className="grid g2">
            {rows.map((p) => (
              <div key={p.id} className="card stack" style={{ gap: 8 }}>
                <div className="spread">
                  <h3 style={{ margin: 0 }}>{p.name} {!business && <BizTag value={p.business} />}</h3>
                  <div className="row"><Badge value={p.status}>{p.status === 'ativo' ? 'Ativo' : p.status === 'em_revisao' ? 'Em revisão' : 'Inativo'}</Badge><button className="btn sm ghost" onClick={() => setEditing(p)}>Editar</button></div>
                </div>
                {p.area && <div><span className="badge">{optionLabel(PROCESS_AREAS, p.area)}</span></div>}
                <div className="muted">{p.objective}</div>
                {p.input && <div className="small"><strong>Entrada:</strong> {p.input}</div>}
                <div className="steps">{p.steps.map((s, i) => <span key={i} className="s done">{i + 1}. {s}</span>)}</div>
                {p.expected_result && <div className="small"><strong>Resultado esperado:</strong> {p.expected_result}</div>}
                <div className="small muted">
                  Responsável: {p.owner || '—'} · Frequência: {optionLabel(FREQ_OPTS, p.frequency) || '—'} · Sistema: {p.system_used || '—'}<br />
                  Indicador: {p.indicator || '—'}
                </div>
                {(p.related_docs || p.checklist) && (
                  <div className="spread" style={{ alignItems: 'flex-end', gap: 8 }}>
                    <ProcessDocs names={p.related_docs} docs={docs} />
                    {p.checklist && <Link className="btn sm" to={`/tarefas?tab=checklists&empresa=${p.business}`}>Abrir checklist</Link>}
                  </div>
                )}
              </div>
            ))}
          </div>
          </>
          );
        }}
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

/** Perguntas frequentes com resposta pronta para copiar e mandar ao cliente. */
function Faq({ business }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [cat, setCat] = useState('');
  const state = useLoad(() => data.list('faqs', business ? { business } : {}), [rk, business]);
  const CATS = ENTITIES.faqs.fields.find((f) => f.name === 'category').options;
  const copy = async (f) => { try { await navigator.clipboard.writeText(f.answer); toast('Resposta copiada.'); } catch { toast('Não consegui copiar.', 'error'); } };
  const del = async (f) => { if (!confirm(`Excluir a pergunta "${f.question}"?`)) return; try { await data.remove('faqs', f.id); setRk((x) => x + 1); } catch (e) { toast(e.message, 'error'); } };
  return (
    <div className="stack">
      <Loading state={state}>
        {(all) => {
          const used = CATS.filter(([k]) => all.some((f) => f.category === k));
          const rows = cat ? all.filter((f) => f.category === cat) : all;
          return (
            <div className="card">
              <div className="spread" style={{ marginBottom: 8 }}>
                <div><h3 style={{ margin: 0 }}>Perguntas frequentes</h3><div className="small muted">Copie a resposta e mande ao cliente pelo WhatsApp ou e-mail. A assistente também usa estas respostas.</div></div>
                <button className="btn primary" onClick={() => setEditing(business ? { business } : {})}>+ Nova pergunta</button>
              </div>
              {used.length > 1 && (
                <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  <button className={`chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>Todas ({all.length})</button>
                  {used.map(([k, l]) => <button key={k} className={`chip ${cat === k ? 'on' : ''}`} onClick={() => setCat(k)}>{l} ({all.filter((f) => f.category === k).length})</button>)}
                </div>
              )}
              {!rows.length && <div className="empty">Nenhuma pergunta ainda. Clique em + Nova pergunta.</div>}
              {rows.map((f) => (
                <div key={f.id} className="faq-row">
                  <div className="grow">
                    <div className="faq-q">{f.question} {!business && <BizTag value={f.business} />}</div>
                    <div className="faq-a">{f.answer}</div>
                    {f.source && <div className="small muted">Fonte: {f.source}</div>}
                  </div>
                  <button className="btn sm" onClick={() => copy(f)}>Copiar resposta</button>
                  <button className="btn sm ghost" onClick={() => setEditing(f)}>Editar</button>
                  <button className="btn sm ghost danger" onClick={() => del(f)}>Excluir</button>
                </div>
              ))}
            </div>
          );
        }}
      </Loading>
      {editing && <EntityForm entity="faqs" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export default function Processes() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'processos';
  const [business, setBusiness] = useBusiness();
  const only = params.get('so') === '1' && business !== 'grupo';
  const { user } = useAuth();
  if (tab === 'tarefas') return <Navigate to="/tarefas" replace />;
  // Os documentos têm página própria (Gestão → Documentos); links antigos continuam funcionando.
  if (tab === 'documentos') return <Navigate to={`/documentos?empresa=${business}${only ? '&so=1' : ''}`} replace />;
  if (tab === 'checklists') return <Navigate to={`/tarefas?tab=checklists${business ? `&empresa=${business}` : ''}`} replace />;
  const setTab = (t) => { const n = new URLSearchParams(params); n.set('tab', t); setParams(n, { replace: true }); };
  const tabs = [
    ['processos', 'Processos'], ['fluxograma', 'Fluxograma'], ['faq', 'FAQ'],
    ...(can(user, 'operacional') ? OPERATIONAL_TABS : []),
    ...({ gfit: [['app', 'Onboarding do app']], gika: [['app', 'Onboarding do aluno']], gamesoul: [['app', 'Onboarding do cliente']] }[business] || []),
  ];
  const isOp = OPERATIONAL_TABS.some(([k]) => k === tab);
  return (
    <div>
      {only
        ? <PageHead title={`Processos — ${BUSINESSES.find((b) => b[0] === business)?.[1] || ''}`} sub="O que é necessário em cada processo desta empresa: passo a passo, fluxograma, operação, comercial e produto." />
        : <PageHead title="Processos, Operacional & Comercial" sub="Processos, fluxogramas, operação, comercial e produto de todas as empresas." />}
      {!only && <BusinessTabs value={business} onChange={setBusiness} />}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'processos' && <ProcessCards business={business} />}
      {tab === 'fluxograma' && <Flow business={business} />}
      {tab === 'faq' && <Faq business={business} />}
      {tab === 'app' && ['gfit', 'gika', 'gamesoul'].includes(business) && <AppOnboarding key={business} business={business} />}
      {isOp && can(user, 'operacional') && <OperationalTab tab={tab} business={business} />}
    </div>
  );
}

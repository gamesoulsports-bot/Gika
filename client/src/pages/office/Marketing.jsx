import { useState } from 'react';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { br, data } from '../../api.js';
import { EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad, useToast } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, NotesBoard, useBusiness } from '../../components/office.jsx';

const F = Object.fromEntries(ENTITIES.marketing_items.fields.map((f) => [f.name, f]));
const COLS = F.status.options;

function Board({ business }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const state = useLoad(() => data.list('marketing_items', business ? { business } : {}), [business, rk]);
  async function move(id, status) {
    try {
      await data.update('marketing_items', id, { status });
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEditing({ business: business || 'gika' })}>+ Nova ação</button></div>
      <Loading state={state}>
        {(rows) => (
          <div className="kanban">
            {COLS.map(([k, label]) => (
              <div key={k} className={`kcol ${over === k ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)} onDrop={() => { setOver(null); if (drag) move(drag, k); }}>
                <div className="spread small"><strong>{label}</strong><span className="muted">{rows.filter((r) => r.status === k).length}</span></div>
                {rows.filter((r) => r.status === k).map((r) => (
                  <div key={r.id} className="kcard" draggable onDragStart={() => setDrag(r.id)} onClick={() => setEditing(r)}>
                    <div style={{ fontWeight: 600 }}>{r.title}</div>
                    <div className="small muted">{optionLabel(F.type.options, r.type)}{r.channel ? ` · ${optionLabel(F.channel.options, r.channel)}` : ''}{r.date ? ` · ${br(r.date)}` : ''}</div>
                    {!business && <div style={{ marginTop: 4 }}><BizTag value={r.business} /></div>}
                    <select className="small" value={r.status} onClick={(e) => e.stopPropagation()} onChange={(e) => move(r.id, e.target.value)} aria-label="Mover para">
                      {COLS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Loading>
      {editing && <EntityForm entity="marketing_items" initial={editing.id ? editing : null} fixed={editing.id ? {} : business ? { business } : {}} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export default function Marketing() {
  const [business, setBusiness] = useBusiness();
  const [tab, setTab] = useState('quadro');
  const toast = useToast();
  return (
    <div>
      <PageHead title="Marketing" sub="Planejamento de conteúdo, campanhas, rotinas e links de marketing de cada empresa." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['quadro', 'Quadro'], ['lista', 'Lista'], ['ideias', 'Ideias e melhorias'], ['tarefas', 'Tarefas de marketing'], ['anotacoes', 'Anotações e operação'], ['links', 'Links e ferramentas']]} value={tab} onChange={setTab} />
      {tab === 'quadro' && <Board business={business} />}
      {tab === 'lista' && <EntityTable entity="marketing_items" params={business ? { business } : {}} createLabel="Nova ação" />}
      {tab === 'ideias' && <IdeasWall business={business} />}
      {tab === 'tarefas' && (
        <EntityTable entity="tasks" params={{ ...(business ? { business } : {}), area: 'marketing' }} fixed={business ? { business } : {}} defaultFilters={{ status: 'pendente' }} createLabel="Nova tarefa"
          rowActions={(r, reload) => r.status === 'pendente' && <button className="btn sm" onClick={() => data.update('tasks', r.id, { status: 'concluida' }).then(reload).catch((e) => toast(e.message, 'error'))}>Concluir</button>} />
      )}
      {tab === 'anotacoes' && <NotesBoard business={business} areas={['marketing']} title="Anotações de marketing" />}
      {tab === 'links' && <EntityTable entity="links" params={{ ...(business ? { business } : {}), area: 'marketing' }} createLabel="Novo link" />}
    </div>
  );
}

// Ideias e melhorias de marketing: um mural rápido para jogar ideias e acompanhar o que virou ação.
const IDEA_F = Object.fromEntries(ENTITIES.ideas.fields.map((f) => [f.name, f]));
const IDEA_ST = [['nova', 'Novas'], ['avaliando', 'Avaliando'], ['aprovada', 'Aprovadas'], ['executada', 'Feitas'], ['descartada', 'Descartadas']];
const IDEA_KIND = [['marketing', 'Ideia'], ['conteudo', 'Conteúdo'], ['processo', 'Melhoria']];
function IdeasWall({ business }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [kind, setKind] = useState('marketing');
  const [show, setShow] = useState('abertas');
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('ideas', business ? { business } : {}), [business, rk]);
  const reload = () => setRk((x) => x + 1);
  const run = async (fn, ok) => { try { await fn(); if (ok) toast(ok); reload(); } catch (e) { toast(e.message, 'error'); } };
  const add = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    run(() => data.create('ideas', { title: title.trim(), description: desc.trim() || null, category: kind, status: 'nova', business: business || 'grupo' }), 'Ideia guardada');
    setTitle(''); setDesc('');
  };
  const setStatus = (it, status) => run(() => data.update('ideas', it.id, { ...it, status }));
  const del = (it) => { if (window.confirm(`Apagar a ideia "${it.title}"?`)) run(() => data.remove('ideas', it.id), 'Apagada.'); };
  return (
    <Loading state={state}>
      {(all) => {
        const mine = all.filter((i) => ['marketing', 'conteudo', 'processo'].includes(i.category));
        const open = mine.filter((i) => !['executada', 'descartada'].includes(i.status));
        const list = show === 'abertas' ? open : mine.filter((i) => i.status === show);
        const count = (k) => (k === 'abertas' ? open.length : mine.filter((i) => i.status === k).length);
        return (
          <div className="card">
            <form onSubmit={add} className="idea-add">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tive uma ideia… (ex.: série de vídeos com o elástico)" maxLength={200} />
              <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Tipo">{IDEA_KIND.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <button className="btn primary" disabled={!title.trim()}>Guardar</button>
              {title.trim() && <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Detalhes (opcional): para quem, onde postar, referência…" />}
            </form>
            <div className="tabs" style={{ marginTop: 12 }}>
              {[['abertas', 'Em aberto'], ...IDEA_ST.slice(2)].map(([k, l]) => <button key={k} className={show === k ? 'active' : ''} onClick={() => setShow(k)}>{l} ({count(k)})</button>)}
            </div>
            {!list.length && <div className="empty">{show === 'abertas' ? 'Nenhuma ideia em aberto. Escreva a primeira acima.' : 'Nada aqui ainda.'}</div>}
            <div className="idea-grid">
              {list.map((it) => (
                <div key={it.id} className={`idea-card st-${it.status}`}>
                  <div className="idea-top">
                    <span className="idea-kind">{optionLabel(IDEA_F.category.options, it.category)}</span>
                    {!business && it.business && <BizTag value={it.business} />}
                  </div>
                  <div className="idea-title">{it.title}</div>
                  {it.description && <div className="idea-desc">{it.description}</div>}
                  <div className="idea-foot">
                    <select value={it.status} onChange={(e) => setStatus(it, e.target.value)} aria-label="Situação">
                      {IDEA_ST.map(([k]) => <option key={k} value={k}>{optionLabel(IDEA_F.status.options, k)}</option>)}
                    </select>
                    <span>
                      <button className="pf-ic" title="Editar" onClick={() => setEditing(it)}>Editar</button>
                      <button className="pf-ic" title="Apagar" onClick={() => del(it)}>Excluir</button>
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {editing && <EntityForm entity="ideas" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
          </div>
        );
      }}
    </Loading>
  );
}

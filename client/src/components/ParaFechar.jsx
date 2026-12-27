import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Loading, useLoad, useToast } from './ui.jsx';
import { useAuth } from '../auth.js';

const SHORT = { grupo: 'Grupo', gika: 'Gika', gfit: 'GFIT', gamesoul: 'Game Soul', pessoal: 'Pessoal' };
const Tag = ({ value }) => (value ? <span className={`pf-tag pf-${value}`}>{SHORT[value] || value}</span> : null);
// Destaca o nome no texto (ex.: "Analisar check-in de **Rochely**").
function Rich({ text }) {
  const m = /^(.*?\b(?:de|da|do|:)\s)(.+)$/.exec(text);
  return m ? <>{m[1]}<b>{m[2]}</b></> : text;
}
const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function Greeting() {
  const { user } = useAuth() || {};
  const now = new Date();
  const h = now.getHours();
  const hi = h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite';
  const first = String(user?.name || '').trim().split(/\s+/)[0];
  const nm = first ? first[0].toUpperCase() + first.slice(1) : '';
  return <>{WEEKDAYS[now.getDay()]}, {now.getDate()} de {MONTHS[now.getMonth()]} · {hi}{nm ? `, ${nm}` : ''}</>;
}

const TABS = [['hoje', 'Hoje'], ['semana', 'Esta semana'], ['feito', 'Feitas'], ['notas', '📝 Notas']];

/** Foco do dia (3 prioridades) + "Para fechar": pendências que o sistema acha sozinho e o que foi anotado com a Sol. */
export default function ParaFechar() {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [tab, setTab] = useState('hoje');
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // { kind: 'foco'|'todo', id, text }
  const state = useLoad(() => api('/para-fechar'), [rk]);
  const reload = () => setRk((x) => x + 1);
  // Mesma lista da Sol: quando ela anota/conclui algo na conversa, a tela atualiza (e vice-versa).
  useEffect(() => {
    const h = () => reload();
    window.addEventListener('weekly', h); window.addEventListener('weekly-count', h);
    return () => { window.removeEventListener('weekly', h); window.removeEventListener('weekly-count', h); };
  }, []);
  const run = async (fn, ok) => { try { await fn(); if (ok) toast(ok); window.dispatchEvent(new Event('weekly-sync')); reload(); } catch (e) { toast(e.message, 'error'); } };
  const askSol = () => window.dispatchEvent(new CustomEvent('sol-open', { detail: { tab: 'chat' } }));

  const addFocus = (it) => run(() => api('/foco', { method: 'POST', body: { text: it.text, business: it.business, link: it.link, source: it.key } }), 'Foi para o foco do dia.');
  const toggleFocus = (f) => run(() => api(`/foco/${f.id}`, { method: 'PATCH', body: { done: !f.done } }));
  const removeFocus = (f) => run(() => api(`/foco/${f.id}`, { method: 'DELETE' }));
  const saveEdit = async (e) => {
    e.preventDefault();
    const ed = editing; if (!ed?.text.trim()) return;
    await run(() => (ed.kind === 'foco'
      ? api(`/foco/${ed.id}`, { method: 'PATCH', body: { text: ed.text.trim() } })
      : api(`/agentes/afazeres/${ed.id}`, { method: 'PATCH', body: { text: ed.text.trim() } })), 'Alterado.');
    setEditing(null);
  };
  const delTodo = (it) => { if (confirm(`Apagar "${it.text}" da sua lista?`)) run(() => api(`/agentes/afazeres/${it.todo_id}`, { method: 'DELETE' }), 'Apagado.'); };
  const hideAuto = (it) => { if (confirm(`Tirar "${it.text}" da lista? Ele volta se a situação mudar.`)) run(() => api('/para-fechar/ocultar', { method: 'POST', body: { key: it.key } }), 'Tirado da lista.'); };
  const doneTodo = (it) => run(() => api(`/agentes/afazeres/${it.todo_id}`, { method: 'PATCH', body: { done: !it.done } }), it.done ? 'Voltou para a lista.' : 'Feito ✓');
  const anotar = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await run(() => api('/agentes/afazeres', { method: 'POST', body: { text: text.trim(), priority: 'urgente' } }), 'Anotado para hoje.');
    setText(''); setAdding(false);
  };

  return (
    <Loading state={state}>
      {(d) => {
        const done = d.focus.filter((f) => f.done).length;
        const inFocus = new Set(d.focus.map((f) => f.source));
        const list = d.items.filter((it) => (tab === 'semana' ? !it.done : it.when === tab));
        const total = d.items.length;
        const feitas = d.counts.feito;
        return (
          <div className="stack" style={{ gap: 18, marginBottom: 18 }}>
            <div className="card pf-card">
              <div className="spread">
                <div><h3 style={{ margin: 0 }}>⭐ Foco do dia</h3><div className="small muted">Só 3 coisas. Se fizer essas, o dia valeu. <button className="linkish" onClick={() => window.dispatchEvent(new CustomEvent('sol-open', { detail: { tab: 'chat' } }))}>Pedir para a Sol montar</button></div></div>
                <div style={{ width: 220 }}>
                  <div className="spread small muted"><span>{done} de {d.focus.length || 3} feitas</span><span>{d.focus.length ? Math.round((done / d.focus.length) * 100) : 0}%</span></div>
                  <div className="pf-bar"><i style={{ width: `${d.focus.length ? (done / d.focus.length) * 100 : 0}%` }} /></div>
                </div>
              </div>
              <div className="pf-focus">
                {[0, 1, 2].map((i) => {
                  const f = d.focus[i];
                  if (!f) return <div key={i} className="pf-slot empty"><div className="pf-n">{i + 1}</div><div className="small muted">Clique em ☆ focar num item da lista abaixo.</div></div>;
                  return (
                    <div key={f.id} className={`pf-slot ${f.done ? 'done' : ''}`}>
                      <div className="spread"><div className="pf-n">{i + 1}</div>
                        <div className="row" style={{ gap: 2 }}>
                          <button className="btn sm ghost" onClick={() => setEditing({ kind: 'foco', id: f.id, text: f.text })} title="Editar" aria-label="Editar">✎</button>
                          <button className="btn sm ghost danger" onClick={() => removeFocus(f)} title="Apagar do foco" aria-label="Apagar do foco">🗑</button>
                        </div>
                      </div>
                      {editing?.kind === 'foco' && editing.id === f.id
                        ? <form onSubmit={saveEdit} className="row"><input autoFocus value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} style={{ flex: 1 }} /><button className="btn sm primary">Salvar</button><button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancelar</button></form>
                        : <div className="pf-t">{f.link ? <Link to={f.link}>{f.text}</Link> : f.text}</div>}
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        {f.business ? <Tag value={f.business} /> : <span />}
                        <button className={`btn sm ${f.done ? '' : 'primary'}`} onClick={() => toggleFocus(f)}>{f.done ? 'Desfazer' : '✓ Feito'}</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card pf-card">
              <div className="spread">
                <div><h3 style={{ margin: 0 }}>✅ Tarefas da semana</h3><div className="small muted">Anote o que precisa fazer e acompanhe o que já foi feito. {total ? `${feitas} de ${total} feitas.` : ''}</div></div>
                <div className="row">
                  <button className="btn" onClick={askSol} title="Peça para a Sol anotar, organizar a semana ou montar seu foco do dia">👩‍💼 Falar com a Sol</button>
                  {tab !== 'notas' && <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Anotar</button>}
                </div>
              </div>
              {adding && tab !== 'notas' && (
                <form className="row" onSubmit={anotar} style={{ marginTop: 10 }}>
                  <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="O que precisa fazer?" style={{ flex: 1 }} />
                  <button className="btn primary">Anotar</button>
                </form>
              )}
              <div className="tabs" style={{ marginTop: 10 }}>
                {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l} ({d.counts[k] || 0})</button>)}
              </div>
              {tab === 'notas' && <NotesPane onChanged={reload} />}
              {tab !== 'notas' && !list.length && <div className="empty">{tab === 'feito' ? 'Nada concluído ainda nesta semana.' : 'Nenhuma tarefa aqui. Clique em + Anotar.'}</div>}
              {tab !== 'notas' && list.map((it) => (
                <div key={it.key} className={`pf-li ${it.done ? 'done' : ''}`}>
                  <button className={`pf-cb ${it.done ? 'on' : ''}`} onClick={() => doneTodo(it)} title={it.done ? 'Desfazer' : 'Marcar como feito'} aria-label={it.done ? 'Desfazer' : 'Marcar como feito'}>{it.done ? '✓' : ''}</button>
                  <div className="grow">
                    {editing?.kind === 'todo' && editing.id === it.todo_id ? (
                      <form onSubmit={saveEdit} className="row"><input autoFocus value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} style={{ flex: 1 }} /><button className="btn sm primary">Salvar</button><button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancelar</button></form>
                    ) : <>
                    <div>{it.source === 'auto' ? <Rich text={it.text} /> : it.text} {it.source === 'auto' && <span className="pf-auto">automático</span>}</div>
                    <div className="small muted">{[it.area, it.detail].filter(Boolean).join(' · ')}</div>
                    </>}
                  </div>
                  <Tag value={it.business} />
                  {it.link && <Link className="btn sm" to={it.link}>{it.action || 'Abrir'}</Link>}
                  {it.source === 'sol' && <button className="btn sm ghost" onClick={() => setEditing({ kind: 'todo', id: it.todo_id, text: it.text })} title="Editar" aria-label="Editar">✎</button>}
                  <button className="btn sm ghost danger" onClick={() => (it.source === 'sol' ? delTodo(it) : hideAuto(it))} title={it.source === 'sol' ? 'Apagar' : 'Tirar da lista'} aria-label="Apagar">🗑</button>
                  {it.done ? null : inFocus.has(it.key)
                    ? <span className="small muted">★ no foco</span>
                    : <button className="btn sm ghost pf-pin" onClick={() => addFocus(it)} disabled={d.focus.length >= 3} title={d.focus.length >= 3 ? 'O foco já tem 3 prioridades' : 'Levar para o foco do dia'}>☆ focar</button>}
                </div>
              ))}
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

// Notas: informações soltas que não são tarefa (telefones, combinados, ideias). A Sol também lê e guarda aqui.
function NotesPane({ onChanged }) {
  const toast = useToast();
  const [notes, setNotes] = useState(null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const load = () => api('/notas-pessoais').then(setNotes).catch((e) => toast(e.message, 'error'));
  useEffect(() => {
    load();
    const h = () => load();
    window.addEventListener('weekly', h);
    return () => window.removeEventListener('weekly', h);
  }, []);
  const call = async (fn, ok) => { try { setNotes(await fn()); if (ok) toast(ok); onChanged?.(); } catch (e) { toast(e.message, 'error'); } };
  const add = (e) => { e.preventDefault(); if (!text.trim()) return; call(() => api('/notas-pessoais', { method: 'POST', body: { text } }), 'Nota guardada.'); setText(''); };
  const save = (e) => { e.preventDefault(); call(() => api(`/notas-pessoais/${editing.id}`, { method: 'PATCH', body: { text: editing.text } }), 'Nota atualizada.'); setEditing(null); };
  const del = (n) => { if (window.confirm('Apagar esta nota?')) call(() => api(`/notas-pessoais/${n.id}`, { method: 'DELETE' })); };
  const pin = (n) => call(() => api(`/notas-pessoais/${n.id}`, { method: 'PATCH', body: { pinned: !n.pinned } }));
  if (!notes) return <div className="muted" style={{ padding: 12 }}>Carregando…</div>;
  const shown = q.trim() ? notes.filter((n) => n.text.toLowerCase().includes(q.trim().toLowerCase())) : notes;
  const when = (iso) => { const d = String(iso || '').slice(0, 10).split('-'); return d.length === 3 ? `${d[2]}/${d[1]}` : ''; };
  return (
    <div className="pf-notes">
      <form onSubmit={add} className="pf-note-add">
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Guarde uma informação: telefone, combinado, ideia… (não é tarefa)" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(e); }} />
        <button className="btn primary" disabled={!text.trim()}>Guardar nota</button>
      </form>
      {notes.length > 3 && <input className="pf-note-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nas notas…" />}
      {!notes.length && <div className="empty">Nenhuma nota ainda. Escreva acima ou diga para a Sol: "guarda essa informação: …".</div>}
      <div className="pf-note-grid">
        {shown.map((n) => (
          <div key={n.id} className={`pf-note ${n.pinned ? 'pinned' : ''}`}>
            {editing?.id === n.id ? (
              <form onSubmit={save}>
                <textarea autoFocus rows={4} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
                <div className="row" style={{ marginTop: 6 }}><button className="btn sm primary">Salvar</button><button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancelar</button></div>
              </form>
            ) : (
              <>
                <div className="pf-note-text">{n.text}</div>
                <div className="pf-note-foot">
                  <span className="small muted">{n.pinned ? '📌 fixada · ' : ''}{when(n.updated_at)}</span>
                  <span className="pf-note-act">
                    <button className="pf-ic" title={n.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => pin(n)}>📌</button>
                    <button className="pf-ic" title="Editar" onClick={() => setEditing({ id: n.id, text: n.text })}>✎</button>
                    <button className="pf-ic" title="Apagar" onClick={() => del(n)}>🗑</button>
                  </span>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

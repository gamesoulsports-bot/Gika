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

const TABS = [['semana', 'Esta semana'], ['feito', 'Feitas']];

/** Aviso da Sol: o que fazer hoje (agenda + tarefas da semana), sem gastar IA. */
function SolNotice({ items, onTalk }) {
  const [g, setG] = useState(null);
  useEffect(() => { api('/agentes/saudacao').then(setG).catch(() => setG(false)); }, []);
  const open = items.filter((i) => !i.done);
  const carried = open.filter((i) => /semana passada/.test(i.detail || ''));
  const first = open.find((i) => i.when === 'hoje') || carried[0] || open[0];
  const lines = [];
  if (g && g.events) lines.push(<>Hoje você tem <b>{g.events} compromisso{g.events > 1 ? 's' : ''}</b>{g.next ? <> · o próximo é às <b>{g.next.time}</b>: {g.next.title}</> : null}.</>);
  if (carried.length) lines.push(<><b>{carried.length} tarefa{carried.length > 1 ? 's ficaram' : ' ficou'}</b> da semana passada: {carried.slice(0, 3).map((i) => i.text).join('; ')}{carried.length > 3 ? '…' : ''}.</>);
  if (open.length) lines.push(<>Faltam <b>{open.length}</b> tarefa{open.length > 1 ? 's' : ''} nesta semana.{first ? <> Comece por: <b>{first.text}</b>.</> : null}</>);
  if (!lines.length) lines.push(<>Nada pendente por aqui. Se quiser, me peça para anotar algo.</>);
  return (
    <div className="sol-notice">
      <div className="sol-notice-av">Sol</div>
      <div className="grow">
        <div className="sol-notice-t">Sol, sua assistente</div>
        <ul>{lines.map((l, n) => <li key={n}>{l}</li>)}</ul>
      </div>
      <button className="btn sm" onClick={onTalk}>Falar com a Sol</button>
    </div>
  );
}

/** Meu dia: Tarefas da semana (o que foi anotado aqui e com a Sol). */
export default function ParaFechar({ aviso = true }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [tab, setTab] = useState('semana');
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

  const saveEdit = async (e) => {
    e.preventDefault();
    const ed = editing; if (!ed?.text.trim()) return;
    await run(() => api(`/agentes/afazeres/${ed.id}`, { method: 'PATCH', body: { text: ed.text.trim() } }), 'Alterado.');
    setEditing(null);
  };
  const [noteEd, setNoteEd] = useState(null);
  const saveNote = async (it, forced) => {
    const t = forced !== undefined ? forced : (noteEd?.text || '');
    await run(() => api(`/agentes/afazeres/${it.todo_id}`, { method: 'PATCH', body: { note: t.trim() || null } }), t.trim() ? 'Nota salva.' : 'Nota apagada.');
    setNoteEd(null);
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
        const list = d.items.filter((it) => (tab === 'semana' ? !it.done : it.done)).sort((a, b) => (a.when === 'hoje' ? 0 : 1) - (b.when === 'hoje' ? 0 : 1));
        const total = d.items.length;
        const feitas = d.counts.feito;
        return (
          <div className="stack" style={{ gap: 18, marginBottom: 18 }}>
            {aviso && <SolNotice items={d.items} onTalk={askSol} />}
            <div className="card pf-card">
              <div className="spread">
                <div><h3 style={{ margin: 0 }}>Tarefas da semana</h3><div className="small muted">{total ? `${feitas} de ${total} concluídas` : 'Nenhuma tarefa'}</div></div>
                <div className="row">
                  <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Nova tarefa</button>
                </div>
              </div>
              {adding && (
                <form className="row" onSubmit={anotar} style={{ marginTop: 10 }}>
                  <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="O que precisa fazer?" style={{ flex: 1 }} />
                  <button className="btn primary">Anotar</button>
                </form>
              )}
              <div className="tabs" style={{ marginTop: 10 }}>
                {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l} ({d.counts[k] || 0})</button>)}
              </div>
              {!list.length && <div className="empty">{tab === 'feito' ? 'Nada concluído ainda nesta semana.' : 'Nenhuma tarefa aqui. Clique em + Nova tarefa.'}</div>}
              {list.map((it) => (
                <div key={it.key} className={`pf-li ${it.done ? 'done' : ''}`}>
                  <button className={`pf-cb ${it.done ? 'on' : ''}`} onClick={() => doneTodo(it)} title={it.done ? 'Desfazer' : 'Marcar como feito'} aria-label={it.done ? 'Desfazer' : 'Marcar como feito'}>{it.done ? '✓' : ''}</button>
                  <div className="grow">
                    {editing?.kind === 'todo' && editing.id === it.todo_id ? (
                      <form onSubmit={saveEdit} className="row"><input autoFocus value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} style={{ flex: 1 }} /><button className="btn sm primary">Salvar</button><button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancelar</button></form>
                    ) : <>
                    <div>{it.when === 'hoje' && !it.done && <span className="pf-today">hoje</span>}{it.source === 'auto' ? <Rich text={it.text} /> : it.text} {it.source === 'auto' && <span className="pf-auto">automático</span>}</div>
                    <div className="small muted">{[it.area, it.detail].filter(Boolean).join(' · ')}</div>
                    </>}
                    {it.source === 'sol' && (noteEd?.id === it.todo_id ? (
                      <form className="pf-note-ed" onSubmit={(e) => { e.preventDefault(); saveNote(it); }}>
                        <textarea autoFocus rows={3} value={noteEd.text} onChange={(e) => setNoteEd({ ...noteEd, text: e.target.value })} placeholder="Detalhes, telefone, combinado, o que já foi conversado…" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveNote(it); if (e.key === 'Escape') setNoteEd(null); }} />
                        <div className="row"><button className="btn sm primary">Salvar nota</button><button type="button" className="btn sm" onClick={() => setNoteEd(null)}>Cancelar</button>{it.note && <button type="button" className="btn sm ghost danger" onClick={() => { setNoteEd({ id: it.todo_id, text: '' }); saveNote(it, ''); }}>Apagar nota</button>}</div>
                      </form>
                    ) : it.note ? (
                      <button className="pf-note-show" onClick={() => setNoteEd({ id: it.todo_id, text: it.note })} title="Editar a nota">{it.note}</button>
                    ) : null)}
                  </div>
                  <Tag value={it.business} />
                  {it.link && <Link className="btn sm" to={it.link}>{it.action || 'Abrir'}</Link>}
                  {it.source === 'sol' && <button className={`btn sm ghost ${it.note ? 'pf-has-note' : ''}`} onClick={() => setNoteEd(noteEd?.id === it.todo_id ? null : { id: it.todo_id, text: it.note || '' })} title={it.note ? 'Ver / editar a nota' : 'Adicionar uma nota'} aria-label="Nota">Nota</button>}
                  {it.source === 'sol' && <button className="btn sm ghost" onClick={() => setEditing({ kind: 'todo', id: it.todo_id, text: it.text })} title="Editar" aria-label="Editar">Editar</button>}
                  <button className="btn sm ghost danger" onClick={() => (it.source === 'sol' ? delTodo(it) : hideAuto(it))} title={it.source === 'sol' ? 'Apagar' : 'Tirar da lista'} aria-label="Apagar">Excluir</button>
                </div>
              ))}
            </div>
          </div>
        );
      }}
    </Loading>
  );
}


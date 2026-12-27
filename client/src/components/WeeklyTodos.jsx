// Afazeres da semana: a lista pessoal que a Sol guarda quando você pede ("guarda pra mim…").
// Lista simples: Hoje, Semana e Feitas. O que não foi feito passa para a semana seguinte.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from './ui.jsx';

const DAYS = [['', 'Dia'], ['seg', 'Seg'], ['ter', 'Ter'], ['qua', 'Qua'], ['qui', 'Qui'], ['sex', 'Sex'], ['sab', 'Sáb'], ['dom', 'Dom']];
const DAY_LABEL = Object.fromEntries(DAYS);
const brd = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
const money = (v) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

export function useWeekly() {
  const [data, setData] = useState(null);
  const load = () => api('/agentes/afazeres').then(setData).catch(() => {});
  useEffect(() => {
    load();
    const h = () => load();
    window.addEventListener('weekly', h);
    return () => window.removeEventListener('weekly', h);
  }, []);
  return [data, load, setData];
}

const TODAY_KEY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][new Date(Date.now() - 3 * 3600e3).getUTCDay()];
const isToday = (i) => i.priority === 'urgente' || i.day === TODAY_KEY;

export default function WeeklyTodos() {
  const toast = useToast();
  const [data, , setData] = useWeekly();
  const [text, setText] = useState('');
  const [tab, setTab] = useState('semana');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState('');
  const [report, setReport] = useState(null);
  const openReport = () => api('/agentes/afazeres/relatorio').then(setReport).catch((e) => toast(e.message, 'error'));

  const call = async (fn) => {
    try {
      const d = await fn();
      if (d) setData(d);
      window.dispatchEvent(new Event('weekly-count'));
    } catch (e) { toast(e.message, 'error'); }
  };
  const add = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    call(() => api('/agentes/afazeres', { method: 'POST', body: { text: t, priority: tab === 'hoje' ? 'urgente' : 'semana' } }));
    setText('');
  };
  const toggle = (it) => call(() => api(`/agentes/afazeres/${it.id}`, { method: 'PATCH', body: { done: !it.done } }));
  const saveEdit = (it) => {
    const t = draft.trim();
    setEditing(null);
    if (!t || t === it.text) return;
    call(() => api(`/agentes/afazeres/${it.id}`, { method: 'PATCH', body: { text: t } }));
  };
  const del = (it) => {
    if (!window.confirm(`Apagar "${it.text}"?`)) return;
    call(async () => { await api(`/agentes/afazeres/${it.id}`, { method: 'DELETE' }); return api('/agentes/afazeres'); });
  };

  if (!data) return <div className="muted" style={{ padding: 16 }}>Carregando…</div>;
  const open = data.items.filter((i) => !i.done);
  const done = data.items.filter((i) => i.done);
  const counts = { hoje: open.filter(isToday).length, semana: open.length, feito: done.length };
  const list = tab === 'feito' ? done : tab === 'hoje' ? open.filter(isToday) : open;

  return (
    <div className="wk wk2">
      <div className="wk2-head">
        <span className="small muted">{done.length} de {data.items.length} feitas · desde seg {brd(data.week)}</span>
        <button type="button" className="linkish small" onClick={openReport}>Relatório da semana</button>
      </div>
      {report && (
        <div className="wk-report" role="dialog" aria-label="Relatório da semana">
          <div className="wk-report-head">
            <strong>Relatório até agora</strong>
            <span>
              <button type="button" className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(report.text); toast('Relatório copiado'); }}>Copiar</button>
              <button type="button" className="btn sm ghost" onClick={() => setReport(null)} aria-label="Fechar relatório">✕</button>
            </span>
          </div>
          <pre className="wk-report-text">{report.text}</pre>
        </div>
      )}
      <form className="wk2-add" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="O que precisa fazer?" aria-label="Nova tarefa" maxLength={200} />
        <button className="btn primary sm" disabled={!text.trim()}>Anotar</button>
      </form>
      <div className="wk2-tabs" role="tablist">
        {[['hoje', 'Hoje'], ['semana', 'Semana'], ['feito', 'Feitas']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} <span>{counts[k]}</span></button>
        ))}
      </div>
      <div className="wk-list">
        {!list.length && (
          <div className="wk-empty">{tab === 'feito' ? 'Nada concluído ainda.' : <>Nada aqui. 🌿<br />Escreva acima ou peça pra Sol: <em>"anota: pagar o IPVA na quarta"</em>.</>}</div>
        )}
        {list.map((it) => {
          const sub = [it.carried && !it.done ? 'ficou da semana passada' : null, it.day ? DAY_LABEL[it.day] : null, it.amount != null ? money(it.amount) : null, it.priority === 'contas' ? it.note || null : null].filter(Boolean).join(' · ');
          return (
            <div key={it.id} className={`wk2-item ${it.done ? 'done' : ''}`}>
              <button className={`wk2-cb ${it.done ? 'on' : ''}`} onClick={() => toggle(it)} title={it.done ? 'Desfazer' : 'Marcar como feito'} aria-label={it.done ? `Desfazer ${it.text}` : `Marcar ${it.text} como feito`}>{it.done ? '✓' : ''}</button>
              <div className="grow wk2-text">
                {editing === it.id ? (
                  <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => saveEdit(it)} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(it); if (e.key === 'Escape') setEditing(null); }} aria-label="Editar tarefa" />
                ) : (
                  <>
                    <div>{it.text}</div>
                    {sub && <div className="wk2-sub">{sub}</div>}
                    {it.note && it.priority !== 'contas' && <div className="wk2-note">📝 {it.note}</div>}
                  </>
                )}
              </div>
              {editing !== it.id && (
                <span className="wk2-act">
                  <button title="Editar" aria-label={`Editar ${it.text}`} onClick={() => { setEditing(it.id); setDraft(it.text); }}>✎</button>
                  <button title="Apagar" aria-label={`Apagar ${it.text}`} onClick={() => del(it)}>🗑</button>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

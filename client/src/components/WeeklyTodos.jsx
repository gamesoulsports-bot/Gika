// Afazeres da semana: a lista pessoal que a Sol guarda quando você pede ("guarda pra mim…").
// Dá para marcar, apagar e escrever direto aqui. O que não foi feito passa para a semana seguinte.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from './ui.jsx';

const DAYS = [['', 'Qualquer dia'], ['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']];
const LABEL = Object.fromEntries(DAYS);
const brd = (iso) => iso.split('-').reverse().slice(0, 2).join('/');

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

export default function WeeklyTodos() {
  const toast = useToast();
  const [data, , setData] = useWeekly();
  const [text, setText] = useState('');
  const [day, setDay] = useState('');
  const [showDone, setShowDone] = useState(false);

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
    call(() => api('/agentes/afazeres', { method: 'POST', body: { text: t, day: day || null } }));
    setText('');
  };
  const toggle = (it) => call(() => api(`/agentes/afazeres/${it.id}`, { method: 'PATCH', body: { done: !it.done } }));
  const del = (it) => call(async () => { await api(`/agentes/afazeres/${it.id}`, { method: 'DELETE' }); return api('/agentes/afazeres'); });

  if (!data) return <div className="muted" style={{ padding: 16 }}>Carregando…</div>;
  const open = data.items.filter((i) => !i.done);
  const done = data.items.filter((i) => i.done);
  const groups = DAYS.map(([k]) => [k, open.filter((i) => (i.day || '') === k)]).filter(([, l]) => l.length);
  const sorted = [...groups.filter(([k]) => k), ...groups.filter(([k]) => !k)];

  return (
    <div className="wk">
      <div className="wk-head">
        <div><strong>Afazeres da semana</strong> <span className="muted small">desde seg {brd(data.week)}</span></div>
        <span className="muted small">{open.length} pra fazer · {done.length} feito{done.length === 1 ? '' : 's'}</span>
      </div>
      <form className="wk-add" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex.: ir ao banco, comprar whey…" aria-label="Novo afazer" maxLength={200} />
        <select value={day} onChange={(e) => setDay(e.target.value)} aria-label="Dia">{DAYS.map(([k, l]) => <option key={k} value={k}>{k ? l.slice(0, 3) : 'Dia'}</option>)}</select>
        <button className="btn primary sm" disabled={!text.trim()}>＋</button>
      </form>
      <div className="wk-list">
        {!open.length && !done.length && (
          <div className="wk-empty">Sua lista tá vazia. 🌿<br />Escreva aqui ou peça pra Sol: <em>"guarda nos meus afazeres: pagar o IPVA na quarta"</em>.</div>
        )}
        {!open.length && done.length > 0 && <div className="wk-empty">Tudo feito por essa semana! 🎉</div>}
        {sorted.map(([k, list]) => (
          <div key={k || 'any'} className="wk-group">
            <div className="wk-day">{LABEL[k]}</div>
            {list.map((it) => <Item key={it.id} it={it} onToggle={toggle} onDel={del} />)}
          </div>
        ))}
        {done.length > 0 && (
          <div className="wk-group">
            <button type="button" className="wk-day wk-toggle" onClick={() => setShowDone((v) => !v)}>{showDone ? '▾' : '▸'} Feitos ({done.length})</button>
            {showDone && done.map((it) => <Item key={it.id} it={it} onToggle={toggle} onDel={del} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function Item({ it, onToggle, onDel }) {
  return (
    <div className={`wk-item ${it.done ? 'done' : ''}`}>
      <label className="grow">
        <input type="checkbox" checked={it.done} onChange={() => onToggle(it)} />
        <span>{it.text}{it.carried && !it.done && <em className="wk-carried">ficou da semana passada</em>}</span>
      </label>
      <button className="btn sm ghost" title="Apagar" aria-label={`Apagar ${it.text}`} onClick={() => onDel(it)}>🗑</button>
    </div>
  );
}

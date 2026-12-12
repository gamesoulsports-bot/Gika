// Afazeres da semana: a lista pessoal que a Sol guarda quando você pede ("guarda pra mim…").
// Separada em Urgente / hoje, Esta semana, Sem prazo e Contas. O que não foi feito passa para a semana seguinte.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from './ui.jsx';

const GROUPS = [
  ['urgente', '🔴', 'Urgente / hoje'],
  ['semana', '🟠', 'Esta semana'],
  ['sem_prazo', '🟡', 'Sem prazo definido'],
  ['contas', '💰', 'Contas'],
];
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

export default function WeeklyTodos() {
  const toast = useToast();
  const [data, , setData] = useWeekly();
  const [text, setText] = useState('');
  const [group, setGroup] = useState('semana');
  const [day, setDay] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [closed, setClosed] = useState({});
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
    const body = group === 'contas'
      ? { text: t, priority: group, amount: amount || null, note: note || null }
      : { text: t, priority: group, day: day || null };
    call(() => api('/agentes/afazeres', { method: 'POST', body }));
    setText(''); setAmount(''); setNote('');
  };
  const toggle = (it) => call(() => api(`/agentes/afazeres/${it.id}`, { method: 'PATCH', body: { done: !it.done } }));
  const del = (it) => {
    if (!window.confirm(`Apagar "${it.text}"?`)) return;
    call(async () => { await api(`/agentes/afazeres/${it.id}`, { method: 'DELETE' }); return api('/agentes/afazeres'); });
  };

  if (!data) return <div className="muted" style={{ padding: 16 }}>Carregando…</div>;
  const open = data.items.filter((i) => !i.done);
  const done = data.items.filter((i) => i.done);
  const of = (k) => {
    const list = data.items.filter((i) => (i.priority || 'semana') === k);
    return [...list.filter((i) => !i.done), ...list.filter((i) => i.done)];
  };

  return (
    <div className="wk">
      <div className="wk-head">
        <div><strong>Afazeres da semana</strong> <span className="muted small">desde seg {brd(data.week)}</span></div>
        <span className="muted small">{open.length} pra fazer · {done.length} feito{done.length === 1 ? '' : 's'}</span>
        <button type="button" className="btn sm wk-report-btn" onClick={openReport}>📊 Relatório da semana</button>
      </div>
      {report && (
        <div className="wk-report" role="dialog" aria-label="Relatório da semana">
          <div className="wk-report-head">
            <strong>📊 Relatório até agora</strong>
            <span>
              <button type="button" className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(report.text); toast('Relatório copiado'); }}>📋 Copiar</button>
              <button type="button" className="btn sm ghost" onClick={() => setReport(null)} aria-label="Fechar relatório">✕</button>
            </span>
          </div>
          <pre className="wk-report-text">{report.text}</pre>
          <div className="muted small">Toda sexta às 18h o relatório completo chega sozinho no sino 🔔 e na conversa com a Sol. Dá para mudar o dia em Automações.</div>
        </div>
      )}
      <form className="wk-add" onSubmit={add}>
        <div className="wk-add-row">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={group === 'contas' ? 'Conta (ex.: Fies)' : 'Ex.: ligar pra Vivo, ir ao banco…'} aria-label="Novo afazer" maxLength={200} />
          <button className="btn primary sm" disabled={!text.trim()}>＋</button>
        </div>
        <div className="wk-add-row">
          <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Grupo">
            {GROUPS.map(([k, ic, l]) => <option key={k} value={k}>{ic} {l}</option>)}
          </select>
          {group === 'contas' ? (
            <>
              <input className="wk-amount" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="R$" inputMode="decimal" aria-label="Valor" />
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Situação (ex.: vence 15/12)" aria-label="Situação" maxLength={120} />
            </>
          ) : (
            <select value={day} onChange={(e) => setDay(e.target.value)} aria-label="Dia">{DAYS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          )}
        </div>
      </form>
      <div className="wk-list">
        {!data.items.length && (
          <div className="wk-empty">Sua lista tá vazia. 🌿<br />Escreva aqui ou peça pra Sol: <em>"guarda nos meus afazeres: pagar o IPVA na quarta"</em>.</div>
        )}
        {GROUPS.map(([k, ic, label]) => {
          const list = of(k);
          if (!list.length) return null;
          const left = list.filter((i) => !i.done).length;
          const isClosed = closed[k];
          return (
            <section key={k} className={`wk-sec wk-${k}`}>
              <button type="button" className="wk-sec-head" onClick={() => setClosed((c) => ({ ...c, [k]: !c[k] }))} aria-expanded={!isClosed}>
                <span>{ic} {label}</span>
                <span className="wk-sec-count">{left ? `${left} pra fazer` : 'tudo feito ✓'} {isClosed ? '▸' : '▾'}</span>
              </button>
              {!isClosed && (k === 'contas'
                ? <Bills list={list} onToggle={toggle} onDel={del} />
                : list.map((it) => <Item key={it.id} it={it} onToggle={toggle} onDel={del} />))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function OkButton({ it, onToggle }) {
  return it.done
    ? <button className="wk-ok on" title="Desmarcar" aria-label={`Desmarcar ${it.text}`} onClick={() => onToggle(it)}>✓</button>
    : <button className="wk-ok" title="Marcar como feito" aria-label={`Marcar ${it.text} como feito`} onClick={() => onToggle(it)}>OK</button>;
}

function Item({ it, onToggle, onDel }) {
  return (
    <div className={`wk-item ${it.done ? 'done' : ''}`}>
      <div className="grow wk-text">
        <span>{it.done && '✓ '}{it.text}</span>
        {(it.day || (it.carried && !it.done)) && (
          <em className="wk-carried">{it.day ? DAY_LABEL[it.day] : ''}{it.day && it.carried && !it.done ? ' · ' : ''}{it.carried && !it.done ? 'ficou da semana passada' : ''}</em>
        )}
      </div>
      <OkButton it={it} onToggle={onToggle} />
      <button className="wk-del" title="Apagar" aria-label={`Apagar ${it.text}`} onClick={() => onDel(it)}>🗑</button>
    </div>
  );
}

function Bills({ list, onToggle, onDel }) {
  const total = list.filter((i) => !i.done && i.amount != null && !/receber/i.test(`${i.text} ${i.note || ''}`)).reduce((a, i) => a + i.amount, 0);
  return (
    <div className="wk-bills">
      <table>
        <thead><tr><th>Item</th><th className="num">Valor</th><th>Situação</th><th aria-label="OK" /></tr></thead>
        <tbody>
          {list.map((it) => (
            <tr key={it.id} className={it.done ? 'done' : ''}>
              <td>{it.done && '✓ '}{it.text}</td>
              <td className="num">{money(it.amount)}</td>
              <td className="wk-note">{it.note || '—'}</td>
              <td className="wk-act"><OkButton it={it} onToggle={onToggle} /><button className="wk-del" title="Apagar" aria-label={`Apagar ${it.text}`} onClick={() => onDel(it)}>🗑</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {total > 0 && <div className="wk-bills-total">A pagar em aberto: <strong>{money(total)}</strong></div>}
    </div>
  );
}

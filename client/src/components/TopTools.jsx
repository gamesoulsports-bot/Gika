// Barra de cima da versão nova: busca geral, botão "Lançar" e a barra de baixo no celular.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, qs } from '../api.js';
import { can } from '../auth.js';
import { EntityForm, ICONS, Icon } from './ui.jsx';
import { currentBusiness } from './office.jsx';

/** Fecha ao clicar fora ou apertar Esc. */
function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const esc = (e) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

export function SearchBox() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return undefined; }
    let alive = true;
    const t = setTimeout(() => api(`/office/busca${qs({ q })}`).then((r) => alive && setRes(r)).catch(() => alive && setRes([])), 220);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  const go = (r) => { setOpen(false); setQ(''); nav(r.link); };
  return (
    <form className="gs-search" ref={box} role="search" onSubmit={(e) => { e.preventDefault(); if (res?.length) go(res[0]); }}>
      <input type="search" value={q} placeholder="Buscar aluno, pedido, conta…" aria-label="Buscar no sistema" onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      {open && res && (
        <div className="gs-results">
          {!res.length && <div className="gs-none">Nada encontrado para “{q.trim()}”.</div>}
          {res.map((r, i) => (
            <button type="button" key={i} onClick={() => go(r)}><span className="gs-kind">{r.kind}</span><span className="gs-title">{r.title}</span><span className="gs-detail">{r.detail}</span></button>
          ))}
        </div>
      )}
    </form>
  );
}

const OPTIONS = [
  ['Receita', 'finance_entries', 'financeiro', () => ({ kind: 'receita', business: currentBusiness(), recurring: false })],
  ['Despesa', 'finance_entries', 'financeiro', () => ({ kind: 'despesa', business: currentBusiness(), recurring: false })],
  ['Pedido Game Soul', 'gs_orders', 'gs_pedidos', () => ({})],
  ['Aluno', 'students', 'alunos', () => ({})],
  ['Compromisso', 'events', 'agenda', () => ({ business: currentBusiness() })],
];

export function QuickAdd({ user }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(null);
  const box = useDismiss(open, () => setOpen(false));
  useEffect(() => { const h = () => setOpen(true); window.addEventListener('lancar', h); return () => window.removeEventListener('lancar', h); }, []);
  const list = OPTIONS.filter(([, , mod]) => can(user, mod, 'cadastrar'));
  if (!list.length) return null;
  return (
    <div className="qa" ref={box}>
      <button className="btn primary" onClick={() => setOpen(!open)} aria-expanded={open}>Lançar</button>
      {open && <div className="qa-list">{list.map((o) => <button key={o[0]} onClick={() => { setForm(o); setOpen(false); }}>{o[0]}</button>)}</div>}
      {form && <EntityForm entity={form[1]} title={`Lançar: ${form[0].toLowerCase()}`} initial={form[3]()} onClose={() => setForm(null)} onSaved={() => { setForm(null); window.dispatchEvent(new Event('dados-mudaram')); }} />}
    </div>
  );
}

export function MobileNav({ user, onMenu }) {
  const { pathname } = useLocation();
  const item = (mod, to, label, ic) => can(user, mod) && <Link to={to} className={(to === '/' ? pathname === '/' : pathname.startsWith(to)) ? 'on' : ''}><Icon d={ICONS[ic]} size={19} />{label}</Link>;
  return (
    <nav className="mnav" aria-label="Atalhos">
      {item('ceo', '/', 'Início', 'grid')}
      {item('agenda', '/agenda', 'Agenda', 'calendar')}
      {item('alunos', '/alunos', 'Alunos', 'idcard')}
      {item('financeiro', '/financeiro', 'Financeiro', 'wallet')}
      <button onClick={onMenu}><Icon d={ICONS.list} size={19} />Menu</button>
    </nav>
  );
}

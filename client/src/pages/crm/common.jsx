import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad } from '../../components/ui.jsx';
import { BIZ_LOGO } from '../../components/office.jsx';
import { CRM_BUSINESSES, COMPANY_DEFAULTS, CRM_SOURCES, CONTACT_STATUS, label } from '@shared/crm.js';
import './crm.css';

export const money = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const pct = (v) => (v == null ? '—' : `${String(v).replace('.', ',')}%`);
export const dt = (s) => (s ? new Date(s.replace(' ', 'T') + (s.length === 19 && s.includes(' ') ? 'Z' : '')).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const d10 = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
export const srcLabel = (v) => (v ? label(CRM_SOURCES, v) : '—');
export const statusLabel = (v) => label(CONTACT_STATUS, v);
export const STATUS_TONE = { lead: 'warn', em_atendimento: 'brand', cliente: 'ok', inativo: '', perdido: 'danger' };

// ---------- Dados base (empresas, etapas, equipe) ----------
const MetaCtx = createContext(null);
export function CrmProvider({ children }) {
  const st = useLoad(() => api('/crm/meta'), []);
  if (st.error) return <div className="alert danger">{st.error.message}</div>;
  if (!st.data) return <div className="empty">Carregando…</div>;
  return <MetaCtx.Provider value={{ ...st.data, reload: st.reload }}>{children}</MetaCtx.Provider>;
}
export const useMeta = () => useContext(MetaCtx);
export const coOf = (meta, key) => meta?.companies.find((c) => c.key === key) || { key, short: COMPANY_DEFAULTS[key]?.short || key, name: key, colors: COMPANY_DEFAULTS[key]?.colors || {} };
export const NEUTRAL = { primary: '#1f2937', accent: '#64748b', text: '#ffffff' };
export const themeStyle = (colors = NEUTRAL) => ({ '--co-primary': colors.primary, '--co-accent': colors.accent, '--co-text': colors.text });

/** Empresa selecionada (guardada na URL ?co= e lembrada entre telas). "todas" = visão consolidada. */
export function useCompany({ allowAll = true } = {}) {
  const meta = useMeta();
  const [sp, setSp] = useSearchParams();
  const keys = meta.companies.map((c) => c.key);
  const saved = localStorage.getItem('g3_empresa');
  let co = sp.get('co') || saved || (allowAll && keys.length > 1 ? 'todas' : keys[0]);
  if (co === 'todas' && (!allowAll || keys.length <= 1)) co = keys[0];
  if (co !== 'todas' && !keys.includes(co)) co = allowAll && keys.length > 1 ? 'todas' : keys[0];
  useEffect(() => { if (co) localStorage.setItem('g3_empresa', co); }, [co]);
  const set = (v) => {
    const n = new URLSearchParams(sp);
    n.set('co', v);
    setSp(n, { replace: true });
  };
  return [co, set, keys];
}

export function CoTag({ co }) {
  const meta = useMeta();
  const c = coOf(meta, co);
  const col = c.colors || NEUTRAL;
  return <span className="co-tag" style={{ '--t-bg': col.primary, '--t-fg': '#fff', '--t-bd': col.primary, '--t-dot': col.accent }}><i />{c.short}</span>;
}

export function CompanySwitch({ value, onChange, allowAll = true, counts }) {
  const meta = useMeta();
  if (meta.companies.length <= 1 && !allowAll) return null;
  return (
    <div className="co-switch" role="tablist" aria-label="Empresa">
      {allowAll && meta.companies.length > 1 && (
        <button className={value === 'todas' ? 'active' : ''} onClick={() => onChange('todas')} style={{ '--sw-bg': NEUTRAL.primary }}>Grupo G3 (todas)</button>
      )}
      {meta.companies.map((c) => (
        <button key={c.key} className={value === c.key ? 'active' : ''} onClick={() => onChange(c.key)} style={{ '--sw-bg': c.colors.primary, '--sw-fg': '#fff' }}>
          {BIZ_LOGO[c.key] && <img src={BIZ_LOGO[c.key]} alt="" width={14} height={14} />}
          {c.short}
          {counts?.[c.key] > 0 && <span className="n">{counts[c.key]}</span>}
        </button>
      ))}
    </div>
  );
}

/** Cabeçalho das telas do CRM: marca (empresa ou grupo), seletor de empresa e busca global. */
export function CrmHead({ title, co, setCo, allowAll = true, children, counts }) {
  const meta = useMeta();
  const c = co && co !== 'todas' ? coOf(meta, co) : null;
  return (
    <div className="g3-head">
      <span className="g3-brand" style={themeStyle(c?.colors || NEUTRAL)}>
        <span className="dot">{c && BIZ_LOGO[c.key] ? <img src={BIZ_LOGO[c.key]} alt="" /> : 'G3'}</span>
        {c ? c.short : 'GRUPO G3'}
      </span>
      <h1>{title}</h1>
      <span className="grow" />
      {setCo && <CompanySwitch value={co} onChange={setCo} allowAll={allowAll} counts={counts} />}
      <GlobalSearch />
      {children}
    </div>
  );
}

export function GlobalSearch() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const box = useRef();
  useEffect(() => {
    if (q.trim().length < 2) return setRes(null);
    const t = setTimeout(() => api(`/crm/search?q=${encodeURIComponent(q)}`).then(setRes).catch(() => setRes(null)), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const h = (e) => { if (box.current && !box.current.contains(e.target)) setRes(null); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const empty = res && !res.contacts.length && !res.deals.length && !res.tasks.length;
  return (
    <div className="g3-search" ref={box}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
      <input type="search" placeholder="Buscar contato, telefone, oportunidade…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Busca global do CRM" />
      {res && (
        <div className="results" onClick={() => { setRes(null); setQ(''); }}>
          {empty && <div className="muted small" style={{ padding: 10 }}>Nada encontrado.</div>}
          {!!res.contacts.length && <h4>Contatos</h4>}
          {res.contacts.map((c) => <Link key={`c${c.id}`} to={`/g3-contatos?id=${c.id}`}><span>{c.full_name}</span><span className="row">{c.businesses.split(',').map((b) => <CoTag key={b} co={b} />)}</span></Link>)}
          {!!res.deals.length && <h4>Oportunidades</h4>}
          {res.deals.map((d) => <Link key={`d${d.id}`} to={`/g3-funil?co=${d.business}&deal=${d.id}`}><span>{d.title}</span><CoTag co={d.business} /></Link>)}
          {!!res.tasks.length && <h4>Tarefas</h4>}
          {res.tasks.map((t) => <Link key={`t${t.id}`} to={`/g3-tarefas?co=${t.business}`}><span>{t.title}</span><CoTag co={t.business} /></Link>)}
        </div>
      )}
    </div>
  );
}

export function OwnerSelect({ co, value, onChange, placeholder = 'Sem responsável', allowMe = false }) {
  const meta = useMeta();
  const list = co && co !== 'todas' ? meta.team[co] || [] : [...new Map(Object.values(meta.team).flat().map((u) => [u.id, u])).values()];
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{placeholder}</option>
      {allowMe && <option value="eu">Minhas</option>}
      {list.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </select>
  );
}

export function Drawer({ title, sub, onClose, children, actions, colors }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="drawer-bg crm" style={themeStyle(colors)} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <div><h2 style={{ margin: 0 }}>{title}</h2>{sub && <div className="small muted" style={{ marginTop: 4 }}>{sub}</div>}</div>
          <div className="row">{actions}<button className="btn ghost sm" onClick={onClose} aria-label="Fechar">✕</button></div>
        </header>
        <div className="body">{children}</div>
      </div>
    </div>
  );
}

/** Campo simples com rótulo e erro vindo do servidor. */
export function Field({ label: l, error, children, full }) {
  return <label className={full ? 'full' : ''}>{l}{children}{error && <span className="fld-err">{error}</span>}</label>;
}
export function ExtraFields({ fields, value, onChange }) {
  return (fields || []).map((f) => (
    <Field key={f.name} label={f.label}>
      {f.type === 'select' ? (
        <select value={value?.[f.name] ?? ''} onChange={(e) => onChange({ ...value, [f.name]: e.target.value || undefined })}>
          <option value="">—</option>
          {f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      ) : (
        <input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} value={value?.[f.name] ?? ''} onChange={(e) => onChange({ ...value, [f.name]: e.target.value || undefined })} />
      )}
    </Field>
  ));
}

export const companiesFor = (co, meta) => (co === 'todas' ? meta.companies.map((c) => c.key) : [co]);
export { CRM_BUSINESSES };

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { data, br, brDateTime, num, todayStr } from '../api.js';
import { SheetTools } from './SheetTools.jsx';
import { can, useAuth } from '../auth.js';

// ---------- Toast ----------
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const timer = useRef();
  const show = useCallback((msg, type = 'ok') => {
    setT({ msg, type });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setT(null), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && <div className={`toast ${t.type === 'error' ? 'error' : ''}`} role="status">{t.msg}</div>}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---------- Carregamento de dados ----------
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve(fn())
      .then((d) => alive && setState({ data: d, loading: false, error: null }))
      .catch((e) => alive && setState({ data: null, loading: false, error: e }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((x) => x + 1) };
}

export function Loading({ state, children }) {
  if (state.error) return <div className="alert danger">{state.error.message}</div>;
  if (state.loading && !state.data) return <div className="empty">Carregando…</div>;
  return children(state.data);
}

// ---------- Componentes básicos ----------
export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn ghost sm" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'active' : ''} onClick={() => onChange(k)}>
          {plain(label)}
        </button>
      ))}
    </div>
  );
}

const BADGE_TONE = {
  ativo: 'ok', realizada: 'ok', concluido: 'ok', concluida: 'ok', entregue: 'ok', fechado: 'ok', resolvido: 'ok', analisado: 'ok',
  pendente: 'warn', agendada: 'warn', rascunho: 'warn', revisao: 'warn', aberto: 'warn', pausado: 'warn', em_revisao: 'warn', negociacao: 'warn', proposta_enviada: 'warn',
  inativo: 'danger', vencido: 'danger', perdido: 'danger', cancelado: 'danger', inadimplente: 'danger', devolvido: 'danger', trial: 'warn', novo: 'warn', pago: 'brand', enviado: 'brand', publicado: 'ok', alta: 'danger', arquivado: '', encerrado: '',
};
export const Badge = ({ value, children, tone }) => <span className={`badge ${tone ?? BADGE_TONE[value] ?? 'brand'}`}>{children}</span>;

// Visual de sistema corporativo: tira o emoji do início de títulos, abas e indicadores (o texto continua igual).
const EMOJI_START = /^(?:[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}][\u{FE0F}\u{200D}\p{Extended_Pictographic}]*\s*)+/u;
export const plain = (v) => (typeof v === 'string' ? v.replace(EMOJI_START, '') : v);
export const Icon = ({ d, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{[].concat(d).map((x) => <path key={x} d={x} />)}</svg>
);
export const Ic = ({ n, size = 16 }) => <Icon d={ICONS[n]} size={size} />;
export const ICONS = {
  mic: ['M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z', 'M19 10v1a7 7 0 0 1-14 0v-1', 'M12 18v4'],
  phone: ['M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z'],
  volume: ['M11 5 6 9H2v6h4l5 4V5z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M19 5a10 10 0 0 1 0 14'],
  stop: ['M6 6h12v12H6z'],
  link: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'],
  eye: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
  note: ['M4 4h16v12l-4 4H4z', 'M16 20v-4h4', 'M8 9h8', 'M8 13h5'],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
  send: ['M22 2 11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  mail: ['M4 4h16v16H4z', 'M22 6l-10 7L2 6'],
  building: ['M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16', 'M15 9h4a1 1 0 0 1 1 1v11', 'M3 21h18', 'M8 8h3', 'M8 12h3', 'M8 16h3'],
  gear: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.7 21a2 2 0 0 1-3.4 0'],
  chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  grid: ['M4 4h6v7H4z', 'M14 4h6v4h-6z', 'M14 12h6v8h-6z', 'M4 15h6v5H4z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
  idcard: ['M5 4h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M9 2v4', 'M15 2v4', 'M12 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', 'M8 18a4 4 0 0 1 8 0'],
  box: ['M21 8 12 3 3 8v8l9 5 9-5z', 'M3 8l9 5 9-5', 'M12 13v8'],
  laptop: ['M4 5h16v10H4z', 'M2 19h20'],
  dumbbell: ['M6 7v10', 'M3 9v6', 'M18 7v10', 'M21 9v6', 'M6 12h12'],
  calendar: ['M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M16 3v4', 'M8 3v4', 'M4 10h16', 'M8 14h.01', 'M12 14h.01', 'M16 14h.01', 'M8 17h.01', 'M12 17h.01'],
  wallet: ['M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6', 'M17 14h.01'],
  chart: ['M3 20h18', 'M6 16v2', 'M10 12v6', 'M14 14v4', 'M18 9v9', 'M5 11l5-4 4 3 6-6'],
  clipboard: ['M9 4h6v3H9z', 'M15 5h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3', 'M9 12h6', 'M9 16h4'],
  userplus: ['M14 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M19 8v6', 'M22 11h-6'],
  cart: ['M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6', 'M9 20h.01', 'M17 20h.01'],
  funnel: ['M3 4h18l-7 8v6l-4 2v-8z'],
  rocket: ['M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2', 'M9 12a12 12 0 0 1 11-9 12 12 0 0 1-9 11', 'M9 12l3 3', 'M9 12H5l2-4h4', 'M12 15v4l4-2v-4'],
  bot: ['M5 9h14v10H5z', 'M12 5v4', 'M9 14h.01', 'M15 14h.01', 'M12 3h.01'],
  zap: ['M13 2 4 14h7l-1 8 9-12h-7z'],
  check: ['M9 11l3 3 8-8', 'M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11'],
  meeting: ['M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2', 'M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M21 20v-2a3 3 0 0 0-2-2.8'],
  megaphone: ['M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z', 'M17 9a4 4 0 0 1 0 6'],
  heart: ['M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21.5l8.8-8.8a5 5 0 0 0 0-7.1z'],
  target: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z', 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
  file: ['M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h6'],
  lock: ['M6 11h12v10H6z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  shield: ['M12 21s8-4 8-10V5l-8-3-8 3v6c0 6 8 10 8 10z'],
  admin: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
};

export const Kpi = ({ label, value, sub, tone, onClick }) => (
  <div className={`kpi ${tone || ''} ${onClick ? 'link' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined}>
    <div className="label">{plain(label)}</div>
    <div className="value">{value}</div>
    {sub && <div className="sub">{sub}</div>}
  </div>
);

// ---------- Referências (selects de outros cadastros) ----------
const refCache = new Map();
export function invalidateRefs(entity) {
  refCache.delete(entity);
}
export function useRefOptions(entity, params) {
  const key = entity + JSON.stringify(params || {});
  const [opts, setOpts] = useState(refCache.get(key) || null);
  useEffect(() => {
    if (refCache.has(key)) return setOpts(refCache.get(key));
    data.list(entity, { limit: 5000, ...(params || {}) }).then((rows) => {
      const title = ENTITIES[entity].title || 'id';
      const o = rows.map((r) => [r.id, r[title] ?? `#${r.id}`, r]);
      refCache.set(key, o);
      setOpts(o);
    }).catch(() => setOpts([]));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return opts || [];
}

export function RefSelect({ entity, value, onChange, params, placeholder = 'Selecione…', disabled }) {
  const opts = useRefOptions(entity, params);
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} disabled={disabled}>
      <option value="">{placeholder}</option>
      {opts.map(([id, label]) => (
        <option key={id} value={id}>{label}</option>
      ))}
    </select>
  );
}

// ---------- Campos ----------
export function MetricsEditor({ value, onChange }) {
  const rows = value?.length ? value : [];
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div>
      {rows.map((m, i) => (
        <div className="metrics-row" key={i}>
          <input placeholder="Teste / medida" value={m.name || ''} onChange={(e) => set(i, 'name', e.target.value)} />
          <input placeholder="Valor" inputMode="decimal" value={m.value ?? ''} onChange={(e) => set(i, 'value', e.target.value)} />
          <input placeholder="Unidade" value={m.unit || ''} onChange={(e) => set(i, 'unit', e.target.value)} />
          <select value={m.side || ''} onChange={(e) => set(i, 'side', e.target.value)}>
            <option value="">Lado —</option>
            <option value="D">Direito</option>
            <option value="E">Esquerdo</option>
            <option value="Bilateral">Bilateral</option>
          </select>
          <button type="button" className="btn sm danger" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remover medição">✕</button>
        </div>
      ))}
      <button type="button" className="btn sm" onClick={() => onChange([...rows, { name: '', value: '', unit: '', side: '' }])}>+ Adicionar medição</button>
      <div className="muted small" style={{ marginTop: 4 }}>Use sempre o mesmo nome para o mesmo teste: a comparação entre avaliações é feita pelo nome e pelo lado.</div>
    </div>
  );
}

/** Aluno + segundo cadastro (dupla): a dupla aparece na lista como uma opção própria. */
function StudentPersonSelect({ value, person, onPick }) {
  const opts = useRefOptions('students', { exclude_status: 'arquivado' });
  const list = opts.flatMap(([id, label, r]) => [[`${id}`, label], ...(r?.partner_name ? [[`${id}|dupla`, r.partner_name]] : [])])
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const cur = value ? `${value}${person === 'dupla' ? '|dupla' : ''}` : '';
  return (
    <select value={cur} onChange={(e) => { const [id, p] = e.target.value.split('|'); onPick(id ? Number(id) : null, p === 'dupla' ? 'dupla' : null); }}>
      <option value="">Selecione…</option>
      {list.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

export function FieldInput({ field: f, value, onChange, values, onChangeMany }) {
  switch (f.type) {
    case 'textarea':
      return <textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'select':
      return (
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">Selecione…</option>
          {f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      );
    case 'bool':
      return (
        <label className="check">
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> Sim
        </label>
      );
    case 'ref':
      if (f.withPartner && onChangeMany) return <StudentPersonSelect value={value} person={values?.person} onPick={(id, p) => onChangeMany({ [f.name]: id, person: p })} />;
      return <RefSelect entity={f.ref} value={value} onChange={onChange} params={f.ref === 'students' ? { exclude_status: 'arquivado' } : undefined} />;
    case 'json':
      return <textarea value={Array.isArray(value) ? value.join('\n') : value ?? ''} onChange={(e) => onChange(e.target.value.split('\n'))} />;
    case 'metrics':
      return <MetricsEditor value={value} onChange={onChange} />;
    case 'number':
      return <input type="number" step="any" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'date':
      return <input type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'datetime':
      return <input type="datetime-local" value={value ? String(value).slice(0, 16) : ''} onChange={(e) => onChange(e.target.value)} />;
    case 'email':
      return <input type="email" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'phone':
      return <input type="tel" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="(00) 00000-0000" />;
    case 'url':
      return <input type="url" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="https://" />;
    default:
      return <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

export function formatValue(f, row) {
  const v = row[f.name];
  if (v === null || v === undefined || v === '') return <span className="muted">—</span>;
  switch (f.type) {
    case 'select': return f.name === 'status' || f.name === 'stage' || f.name === 'priority' ? <Badge value={v}>{optionLabel(f.options, v)}</Badge> : optionLabel(f.options, v);
    case 'bool': return v ? 'Sim' : 'Não';
    case 'date': return br(v);
    case 'datetime': return brDateTime(v);
    case 'ref': return row[`${f.name}_label`] ?? `#${v}`;
    case 'number': return num(v);
    case 'json': return Array.isArray(v) ? v.join(' → ') : v;
    case 'url': {
      const u = String(v);
      let short = u.replace(/^https?:\/\/(www\.)?/, '');
      if (short.length > 40) short = short.slice(0, 40) + '…';
      return (
        <a href={u} target="_blank" rel="noreferrer noopener" title={u} onClick={(e) => e.stopPropagation()}
          style={{ display: 'inline-block', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'bottom' }}>{short}</a>
      );
    }
    case 'textarea': return <span title={v}>{String(v).length > 90 ? String(v).slice(0, 90) + '…' : v}</span>;
    default: return String(v);
  }
}

const defaults = (ent) => {
  const o = {};
  for (const f of ent.fields) {
    if (f.system) continue;
    if (f.default !== undefined) o[f.name] = f.default === 'today' ? todayStr() : f.default;
  }
  return o;
};

/** Formulário genérico gerado a partir do schema compartilhado. */
export function EntityForm({ entity, initial, fixed = {}, hide = [], onSaved, onClose, onDeleted, title, canDelete = true }) {
  const ent = ENTITIES[entity];
  const toast = useToast();
  const isEdit = !!initial?.id;
  const { user } = useAuth() || {};
  // Sem permissão: o formulário fica só para consulta (o servidor também recusa).
  const mayDelete = canDelete && can(user, ent.module, 'excluir');
  const maySave = can(user, ent.module, isEdit ? 'editar' : 'cadastrar');
  const [values, setValues] = useState(() => ({ ...defaults(ent), ...(initial || {}), ...fixed }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const fields = ent.fields.filter((f) => !f.system && !f.hidden && !(f.name in fixed) && !hide.includes(f.name));

  async function submit(e) {
    e?.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body = {};
      for (const f of ent.fields) if (!f.system && f.name in values) body[f.name] = values[f.name];
      const saved = isEdit ? await data.update(entity, initial.id, body) : await data.create(entity, body);
      invalidateRefs(entity);
      toast(isEdit ? 'Alterações salvas.' : `${ent.label} cadastrado(a).`);
      onSaved?.(saved);
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }
  async function remove() {
    if (!window.confirm('Excluir este registro? Esta ação não pode ser desfeita.')) return;
    setSaving(true);
    try {
      await data.remove(entity, initial.id);
      invalidateRefs(entity);
      toast('Registro excluído.');
      (onDeleted || onSaved)?.(null);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }
  const wideTypes = ['textarea', 'json', 'metrics'];
  return (
    <Modal
      title={title || (isEdit ? `Editar ${ent.label.toLowerCase()}` : `Novo(a) ${ent.label.toLowerCase()}`)}
      onClose={onClose}
      wide={fields.some((f) => f.type === 'metrics')}
      footer={
        <>
          {isEdit && mayDelete && <button className="btn ghost danger" style={{ marginRight: 'auto' }} onClick={remove} disabled={saving} type="button">Excluir</button>}
          {!maySave && <span className="muted small" style={{ marginRight: 'auto' }}>Você tem acesso só para consulta.</span>}
          <button className="btn" onClick={onClose} type="button">{maySave ? 'Cancelar' : 'Fechar'}</button>
          {maySave && <button className="btn primary" onClick={submit} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>}
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} noValidate>
        {fields.map((f) => (
          <label key={f.name} className={`field ${wideTypes.includes(f.type) ? 'full' : ''} ${errors[f.name] ? 'has-error' : ''}`}>
            <span>{f.label}{f.required ? ' *' : ''}</span>
            <FieldInput field={f} value={values[f.name]} values={values} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} onChangeMany={(o) => setValues((s) => ({ ...s, ...o }))} />
            {errors[f.name] && <span className="field-error">{errors[f.name]}</span>}
          </label>
        ))}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Tabela genérica com busca, filtros, criação, edição e exclusão. */
export function EntityTable({
  entity, params = {}, filterParams = {}, columns, hideColumns = [], onRowClick, rowActions, toolbar, fixed = {}, hideFields = [],
  canCreate = true, canEdit = true, canDelete = true, defaultFilters = {}, title, reloadKey, emptyText, createLabel, sheet = true,
}) {
  const ent = ENTITIES[entity];
  const toast = useToast();
  const { user } = useAuth() || {};
  canCreate = canCreate && can(user, ent.module, 'cadastrar');
  canDelete = canDelete && can(user, ent.module, 'excluir');
  const canExport = can(user, ent.module, 'administrar');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState(defaultFilters);
  const [editing, setEditing] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const queryParams = useMemo(() => ({ ...filters, ...params, ...filterParams, q: debounced }), [filters, params, filterParams, debounced]); // filterParams: só filtra a lista (não fixa campos no formulário)
  const state = useLoad(() => data.list(entity, queryParams), [entity, JSON.stringify(queryParams), reloadKey]);
  const cols = columns
    ? columns.map((c) => (typeof c === 'string' ? ent.fields.find((f) => f.name === c) : c))
    : ent.fields.filter((f) => f.list && !(f.name in params) && !hideColumns.includes(f.name));
  const filterFields = ent.fields.filter((f) => f.filter && f.type === 'select' && !(f.name in params) && !(f.name in filterParams));

  async function del(row) {
    if (!window.confirm(`Excluir este registro? Esta ação não pode ser desfeita.`)) return;
    try {
      await data.remove(entity, row.id);
      invalidateRefs(entity);
      toast('Registro excluído.');
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <div className="row filters">
          {title && <h2 style={{ margin: '0 8px 0 0' }}>{title}</h2>}
          <input className="search" type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          {filterFields.map((f) => (
            <select key={f.name} value={filters[f.name] || ''} onChange={(e) => setFilters((s) => ({ ...s, [f.name]: e.target.value }))} aria-label={f.label}>
              <option value="">{f.label}: todos</option>
              {f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          ))}
        </div>
        <div className="row">
          {toolbar}
          {sheet && <SheetTools entity={entity} canImport={canCreate} canExport={canExport} query={queryParams} fixed={{ ...params, ...fixed }} onImported={() => state.reload()} />}
          {canCreate && <button className="btn primary" onClick={() => setEditing({})}>+ {createLabel || `Novo(a) ${ent.label.toLowerCase()}`}</button>}
        </div>
      </div>
      <Loading state={state}>
        {(rows) =>
          rows.length === 0 ? (
            <div className="empty">{emptyText || 'Nenhum registro encontrado.'}</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    {cols.map((c) => <th key={c.name}>{c.label}</th>)}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={onRowClick ? 'clickable' : ''} onClick={() => onRowClick?.(r)}>
                      {cols.map((c) => <td key={c.name}>{c.render ? c.render(r) : formatValue(c, r)}</td>)}
                      <td className="actions" onClick={(e) => e.stopPropagation()}>
                        {rowActions?.(r, state.reload)}
                        {canEdit && <button className="btn sm ghost" onClick={() => setEditing(r)}>Editar</button>}
                        {canDelete && <button className="btn sm ghost danger" onClick={() => del(r)}>Excluir</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loading>
      {editing && (
        <EntityForm
          entity={entity}
          initial={editing.id ? editing : null}
          fixed={{ ...params, ...fixed }}
          hide={hideFields}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </div>
  );
}

export const PageHead = ({ title, sub, children }) => (
  <div className="spread" style={{ marginBottom: 18 }}>
    <div>
      <h1>{plain(title)}</h1>
      {sub && <div className="muted" style={{ marginTop: 4 }}>{sub}</div>}
    </div>
    <div className="row">{children}</div>
  </div>
);

/** Ícone de lixeira (excluir). */
export const TrashIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}>
    <path d="M3 6h18" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" />
  </svg>
);

/**
 * Botão para editar um registro de onde ele aparece (painéis, resumos, listas).
 * Busca o registro completo e abre o formulário do próprio cadastro. Só aparece para quem pode editar.
 */
export function EditButton({ entity, id, onSaved, label = 'Editar', title = 'Editar' }) {
  const { user } = useAuth();
  const toast = useToast();
  const [row, setRow] = useState(null);
  const ent = ENTITIES[entity];
  if (!ent || !id || !can(user, ent.module, 'editar')) return null;
  const open = async (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    try { setRow(await data.get(entity, id)); } catch (err) { toast(err.message, 'error'); }
  };
  return (
    <>
      <button type="button" className="btn sm ghost edit-btn" title={title} aria-label={title} onClick={open}>{label}</button>
      {row && <EntityForm entity={entity} initial={row} onClose={() => setRow(null)} onSaved={() => { setRow(null); onSaved?.(); }} onDeleted={() => { setRow(null); onSaved?.(); }} />}
    </>
  );
}

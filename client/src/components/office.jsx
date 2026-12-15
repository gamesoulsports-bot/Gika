import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BUSINESSES, NOTE_AREAS, optionLabel } from '@shared/schema.js';
import { data } from '../api.js';
import { EntityForm, Loading, useLoad } from './ui.jsx';
import gfitMark from '../assets/logos/gfit-mark.svg';
import gamesoulMark from '../assets/logos/gamesoul-mark.png';
import gikaMark from '../assets/logos/gika-mark.png';

export const money = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const bizLabel = (k) => optionLabel(BUSINESSES, k);
export const BIZ_COLOR = { grupo: '#111111', gika: '#B8901A', gfit: '#4A4A4A', gamesoul: '#7A6A2E', pessoal: '#8C8C8C' };
export const BIZ_LOGO = { gika: gikaMark, gfit: gfitMark, gamesoul: gamesoulMark };
export const BizMark = ({ value, size = 16 }) => (BIZ_LOGO[value] ? <img className="biz-mark" src={BIZ_LOGO[value]} alt="" width={size} height={size} /> : null);
export const BizTag = ({ value }) => (
  <span className="biz" style={{ background: (BIZ_COLOR[value] || '#888') + '22', color: BIZ_COLOR[value] || '#555' }}>{bizLabel(value)}</span>
);

/** Filtro de empresa guardado na URL (?empresa=gika). */
// As informações de cada empresa ficam separadas: sempre há uma empresa selecionada (não existe "Todas").
// A escolha é lembrada entre as páginas.
const BIZ_KEYS = BUSINESSES.map((b) => b[0]);
export const currentBusiness = () => {
  const v = localStorage.getItem('gika_empresa');
  return BIZ_KEYS.includes(v) ? v : 'gika';
};
export function useBusiness() {
  const [sp, setSp] = useSearchParams();
  const fromUrl = sp.get('empresa');
  const business = BIZ_KEYS.includes(fromUrl) ? fromUrl : currentBusiness();
  useEffect(() => {
    localStorage.setItem('gika_empresa', business);
  }, [business]);
  const set = (v) => {
    if (!BIZ_KEYS.includes(v)) return;
    localStorage.setItem('gika_empresa', v);
    const n = new URLSearchParams(sp);
    n.set('empresa', v);
    setSp(n, { replace: true });
  };
  return [business, set];
}

export function BusinessTabs({ value, onChange, include = BUSINESSES.map((b) => b[0]), extra }) {
  return (
    <div className="biz-tabs" role="tablist" aria-label="Empresa">
      {BUSINESSES.filter(([k]) => include.includes(k)).map(([k, l]) => (
        <button key={k} className={value === k ? 'active' : ''} onClick={() => onChange(k)} style={value === k ? { borderColor: BIZ_COLOR[k], color: BIZ_COLOR[k] } : undefined}><BizMark value={k} />{l}</button>
      ))}
      {extra && <button className={extra.active ? 'active' : ''} onClick={extra.onClick}>{extra.label}</button>}
    </div>
  );
}

/** Quadro de anotações (texto livre) por área. */
export function NotesBoard({ business, areas, title = 'Anotações', reloadKey }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('business_notes', business ? { business } : {}), [business, rk, reloadKey]);
  return (
    <div className="stack">
      <div className="spread">
        <h2 style={{ margin: 0 }}>{title}</h2>
        <button className="btn sm" onClick={() => setEditing({})}>+ Nova anotação</button>
      </div>
      <Loading state={state}>
        {(rows) => {
          const list = rows.filter((r) => !areas || areas.includes(r.area));
          if (!list.length) return <div className="empty">Nenhuma anotação ainda. Clique em + Nova anotação.</div>;
          return (
            <div className="grid g2">
              {list.map((n) => (
                <div key={n.id} className="card note">
                  <div className="spread" style={{ marginBottom: 6 }}>
                    <h3 style={{ margin: 0 }}>{n.title}</h3>
                    <div className="row"><BizTag value={n.business} /><span className="small muted">{optionLabel(NOTE_AREAS, n.area)}</span><button className="btn sm ghost" onClick={() => setEditing(n)}>Editar</button></div>
                  </div>
                  <div className="pre">{n.content || <span className="muted">—</span>}</div>
                </div>
              ))}
            </div>
          );
        }}
      </Loading>
      {editing && (
        <EntityForm
          entity="business_notes"
          initial={editing.id ? editing : { business: business || 'grupo', area: areas?.[0] || 'geral' }}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setRk((x) => x + 1); }}
        />
      )}
    </div>
  );
}

export function Progress({ value }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return <div className="progress" title={`${v}%`}><div style={{ width: v + '%' }} /></div>;
}

/** Quadro (kanban) genérico: arrastar o cartão muda o campo `field`. */
export function Kanban({ entity, field, columns, params = {}, card, extraActions, reloadKey, newDefaults = {}, createLabel = '+ Novo(a)' }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [err, setErr] = useState(null);
  const state = useLoad(() => data.list(entity, params), [entity, JSON.stringify(params), rk, reloadKey]);
  async function move(id, value) {
    try {
      setErr(null);
      await data.update(entity, id, { [field]: value });
      setRk((x) => x + 1);
    } catch (e) {
      setErr(e.message);
    }
  }
  return (
    <div className="stack">
      <div className="row"><button className="btn primary" onClick={() => setEditing(newDefaults)}>{createLabel}</button>{err && <span className="field-error">{err}</span>}</div>
      <Loading state={state}>
        {(rows) => (
          <div className="kanban">
            {columns.map(([k, label]) => {
              const list = rows.filter((r) => r[field] === k);
              return (
                <div key={k} className={`kcol ${over === k ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)} onDrop={() => { setOver(null); if (drag) move(drag, k); }}>
                  <div className="spread small"><strong>{label}</strong><span className="muted">{list.length}</span></div>
                  {list.map((r) => (
                    <div key={r.id} className="kcard" draggable onDragStart={() => setDrag(r.id)} onClick={() => setEditing(r)}>
                      {card(r)}
                      <div className="stack" style={{ marginTop: 6, gap: 6 }} onClick={(e) => e.stopPropagation()}>
                        <select className="small" value={r[field]} onChange={(e) => move(r.id, e.target.value)} aria-label="Mover para">
                          {columns.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
                        </select>
                        {extraActions?.(r, () => setRk((x) => x + 1))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </Loading>
      {editing && <EntityForm entity={entity} initial={editing.id ? editing : null} fixed={editing.id ? {} : { ...params, ...editing }} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

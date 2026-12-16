import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, qs, todayStr } from '../../api.js';
import { useLoad, Modal, useToast } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { CRM_SOURCES } from '@shared/crm.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, OwnerSelect, money, d10 } from './common.jsx';
import { DealModal } from './forms.jsx';

function Funil() {
  const meta = useMeta();
  const { user } = useAuth();
  const toast = useToast();
  const [co, setCo] = useCompany({ allowAll: false });
  const [sp, setSp] = useSearchParams();
  const [f, setF] = useState({ q: '', owner_id: '', source: '' });
  const [open, setOpen] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [lost, setLost] = useState(null);
  const stages = meta.stages[co] || [];
  const st = useLoad(() => api(`/crm/deals${qs({ business: co, ...f })}`), [co, f.q, f.owner_id, f.source]);
  const [deals, setDeals] = useState([]);
  useEffect(() => { if (st.data) setDeals(st.data); }, [st.data]);
  const canEdit = can(user, 'crm_funil', 'editar');

  // Link direto (?deal=123), vindo da busca global ou do painel.
  const dealParam = sp.get('deal');
  useEffect(() => {
    if (!dealParam) return;
    api(`/crm/deals/${dealParam}`).then(setOpen).catch((e) => toast(e.message, 'error'));
    const n = new URLSearchParams(sp); n.delete('deal'); setSp(n, { replace: true });
  }, [dealParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = async (deal, stage, lost_reason) => {
    if (!canEdit || deal.stage_id === stage.id) return;
    if (stage.kind === 'perdido' && !lost_reason) return setLost({ deal, stage, reason: deal.lost_reason || '' });
    const prev = deals;
    setDeals(deals.map((d) => (d.id === deal.id ? { ...d, stage_id: stage.id, stage_kind: stage.kind } : d)));
    try {
      await api(`/crm/deals/${deal.id}`, { method: 'PUT', body: { stage_id: stage.id, ...(lost_reason ? { lost_reason } : {}) } });
      toast(`Movida para “${stage.name}”.`);
      st.reload();
    } catch (e) {
      setDeals(prev);
      toast(e.message, 'error');
    }
  };
  const c = coOf(meta, co);
  return (
    <div className="crm" style={themeStyle(c.colors)}>
      <CrmHead title="Funil de vendas" co={co} setCo={setCo} allowAll={false} counts={meta.unread}>
        {can(user, 'crm_funil', 'cadastrar') && <button className="btn primary" onClick={() => setOpen({ business: co })}>+ Oportunidade</button>}
      </CrmHead>
      <div className="g3-filters">
        <label>Buscar<input type="search" placeholder="Título ou contato" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
        <label>Responsável<OwnerSelect co={co} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v || '' })} placeholder="Todos" /></label>
        <label>Origem<select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><option value="">Todas</option>{CRM_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <span className="small muted" style={{ alignSelf: 'center' }}>Ganhas/perdidas aparecem por 30 dias após o fechamento.{can(user, 'crm_config', 'editar') && <> <Link to={`/g3-config?co=${co}&tab=etapas`}>Personalizar etapas</Link></>}</span>
      </div>
      {st.error && <div className="alert danger">{st.error.message}</div>}
      <div className="kanban">
        {stages.map((s) => {
          const list = deals.filter((d) => d.stage_id === s.id);
          const total = list.reduce((a, d) => a + (Number(d.value) || 0), 0);
          return (
            <div key={s.id} className={`k-col ${over === s.id ? 'over' : ''}`} data-kind={s.kind}
              onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(s.id); } }}
              onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); const d = deals.find((x) => x.id === drag); setDrag(null); if (d) move(d, s); }}>
              <header>
                <div className="t"><span>{s.name}</span><span className="badge">{list.length}</span></div>
                <div className="s">{money(total)}</div>
              </header>
              <div className="k-list">
                {list.map((d) => (
                  <div key={d.id} className={`k-card ${drag === d.id ? 'dragging' : ''}`} draggable={canEdit}
                    onDragStart={(e) => { setDrag(d.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { setDrag(null); setOver(null); }}
                    onClick={async () => setOpen(await api(`/crm/deals/${d.id}`))}>
                    <div className="t">{d.title}</div>
                    <div className="small muted">{d.contact_name}</div>
                    <div className="m">
                      <span className="v">{money(d.value)}</span>
                      <span>{d.owner_name || 'Sem responsável'}</span>
                    </div>
                    {(d.next_contact_date || d.lost_reason) && (
                      <div className="m">
                        {d.next_contact_date && <span style={{ color: d.next_contact_date < todayStr() && d.status === 'aberta' ? 'var(--danger)' : undefined }}>Próx. contato {d10(d.next_contact_date)}</span>}
                        {d.lost_reason && <span>Motivo: {d.lost_reason}</span>}
                      </div>
                    )}
                    {canEdit && (
                      <select value={d.stage_id} onClick={(e) => e.stopPropagation()} onChange={(e) => move(d, stages.find((x) => x.id === Number(e.target.value)))} aria-label="Mover para etapa">
                        {stages.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {open && <DealModal deal={open.id ? open : null} co={co} onClose={() => setOpen(null)} onSaved={(d, o) => { if (o?.keepOpen) setOpen(d); else setOpen(null); st.reload(); }} />}
      {lost && (
        <Modal title="Motivo da perda" onClose={() => setLost(null)} footer={<><button className="btn" onClick={() => setLost(null)}>Cancelar</button><button className="btn primary" disabled={!lost.reason.trim()} onClick={() => { move(lost.deal, lost.stage, lost.reason.trim()); setLost(null); }}>Confirmar</button></>}>
          <div className="stack">
            <div className="small muted">{lost.deal.title}</div>
            <input autoFocus value={lost.reason} onChange={(e) => setLost({ ...lost, reason: e.target.value })} placeholder="Ex.: preço, sem retorno, escolheu concorrente, sem horário" />
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function FunilPage() {
  return <CrmProvider><Funil /></CrmProvider>;
}

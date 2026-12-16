import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, qs } from '../../api.js';
import { useLoad } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { CONTACT_STATUS, CRM_SOURCES } from '@shared/crm.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, NEUTRAL, CoTag, OwnerSelect, d10, srcLabel, statusLabel, STATUS_TONE } from './common.jsx';
import { NewContactModal } from './forms.jsx';
import { ContactDrawer } from './ContactDrawer.jsx';

function Contatos() {
  const meta = useMeta();
  const { user } = useAuth();
  const [co, setCo] = useCompany();
  const [sp, setSp] = useSearchParams();
  const [f, setF] = useState({ q: '', status: '', source: '', owner_id: '', tag: '' });
  const [creating, setCreating] = useState(false);
  const openId = sp.get('id');
  const setOpen = (id) => { const n = new URLSearchParams(sp); if (id) n.set('id', id); else n.delete('id'); setSp(n, { replace: true }); };
  const st = useLoad(() => api(`/crm/contacts${qs({ business: co, ...f })}`), [co, f.status, f.source, f.owner_id, f.tag, f.q]);
  const rows = st.data || [];
  const colors = co !== 'todas' ? coOf(meta, co).colors : NEUTRAL;
  return (
    <div className="crm" style={themeStyle(colors)}>
      <CrmHead title="Contatos" co={co} setCo={setCo} counts={meta.unread}>
        {can(user, 'crm_contatos', 'cadastrar') && <button className="btn primary" onClick={() => setCreating(true)}>+ Novo contato</button>}
      </CrmHead>
      <div className="g3-filters">
        <label>Buscar<input type="search" placeholder="Nome, e-mail, telefone" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
        <label>Situação<select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Todas</option>{CONTACT_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Origem<select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><option value="">Todas</option>{CRM_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Responsável<OwnerSelect co={co} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v || '' })} placeholder="Todos" /></label>
        <label>Etiqueta<input value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value.trim() })} placeholder="ex.: vip" /></label>
      </div>
      {st.error && <div className="alert danger">{st.error.message}</div>}
      <div className="card flush">
        <div className="table-wrap">
          <table className="table">
            <thead><tr>{co === 'todas' && <th>Empresa</th>}<th>Nome</th><th>WhatsApp / e-mail</th><th>Situação</th><th>Origem</th><th>Entrada</th><th>Responsável</th><th>Próxima atividade</th><th>Etiquetas</th></tr></thead>
            <tbody>
              {st.loading && !st.data && <tr><td colSpan={9} className="muted">Carregando…</td></tr>}
              {st.data && !rows.length && <tr><td colSpan={9} className="muted">Nenhum contato encontrado. {can(user, 'crm_contatos', 'cadastrar') && 'Cadastre o primeiro em “+ Novo contato” ou importe os dados já existentes em Configurações › Importar.'}</td></tr>}
              {rows.map((r) => (
                <tr key={`${r.id}-${r.business}`} style={{ cursor: 'pointer' }} onClick={() => setOpen(r.id)}>
                  {co === 'todas' && <td><CoTag co={r.business} /></td>}
                  <td><strong>{r.full_name}</strong>{r.companies_count > 1 && <div className="small muted">em {r.companies_count} empresas do grupo</div>}{r.open_deals > 0 && <div className="small muted">{r.open_deals} oportunidade(s) aberta(s)</div>}</td>
                  <td className="small">{r.whatsapp ? `+${r.whatsapp}` : '—'}<div className="muted">{r.email || ''}</div></td>
                  <td><span className={`badge ${STATUS_TONE[r.status] || ''}`}>{statusLabel(r.status)}</span></td>
                  <td className="small">{srcLabel(r.source)}</td>
                  <td className="nowrap">{d10(r.entry_date)}</td>
                  <td className="small">{r.owner_name || '—'}</td>
                  <td className="small">{r.next_activity || '—'}{r.next_activity_date && <div className="muted">{d10(r.next_activity_date)}</div>}</td>
                  <td>{r.tags.map((t) => <span key={t} className="badge" style={{ marginRight: 3 }}>{t}</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {rows.length >= 300 && <p className="small muted">Mostrando os 300 mais recentes. Use os filtros para refinar.</p>}
      {creating && <NewContactModal co={co} onClose={() => setCreating(false)} onSaved={(r) => { setCreating(false); st.reload(); setOpen(r.id); }} />}
      {openId && <ContactDrawer id={openId} co={co} onClose={() => setOpen(null)} onChanged={st.reload} />}
    </div>
  );
}

export default function ContatosPage() {
  return <CrmProvider><Contatos /></CrmProvider>;
}

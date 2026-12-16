import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, qs } from '../../api.js';
import { useLoad, useToast } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { TASK_PRIORITY, label } from '@shared/crm.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, NEUTRAL, CoTag, OwnerSelect, d10 } from './common.jsx';
import { TaskModal } from './forms.jsx';

const STATE = { pendente: ['Pendente', 'warn'], andamento: ['Em andamento', 'brand'], concluida: ['Concluída', 'ok'], atrasada: ['Atrasada', 'danger'] };

function Tarefas() {
  const meta = useMeta();
  const { user } = useAuth();
  const toast = useToast();
  const [co, setCo] = useCompany();
  const [f, setF] = useState({ status: 'abertas', owner_id: '', priority: '' });
  const [open, setOpen] = useState(null);
  const st = useLoad(() => api(`/crm/tasks${qs({ business: co, ...f })}`), [co, f.status, f.owner_id, f.priority]);
  const rows = st.data || [];
  const counts = rows.reduce((a, t) => ({ ...a, [t.state]: (a[t.state] || 0) + 1 }), {});
  const setStatus = async (t, status) => {
    try { await api(`/crm/tasks/${t.id}`, { method: 'PUT', body: { status } }); st.reload(); } catch (e) { toast(e.message, 'error'); }
  };
  const remove = async (t) => {
    if (!confirm(`Excluir a tarefa “${t.title}”?`)) return;
    try { await api(`/crm/tasks/${t.id}`, { method: 'DELETE' }); st.reload(); } catch (e) { toast(e.message, 'error'); }
  };
  const colors = co !== 'todas' ? coOf(meta, co).colors : NEUTRAL;
  return (
    <div className="crm" style={themeStyle(colors)}>
      <CrmHead title="Tarefas e follow-ups" co={co} setCo={setCo} counts={meta.unread}>
        {can(user, 'crm_tarefas', 'cadastrar') && <button className="btn primary" onClick={() => setOpen({})}>+ Nova tarefa</button>}
      </CrmHead>
      <div className="g3-filters">
        <label>Status<select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="abertas">Abertas (pendentes + em andamento)</option><option value="atrasada">Atrasadas</option><option value="pendente">Pendentes</option><option value="andamento">Em andamento</option><option value="concluida">Concluídas</option><option value="todas">Todas</option>
        </select></label>
        <label>Responsável<OwnerSelect co={co} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v || '' })} placeholder="Todos" allowMe /></label>
        <label>Prioridade<select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="">Todas</option>{TASK_PRIORITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <span className="row" style={{ alignSelf: 'center' }}>{Object.entries(STATE).map(([k, [l, tone]]) => counts[k] ? <span key={k} className={`badge ${tone}`}>{l}: {counts[k]}</span> : null)}</span>
      </div>
      {st.error && <div className="alert danger">{st.error.message}</div>}
      <div className="card flush">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th style={{ width: 30 }} />{co === 'todas' && <th>Empresa</th>}<th>Tarefa</th><th>Contato / oportunidade</th><th>Responsável</th><th>Prazo</th><th>Prioridade</th><th>Status</th><th /></tr></thead>
            <tbody>
              {st.data && !rows.length && <tr><td colSpan={9} className="muted">Nenhuma tarefa neste filtro.</td></tr>}
              {rows.map((t) => (
                <tr key={t.id}>
                  <td><input type="checkbox" aria-label="Concluir" checked={t.status === 'concluida'} disabled={!can(user, 'crm_tarefas', 'editar')} onChange={() => setStatus(t, t.status === 'concluida' ? 'pendente' : 'concluida')} style={{ width: 'auto' }} /></td>
                  {co === 'todas' && <td><CoTag co={t.business} /></td>}
                  <td style={{ cursor: 'pointer' }} onClick={() => setOpen(t)}><strong style={{ textDecoration: t.status === 'concluida' ? 'line-through' : '' }}>{t.title}</strong>{t.notes && <div className="small muted">{t.notes.slice(0, 120)}</div>}{t.origin?.startsWith('automacao') && <div className="small muted">Criada por automação</div>}</td>
                  <td className="small">{t.contact_id ? <Link to={`/g3-contatos?co=${t.business}&id=${t.contact_id}`}>{t.contact_name}</Link> : '—'}{t.deal_title && <div><Link to={`/g3-funil?co=${t.business}&deal=${t.deal_id}`} className="muted">{t.deal_title}</Link></div>}</td>
                  <td className="small">{t.owner_name || '—'}</td>
                  <td className="nowrap">{t.due_at ? `${d10(t.due_at)}${t.due_at.length > 10 ? ` ${t.due_at.slice(11, 16)}` : ''}` : '—'}</td>
                  <td><span className={`badge ${t.priority === 'alta' ? 'danger' : t.priority === 'baixa' ? '' : 'warn'}`}>{label(TASK_PRIORITY, t.priority)}</span></td>
                  <td>
                    {can(user, 'crm_tarefas', 'editar') && t.status !== 'concluida' ? (
                      <select value={t.status} onChange={(e) => setStatus(t, e.target.value)} className={t.state === 'atrasada' ? 'fld-err' : ''}>
                        <option value="pendente">{t.state === 'atrasada' ? 'Atrasada (pendente)' : 'Pendente'}</option>
                        <option value="andamento">{t.state === 'atrasada' ? 'Atrasada (em andamento)' : 'Em andamento'}</option>
                        <option value="concluida">Concluída</option>
                      </select>
                    ) : <span className={`badge ${STATE[t.state]?.[1]}`}>{STATE[t.state]?.[0]}</span>}
                  </td>
                  <td>{can(user, 'crm_tarefas', 'excluir') && <button className="btn ghost sm danger" onClick={() => remove(t)} aria-label="Excluir">✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small muted">Você recebe notificações no sino do sistema quando uma tarefa sua vence nas próximas 24 horas ou fica atrasada.</p>
      {open && <TaskModal task={open.id ? open : null} co={co} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); st.reload(); }} />}
    </div>
  );
}

export default function TarefasPage() {
  return <CrmProvider><Tarefas /></CrmProvider>;
}

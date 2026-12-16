import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Tabs, Modal } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { CONTACT_STATUS, CRM_SOURCES, LINK_FIELDS, ACTIVITY_TYPES, TICKET_TYPES, TICKET_STATUS, CONVERSATION_STATUS, label } from '@shared/crm.js';
import { useMeta, coOf, CoTag, Drawer, Field, ExtraFields, OwnerSelect, money, dt, d10, srcLabel, statusLabel, STATUS_TONE } from './common.jsx';
import { useSubmit, DealModal, TaskModal, Timeline, tagsText, tagsList } from './forms.jsx';

export function ContactDrawer({ id, co, onClose, onChanged }) {
  const meta = useMeta();
  const st = useLoad(() => api(`/crm/contacts/${id}`), [id]);
  const [tab, setTab] = useState('dados');
  const c = st.data;
  const reload = () => { st.reload(); onChanged?.(); };
  const focus = c && (c.links.find((l) => l.business === co)?.business || c.links[0]?.business);
  return (
    <Drawer title={c ? c.full_name : 'Contato'} onClose={onClose} colors={focus ? coOf(meta, focus).colors : undefined}
      sub={c && <span className="row">{c.links.map((l) => <CoTag key={l.business} co={l.business} />)}{c.other_companies > 0 && <span className="small muted">+{c.other_companies} empresa(s) fora do seu acesso</span>}{c.anonymized_at && <span className="badge danger">Anonimizado (LGPD)</span>}</span>}>
      {st.error && <div className="alert danger">{st.error.message}</div>}
      {!c ? <div className="empty">Carregando…</div> : (
        <>
          <Tabs value={tab} onChange={setTab} tabs={[
            ['dados', 'Dados'], ['empresas', `Empresas (${c.links.length})`], ['oport', `Oportunidades (${c.deals.length})`],
            ['tarefas', `Tarefas (${c.tasks.filter((t) => t.status !== 'concluida').length})`], ['hist', 'Histórico'],
            ['conversas', `WhatsApp (${c.conversations.length})`], ['tickets', `Solicitações (${c.tickets.length})`], ['lgpd', 'LGPD'],
          ]} />
          {tab === 'dados' && <DataTab c={c} reload={reload} />}
          {tab === 'empresas' && <LinksTab c={c} reload={reload} />}
          {tab === 'oport' && <DealsTab c={c} reload={reload} />}
          {tab === 'tarefas' && <TasksTab c={c} reload={reload} />}
          {tab === 'hist' && <HistoryTab c={c} reload={reload} />}
          {tab === 'conversas' && <ConvTab c={c} />}
          {tab === 'tickets' && <TicketsTab c={c} reload={reload} />}
          {tab === 'lgpd' && <LgpdTab c={c} reload={reload} onClose={onClose} />}
        </>
      )}
    </Drawer>
  );
}

function DataTab({ c, reload }) {
  const { user } = useAuth();
  const [f, setF] = useState({ full_name: c.full_name, whatsapp: c.whatsapp_pretty || c.whatsapp || '', phone: c.phone || '', email: c.email || '', document: c.document || '', city: c.city || '', birth_date: c.birth_date || '' });
  const s = useSubmit();
  const editable = can(user, 'crm_contatos', 'editar') && !c.anonymized_at;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => { await s.run(() => api(`/crm/contacts/${c.id}`, { method: 'PUT', body: f }), 'Dados salvos.'); reload(); };
  return (
    <div className="stack">
      <div className="form-grid">
        <Field label="Nome completo" error={s.errors.full_name}><input value={f.full_name} onChange={set('full_name')} disabled={!editable} /></Field>
        <Field label="WhatsApp" error={s.errors.whatsapp}><input value={f.whatsapp} onChange={set('whatsapp')} disabled={!editable} /></Field>
        <Field label="Telefone" error={s.errors.phone}><input value={f.phone} onChange={set('phone')} disabled={!editable} /></Field>
        <Field label="E-mail" error={s.errors.email}><input value={f.email} onChange={set('email')} disabled={!editable} /></Field>
        <Field label="CPF / CNPJ"><input value={f.document} onChange={set('document')} disabled={!editable} /></Field>
        <Field label="Cidade"><input value={f.city} onChange={set('city')} disabled={!editable} /></Field>
        <Field label="Nascimento" error={s.errors.birth_date}><input type="date" value={f.birth_date} onChange={set('birth_date')} disabled={!editable} /></Field>
      </div>
      {editable && <div><button className="btn primary" disabled={s.busy} onClick={save}>Salvar dados</button></div>}
      <div className="small muted">Cadastro central do grupo · criado em {dt(c.created_at)}. Os dados acima são compartilhados entre as empresas em que a pessoa tem relacionamento; oportunidades, conversas e histórico ficam separados por empresa.</div>
    </div>
  );
}

function LinksTab({ c, reload }) {
  const meta = useMeta();
  const { user } = useAuth();
  const s = useSubmit();
  const [adding, setAdding] = useState('');
  const missing = meta.companies.filter((x) => !c.links.some((l) => l.business === x.key));
  const add = async () => { await s.run(() => api(`/crm/contacts/${c.id}/links/${adding}`, { method: 'PUT', body: { status: 'lead' } }), 'Relacionamento criado.'); setAdding(''); reload(); };
  return (
    <div className="stack">
      {c.links.map((l) => <LinkCard key={l.business} c={c} l={l} reload={reload} />)}
      {can(user, 'crm_contatos', 'editar') && !c.anonymized_at && missing.length > 0 && (
        <div className="row">
          <select value={adding} onChange={(e) => setAdding(e.target.value)}><option value="">Relacionar com outra empresa…</option>{missing.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
          <button className="btn" disabled={!adding || s.busy} onClick={add}>Adicionar</button>
        </div>
      )}
    </div>
  );
}

function LinkCard({ c, l, reload }) {
  const { user } = useAuth();
  const [f, setF] = useState({ ...l, tags: tagsText(l.tags) });
  const s = useSubmit();
  const editable = can(user, 'crm_contatos', 'editar') && !c.anonymized_at;
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const save = async () => {
    await s.run(() => api(`/crm/contacts/${c.id}/links/${l.business}`, { method: 'PUT', body: { status: f.status, source: f.source || null, entry_date: f.entry_date, owner_id: f.owner_id, tags: tagsList(f.tags), extra: f.extra, notes: f.notes, next_activity: f.next_activity, next_activity_date: f.next_activity_date || null } }), 'Relacionamento salvo.');
    reload();
  };
  const remove = async () => {
    if (!confirm(`Excluir o relacionamento deste contato com ${l.business}? Oportunidades, tarefas e histórico desta empresa serão apagados.`)) return;
    await s.run(() => api(`/crm/contacts/${c.id}/links/${l.business}`, { method: 'DELETE' }), 'Relacionamento excluído.');
    reload();
  };
  return (
    <div className="card">
      <div className="spread" style={{ marginBottom: 10 }}>
        <CoTag co={l.business} />
        <span className="small muted">Última interação: {dt(l.last_interaction_at)}{l.reactivated_at ? ` · reativado em ${dt(l.reactivated_at)}` : ''}</span>
      </div>
      <div className="form-grid">
        <Field label="Situação"><select value={f.status} onChange={set('status')} disabled={!editable}>{CONTACT_STATUS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Origem"><select value={f.source || ''} onChange={set('source')} disabled={!editable}><option value="">—</option>{CRM_SOURCES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Data de entrada"><input type="date" value={f.entry_date || ''} onChange={set('entry_date')} disabled={!editable} /></Field>
        <Field label="Responsável" error={s.errors.owner_id}><OwnerSelect co={l.business} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v })} /></Field>
        <ExtraFields fields={LINK_FIELDS[l.business]} value={f.extra} onChange={(v) => setF({ ...f, extra: v })} />
        <Field label="Etiquetas"><input value={f.tags} onChange={set('tags')} disabled={!editable} /></Field>
        <Field label="Próxima atividade"><input value={f.next_activity || ''} onChange={set('next_activity')} disabled={!editable} /></Field>
        <Field label="Data da próxima atividade"><input type="date" value={f.next_activity_date || ''} onChange={set('next_activity_date')} disabled={!editable} /></Field>
        <Field label="Observações" full><textarea rows={3} value={f.notes || ''} onChange={set('notes')} disabled={!editable} /></Field>
      </div>
      {editable && (
        <div className="spread" style={{ marginTop: 10 }}>
          <button className="btn primary" disabled={s.busy} onClick={save}>Salvar</button>
          {can(user, 'crm_contatos', 'excluir') && <button className="btn danger sm" onClick={remove}>Excluir relacionamento</button>}
        </div>
      )}
    </div>
  );
}

function DealsTab({ c, reload }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(null);
  return (
    <div className="stack">
      {can(user, 'crm_funil', 'cadastrar') && !c.anonymized_at && (
        <div className="row">{c.links.map((l) => <button key={l.business} className="btn sm" onClick={() => setOpen({ business: l.business })}>+ Oportunidade {l.business === 'gika' ? 'Gika' : l.business === 'gfit' ? 'GFIT' : 'Game Soul'}</button>)}</div>
      )}
      {!c.deals.length && <div className="muted small">Nenhuma oportunidade.</div>}
      <div className="table-wrap"><table className="table"><tbody>
        {c.deals.map((d) => (
          <tr key={d.id} style={{ cursor: 'pointer' }} onClick={async () => setOpen(await api(`/crm/deals/${d.id}`))}>
            <td><CoTag co={d.business} /></td><td>{d.title}<div className="small muted">{d.stage_name}</div></td><td className="n">{money(d.value)}</td>
            <td><span className={`badge ${d.status === 'ganha' ? 'ok' : d.status === 'perdida' ? 'danger' : 'warn'}`}>{d.status === 'ganha' ? 'Ganha' : d.status === 'perdida' ? 'Perdida' : 'Aberta'}</span></td>
          </tr>
        ))}
      </tbody></table></div>
      {open && <DealModal deal={open.id ? open : null} co={open.business} contactId={c.id} contactName={c.full_name} onClose={() => setOpen(null)} onSaved={(d, o) => { if (o?.keepOpen) setOpen(d); else setOpen(null); reload(); }} />}
    </div>
  );
}

function TasksTab({ c, reload }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(null);
  const done = async (t) => { await api(`/crm/tasks/${t.id}`, { method: 'PUT', body: { status: t.status === 'concluida' ? 'pendente' : 'concluida' } }); reload(); };
  return (
    <div className="stack">
      {can(user, 'crm_tarefas', 'cadastrar') && <div className="row">{c.links.map((l) => <button key={l.business} className="btn sm" onClick={() => setOpen({ business: l.business })}>+ Tarefa ({l.business})</button>)}</div>}
      {!c.tasks.length && <div className="muted small">Nenhuma tarefa.</div>}
      {c.tasks.map((t) => (
        <div key={t.id} className="row" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
          <input type="checkbox" checked={t.status === 'concluida'} onChange={() => done(t)} style={{ width: 'auto' }} aria-label="Concluir" />
          <CoTag co={t.business} />
          <span style={{ flex: 1, textDecoration: t.status === 'concluida' ? 'line-through' : '' }}>{t.title}</span>
          <span className={`badge ${t.state === 'atrasada' ? 'danger' : ''}`}>{t.due_at ? d10(t.due_at) : 'sem prazo'}</span>
          <button className="btn ghost sm" onClick={() => setOpen(t)}>Editar</button>
        </div>
      ))}
      {open && <TaskModal task={open.id ? open : null} co={open.business} contactId={c.id} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

function HistoryTab({ c, reload }) {
  const meta = useMeta();
  const { user } = useAuth();
  const [f, setF] = useState({ business: c.links[0]?.business, type: 'nota', summary: '' });
  const [filter, setFilter] = useState('');
  const s = useSubmit();
  const add = async () => { await s.run(() => api(`/crm/contacts/${c.id}/activities`, { method: 'POST', body: f }), 'Registrado.'); setF({ ...f, summary: '' }); reload(); };
  const items = c.activities.filter((a) => !filter || a.business === filter);
  return (
    <div className="stack">
      {can(user, 'crm_contatos', 'cadastrar') && !c.anonymized_at && (
        <div className="card stack" style={{ padding: 12 }}>
          <div className="row">
            <select value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })}>{c.links.map((l) => <option key={l.business} value={l.business}>{coOf(meta, l.business).short}</option>)}</select>
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{ACTIVITY_TYPES.filter(([k]) => !['etapa', 'sistema', 'consentimento', 'reativacao'].includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
          <textarea rows={2} placeholder="O que aconteceu? (ligação, reunião, avaliação, retorno do cliente…)" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
          {s.errors.summary && <span className="fld-err">{s.errors.summary}</span>}
          <div><button className="btn primary sm" disabled={s.busy} onClick={add}>Registrar no histórico</button></div>
        </div>
      )}
      {c.links.length > 1 && <div className="row"><span className="small muted">Empresa:</span><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Todas</option>{c.links.map((l) => <option key={l.business} value={l.business}>{coOf(meta, l.business).short}</option>)}</select></div>}
      <Timeline items={items} />
    </div>
  );
}

function ConvTab({ c }) {
  if (!c.conversations.length) return <div className="muted small">Nenhuma conversa de WhatsApp vinculada. Conversas aparecem aqui quando o número da empresa está conectado e o contato envia ou recebe mensagens.</div>;
  return (
    <div className="stack">
      {c.conversations.map((v) => (
        <Link key={v.id} to={`/g3-whatsapp?co=${v.business}&conv=${v.id}`} className="card row" style={{ padding: 12, color: 'inherit' }}>
          <CoTag co={v.business} /><span style={{ flex: 1 }}>{v.last_preview || '—'}</span><span className="small muted">{dt(v.last_message_at)} · {label(CONVERSATION_STATUS, v.status)}</span>
        </Link>
      ))}
    </div>
  );
}

function TicketsTab({ c, reload }) {
  const meta = useMeta();
  const { user } = useAuth();
  const [open, setOpen] = useState(null);
  const s = useSubmit();
  const save = async () => {
    const body = { ...open, contact_id: c.id };
    await s.run(() => (open.id ? api(`/crm/tickets/${open.id}`, { method: 'PUT', body }) : api('/crm/tickets', { method: 'POST', body })), 'Solicitação salva.');
    setOpen(null);
    reload();
  };
  return (
    <div className="stack">
      <p className="small muted" style={{ margin: 0 }}>Reclamações, solicitações, suporte, trocas e cancelamentos.</p>
      {can(user, 'crm_contatos', 'cadastrar') && !c.anonymized_at && <div><button className="btn sm" onClick={() => setOpen({ business: c.links[0]?.business, type: 'solicitacao', status: 'aberto' })}>+ Nova solicitação</button></div>}
      {c.tickets.map((t) => (
        <div key={t.id} className="card" style={{ padding: 12, cursor: 'pointer' }} onClick={() => setOpen(t)}>
          <div className="spread"><span className="row"><CoTag co={t.business} /><strong>{t.subject}</strong></span><span className={`badge ${t.status === 'resolvido' ? 'ok' : 'warn'}`}>{label(TICKET_STATUS, t.status)}</span></div>
          <div className="small muted">{label(TICKET_TYPES, t.type)} · {dt(t.created_at)}{t.owner_name ? ` · ${t.owner_name}` : ''}</div>
        </div>
      ))}
      {open && (
        <Modal title={open.id ? 'Solicitação' : 'Nova solicitação'} onClose={() => setOpen(null)} footer={<><button className="btn" onClick={() => setOpen(null)}>Cancelar</button><button className="btn primary" disabled={s.busy} onClick={save}>Salvar</button></>}>
          <div className="form-grid">
            {!open.id && <Field label="Empresa"><select value={open.business} onChange={(e) => setOpen({ ...open, business: e.target.value })}>{c.links.map((l) => <option key={l.business} value={l.business}>{coOf(meta, l.business).short}</option>)}</select></Field>}
            <Field label="Tipo"><select value={open.type} onChange={(e) => setOpen({ ...open, type: e.target.value })}>{TICKET_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Status"><select value={open.status} onChange={(e) => setOpen({ ...open, status: e.target.value })}>{TICKET_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Responsável"><OwnerSelect co={open.business} value={open.owner_id} onChange={(v) => setOpen({ ...open, owner_id: v })} /></Field>
            <Field label="Assunto *" error={s.errors.subject} full><input value={open.subject || ''} onChange={(e) => setOpen({ ...open, subject: e.target.value })} /></Field>
            <Field label="Descrição" full><textarea rows={4} value={open.description || ''} onChange={(e) => setOpen({ ...open, description: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

function LgpdTab({ c, reload, onClose }) {
  const { user } = useAuth();
  const s = useSubmit();
  const [consent, setConsent] = useState({ on: !!c.consent_whatsapp, source: '' });
  const saveConsent = async () => {
    await s.run(() => api(`/crm/contacts/${c.id}`, { method: 'PUT', body: { consent_whatsapp: consent.on, consent_source: consent.source || undefined } }), 'Consentimento atualizado.');
    reload();
  };
  const anonymize = async () => {
    const reason = prompt('Motivo da exclusão (ex.: pedido do titular em 10/12/2026 por WhatsApp). Esta ação é irreversível: nome, telefones, e-mail, mensagens e arquivos serão apagados.');
    if (!reason) return;
    await s.run(() => api(`/crm/contacts/${c.id}/anonymize`, { method: 'POST', body: { reason } }), 'Dados pessoais excluídos.');
    reload();
    onClose();
  };
  return (
    <div className="stack">
      <div className="card stack" style={{ padding: 14 }}>
        <h3 style={{ margin: 0 }}>Consentimento para WhatsApp</h3>
        <div className="small">Situação: <strong>{c.consent_whatsapp ? 'Autorizado' : 'Não autorizado'}</strong>{c.consent_whatsapp_at ? ` · registrado em ${dt(c.consent_whatsapp_at)}` : ''}{c.consent_source ? ` · ${c.consent_source}` : ''}</div>
        <div className="small muted">Sem consentimento, as automações não enviam modelos para este contato. Se a pessoa responder "PARAR", "SAIR" ou "CANCELAR" no WhatsApp, o consentimento é revogado automaticamente.</div>
        {can(user, 'crm_contatos', 'editar') && !c.anonymized_at && (
          <div className="row">
            <label className="row" style={{ flexDirection: 'row' }}><input type="checkbox" checked={consent.on} onChange={(e) => setConsent({ ...consent, on: e.target.checked })} style={{ width: 'auto' }} /> Autorizado</label>
            <input style={{ flex: 1, minWidth: 200 }} placeholder="Como foi obtido / revogado" value={consent.source} onChange={(e) => setConsent({ ...consent, source: e.target.value })} />
            <button className="btn sm" disabled={s.busy} onClick={saveConsent}>Salvar</button>
          </div>
        )}
      </div>
      {can(user, 'crm_contatos', 'administrar') && (
        <div className="card stack" style={{ padding: 14 }}>
          <h3 style={{ margin: 0 }}>Portabilidade / acesso aos dados</h3>
          <div className="small muted">Gera um arquivo com todos os dados do titular nas empresas a que você tem acesso. A exportação fica registrada na auditoria.</div>
          <div><a className="btn sm" href={`/api/crm/contacts/${c.id}/export`}>Baixar dados do titular (JSON)</a></div>
        </div>
      )}
      {user?.role === 'admin' && !c.anonymized_at && (
        <div className="card stack" style={{ padding: 14, borderColor: 'var(--danger)' }}>
          <h3 style={{ margin: 0 }}>Solicitação de exclusão (direito ao esquecimento)</h3>
          <div className="small muted">Apaga os dados pessoais e as mensagens deste contato em todas as empresas e mantém apenas números agregados (vendas, valores) sem identificação. Use somente mediante pedido do titular ou obrigação legal.</div>
          <div><button className="btn danger" disabled={s.busy} onClick={anonymize}>Excluir dados pessoais</button></div>
        </div>
      )}
      {c.anonymized_at && <div className="alert">Dados pessoais excluídos em {dt(c.anonymized_at)}.</div>}
    </div>
  );
}

export { srcLabel, statusLabel, STATUS_TONE };

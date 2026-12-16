import { useState } from 'react';
import { api, todayStr } from '../../api.js';
import { Modal, useToast } from '../../components/ui.jsx';
import { CONTACT_STATUS, CRM_SOURCES, COMPANY_PRODUCTS, DEAL_FIELDS, LINK_FIELDS, TASK_PRIORITY, ACTIVITY_TYPES } from '@shared/crm.js';
import { useMeta, coOf, OwnerSelect, Field, ExtraFields, money, dt, d10 } from './common.jsx';

/** Hook de envio: guarda erros por campo vindos do servidor. */
export function useSubmit() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const run = async (fn, okMsg) => {
    setBusy(true);
    setErrors({});
    try {
      const r = await fn();
      if (okMsg) toast(okMsg);
      return r;
    } catch (e) {
      setErrors(e.fields || {});
      toast(e.message, 'error');
      throw e;
    } finally {
      setBusy(false);
    }
  };
  return { busy, errors, run };
}

const tagsText = (t) => (Array.isArray(t) ? t.join(', ') : t || '');
const tagsList = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

// ---------- Novo contato ----------
export function NewContactModal({ co, onClose, onSaved, preset = {} }) {
  const meta = useMeta();
  const [f, setF] = useState({ business: co !== 'todas' ? co : meta.companies[0]?.key, status: 'lead', entry_date: todayStr(), consent_whatsapp: false, ...preset });
  const [existing, setExisting] = useState(null);
  const s = useSubmit();
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const save = async () => {
    setExisting(null);
    try {
      const r = await s.run(() => api('/crm/contacts', { method: 'POST', body: { ...f, tags: tagsList(f.tags) } }), 'Contato salvo.');
      onSaved(r);
    } catch (e) {
      if (e.status === 409 && e.fields?.existing_id) setExisting(e.fields.existing_id);
    }
  };
  return (
    <Modal title="Novo contato" onClose={onClose} wide footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={s.busy} onClick={save}>Salvar</button></>}>
      <div className="stack">
        <p className="small muted" style={{ margin: 0 }}>Se a pessoa já estiver cadastrada em outra empresa do grupo (mesmo WhatsApp ou e-mail), o sistema não duplica: aproveita o cadastro e cria só o relacionamento com esta empresa.</p>
        {existing && <div className="alert warn">Este contato já está cadastrado nesta empresa. <button className="btn sm" onClick={() => onSaved({ id: existing })}>Abrir cadastro existente</button></div>}
        <div className="form-grid">
          <Field label="Empresa *" error={s.errors.business}>
            <select value={f.business} onChange={set('business')}>{meta.companies.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select>
          </Field>
          <Field label="Nome completo *" error={s.errors.full_name}><input value={f.full_name || ''} onChange={set('full_name')} autoFocus /></Field>
          <Field label="WhatsApp (DDD + número)" error={s.errors.whatsapp}><input value={f.whatsapp || ''} onChange={set('whatsapp')} inputMode="tel" placeholder="(11) 99999-9999" /></Field>
          <Field label="Telefone" error={s.errors.phone}><input value={f.phone || ''} onChange={set('phone')} inputMode="tel" /></Field>
          <Field label="E-mail" error={s.errors.email}><input type="email" value={f.email || ''} onChange={set('email')} /></Field>
          <Field label="Origem do contato" error={s.errors.source}>
            <select value={f.source || ''} onChange={set('source')}><option value="">—</option>{CRM_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
          <Field label="Situação">
            <select value={f.status} onChange={set('status')}>{CONTACT_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
          <Field label="Data de entrada" error={s.errors.entry_date}><input type="date" value={f.entry_date || ''} onChange={set('entry_date')} /></Field>
          <Field label="Responsável" error={s.errors.owner_id}><OwnerSelect co={f.business} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v })} /></Field>
          <ExtraFields fields={LINK_FIELDS[f.business]} value={f.extra} onChange={(v) => setF({ ...f, extra: v })} />
          <Field label="Etiquetas (separe por vírgula)"><input value={f.tags || ''} onChange={set('tags')} placeholder="vip, academia, indicação…" /></Field>
          <Field label="Próxima atividade"><input value={f.next_activity || ''} onChange={set('next_activity')} /></Field>
          <Field label="Data da próxima atividade"><input type="date" value={f.next_activity_date || ''} onChange={set('next_activity_date')} /></Field>
          <Field label="Observações" full><textarea rows={3} value={f.notes || ''} onChange={set('notes')} /></Field>
          <label className="full row" style={{ flexDirection: 'row', color: 'var(--text)' }}>
            <input type="checkbox" checked={!!f.consent_whatsapp} onChange={set('consent_whatsapp')} style={{ width: 'auto' }} />
            O contato autorizou receber mensagens desta empresa pelo WhatsApp (LGPD / regras da Meta)
          </label>
          {f.consent_whatsapp && <Field label="Como o consentimento foi obtido" full><input value={f.consent_source || ''} onChange={set('consent_source')} placeholder="Ex.: pediu pelo Instagram em 10/12; formulário do site" /></Field>}
        </div>
      </div>
    </Modal>
  );
}

// ---------- Oportunidade (criar / editar / histórico) ----------
export function DealModal({ deal, co, contactId, contactName, stageId, onClose, onSaved }) {
  const meta = useMeta();
  const editing = !!deal?.id;
  const business = deal?.business || co;
  const stages = meta.stages[business] || [];
  const [f, setF] = useState(() => (editing ? { ...deal } : { business, contact_id: contactId, stage_id: stageId || stages[0]?.id, value: '', extra: {} }));
  const [contactQ, setContactQ] = useState('');
  const [contacts, setContacts] = useState(null);
  const [note, setNote] = useState('');
  const s = useSubmit();
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const stage = stages.find((x) => String(x.id) === String(f.stage_id));
  const findContacts = async (q) => {
    setContactQ(q);
    if (q.trim().length < 2) return setContacts(null);
    setContacts(await api(`/crm/contacts?business=${business}&q=${encodeURIComponent(q)}&limit=10`).catch(() => []));
  };
  const save = async () => {
    const body = { ...f };
    for (const k of ['activities', 'tasks', 'contact_name', 'contact_whatsapp', 'stage_name', 'stage_kind', 'owner_name']) delete body[k];
    const r = await s.run(() => (editing ? api(`/crm/deals/${deal.id}`, { method: 'PUT', body }) : api('/crm/deals', { method: 'POST', body })), 'Oportunidade salva.');
    onSaved(r);
  };
  const addNote = async () => {
    if (!note.trim()) return;
    await s.run(() => api(`/crm/contacts/${deal.contact_id}/activities`, { method: 'POST', body: { business, deal_id: deal.id, type: 'nota', summary: note } }), 'Registro adicionado.');
    setNote('');
    onSaved(await api(`/crm/deals/${deal.id}`), { keepOpen: true });
  };
  const c = coOf(meta, business);
  return (
    <Modal title={editing ? deal.title : `Nova oportunidade — ${c.short}`} onClose={onClose} wide
      footer={<><button className="btn" onClick={onClose}>Fechar</button><button className="btn primary" disabled={s.busy || (!editing && !f.contact_id)} onClick={save}>Salvar</button></>}>
      <div className="stack">
        {!editing && !contactId && (
          <Field label="Contato *" error={s.errors.contact_id}>
            {f.contact_id ? (
              <div className="row"><strong>{f._contact_name}</strong><button className="btn sm" onClick={() => setF({ ...f, contact_id: null })}>Trocar</button></div>
            ) : (
              <>
                <input placeholder="Buscar contato desta empresa pelo nome, telefone ou e-mail" value={contactQ} onChange={(e) => findContacts(e.target.value)} autoFocus />
                {contacts && (
                  <div className="card" style={{ padding: 6, marginTop: 4 }}>
                    {!contacts.length && <div className="small muted" style={{ padding: 6 }}>Nenhum contato encontrado nesta empresa. Cadastre-o em Contatos.</div>}
                    {contacts.map((x) => <button key={x.id} className="btn ghost sm" style={{ display: 'block', width: '100%', textAlign: 'left' }} onClick={() => setF({ ...f, contact_id: x.id, _contact_name: x.full_name })}>{x.full_name} <span className="muted">{x.whatsapp || x.email || ''}</span></button>)}
                  </div>
                )}
              </>
            )}
          </Field>
        )}
        {(editing || contactName) && <div className="small muted">Contato: <strong>{deal?.contact_name || contactName}</strong></div>}
        <div className="form-grid">
          <Field label="Título" error={s.errors.title}><input value={f.title || ''} onChange={set('title')} placeholder={editing ? '' : 'Gerado automaticamente se vazio'} /></Field>
          <Field label="Produto / serviço" error={s.errors.product}>
            <select value={f.product || ''} onChange={set('product')}><option value="">—</option>{(COMPANY_PRODUCTS[business] || []).map((p) => <option key={p}>{p}</option>)}</select>
          </Field>
          <Field label="Valor (R$)" error={s.errors.value}><input inputMode="decimal" value={f.value ?? ''} onChange={set('value')} placeholder="0,00" /></Field>
          <Field label="Etapa" error={s.errors.stage_id}>
            <select value={f.stage_id || ''} onChange={set('stage_id')}>{stages.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </Field>
          {stage?.kind === 'perdido' && <Field label="Motivo da perda *" error={s.errors.lost_reason}><input value={f.lost_reason || ''} onChange={set('lost_reason')} placeholder="Preço, sem retorno, escolheu concorrente…" /></Field>}
          <Field label="Responsável" error={s.errors.owner_id}><OwnerSelect co={business} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v })} /></Field>
          <Field label="Origem" error={s.errors.source}>
            <select value={f.source || ''} onChange={set('source')}><option value="">—</option>{CRM_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
          <Field label="Próximo contato" error={s.errors.next_contact_date}><input type="date" value={f.next_contact_date || ''} onChange={set('next_contact_date')} /></Field>
          <Field label="Previsão de fechamento" error={s.errors.expected_close_date}><input type="date" value={f.expected_close_date || ''} onChange={set('expected_close_date')} /></Field>
          <Field label="Data de renovação" error={s.errors.renewal_date}><input type="date" value={f.renewal_date || ''} onChange={set('renewal_date')} /></Field>
          <ExtraFields fields={DEAL_FIELDS[business]} value={f.extra} onChange={(v) => setF({ ...f, extra: v })} />
          <Field label="Observações" full><textarea rows={3} value={f.notes || ''} onChange={set('notes')} /></Field>
        </div>
        {editing && (
          <>
            <div className="small muted">Criada em {dt(deal.created_at)} · {deal.proposal_at ? `Proposta em ${dt(deal.proposal_at)} · ` : ''}{deal.won_at ? `Ganha em ${dt(deal.won_at)}` : deal.lost_at ? `Perdida em ${dt(deal.lost_at)}` : `Valor atual ${money(deal.value)}`}</div>
            <h3 style={{ marginBottom: 0 }}>Histórico</h3>
            <div className="row"><input style={{ flex: 1 }} placeholder="Registrar anotação, ligação, retorno…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} /><button className="btn" onClick={addNote}>Registrar</button></div>
            <Timeline items={deal.activities} />
            {!!deal.tasks?.length && <><h3 style={{ marginBottom: 0 }}>Tarefas</h3>{deal.tasks.map((t) => <div key={t.id} className="small">• {t.title} — {t.due_at ? d10(t.due_at) : 'sem prazo'} ({t.state})</div>)}</>}
          </>
        )}
      </div>
    </Modal>
  );
}

export function Timeline({ items }) {
  const meta = useMeta();
  if (!items?.length) return <div className="small muted">Nenhum registro.</div>;
  return (
    <div className="timeline">
      {items.map((a) => (
        <div key={a.id} className="ev">
          <div>{a.summary}</div>
          <div className="meta"><span>{dt(a.at)}</span><span>{ACTIVITY_TYPES.find((t) => t[0] === a.type)?.[1] || a.type}</span>{a.user_name && <span>{a.user_name}</span>}{meta.companies.length > 1 && <span>{coOf(meta, a.business).short}</span>}</div>
        </div>
      ))}
    </div>
  );
}

// ---------- Tarefa ----------
export function TaskModal({ task, co, contactId, dealId, onClose, onSaved }) {
  const meta = useMeta();
  const editing = !!task?.id;
  const [f, setF] = useState(() => (editing ? { ...task, due_at: task.due_at || '' } : { business: co !== 'todas' ? co : meta.companies[0]?.key, priority: 'media', status: 'pendente', contact_id: contactId, deal_id: dealId, due_at: todayStr() }));
  const s = useSubmit();
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const save = async () => {
    const body = { title: f.title, owner_id: f.owner_id, due_at: f.due_at || null, priority: f.priority, status: f.status, notes: f.notes };
    if (!editing) Object.assign(body, { business: f.business, contact_id: f.contact_id || null, deal_id: f.deal_id || null });
    const r = await s.run(() => (editing ? api(`/crm/tasks/${task.id}`, { method: 'PUT', body }) : api('/crm/tasks', { method: 'POST', body })), 'Tarefa salva.');
    onSaved(r);
  };
  const dueDate = (f.due_at || '').slice(0, 10);
  const dueTime = (f.due_at || '').slice(11, 16);
  const setDue = (d, t) => setF({ ...f, due_at: d ? (t ? `${d}T${t}` : d) : '' });
  return (
    <Modal title={editing ? 'Editar tarefa' : 'Nova tarefa'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={s.busy} onClick={save}>Salvar</button></>}>
      <div className="form-grid">
        {!editing && !contactId && !dealId && (
          <Field label="Empresa *">
            <select value={f.business} onChange={set('business')}>{meta.companies.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select>
          </Field>
        )}
        <Field label="Tarefa *" error={s.errors.title} full><input value={f.title || ''} onChange={set('title')} autoFocus /></Field>
        <Field label="Responsável" error={s.errors.owner_id}><OwnerSelect co={f.business} value={f.owner_id} onChange={(v) => setF({ ...f, owner_id: v })} placeholder={editing ? 'Sem responsável' : 'Eu mesmo(a)'} /></Field>
        <Field label="Prazo" error={s.errors.due_at}><input type="date" value={dueDate} onChange={(e) => setDue(e.target.value, dueTime)} /></Field>
        <Field label="Horário (opcional)"><input type="time" value={dueTime} onChange={(e) => setDue(dueDate, e.target.value)} disabled={!dueDate} /></Field>
        <Field label="Prioridade"><select value={f.priority} onChange={set('priority')}>{TASK_PRIORITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Status"><select value={f.status} onChange={set('status')}><option value="pendente">Pendente</option><option value="andamento">Em andamento</option><option value="concluida">Concluída</option></select></Field>
        {editing && (task.contact_name || task.deal_title) && <div className="full small muted">{task.contact_name && <>Contato: <strong>{task.contact_name}</strong> </>}{task.deal_title && <>· Oportunidade: <strong>{task.deal_title}</strong></>}</div>}
        <Field label="Observações" full><textarea rows={3} value={f.notes || ''} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

export { tagsText, tagsList };

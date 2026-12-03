import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LEAD_STAGES, SOURCES, CATEGORIES, ENTITIES, optionLabel } from '@shared/schema.js';
import { api, data, br, todayStr, addDays } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, Modal, PageHead, RefSelect, Tabs, useLoad, useToast, invalidateRefs } from '../components/ui.jsx';

function ConvertModal({ lead, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ category: lead.modality_interest || '', program_id: null, cycle_weeks: 12, start_date: todayStr(), contract_end_date: addDays(todayStr(), 84) });
  const [errors, setErrors] = useState({});
  const set = (k, v) => setF((s) => {
    const n = { ...s, [k]: v };
    if ((k === 'cycle_weeks' || k === 'start_date') && n.cycle_weeks && n.start_date) n.contract_end_date = addDays(n.start_date, Number(n.cycle_weeks) * 7);
    return n;
  });
  async function go() {
    try {
      const s = await api(`/leads/${lead.id}/convert`, { method: 'POST', body: f });
      invalidateRefs('students');
      toast('Lead convertido em aluno.');
      onDone(s);
    } catch (e) {
      setErrors(e.fields || {});
      toast(e.message, 'error');
    }
  }
  return (
    <Modal title={`Converter ${lead.name} em aluno`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={go}>Confirmar venda e criar aluno</button></>}>
      <div className="stack">
        <div className="muted small">Nome, contatos, objetivo, origem, observações e histórico de conversas do lead serão aproveitados no cadastro do aluno. Para consultoria online, o acompanhamento é criado automaticamente.</div>
        <div className="form-grid">
          <label className={`field ${errors.category ? 'has-error' : ''}`}>Classificação *
            <select value={f.category} onChange={(e) => set('category', e.target.value)}>
              <option value="">Selecione…</option>
              {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            {errors.category && <span className="field-error">{errors.category}</span>}
          </label>
          <label className="field">Programa contratado<RefSelect entity="programs" value={f.program_id} onChange={(v) => set('program_id', v)} /></label>
          <label className="field">Ciclo (semanas)
            <select value={f.cycle_weeks} onChange={(e) => set('cycle_weeks', e.target.value)}>
              {[8, 12, 24].map((c) => <option key={c} value={c}>{c} semanas</option>)}
            </select>
          </label>
          <label className="field">Data de início<input type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} /></label>
          <label className="field">Fim do contrato<input type="date" value={f.contract_end_date} onChange={(e) => set('contract_end_date', e.target.value)} /></label>
        </div>
      </div>
    </Modal>
  );
}

function LeadDetail({ id, onClose, onChanged }) {
  const toast = useToast();
  const nav = useNavigate();
  const state = useLoad(() => Promise.all([data.get('leads', id), data.list('lead_interactions', { lead_id: id })]), [id]);
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [note, setNote] = useState({ summary: '', channel: 'whatsapp', date: todayStr() });
  async function addNote() {
    try {
      await data.create('lead_interactions', { ...note, lead_id: id });
      setNote({ ...note, summary: '' });
      state.reload();
      onChanged();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <Loading state={state}>
      {([lead, notes]) => (
        <Modal title={lead.name} onClose={onClose} wide footer={
          <>
            {!lead.student_id && lead.stage !== 'perdido' && <button className="btn primary" onClick={() => setConverting(true)}>Fechar venda → criar aluno</button>}
            {lead.student_id && <Link className="btn" to={`/alunos/${lead.student_id}`}>Abrir aluno</Link>}
            <button className="btn" onClick={() => setEditing(true)}>Editar lead</button>
          </>
        }>
          <div className="grid g2">
            <div className="stack" style={{ gap: 6 }}>
              <div><Badge value={lead.stage}>{optionLabel(LEAD_STAGES, lead.stage)}</Badge></div>
              {[['Telefone', lead.phone && <a href={`https://wa.me/55${lead.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{lead.phone}</a>], ['E-mail', lead.email], ['Instagram', lead.instagram], ['Entrada', br(lead.entry_date)], ['Origem', optionLabel(SOURCES, lead.source)], ['Modalidade', optionLabel(CATEGORIES, lead.modality_interest)], ['Próxima ação', lead.next_action], ['Próximo contato', br(lead.next_contact_date)], ['Objetivo', lead.goal], ['Observações', lead.notes], ['Motivo da perda', lead.lost_reason]]
                .filter(([, v]) => v && v !== '—')
                .map(([k, v]) => <div key={k}><span className="muted small">{k}: </span><span className="pre">{v}</span></div>)}
            </div>
            <div>
              <h3>Histórico de conversas</h3>
              <div className="stack" style={{ gap: 6, marginBottom: 10 }}>
                <textarea placeholder="Resumo da conversa…" value={note.summary} onChange={(e) => setNote({ ...note, summary: e.target.value })} />
                <div className="row">
                  <select style={{ width: 'auto' }} value={note.channel} onChange={(e) => setNote({ ...note, channel: e.target.value })}>
                    {ENTITIES.lead_interactions.fields.find((f) => f.name === 'channel').options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <input type="date" style={{ width: 'auto' }} value={note.date} onChange={(e) => setNote({ ...note, date: e.target.value })} />
                  <button className="btn primary sm" onClick={addNote} disabled={!note.summary.trim()}>Registrar</button>
                </div>
              </div>
              <ul className="plist">
                {notes.map((n) => <li key={n.id}><span className="pre">{n.summary}</span><span className="muted small nowrap">{br(n.date)}</span></li>)}
                {!notes.length && <li className="muted small">Nenhuma conversa registrada.</li>}
              </ul>
            </div>
          </div>
          {editing && <EntityForm entity="leads" initial={lead} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); state.reload(); onChanged(); }} />}
          {converting && <ConvertModal lead={lead} onClose={() => setConverting(false)} onDone={(s) => { setConverting(false); onChanged(); nav(`/alunos/${s.id}`); }} />}
        </Modal>
      )}
    </Loading>
  );
}

function Kanban({ reloadKey, onOpen, bump }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const state = useLoad(() => Promise.all([data.list('leads', { source }), api('/pendencies')]), [reloadKey, source]);
  const [over, setOver] = useState(null);
  const [rows, setRows] = useState([]);
  useEffect(() => { if (state.data) setRows(state.data[0]); }, [state.data]);
  const alerted = useMemo(() => {
    if (!state.data) return new Map();
    const m = new Map();
    for (const l of state.data[1].leadsNoReply) m.set(l.id, l.reason);
    for (const l of state.data[1].stalledNegotiations) m.set(l.id, `Negociação parada desde ${br(l.stage_changed_at)}`);
    return m;
  }, [state.data]);

  async function move(id, stage) {
    const lead = rows.find((r) => r.id === id);
    if (!lead || lead.stage === stage) return;
    let extra = {};
    if (stage === 'perdido') {
      const reason = window.prompt('Motivo da perda (opcional):', '');
      if (reason === null) return;
      extra.lost_reason = reason;
    }
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, stage } : r)));
    try {
      await data.update('leads', id, { stage, ...extra });
      bump();
      if (stage === 'fechado' && !lead.student_id) onOpen(id);
    } catch (e) {
      toast(e.message, 'error');
      state.reload();
    }
  }
  const filtered = rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="search" type="search" placeholder="Buscar lead…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={{ width: 'auto' }} value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Origem: todas</option>
          {SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <span className="muted small">Arraste os cartões entre as etapas. Cartões com borda laranja precisam de retorno.</span>
      </div>
      <div className="kanban">
        {LEAD_STAGES.map(([stage, label]) => {
          const items = filtered.filter((r) => r.stage === stage);
          return (
            <div key={stage} className={`kcol ${over === stage ? 'over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(stage); }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); move(Number(e.dataTransfer.getData('text/plain')), stage); }}>
              <div className="kcol-head"><span>{label}</span><span>{items.length}</span></div>
              {items.map((l) => (
                <div key={l.id} className={`kcard ${alerted.has(l.id) ? 'alerted' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(l.id))} onClick={() => onOpen(l.id)}>
                  <div className="t">{l.name}</div>
                  <div className="muted">{optionLabel(SOURCES, l.source)}{l.modality_interest ? ` · ${optionLabel(CATEGORIES, l.modality_interest)}` : ''}</div>
                  {l.next_action && <div style={{ marginTop: 4 }}>→ {l.next_action}{l.next_contact_date ? ` (${br(l.next_contact_date)})` : ''}</div>}
                  {alerted.has(l.id) && <div style={{ color: 'var(--warn)', marginTop: 4 }}>{alerted.get(l.id)}</div>}
                  {/* Alternativa ao arrastar, para telas de toque */}
                  <select className="small" style={{ marginTop: 6, padding: '2px 4px', fontSize: 11 }} value={l.stage} onClick={(e) => e.stopPropagation()} onChange={(e) => move(l.id, e.target.value)} aria-label="Mover para etapa">
                    {LEAD_STAGES.map(([k, lb]) => <option key={k} value={k}>{lb}</option>)}
                  </select>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

export default function Crm() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('kanban');
  const [open, setOpen] = useState(params.get('lead') ? Number(params.get('lead')) : null);
  const [creating, setCreating] = useState(false);
  const [rk, setRk] = useState(0);
  const bump = () => setRk((x) => x + 1);
  return (
    <div>
      <PageHead title="CRM e funil comercial" sub="Acompanhamento de potenciais clientes, do primeiro contato ao fechamento.">
        <button className="btn primary" onClick={() => setCreating(true)}>+ Novo lead</button>
      </PageHead>
      <Tabs tabs={[['kanban', 'Funil (Kanban)'], ['lista', 'Lista']]} value={view} onChange={setView} />
      {view === 'kanban' ? (
        <Kanban reloadKey={rk} onOpen={setOpen} bump={bump} />
      ) : (
        <EntityTable entity="leads" reloadKey={rk} onRowClick={(r) => setOpen(r.id)} canCreate={false} />
      )}
      {creating && <EntityForm entity="leads" onClose={() => setCreating(false)} onSaved={() => { setCreating(false); bump(); }} />}
      {open && <LeadDetail id={open} onClose={() => { setOpen(null); setParams({}); }} onChanged={bump} />}
    </div>
  );
}

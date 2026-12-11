import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES, ENTITIES, STUDENT_STATUS, optionLabel } from '@shared/schema.js';
import { api, data, br, brDateTime, todayStr, addDays } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, Modal, PageHead, Tabs, useLoad, useToast, formatValue } from '../components/ui.jsx';
import { useAuth } from '../auth.js';
import { AssessmentCompare } from './Assessments.jsx';
import { ProgressCharts } from './Evolution.jsx';
import { DocumentsPanel } from './Documents.jsx';
import { TemplateSender } from './Communication.jsx';
import { ProtocolsPanel } from './Protocols.jsx';

const TABS = [
  ['dados', 'Dados pessoais'],
  ['avaliacoes', 'Anamnese e avaliações'],
  ['evolucao', 'Acompanhamento e evolução'],
  ['relatorios', 'Relatórios'],
  ['comunicacao', 'Comunicação'],
  ['documentos', 'Documentos'],
  ['historico', 'Histórico de acompanhamento'],
];

function RenewModal({ student, onClose, onDone }) {
  const toast = useToast();
  const base = student.contract_end_date && student.contract_end_date > todayStr() ? student.contract_end_date : todayStr();
  const [weeks, setWeeks] = useState(student.cycle_weeks || 12);
  const [end, setEnd] = useState(addDays(base, (student.cycle_weeks || 12) * 7));
  async function go() {
    try {
      await api(`/students/${student.id}/renew`, { method: 'POST', body: { contract_end_date: end, cycle_weeks: weeks } });
      toast('Renovação registrada.');
      onDone();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <Modal title="Registrar renovação" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={go}>Confirmar renovação</button></>}>
      <div className="form-grid">
        <label className="field">Novo ciclo
          <select value={weeks} onChange={(e) => { setWeeks(Number(e.target.value)); setEnd(addDays(base, Number(e.target.value) * 7)); }}>
            {[8, 12, 24].map((w) => <option key={w} value={w}>{w} semanas</option>)}
          </select>
        </label>
        <label className="field">Novo término<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
      </div>
      <div className="muted small" style={{ marginTop: 8 }}>Término atual: {br(student.contract_end_date)}</div>
    </Modal>
  );
}

function PersonalData({ s, reload }) {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [editing, setEditing] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const fields = ENTITIES.students.fields.filter((f) => !['lead_id'].includes(f.name) && f.section !== 'dupla');
  const partnerFields = ENTITIES.students.fields.filter((f) => f.section === 'dupla');
  async function setStatus(status) {
    const msg = status === 'arquivado' ? 'Arquivar este aluno? Ele deixará de aparecer nas listas e indicadores de ativos.' : `Alterar status para "${optionLabel(STUDENT_STATUS, status)}"?`;
    if (!window.confirm(msg)) return;
    try {
      await data.update('students', s.id, { status });
      toast('Status atualizado.');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function anonymize() {
    const c = window.prompt('Esta ação remove de forma definitiva nome, contatos e observações pessoais (LGPD). Os registros técnicos são mantidos sem identificação.\n\nDigite ANONIMIZAR para confirmar:');
    if (c !== 'ANONIMIZAR') return;
    try {
      await api(`/students/${s.id}/anonymize`, { method: 'POST', body: { confirm: c } });
      toast('Dados anonimizados.');
      nav('/alunos');
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="card">
      <div className="card-head">
        <h2 style={{ margin: 0 }}>Dados do aluno</h2>
        <div className="row">
          <button className="btn" onClick={() => setEditing(true)}>Editar</button>
          <button className="btn" onClick={() => setRenewing(true)}>Registrar renovação</button>
          {s.status !== 'ativo' && <button className="btn" onClick={() => setStatus('ativo')}>Reativar</button>}
          {s.status === 'ativo' && <button className="btn" onClick={() => setStatus('pausado')}>Pausar</button>}
          {s.status === 'ativo' && <button className="btn" onClick={() => setStatus('inativo')}>Inativar</button>}
          {s.status !== 'arquivado' && <button className="btn" onClick={() => setStatus('arquivado')}>Arquivar</button>}
          {user.role === 'admin' && <a className="btn" href={`/api/students/${s.id}/export`}>Exportar dados (LGPD)</a>}
          {user.role === 'admin' && <button className="btn danger" onClick={anonymize}>Anonimizar</button>}
        </div>
      </div>
      {!s.lgpd_consent && <div className="alert warn" style={{ marginBottom: 12 }}>Consentimento para tratamento de dados (LGPD) ainda não registrado.</div>}
      <div className="form-grid">
        {fields.map((f) => (
          <div key={f.name} className={f.type === 'textarea' ? 'full' : ''} style={f.type === 'textarea' ? { gridColumn: '1 / -1' } : {}}>
            <div className="muted small">{f.label}</div>
            <div className="pre">{f.type === 'textarea' ? s[f.name] || '—' : formatValue(f, s)}</div>
          </div>
        ))}
        {s.lead_id && <div><div className="muted small">Origem comercial</div><Link to={`/crm?lead=${s.lead_id}`}>Ver lead</Link></div>}
      </div>
      <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border, #e5e5e5)' }}>
        <h3 style={{ margin: '0 0 4px' }}>Dupla</h3>
        <div className="muted small" style={{ marginBottom: 10 }}>
          {s.partner_name ? 'Treina junto neste cadastro. O pagamento fica no cadastro principal.' : 'Sem dupla. Para incluir, clique em Editar e preencha os campos "Dupla".'}
        </div>
        {s.partner_name && (
          <div className="form-grid">
            {partnerFields.map((f) => (
              <div key={f.name}>
                <div className="muted small">{f.label.replace('Dupla — ', '')}</div>
                <div className="pre">{formatValue(f, s)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      {editing && <EntityForm entity="students" initial={s} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
      {renewing && <RenewModal student={s} onClose={() => setRenewing(false)} onDone={() => { setRenewing(false); reload(); }} />}
    </div>
  );
}

function Assessments({ s }) {
  const [rk, setRk] = useState(0);
  return (
    <div className="stack">
      <EntityTable entity="assessments" params={{ student_id: s.id }} reloadKey={rk} createLabel="Nova avaliação"
        rowActions={(r) => <a className="btn sm ghost" href={`/api/reports/assessment/${r.id}`} target="_blank" rel="noreferrer">PDF</a>} />
      <AssessmentCompare studentId={s.id} key={rk} />
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setRk((x) => x + 1)}>Atualizar comparação</button>
    </div>
  );
}

function Reports({ s }) {
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const state = useLoad(() => data.list('assessments', { student_id: s.id, status: 'realizada' }), [s.id]);
  return (
    <div className="grid g2">
      <div className="card stack">
        <h3>Relatório mensal de acompanhamento</h3>
        <div className="row">
          <input type="month" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
          <a className="btn primary" href={`/api/reports/monthly/${s.id}?month=${month}`} target="_blank" rel="noreferrer">Gerar PDF</a>
        </div>
        <div className="muted small">Inclui frequência, evolução dos indicadores registrados, check-ins, avaliações do mês e treinamento atual.</div>
      </div>
      <div className="card">
        <h3>Relatórios de avaliação</h3>
        <Loading state={state}>
          {(rows) => (
            <ul className="plist">
              {rows.map((a) => (
                <li key={a.id}>
                  <span>{br(a.date)} — {a.type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'}</span>
                  <a href={`/api/reports/assessment/${a.id}`} target="_blank" rel="noreferrer">PDF</a>
                </li>
              ))}
              {!rows.length && <li className="muted small">Nenhuma avaliação realizada.</li>}
            </ul>
          )}
        </Loading>
      </div>
    </div>
  );
}

function History({ s }) {
  const state = useLoad(() => Promise.all([api(`/students/${s.id}/history`), data.list('checkins', { student_id: s.id })]), [s.id]);
  return (
    <Loading state={state}>
      {([hist, checkins]) => (
        <div className="grid g2">
          <div className="card">
            <h3>Check-ins e acompanhamentos</h3>
            <ul className="plist">
              {checkins.map((c) => (
                <li key={c.id} style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                  <div className="spread" style={{ width: '100%' }}><strong>{br(c.date)}</strong><Badge value={c.status}>{c.status === 'pendente' ? 'Aguardando análise' : 'Analisado'}</Badge></div>
                  {c.feedback && <div className="pre">{c.feedback}</div>}
                  {c.difficulties && <div className="pre muted">Dificuldades: {c.difficulties}</div>}
                  {c.adjustments && <div className="pre muted">Ajustes: {c.adjustments}</div>}
                </li>
              ))}
              {!checkins.length && <li className="muted small">Nenhum check-in registrado.</li>}
            </ul>
          </div>
          <div className="card">
            <h3>Histórico de alterações</h3>
            <ul className="plist">
              {hist.map((h) => (
                <li key={h.id}><span>{h.summary}<span className="muted small"> — {h.user_name}</span></span><span className="muted small nowrap">{brDateTime(h.at.replace(' ', 'T'))}</span></li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Loading>
  );
}

export default function StudentProfile() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'dados';
  const state = useLoad(() => data.get('students', id), [id]);
  return (
    <Loading state={state}>
      {(s) => (
        <div>
          <div className="muted small" style={{ marginBottom: 6 }}><Link to="/alunos">← Alunos</Link></div>
          <PageHead title={s.full_name} sub={[optionLabel(CATEGORIES, s.category), s.program_id_label, s.sport, `desde ${br(s.start_date)}`].filter(Boolean).join(' · ')}>
            <Badge value={s.status}>{optionLabel(STUDENT_STATUS, s.status)}</Badge>
            {s.phone && <a className="btn" href={`https://wa.me/55${s.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>}
          </PageHead>
          <Tabs tabs={TABS} value={tab} onChange={(t) => setParams({ tab: t })} />
          {tab === 'dados' && <PersonalData s={s} reload={state.reload} />}
          {(tab === 'avaliacoes' || tab === 'anamnese') && (
            <div className="stack">
              <ProtocolsPanel s={s} kinds={['anamnese', 'fisica', 'postural']} />
              <Assessments s={s} />
              <EntityTable entity="anamneses" params={{ student_id: s.id }} createLabel="Nova anamnese (resumo)" />
            </div>
          )}
          {tab === 'evolucao' && (
            <div className="stack">
              <ProgressCharts studentId={s.id} />
              <EntityTable entity="progress" params={{ student_id: s.id }} createLabel="Novo registro" />
            </div>
          )}
          {tab === 'relatorios' && <Reports s={s} />}
          {tab === 'comunicacao' && (
            <div className="stack">
              <TemplateSender student={s} />
              <EntityTable entity="communications" params={{ student_id: s.id }} createLabel="Novo registro" />
            </div>
          )}
          {tab === 'documentos' && <DocumentsPanel studentId={s.id} />}
          {tab === 'historico' && <History s={s} />}
        </div>
      )}
    </Loading>
  );
}

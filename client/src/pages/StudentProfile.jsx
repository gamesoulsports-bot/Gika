import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES, ENTITIES, STUDENT_STATUS, optionLabel } from '@shared/schema.js';
import { api, data, br, todayStr, addDays } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, Modal, PageHead, Tabs, useLoad, useToast, formatValue } from '../components/ui.jsx';
import { useAuth } from '../auth.js';
import { AssessmentCompare } from './Assessments.jsx';
import { ProgressCharts } from './Evolution.jsx';
import { DocumentsPanel } from './Documents.jsx';
import { TemplateSender } from './Communication.jsx';
import { ProtocolsPanel } from './Protocols.jsx';
import { StudentChecklist } from '../components/StudentChecklist.jsx';

const TABS = [
  ['dados', 'Dados pessoais'],
  ['avaliacoes', 'Anamnese e avaliações'],
  ['evolucao', 'Acompanhamento e evolução'],
  ['comunicacao', 'Comunicação'],
  ['documentos', 'Documentos'],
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

const EV_SECTIONS = [
  ['destaques', 'Destaques em números'],
  ['mensagem', 'Mensagem da treinadora'],
  ['testes', 'Testes de movimento (0 a 3)'],
  ['medicoes', 'Medições das avaliações'],
  ['postura', 'Avaliação postural e devolutiva'],
  ['indicadores', 'Indicadores com gráfico'],
  ['constancia', 'Constância (check-ins e treinos)'],
  ['treino', 'Treino atual'],
  ['objetivos', 'Próximos objetivos'],
];

function EvolutionSummary({ s }) {
  const [from, setFrom] = useState(s.start_date || addDays(todayStr(), -90));
  const [to, setTo] = useState(todayStr());
  const [msg, setMsg] = useState('');
  const [next, setNext] = useState('');
  const [secs, setSecs] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem('ev_secoes')); if (Array.isArray(v)) return v; } catch { /* padrão */ }
    return EV_SECTIONS.map(([k]) => k);
  });
  const [offInd, setOffInd] = useState([]);
  const [offMed, setOffMed] = useState([]);
  const [ckTable, setCkTable] = useState(true);
  const state = useLoad(() => api(`/reports/evolution/${s.id}/resumo?from=${from}&to=${to}`), [s.id, from, to]);
  const toggleSec = (k) => setSecs((v) => {
    const n = v.includes(k) ? v.filter((x) => x !== k) : [...v, k];
    localStorage.setItem('ev_secoes', JSON.stringify(n));
    return n;
  });
  const flip = (set) => (name) => set((v) => (v.includes(name) ? v.filter((x) => x !== name) : [...v, name]));
  const d = state.data;
  const has = d ? {
    destaques: true, mensagem: !!msg.trim(), testes: d.scores > 0, medicoes: d.measures > 0, postura: d.postural,
    indicadores: d.indicators > 0, constancia: d.checkins > 0, treino: true, objetivos: !!next.trim(),
  } : {};
  const info = d ? {
    testes: d.scores ? `${d.fisica} ficha(s)${d.scoresImproved ? ` · ${d.scoresImproved} melhoraram` : ''}` : 'sem ficha física no período',
    medicoes: d.measures ? `${d.measures} medida(s)` : 'sem medições',
    postura: d.postural ? '' : 'sem avaliação postural',
    indicadores: d.indicators ? `${d.indicators} indicador(es)` : 'sem indicadores',
    constancia: d.checkins ? `${d.checkins} check-in(s)${d.adherence != null ? ` · ${d.adherence}%` : ''}` : 'sem check-ins',
    treino: d.plan || 'em preparação',
    mensagem: msg.trim() ? '' : 'escreva abaixo',
    objetivos: next.trim() ? '' : 'escreva abaixo',
  } : {};
  const params = new URLSearchParams({ from, to, msg, next, secoes: secs.join(',') });
  if (d && offInd.length) params.set('indicadores', d.indicatorNames.filter((n) => !offInd.includes(n)).join('|'));
  if (!ckTable) params.set('checkins', '0');
  if (d && offMed.length) params.set('medidas', d.measureNames.filter((n) => !offMed.includes(n)).join('|'));
  const url = `/api/reports/evolution/${s.id}?${params.toString()}`;
  const nothing = d && !EV_SECTIONS.some(([k]) => secs.includes(k) && has[k]);
  return (
    <div className="card ev-card">
      <div className="spread">
        <h3 style={{ margin: 0 }}>📈 Resumo da evolução para entregar ao aluno</h3>
        {nothing ? <button className="btn primary" disabled title="Marque pelo menos uma parte com dados">Gerar PDF</button>
          : <a className="btn primary" href={url} target="_blank" rel="noreferrer">Gerar PDF</a>}
      </div>
      <div className="ev-grid">
        <label>De <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Até <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div>
        <div className="ev-sub">O que vai no PDF</div>
        <Loading state={state}>
          {() => (
            <div className="ev-secs">
              {EV_SECTIONS.map(([k, l]) => (
                <div key={k} className={`ev-sec ${secs.includes(k) ? 'on' : ''} ${has[k] ? '' : 'nodata'}`}>
                  <label>
                    <input type="checkbox" checked={secs.includes(k)} onChange={() => toggleSec(k)} />
                    <span className="grow">{l}{info[k] && <em>{info[k]}</em>}</span>
                  </label>
                  {k === 'indicadores' && secs.includes(k) && d.indicatorNames.length > 1 && (
                    <div className="ev-items">{d.indicatorNames.map((n) => <label key={n}><input type="checkbox" checked={!offInd.includes(n)} onChange={() => flip(setOffInd)(n)} /> {n}</label>)}</div>
                  )}
                  {k === 'constancia' && secs.includes(k) && d.checkins > 0 && (
                    <div className="ev-items"><label><input type="checkbox" checked={ckTable} onChange={() => setCkTable((v) => !v)} /> Respostas de cada check-in (treinos, esforço, sono, energia, alimentação e dor)</label></div>
                  )}
                  {k === 'medicoes' && secs.includes(k) && d.measureNames.length > 1 && (
                    <div className="ev-items">{d.measureNames.map((n) => <label key={n}><input type="checkbox" checked={!offMed.includes(n)} onChange={() => flip(setOffMed)(n)} /> {n}</label>)}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Loading>
      </div>
      {secs.includes('mensagem') && (
        <label className="ev-field">Mensagem para o aluno
          <textarea rows={3} maxLength={1500} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ex.: Que orgulho da sua dedicação nesses meses! Sua mobilidade de tornozelo melhorou muito…" />
        </label>
      )}
      {secs.includes('objetivos') && (
        <label className="ev-field">Próximos objetivos (um por linha)
          <textarea rows={3} maxLength={1500} value={next} onChange={(e) => setNext(e.target.value)} placeholder={'Ex.:\nAumentar a carga no agachamento\nTreinar 4x por semana'} />
        </label>
      )}
      <div className="small muted">Marque só o que quer entregar; partes sem dados no período ficam de fora sozinhas. O sistema lembra as partes que você costuma marcar. A mensagem e os objetivos não ficam salvos; só entram no PDF.</div>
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

function Checkins({ s }) {
  const state = useLoad(() => data.list('checkins', { student_id: s.id }), [s.id]);
  return (
    <Loading state={state}>
      {(checkins) => (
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
      )}
    </Loading>
  );
}

export default function StudentProfile() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab') || 'dados';
  // Abas antigas (Relatórios e Histórico) agora ficam dentro de Acompanhamento e evolução.
  const tab = raw === 'relatorios' || raw === 'historico' ? 'evolucao' : raw;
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
              <StudentChecklist studentId={s.id} />
              <ProtocolsPanel s={s} kinds={['anamnese', 'fisica', 'postural']} />
              <Assessments s={s} />
              <EntityTable entity="anamneses" params={{ student_id: s.id }} createLabel="Nova anamnese (resumo)" />
            </div>
          )}
          {tab === 'evolucao' && (
            <div className="stack">
              <EvolutionSummary s={s} />
              <ProgressCharts studentId={s.id} />
              <EntityTable entity="progress" params={{ student_id: s.id }} createLabel="Novo registro" />
              <Checkins s={s} />
              <Reports s={s} />
            </div>
          )}
          {tab === 'comunicacao' && (
            <div className="stack">
              <TemplateSender student={s} />
              <EntityTable entity="communications" params={{ student_id: s.id }} createLabel="Novo registro" />
            </div>
          )}
          {tab === 'documentos' && <DocumentsPanel studentId={s.id} />}
        </div>
      )}
    </Loading>
  );
}

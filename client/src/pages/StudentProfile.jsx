import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES, ENTITIES, STUDENT_STATUS, optionLabel } from '@shared/schema.js';
import { api, data, br, todayStr, addDays } from '../api.js';
import { Badge, EntityForm, EntityTable, Loading, Modal, PageHead, Tabs, useLoad, useToast, formatValue } from '../components/ui.jsx';
import { useAuth, can } from '../auth.js';
import { AssessmentCompare } from './Assessments.jsx';
import { ProgressCharts } from './Evolution.jsx';
import { DocumentsPanel, Viewer } from './Documents.jsx';
import { TemplateSender } from './Communication.jsx';
import { ProtocolsPanel, ProtocolForm } from './Protocols.jsx';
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

function PersonalData({ s, reload, person, setPerson }) {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [editing, setEditing] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const fields = ENTITIES.students.fields.filter((f) => !['lead_id'].includes(f.name) && f.section !== 'dupla');
  const partnerFields = ENTITIES.students.fields.filter((f) => f.section === 'dupla');
  const [editingP, setEditingP] = useState(false);
  const notPartner = ENTITIES.students.fields.filter((f) => f.section !== 'dupla').map((f) => f.name);
  const SHARED = ['category', 'program_id', 'start_date', 'contract_end_date', 'billing_period', 'follow_type', 'frequency', 'status'];
  const sharedFields = fields.filter((f) => SHARED.includes(f.name));
  const pLabel = (f) => f.label.replace('Dupla — ', '').replace(/^./, (c) => c.toUpperCase());
  if (person === 'dupla' && s.partner_name) {
    return (
      <div className="card">
        <div className="card-head">
          <h2 style={{ margin: 0 }}>Dados do segundo cadastro</h2>
          <div className="row"><button className="btn" onClick={() => setEditingP(true)}>Editar</button></div>
        </div>
        {!s.partner_lgpd_consent && <div className="alert warn" style={{ marginBottom: 12 }}>Consentimento para tratamento de dados (LGPD) de {s.partner_name} ainda não registrado.</div>}
        <div className="form-grid">
          {partnerFields.map((f) => (
            <div key={f.name} style={f.type === 'textarea' ? { gridColumn: '1 / -1' } : {}}>
              <div className="muted small">{pLabel(f)}</div>
              <div className="pre">{f.type === 'textarea' ? s[f.name] || '—' : formatValue(f, s)}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border, #e5e5e5)' }}>
          <h3 style={{ margin: '0 0 4px' }}>Contrato (compartilhado com {s.full_name})</h3>
          <div className="muted small" style={{ marginBottom: 10 }}>Plano, datas e status são os mesmos do titular. A mensalidade fica no titular.</div>
          <div className="form-grid">
            {sharedFields.map((f) => (
              <div key={f.name}><div className="muted small">{f.label}</div><div className="pre">{formatValue(f, s)}</div></div>
            ))}
          </div>
        </div>
        {editingP && <EntityForm entity="students" initial={s} hide={notPartner} title={`Editar segundo cadastro — ${s.partner_name}`} canDelete={false} onClose={() => setEditingP(false)} onSaved={() => { setEditingP(false); reload(); }} />}
      </div>
    );
  }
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
        <h3 style={{ margin: '0 0 4px' }}>Segundo cadastro (dupla)</h3>
        {s.partner_name ? (
          <div className="row" style={{ gap: 10 }}>
            <span className="muted small">{s.partner_name} treina junto neste cadastro e tem a própria ficha: dados, anamnese, avaliações, checklist, check-ins e links.</span>
            <button className="btn sm primary" onClick={() => setPerson('dupla')}>Abrir ficha de {s.partner_name.split(' ')[0]}</button>
          </div>
        ) : (
          <div className="row" style={{ gap: 10 }}>
            <span className="muted small">Se outra pessoa treina junto (ex.: casal), adicione o segundo cadastro. O pagamento continua neste cadastro.</span>
            <button className="btn sm" onClick={() => setEditingP(true)}>＋ Segundo cadastro</button>
          </div>
        )}
      </div>
      {editingP && <EntityForm entity="students" initial={s} hide={notPartner} title="Segundo cadastro (dupla)" canDelete={false} onClose={() => setEditingP(false)} onSaved={() => { setEditingP(false); reload(); }} />}
      {editing && <EntityForm entity="students" initial={s} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
      {renewing && <RenewModal student={s} onClose={() => setRenewing(false)} onDone={() => { setRenewing(false); reload(); }} />}
    </div>
  );
}

function Assessments({ s, person }) {
  const [attach, setAttach] = useState(false);
  const [viewDoc, setViewDoc] = useState(null);
  const toastA = useToast();
  async function openDoc(link) {
    const id = Number(link.match(/\/api\/documents\/(\d+)\//)[1]);
    try {
      const docs = await api(`/documents?student_id=${s.id}`);
      const d = (docs.rows || docs).find((x) => x.id === id);
      if (!d) throw new Error('Arquivo não encontrado (pode ter sido apagado em Documentos).');
      setViewDoc(d);
    } catch (e) { toastA(e.message, 'error'); }
  }
  const [rk, setRk] = useState(0);
  return (
    <div className="stack">
      <EntityTable entity="assessments" params={{ student_id: s.id, person }} reloadKey={rk} createLabel="Nova avaliação"
        toolbar={<button className="btn" onClick={() => setAttach(true)} title="Anexar a avaliação pronta, sem digitar os resultados">📎 Anexar avaliação</button>}
        rowActions={(r) => (
          <>
            {r.file_link && (/\/api\/documents\/\d+\/file/.test(r.file_link)
              ? <button className="btn sm ghost" title="Abrir o arquivo da avaliação" onClick={(e) => { e.stopPropagation(); openDoc(r.file_link); }}>📎 Arquivo</button>
              : <a className="btn sm ghost" href={r.file_link} target="_blank" rel="noreferrer" title="Abrir o arquivo da avaliação" onClick={(e) => e.stopPropagation()}>📎 Arquivo</a>)}
            <a className="btn sm ghost" href={`/api/reports/assessment/${r.id}`} target="_blank" rel="noreferrer">PDF</a>
          </>
        )} />
      {viewDoc && <Viewer doc={viewDoc} onClose={() => setViewDoc(null)} />}
      {attach && <AttachAssessment s={s} person={person} onClose={() => setAttach(false)} onSaved={() => { setAttach(false); setRk((x) => x + 1); }} />}
      <AssessmentCompare studentId={s.id} person={person} key={rk} />
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setRk((x) => x + 1)}>Atualizar comparação</button>
    </div>
  );
}

const EV_SECTIONS = [
  ['mensagem', 'Mensagem da treinadora'],
  ['anamnese', 'Anamnese'],
  ['testes', 'Avaliação física (testes de movimento)'],
  ['postura', 'Avaliação postural + observação'],
  ['medicoes', 'Comparação entre avaliações'],
  ['conclusao', 'Conclusão das avaliações'],
  ['indicadores', 'Indicadores com gráfico'],
  ['constancia', 'Constância + média mensal dos check-ins'],
  ['objetivos', 'Próximos objetivos'],
];
const EV_ALL = EV_SECTIONS.map(([k]) => k);

/** Anexar uma avaliação pronta (PDF/Word ou link do Drive) sem digitar os resultados um por um. */
function AttachAssessment({ s, person, onClose, onSaved }) {
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [type, setType] = useState('inicial');
  const [mode, setMode] = useState('arquivo');
  const [file, setFile] = useState(null);
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      let fileLink = link.trim();
      if (mode === 'arquivo') {
        if (!file) throw new Error('Escolha o arquivo da avaliação (PDF ou Word).');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('title', `${type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'} ${br(date)} — ${s.full_name}`);
        fd.append('category', 'avaliacao');
        fd.append('student_id', String(s.id));
        fd.append('visibility', 'equipe');
        const j = await api('/documents', { method: 'POST', form: fd });
        fileLink = `${window.location.origin}/api/documents/${j.id}/file?inline=1`;
      } else if (!/^https?:\/\//i.test(fileLink)) throw new Error('Cole o link do Drive (começa com https://).');
      await data.create('assessments', { student_id: s.id, person, date, type, status: 'realizada', file_link: fileLink, notes: notes || null });
      toast('Avaliação anexada.');
      onSaved();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }
  return (
    <Modal title={`Anexar avaliação — ${s.full_name}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar avaliação'}</button></>}>
      <div className="stack" style={{ gap: 12 }}>
        <div className="small muted">Anexe a avaliação que já está pronta. Ela entra na lista de avaliações do aluno e no relatório de evolução, sem precisar digitar os resultados.</div>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <label className="ev-field">Data <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="ev-field">Tipo
            <select value={type} onChange={(e) => setType(e.target.value)}><option value="inicial">Avaliação inicial</option><option value="reavaliacao">Reavaliação</option></select>
          </label>
        </div>
        <div className="seg">
          <button className={mode === 'arquivo' ? 'on' : ''} onClick={() => setMode('arquivo')}>📄 PDF ou Word</button>
          <button className={mode === 'drive' ? 'on' : ''} onClick={() => setMode('drive')}>🔗 Link do Drive</button>
        </div>
        {mode === 'arquivo'
          ? <input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          : <input placeholder="https://drive.google.com/…" value={link} onChange={(e) => setLink(e.target.value)} />}
        {mode === 'drive' && <div className="small muted">No Drive, deixe o arquivo como “Qualquer pessoa com o link pode ver” (ou compartilhado com você) para abrir pelo sistema.</div>}
        <label className="ev-field">Conclusão / observações (opcional, entra no relatório de evolução)
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
    </Modal>
  );
}

function EvolutionSummary({ s, person }) {
  const toast = useToast();
  const { user } = useAuth();
  const [from, setFrom] = useState(s.start_date || addDays(todayStr(), -90));
  const [to, setTo] = useState(todayStr());
  const [msg, setMsg] = useState('');
  const [next, setNext] = useState('');
  const [obsPostura, setObsPostura] = useState('');
  const [conclusao, setConclusao] = useState('');
  const [secs, setSecs] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem('ev_secoes2'));
      if (Array.isArray(v)) return v;
    } catch { /* padrão */ }
    return EV_ALL;
  });
  const [offInd, setOffInd] = useState([]);
  const [offMed, setOffMed] = useState([]);
  const [offFis, setOffFis] = useState([]);
  const [offAv, setOffAv] = useState([]);
  const [ckTable, setCkTable] = useState(true);
  const [tick, setTick] = useState(0);
  const [editF, setEditF] = useState(null);
  const state = useLoad(() => api(`/reports/evolution/${s.id}/resumo?from=${from}&to=${to}${person === 'dupla' ? '&pessoa=dupla' : ''}`), [s.id, from, to, tick, person]);
  const toggleSec = (k) => setSecs((v) => {
    const n = v.includes(k) ? v.filter((x) => x !== k) : [...v, k];
    localStorage.setItem('ev_secoes2', JSON.stringify(n));
    return n;
  });
  const flip = (set) => (name) => set((v) => (v.includes(name) ? v.filter((x) => x !== name) : [...v, name]));
  const d = state.data;
  const fisOn = d ? d.fisList.filter((f) => !offFis.includes(f.id)) : [];
  const avOn = d ? d.assessList.filter((a) => !offAv.includes(a.id)) : [];
  async function editFicha(f) {
    try { setEditF(await data.get('protocols', f.id)); } catch (e) { toast(e.message, 'error'); }
  }
  async function delFicha(f) {
    if (!confirm(`Apagar a avaliação física de ${br(f.date)}? Ela sai da ficha do aluno.`)) return;
    try { await data.remove('protocols', f.id); toast('Avaliação apagada.'); setTick((t) => t + 1); } catch (e) { toast(e.message, 'error'); }
  }
  const has = d ? {
    mensagem: !!msg.trim(), anamnese: !!d.anamnese, testes: fisOn.length > 0, postura: d.postural || !!obsPostura.trim(),
    medicoes: avOn.length > 0 && d.measureNames.length > 0, conclusao: avOn.length > 0 || !!conclusao.trim(),
    indicadores: d.indicators > 0, constancia: d.checkins > 0, objetivos: !!next.trim(),
  } : {};
  const info = d ? {
    anamnese: d.anamnese ? `ficha de ${br(d.anamnese)}` : 'sem anamnese',
    testes: d.fisList.length ? `${fisOn.length} de ${d.fisList.length} ficha(s) no PDF` : 'sem ficha física no período',
    postura: d.postural ? 'pontos observados + devolutiva' : 'sem avaliação postural — escreva a observação abaixo',
    medicoes: d.assessList.length ? `${avOn.length} de ${d.assessList.length} avaliação(ões)${avOn.length < 2 ? ' — marque 2 ou mais para comparar' : ''}` : 'sem avaliações no período',
    conclusao: 'observações de cada avaliação + o seu texto abaixo',
    indicadores: d.indicators ? `${d.indicators} indicador(es)` : 'sem indicadores',
    constancia: d.checkins ? `${d.checkins} check-in(s) em ${d.months} mês(es)${d.adherence != null ? ` · ${d.adherence}%` : ''}` : 'sem check-ins',
    mensagem: msg.trim() ? '' : 'escreva abaixo',
    objetivos: next.trim() ? '' : 'escreva abaixo',
  } : {};
  const params = new URLSearchParams({ from, to, msg, next, secoes: secs.join(','), obsPostura, conclusao });
  if (!ckTable) params.set('checkins', '0');
  if (person === 'dupla') params.set('pessoa', 'dupla');
  if (d && offFis.length) params.set('fichas', fisOn.map((f) => f.id).join(','));
  if (d && offAv.length) params.set('avaliacoes', avOn.map((a) => a.id).join(','));
  if (d && offMed.length) params.set('medidas', d.measureNames.filter((n) => !offMed.includes(n)).join('|'));
  if (d && offInd.length) params.set('indicadores', d.indicatorNames.filter((n) => !offInd.includes(n)).join('|'));
  const url = `/api/reports/evolution/${s.id}?${params.toString()}`;
  const nothing = d && !EV_SECTIONS.some(([k]) => secs.includes(k) && has[k]);
  const canDel = can(user, 'avaliacoes', 'excluir');
  const canEd = can(user, 'avaliacoes', 'editar');
  const sub = (k) => {
    if (!secs.includes(k) || !d) return null;
    if (k === 'testes' && d.fisList.length) return (
      <div className="ev-items">{d.fisList.map((f, i) => (
        <div key={f.id} className="row" style={{ gap: 6 }}>
          <label><input type="checkbox" checked={!offFis.includes(f.id)} onChange={() => flip(setOffFis)(f.id)} /> Ficha de {br(f.date)}{i === 0 ? ' (1ª)' : ''}</label>
          {canEd && <button className="linkish small" title="Editar as respostas desta avaliação física" onClick={() => editFicha(f)}>✎ editar</button>}
          {canDel && <button className="linkish small" style={{ color: 'var(--danger)' }} title="Apagar esta avaliação física" onClick={() => delFicha(f)}>apagar</button>}
        </div>
      ))}</div>
    );
    if (k === 'medicoes' && d.assessList.length) return (
      <div className="ev-items">
        {d.assessList.map((a) => <label key={a.id}><input type="checkbox" checked={!offAv.includes(a.id)} onChange={() => flip(setOffAv)(a.id)} /> {a.type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'} de {br(a.date)}</label>)}
        {d.measureNames.length > 1 && <div className="muted small" style={{ marginTop: 4 }}>Medidas:</div>}
        {d.measureNames.length > 1 && d.measureNames.map((n) => <label key={n}><input type="checkbox" checked={!offMed.includes(n)} onChange={() => flip(setOffMed)(n)} /> {n}</label>)}
      </div>
    );
    if (k === 'indicadores' && d.indicatorNames.length > 1) return (
      <div className="ev-items">{d.indicatorNames.map((n) => <label key={n}><input type="checkbox" checked={!offInd.includes(n)} onChange={() => flip(setOffInd)(n)} /> {n}</label>)}</div>
    );
    if (k === 'constancia' && d.checkins > 0) return (
      <div className="ev-items"><label><input type="checkbox" checked={ckTable} onChange={() => setCkTable((v) => !v)} /> Média mensal das respostas (treinos, esforço, sono, energia, alimentação e dor)</label></div>
    );
    return null;
  };
  return (
    <div className="card ev-card">
      <div className="spread">
        <h3 style={{ margin: 0 }}>Relatório de evolução para entregar ao aluno</h3>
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
                  {sub(k)}
                </div>
              ))}
            </div>
          )}
        </Loading>
      </div>
      {secs.includes('mensagem') && (
        <label className="ev-field">Mensagem para o aluno
          <textarea rows={3} maxLength={1500} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ex.: Que orgulho da sua dedicação nesses meses!" />
        </label>
      )}
      {secs.includes('postura') && (
        <label className="ev-field">Observação da treinadora sobre a avaliação postural
          <textarea rows={3} maxLength={2000} value={obsPostura} onChange={(e) => setObsPostura(e.target.value)} placeholder="Ex.: Os ombros estão mais alinhados; seguimos com o fortalecimento da escápula." />
        </label>
      )}
      {secs.includes('conclusao') && (
        <label className="ev-field">Conclusão da treinadora sobre as avaliações
          <textarea rows={3} maxLength={3000} value={conclusao} onChange={(e) => setConclusao(e.target.value)} placeholder="Ex.: Comparando com a primeira avaliação, houve ganho de mobilidade e força…" />
        </label>
      )}
      {secs.includes('objetivos') && (
        <label className="ev-field">Próximos objetivos (um por linha)
          <textarea rows={3} maxLength={1500} value={next} onChange={(e) => setNext(e.target.value)} placeholder={'Ex.:\nAumentar a carga no agachamento\nTreinar 4x por semana'} />
        </label>
      )}
      {editF && <ProtocolForm kind={editF.kind} student={s} person={person} initial={editF} onClose={() => setEditF(null)} onSaved={() => { setEditF(null); setTick((t) => t + 1); toast('Avaliação atualizada.'); }} />}
      <div className="small muted">Tudo num PDF só. Marque o que quer entregar; partes sem dados ficam de fora sozinhas. Desmarque uma ficha física para tirá-la do PDF (ou use “apagar” para excluí-la de vez). Os textos que você escreve aqui não ficam salvos; só entram no PDF.</div>
    </div>
  );
}

function Reports({ s, person }) {
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [obsM, setObsM] = useState('');
  const [obsA, setObsA] = useState('');
  const state = useLoad(() => data.list('assessments', { student_id: s.id, status: 'realizada', person }), [s.id, person]);
  return (
    <div className="grid g2">
      <div className="card stack">
        <h3>Relatório mensal de acompanhamento</h3>
        <div className="row">
          <input type="month" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
          <a className="btn primary" href={`/api/reports/monthly/${s.id}?month=${month}&obs=${encodeURIComponent(obsM)}${person === 'dupla' ? '&pessoa=dupla' : ''}`} target="_blank" rel="noreferrer">Gerar PDF</a>
        </div>
        <label className="ev-field">Observação (entra no PDF)
          <textarea rows={3} maxLength={3000} value={obsM} onChange={(e) => setObsM(e.target.value)} placeholder="Ex.: Mês de ótima constância! Vamos focar em mobilidade de quadril." />
        </label>
        <div className="muted small">Inclui frequência, evolução dos indicadores registrados, check-ins, avaliações do mês, treinamento atual e a sua observação.</div>
      </div>
      <div className="card">
        <h3>Relatórios de avaliação</h3>
        <label className="ev-field" style={{ marginBottom: 10 }}>Observação (entra no PDF da avaliação)
          <textarea rows={3} maxLength={3000} value={obsA} onChange={(e) => setObsA(e.target.value)} placeholder="Ex.: Boa evolução de força; atenção ao joelho esquerdo." />
        </label>
        <Loading state={state}>
          {(rows) => (
            <ul className="plist">
              {rows.map((a) => (
                <li key={a.id}>
                  <span>{br(a.date)} — {a.type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'}</span>
                  <a href={`/api/reports/assessment/${a.id}${obsA.trim() ? `?obs=${encodeURIComponent(obsA)}` : ''}`} target="_blank" rel="noreferrer">PDF</a>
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

function Checkins({ s, person }) {
  const state = useLoad(() => data.list('checkins', { student_id: s.id, person }), [s.id, person]);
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
  const pessoa = params.get('pessoa') === 'dupla' ? 'dupla' : 'titular';
  const setPerson = (p) => { const n = new URLSearchParams(params); if (p === 'dupla') n.set('pessoa', 'dupla'); else n.delete('pessoa'); setParams(n); };
  return (
    <Loading state={state}>
      {(s0) => {
        const dupla = pessoa === 'dupla' && !!s0.partner_name;
        const person = dupla ? 'dupla' : 'titular';
        const s = s0;
        const name = dupla ? s.partner_name : s.full_name;
        const phone = dupla ? s.partner_phone : s.phone;
        return (
        <div>
          <div className="muted small" style={{ marginBottom: 6 }}><Link to="/alunos">← Alunos</Link></div>
          <PageHead title={name} sub={[dupla && `segundo cadastro de ${s.full_name}`, optionLabel(CATEGORIES, s.category), s.program_id_label, dupla ? s.partner_sport : s.sport, `desde ${br(s.start_date)}`].filter(Boolean).join(' · ')}>
            <Badge value={s.status}>{optionLabel(STUDENT_STATUS, s.status)}</Badge>
            {phone && <a className="btn" href={`https://wa.me/55${phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>}
          </PageHead>
          {s.partner_name && (
            <div className="person-switch">
              <span className="muted small">Cadastro:</span>
              <div className="seg">
                <button className={!dupla ? 'on' : ''} onClick={() => setPerson('titular')}>{s.full_name} <span className="muted small">titular</span></button>
                <button className={dupla ? 'on' : ''} onClick={() => setPerson('dupla')}>{s.partner_name} <span className="muted small">segundo cadastro</span></button>
              </div>
            </div>
          )}
          <Tabs tabs={TABS} value={tab} onChange={(t) => setParams(dupla ? { tab: t, pessoa: 'dupla' } : { tab: t })} />
          {tab === 'dados' && <PersonalData s={s} reload={state.reload} person={person} setPerson={setPerson} />}
          {(tab === 'avaliacoes' || tab === 'anamnese') && (
            <div className="stack">
              <StudentChecklist studentId={s.id} person={person} key={`ck${person}`} />
              <ProtocolsPanel s={s} person={person} kinds={['anamnese', 'fisica', 'postural']} key={`pp${person}`} />
              <Assessments s={s} person={person} key={`as${person}`} />
              <EntityTable entity="anamneses" params={{ student_id: s.id, person }} createLabel="Nova anamnese (resumo)" />
            </div>
          )}
          {tab === 'evolucao' && (
            <div className="stack">
              <EvolutionSummary s={s} person={person} key={`ev${person}`} />
              <ProgressCharts studentId={s.id} person={person} />
              <EntityTable entity="progress" params={{ student_id: s.id, person }} createLabel="Novo registro" />
              <Checkins s={s} person={person} />
              <Reports s={s} person={person} />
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
        );
      }}
    </Loading>
  );
}

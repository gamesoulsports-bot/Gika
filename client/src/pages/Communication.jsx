import { useContext, useState } from 'react';
import { AuthCtx } from '../auth.js';
import { api } from '../api.js';
import { Inbox, IntegrationsSetup, useMsgStatus } from '../components/Messaging.jsx';
import { TEMPLATE_CATEGORIES, optionLabel } from '@shared/schema.js';
import { data, br } from '../api.js';
import { EntityTable, Loading, PageHead, RefSelect, Tabs, useLoad, useRefOptions, useToast } from '../components/ui.jsx';
import ClientEmails from './ClientEmails.jsx';
import { BusinessTabs } from '../components/office.jsx';

// Os e-mails do Onboarding de clientes são a base dos envios: aparecem como modelos em todos os seletores.
const BIZ_NAME = { gika: 'Gika', gfit: 'GFIT', gamesoul: 'Game Soul' };
function useAllTemplates() {
  const templates = useRefOptions('templates');
  const ce = useLoad(() => data.list('client_emails').catch(() => []), []);
  const ORDER = { gika: 0, gfit: 1, gamesoul: 2 };
  const onb = (ce.data || []).filter((e) => e.active !== 0).sort((x, y) => (ORDER[x.business] ?? 9) - (ORDER[y.business] ?? 9) || x.step - y.step).map((e) => [`c${e.id}`, `Onboarding ${BIZ_NAME[e.business] || ''} — ${e.step}. ${e.phase}`, { name: e.phase, subject: e.subject, body: e.body, category: 'onboarding' }]);
  return { onb, other: templates, all: [...onb, ...templates] };
}
const TemplateOptions = ({ t }) => (
  <>
    {t.onb.length > 0 && <optgroup label="Onboarding de clientes (base)">{t.onb.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</optgroup>}
    {t.other.length > 0 && <optgroup label="Outros modelos">{t.other.map(([id, name, x]) => <option key={id} value={id}>{optionLabel(TEMPLATE_CATEGORIES, x.category)} — {name}</option>)}</optgroup>}
  </>
);


const fill = (text, s) =>
  String(text || '')
    .replaceAll('{{nome}}', s?.full_name?.split(' ')[0] || '')
    .replaceAll('{{programa}}', s?.program_id_label || 'programa')
    .replaceAll('{{data}}', br(s?.contract_end_date) !== '—' ? br(s?.contract_end_date) : '');

/** Preenche um modelo com os dados do aluno e envia pelo WhatsApp/e-mail conectados (ou abre o app, se não estiverem). */
export function TemplateSender({ student }) {
  const toast = useToast();
  const ms = useMsgStatus();
  const [sending, setSending] = useState(false);
  async function sendAuto(channel) {
    setSending(true);
    try {
      await api('/mensagens/send', { method: 'POST', body: { channel, to: channel === 'email' ? student.email : student.phone, subject: fill(tpl?.subject, student), text, student_id: student.id, name: student.full_name } });
      toast(channel === 'email' ? 'E-mail enviado e registrado no histórico.' : 'WhatsApp enviado e registrado no histórico.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSending(false);
    }
  }
  const auto = ms.data || {};
  const tset = useAllTemplates();
  const templates = tset.all;
  const [tid, setTid] = useState(null);
  const [text, setText] = useState('');
  const tpl = templates.find((t) => t[0] === tid)?.[2];
  const choose = (id) => {
    setTid(id);
    const t = templates.find((x) => x[0] === id)?.[2];
    setText(t ? fill(t.body, student) : '');
  };
  async function register(channel) {
    try {
      await data.create('communications', { student_id: student.id, type: 'contato', channel, summary: `[${tpl?.name || 'Mensagem'}] ${text}`, status: 'resolvido' });
      toast('Contato registrado no histórico.');
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const phone = (student.phone || '').replace(/\D/g, '');
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0 }}>Enviar mensagem a partir de modelo</h3>
      <div className="row">
        <select style={{ width: 'auto', minWidth: 260 }} value={tid || ''} onChange={(e) => choose(e.target.value ? (e.target.value.startsWith('c') ? e.target.value : Number(e.target.value)) : null)}>
          <option value="">Selecione um modelo…</option>
          <TemplateOptions t={tset} />
        </select>
      </div>
      {tid && (
        <>
          <textarea style={{ minHeight: 120 }} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row">
            <button className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Texto copiado.'))}>Copiar texto</button>
            {phone && auto.whatsapp?.connected && <button className="btn primary" disabled={sending} onClick={() => sendAuto('whatsapp')}>Enviar pelo WhatsApp</button>}
            {student.email && auto.email?.connected && <button className="btn primary" disabled={sending} onClick={() => sendAuto('email')}>Enviar e-mail</button>}
            {phone && !auto.whatsapp?.connected && <a className="btn" href={`https://wa.me/55${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={() => register('whatsapp')}>Abrir no WhatsApp</a>}
            {student.email && !auto.email?.connected && <a className="btn" href={`mailto:${student.email}?subject=${encodeURIComponent(fill(tpl?.subject, student))}&body=${encodeURIComponent(text)}`} onClick={() => register('email')}>Abrir no e-mail</a>}
          </div>
          <div className="muted small">{auto.whatsapp?.connected || auto.email?.connected ? 'O envio sai direto pelo sistema e fica registrado no histórico do aluno.' : 'WhatsApp e e-mail ainda não estão conectados (aba Integrações): o envio é concluído por você no aplicativo. Ao abrir, o contato é registrado no histórico do aluno.'}</div>
        </>
      )}
    </div>
  );
}


const BULK_STATUS = [['ativo', 'Alunos ativos'], ['cancelado', 'Alunos cancelados'], ['pausado', 'Alunos pausados'], ['inativo', 'Alunos inativos'], ['todos', 'Todos os alunos']];

/** Envio para vários alunos: filtro por situação, marcar alunos, escolher WhatsApp e/ou e-mail. */
function BulkSender() {
  const toast = useToast();
  const ms = useMsgStatus();
  const [status, setStatus] = useState('ativo');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const [wa, setWa] = useState(true);
  const [em, setEm] = useState(true);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const tset = useAllTemplates();
  const templates = tset.all;
  const state = useLoad(() => data.list('students', status === 'todos' ? { exclude_status: 'arquivado' } : { status }), [status]);
  const auto = ms.data || {};
  const all = (state.data || []).filter((s) => !q || `${s.full_name} ${s.phone || ''} ${s.email || ''}`.toLowerCase().includes(q.toLowerCase()));
  const chosen = all.filter((s) => sel.includes(s.id));
  const allOn = all.length > 0 && all.every((s) => sel.includes(s.id));
  const toggle = (id) => setSel((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const toggleAll = () => setSel(allOn ? sel.filter((id) => !all.some((s) => s.id === id)) : [...new Set([...sel, ...all.map((s) => s.id)])]);
  const first = (s) => String(s.full_name || '').split(' ')[0];
  const personal = (s) => text.replaceAll('{{nome}}', first(s));
  const digits = (p) => String(p || '').replace(/\D/g, '');
  const waUrl = (s) => { const d = digits(s.phone); return `https://wa.me/${d.length <= 11 ? '55' + d : d}?text=${encodeURIComponent(personal(s))}`; };
  const withPhone = chosen.filter((s) => digits(s.phone).length >= 10);
  const withEmail = chosen.filter((s) => /@/.test(s.email || ''));
  function applyTemplate(id) {
    const t = templates.find((x) => String(x[0]) === String(id))?.[2];
    if (!t) return;
    setText(String(t.body || '').replaceAll('{{programa}}', 'seu programa').replaceAll('{{data}}', ''));
    if (t.subject) setSubject(t.subject);
  }
  async function send() {
    const channels = [wa && 'whatsapp', em && 'email'].filter(Boolean);
    if (!confirm(`Enviar para ${chosen.length} aluno(s) por ${channels.map((c) => (c === 'email' ? 'e-mail' : 'WhatsApp')).join(' e ')}?`)) return;
    setSending(true); setResult(null);
    try {
      const r = await api('/mensagens/bulk', { method: 'POST', body: { student_ids: chosen.map((s) => s.id), channels, subject, text } });
      setResult(r);
      toast(`${r.sent} mensagem(ns) enviada(s).`);
    } catch (e) { toast(e.message, 'error'); } finally { setSending(false); }
  }
  const autoWa = wa && auto.whatsapp?.connected, autoEm = em && auto.email?.connected;
  const manualWa = wa && !auto.whatsapp?.connected, manualEm = em && !auto.email?.connected;
  const ready = chosen.length && text.trim() && (wa || em);
  return (
    <div className="grid g2 bulk">
      <div className="card" style={{ padding: 0 }}>
        <div className="st-toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
          <select className="st-select" value={status} onChange={(e) => { setStatus(e.target.value); setSel([]); }}>
            {BULK_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <input className="st-search" placeholder="Buscar aluno…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Loading state={state}>
          {() => (
            <div className="bulk-list">
              <label className="bulk-row head"><input type="checkbox" checked={allOn} onChange={toggleAll} /> <strong>Marcar todos ({all.length})</strong><span className="grow" /><span className="muted small">{sel.length} marcado(s)</span></label>
              {all.map((s) => (
                <label key={s.id} className="bulk-row">
                  <input type="checkbox" checked={sel.includes(s.id)} onChange={() => toggle(s.id)} />
                  <span className="grow">{s.full_name}</span>
                  <span className={`bulk-ch ${digits(s.phone).length >= 10 ? 'ok' : ''}`} title={s.phone || 'sem telefone'}>WhatsApp</span>
                  <span className={`bulk-ch ${/@/.test(s.email || '') ? 'ok' : ''}`} title={s.email || 'sem e-mail'}>E-mail</span>
                </label>
              ))}
              {!all.length && <div className="empty">Nenhum aluno nesta lista.</div>}
            </div>
          )}
        </Loading>
      </div>
      <div className="card stack" style={{ gap: 10 }}>
        <h3 style={{ margin: 0 }}>Mensagem</h3>
        <div className="row" style={{ gap: 16 }}>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={wa} onChange={() => setWa((v) => !v)} /> WhatsApp</label>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={em} onChange={() => setEm((v) => !v)} /> E-mail</label>
        </div>
        <select value="" onChange={(e) => applyTemplate(e.target.value)}>
          <option value="">Usar um modelo (opcional)…</option>
          <TemplateOptions t={tset} />
        </select>
        {em && <input placeholder="Assunto do e-mail" value={subject} onChange={(e) => setSubject(e.target.value)} />}
        <textarea style={{ minHeight: 160 }} placeholder="Oi, {{nome}}! …" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="muted small">Use <code>{'{{nome}}'}</code> para colocar o primeiro nome de cada aluno.</div>
        <div className="small">
          {chosen.length} aluno(s) · {wa && `${withPhone.length} com WhatsApp`}{wa && em && ' · '}{em && `${withEmail.length} com e-mail`}
        </div>
        {(autoWa || autoEm) && <button className="btn primary" disabled={!ready || sending} onClick={send}>{sending ? 'Enviando…' : `Enviar ${autoWa && autoEm ? 'WhatsApp e e-mail' : autoWa ? 'WhatsApp' : 'e-mail'} pelo sistema`}</button>}
        {manualEm && withEmail.length > 0 && text.trim() && (
          <a className="btn" href={`mailto:?bcc=${encodeURIComponent(withEmail.map((s) => s.email).join(','))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replaceAll('{{nome}}', ''))}`}>Abrir e-mail com {withEmail.length} aluno(s) em cópia oculta</a>
        )}
        {manualWa && withPhone.length > 0 && text.trim() && (
          <div className="stack" style={{ gap: 4 }}>
            <div className="small muted">WhatsApp não conectado: abra a conversa de cada aluno, com a mensagem já escrita, e aperte enviar.</div>
            <div className="bulk-wa">{withPhone.map((s) => <a key={s.id} className="btn sm" href={waUrl(s)} target="_blank" rel="noreferrer">💬 {first(s)}</a>)}</div>
          </div>
        )}
        {(manualWa || manualEm) && <div className="muted small">{manualWa && manualEm ? 'WhatsApp e e-mail' : manualWa ? 'O WhatsApp' : 'O e-mail'} ainda não {manualWa && manualEm ? 'estão conectados' : 'está conectado'} (aba Integrações). Conectando, o envio sai direto pelo sistema para todos de uma vez.</div>}
        {autoWa && <div className="muted small">Pelo WhatsApp, mensagem livre só chega para quem falou com você nas últimas 24 horas. Para os outros, use um modelo aprovado pela Meta.</div>}
        {result && (
          <div className={`alert ${result.failed.length ? 'warn' : 'ok'}`}>
            {result.sent} enviada(s){result.skipped.length ? ` · ${result.skipped.length} sem contato` : ''}{result.failed.length ? ` · ${result.failed.length} com erro` : ''}
            {result.failed.slice(0, 8).map((f, i) => <div key={i} className="small">{f.name} ({f.channel === 'email' ? 'e-mail' : 'WhatsApp'}): {f.error}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}

function ClientOnboarding() {
  const [biz, setBiz] = useState('gika');
  return (
    <div className="stack">
      <div className="muted small">Estes são os e-mails-base de cada empresa. Eles aparecem como modelos em "Enviar para alunos" e "Mensagem individual" e saem pelo e-mail conectado em Integrações.</div>
      <BusinessTabs value={biz} onChange={setBiz} include={['gika', 'gfit', 'gamesoul']} />
      <ClientEmails biz={biz} />
    </div>
  );
}

export default function Communication({ embedded }) {
  const { user } = useContext(AuthCtx);
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'caixa');
  const [student, setStudent] = useState(null);
  const students = useRefOptions('students', { exclude_status: 'arquivado' });
  const s = students.find((x) => x[0] === student)?.[2];
  const ms = useMsgStatus();
  const unread = ms.data?.unread || 0;
  return (
    <div>
      {!embedded && <PageHead title="Comunicação e relacionamento" sub="WhatsApp Business, e-mail, contatos, feedbacks, solicitações e mensagens importantes." />}
      <Tabs tabs={[['caixa', `Caixa de mensagens${unread ? ` (${unread})` : ''}`], ['registros', 'Registros'], ['alunos', '📣 Enviar para alunos'], ['enviar', 'Mensagem individual'], ['onboarding', 'Onboarding de clientes'], ['modelos', 'Outros modelos'], ['integracoes', 'Integrações']]} value={tab} onChange={setTab} />
      {tab === 'caixa' && <Loading state={ms}>{(st) => <Inbox status={st} />}</Loading>}
      {tab === 'registros' && <EntityTable entity="communications" createLabel="Novo registro" />}
      {tab === 'alunos' && <BulkSender />}
      {tab === 'enviar' && (
        <div className="stack">
          <div className="row"><span>Aluno:</span><div style={{ minWidth: 280 }}><RefSelect entity="students" params={{ exclude_status: 'arquivado' }} value={student} onChange={setStudent} /></div></div>
          {s && <TemplateSender key={s.id} student={s} />}
        </div>
      )}
      {tab === 'onboarding' && <ClientOnboarding />}
      {tab === 'modelos' && <EntityTable entity="templates" createLabel="Novo modelo" />}
      {tab === 'integracoes' && <Loading state={ms}>{(st) => st ? <IntegrationsSetup status={st} isAdmin={user.role === 'admin'} onSaved={() => ms.reload()} /> : null}</Loading>}
    </div>
  );
}

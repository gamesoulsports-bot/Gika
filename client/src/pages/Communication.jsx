import { useContext, useState } from 'react';
import { AuthCtx } from '../auth.js';
import { api } from '../api.js';
import { Inbox, IntegrationsSetup, useMsgStatus } from '../components/Messaging.jsx';
import { TEMPLATE_CATEGORIES, optionLabel } from '@shared/schema.js';
import { data, br } from '../api.js';
import { EntityTable, Loading, PageHead, RefSelect, Tabs, useRefOptions, useToast } from '../components/ui.jsx';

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
  const templates = useRefOptions('templates');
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
        <select style={{ width: 'auto', minWidth: 260 }} value={tid || ''} onChange={(e) => choose(Number(e.target.value) || null)}>
          <option value="">Selecione um modelo…</option>
          {templates.map(([id, name, t]) => <option key={id} value={id}>{optionLabel(TEMPLATE_CATEGORIES, t.category)} — {name}</option>)}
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

export default function Communication() {
  const { user } = useContext(AuthCtx);
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'caixa');
  const [student, setStudent] = useState(null);
  const students = useRefOptions('students', { exclude_status: 'arquivado' });
  const s = students.find((x) => x[0] === student)?.[2];
  const ms = useMsgStatus();
  const unread = ms.data?.unread || 0;
  return (
    <div>
      <PageHead title="Comunicação e relacionamento" sub="WhatsApp Business, e-mail, contatos, feedbacks, solicitações e mensagens importantes." />
      <Tabs tabs={[['caixa', `Caixa de mensagens${unread ? ` (${unread})` : ''}`], ['registros', 'Registros'], ['enviar', 'Enviar mensagem'], ['modelos', 'Modelos de comunicação'], ['integracoes', 'Integrações']]} value={tab} onChange={setTab} />
      {tab === 'caixa' && <Loading state={ms}>{(st) => <Inbox status={st} />}</Loading>}
      {tab === 'registros' && <EntityTable entity="communications" createLabel="Novo registro" />}
      {tab === 'enviar' && (
        <div className="stack">
          <div className="row"><span>Aluno:</span><div style={{ minWidth: 280 }}><RefSelect entity="students" params={{ exclude_status: 'arquivado' }} value={student} onChange={setStudent} /></div></div>
          {s && <TemplateSender key={s.id} student={s} />}
        </div>
      )}
      {tab === 'modelos' && <EntityTable entity="templates" createLabel="Novo modelo" />}
      {tab === 'integracoes' && <Loading state={ms}>{(st) => st ? <IntegrationsSetup status={st} isAdmin={user.role === 'admin'} onSaved={() => ms.reload()} /> : null}</Loading>}
    </div>
  );
}

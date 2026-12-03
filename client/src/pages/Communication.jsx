import { useState } from 'react';
import { TEMPLATE_CATEGORIES, optionLabel } from '@shared/schema.js';
import { data, br } from '../api.js';
import { EntityTable, PageHead, RefSelect, Tabs, useRefOptions, useToast } from '../components/ui.jsx';

const fill = (text, s) =>
  String(text || '')
    .replaceAll('{{nome}}', s?.full_name?.split(' ')[0] || '')
    .replaceAll('{{programa}}', s?.program_id_label || 'programa')
    .replaceAll('{{data}}', br(s?.contract_end_date) !== '—' ? br(s?.contract_end_date) : '');

/** Preenche um modelo com os dados do aluno. O envio é feito manualmente pelo WhatsApp ou e-mail (sem integração automática). */
export function TemplateSender({ student }) {
  const toast = useToast();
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
            {phone && <a className="btn" href={`https://wa.me/55${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={() => register('whatsapp')}>Abrir no WhatsApp</a>}
            {student.email && <a className="btn" href={`mailto:${student.email}?subject=${encodeURIComponent(fill(tpl?.subject, student))}&body=${encodeURIComponent(text)}`} onClick={() => register('email')}>Abrir no e-mail</a>}
          </div>
          <div className="muted small">O envio é concluído por você no WhatsApp ou no aplicativo de e-mail. A integração automática ainda não está conectada. Ao abrir, o contato é registrado no histórico do aluno.</div>
        </>
      )}
    </div>
  );
}

export default function Communication() {
  const [tab, setTab] = useState('registros');
  const [student, setStudent] = useState(null);
  const students = useRefOptions('students', { exclude_status: 'arquivado' });
  const s = students.find((x) => x[0] === student)?.[2];
  return (
    <div>
      <PageHead title="Comunicação e relacionamento" sub="Contatos, feedbacks, solicitações, dúvidas, reclamações, ajustes e mensagens importantes." />
      <Tabs tabs={[['registros', 'Registros'], ['enviar', 'Enviar mensagem'], ['modelos', 'Modelos de comunicação'], ['integracoes', 'Integrações']]} value={tab} onChange={setTab} />
      {tab === 'registros' && <EntityTable entity="communications" createLabel="Novo registro" />}
      {tab === 'enviar' && (
        <div className="stack">
          <div className="row"><span>Aluno:</span><div style={{ minWidth: 280 }}><RefSelect entity="students" params={{ exclude_status: 'arquivado' }} value={student} onChange={setStudent} /></div></div>
          {s && <TemplateSender key={s.id} student={s} />}
        </div>
      )}
      {tab === 'modelos' && <EntityTable entity="templates" createLabel="Novo modelo" />}
      {tab === 'integracoes' && (
        <div className="grid g2">
          {[['WhatsApp Business', 'Estrutura preparada (modelos, registros por canal e números de telefone validados). Envio automático requer conexão com a API oficial do WhatsApp Business.'], ['E-mail', 'Modelos possuem assunto e corpo. Envio automático requer configuração de um servidor SMTP.']].map(([n, d]) => (
            <div key={n} className="card stack" style={{ gap: 6 }}>
              <div className="spread"><h3 style={{ margin: 0 }}>{n}</h3><span className="badge">Não conectado</span></div>
              <div className="muted small">{d}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

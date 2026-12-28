import { useState } from 'react';
import { api, brDateTime } from '../api.js';
import { useLoad, useToast } from './ui.jsx';

export const useMsgStatus = () => useLoad(() => api('/mensagens/status').catch(() => null), []);

/** Mensagem pronta (de um agente ou modelo) para revisar e enviar pelo sistema. */
export function DraftCard({ draft, connected }) {
  const toast = useToast();
  const [d, setD] = useState(draft);
  const [state, setState] = useState(null);
  const ok = connected?.[d.channel]?.connected;
  async function send() {
    setState('enviando');
    try {
      await api('/mensagens/send', { method: 'POST', body: d });
      setState('enviado');
      toast(d.channel === 'email' ? 'E-mail enviado.' : 'WhatsApp enviado.');
    } catch (e) {
      setState(null);
      toast(e.message, 'error');
    }
  }
  const phone = d.to.replace(/\D/g, '');
  return (
    <div className="draft">
      <div className="spread small"><strong>{d.channel === 'email' ? 'E-mail' : 'WhatsApp'} para {d.name || d.to}</strong>{state === 'enviado' && <span className="badge ok">Enviado</span>}</div>
      <input value={d.to} disabled={state === 'enviado'} onChange={(e) => setD({ ...d, to: e.target.value })} placeholder={d.channel === 'email' ? 'E-mail' : 'Telefone com DDD'} />
      {d.channel === 'email' && <input value={d.subject} disabled={state === 'enviado'} onChange={(e) => setD({ ...d, subject: e.target.value })} placeholder="Assunto" />}
      <textarea rows={4} value={d.text} disabled={state === 'enviado'} onChange={(e) => setD({ ...d, text: e.target.value })} />
      {state !== 'enviado' && (
        <div className="row">
          {ok ? <button className="btn primary sm" disabled={!!state} onClick={send}>{state ? 'Enviando…' : 'Enviar'}</button> : <span className="small muted">{d.channel === 'email' ? 'E-mail' : 'WhatsApp'} não conectado.</span>}
          <button className="btn sm" onClick={() => navigator.clipboard.writeText(d.text).then(() => toast('Texto copiado.'))}>Copiar</button>
          {!ok && d.channel === 'whatsapp' && phone && <a className="btn sm" target="_blank" rel="noreferrer" href={`https://wa.me/${phone.length <= 11 ? '55' + phone : phone}?text=${encodeURIComponent(d.text)}`}>Abrir no WhatsApp</a>}
          {!ok && d.channel === 'email' && <a className="btn sm" href={`mailto:${d.to}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.text)}`}>Abrir no e-mail</a>}
        </div>
      )}
    </div>
  );
}

/** Caixa de mensagens: conversas do WhatsApp e e-mails enviados. */
export function Inbox({ status }) {
  const toast = useToast();
  const st = useLoad(() => api('/mensagens/inbox?limit=500'), []);
  const [sel, setSel] = useState(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = st.data || [];
  const convs = [];
  const seen = new Map();
  for (const m of rows) {
    const k = `${m.channel}|${m.contact}`;
    if (!seen.has(k)) { const c = { key: k, channel: m.channel, contact: m.contact, name: m.contact_name || m.student_name || m.lead_name, last: m, unread: 0, student_id: m.student_id, lead_id: m.lead_id }; seen.set(k, c); convs.push(c); }
    const c = seen.get(k);
    if (m.direction === 'in' && !m.read) c.unread++;
    c.name = c.name || m.contact_name || m.student_name || m.lead_name;
    c.student_id = c.student_id || m.student_id;
    c.lead_id = c.lead_id || m.lead_id;
  }
  const conv = convs.find((c) => c.key === sel);
  const thread = conv ? rows.filter((m) => `${m.channel}|${m.contact}` === sel).reverse() : [];
  const open = async (c) => {
    setSel(c.key);
    setReply('');
    if (c.unread) { await api('/mensagens/read', { method: 'POST', body: { channel: c.channel, contact: c.contact } }).catch(() => {}); st.reload(); }
  };
  async function send() {
    setBusy(true);
    try {
      await api('/mensagens/send', { method: 'POST', body: { channel: conv.channel, to: conv.contact, text: reply, subject: conv.channel === 'email' ? `Re: ${thread.at(-1)?.subject || ''}` : undefined, student_id: conv.student_id, lead_id: conv.lead_id, name: conv.name } });
      setReply('');
      st.reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="agent-wrap">
      <aside className="card agent-side">
        <div className="spread"><strong>Conversas</strong><button className="btn sm ghost" onClick={() => st.reload()}>Atualizar</button></div>
        {!convs.length && <div className="small muted" style={{ marginTop: 8 }}>Nenhuma mensagem ainda. {status?.whatsapp?.connected ? 'As mensagens recebidas no WhatsApp aparecem aqui.' : 'Conecte o WhatsApp em Integrações.'}</div>}
        {convs.map((c) => (
          <div key={c.key} className={`agent-hist ${c.key === sel ? 'on' : ''}`}>
            <button className="grow" onClick={() => open(c)}>
              <span className="muted small">{c.channel === 'email' ? 'E-mail' : 'WhatsApp'} ·</span> {c.name || c.contact} {c.unread > 0 && <span className="badge danger">{c.unread}</span>}
              <span className="small muted">{(c.last.body || '').slice(0, 40)}</span>
            </button>
          </div>
        ))}
      </aside>
      <section className="card agent-chat">
        {!conv ? <div className="agent-empty muted">Selecione uma conversa.</div> : (
          <>
            <div className="agent-msgs">
              <div className="small muted">{conv.channel === 'email' ? 'E-mail' : 'WhatsApp'} · {conv.contact}{conv.name ? ` · ${conv.name}` : ''}</div>
              {thread.map((m) => (
                <div key={m.id} className={`agent-msg ${m.direction === 'out' ? 'user' : 'assistant'}`}>
                  {m.subject && <div><strong>{m.subject}</strong></div>}
                  <div className="pre">{m.body}</div>
                  <div className="small" style={{ opacity: 0.75, marginTop: 4 }}>{brDateTime(m.at)} · {m.status}{m.error ? ` — ${m.error}` : ''}</div>
                </div>
              ))}
            </div>
            <form className="agent-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Responder…" disabled={!status?.[conv.channel]?.connected} />
              <button className="btn primary" disabled={!reply.trim() || busy || !status?.[conv.channel]?.connected}>{busy ? 'Enviando…' : 'Enviar'}</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

/** Configuração (administrador) do WhatsApp Business e do e-mail. */
export function IntegrationsSetup({ status, onSaved, isAdmin }) {
  const toast = useToast();
  const [w, setW] = useState({ token: '', phoneId: status.whatsapp.phoneId, appSecret: '', displayPhone: status.whatsapp.displayPhone, autoLead: status.whatsapp.autoLead !== false });
  const [e, setE] = useState({ host: status.email.host || 'smtp.hostinger.com', port: status.email.port || 465, user: status.email.user, pass: '', from: status.email.from, fromName: status.email.fromName });
  const save = async (body, msg) => {
    try {
      await api('/mensagens/config', { method: 'PUT', body });
      toast(msg);
      onSaved();
    } catch (err) { toast(err.message, 'error'); }
  };
  const test = async () => {
    try { await api('/mensagens/test-email', { method: 'POST', body: {} }); toast('E-mail de teste enviado para o seu endereço.'); } catch (err) { toast(err.message, 'error'); }
  };
  const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Copiado.'));
  const Badge = ({ on }) => <span className={`badge ${on ? 'ok' : ''}`}>{on ? 'Conectado' : 'Não conectado'}</span>;
  if (!isAdmin) {
    return (
      <div className="grid g2">
        <div className="card spread"><h3 style={{ margin: 0 }}>WhatsApp Business</h3><Badge on={status.whatsapp.connected} /></div>
        <div className="card spread"><h3 style={{ margin: 0 }}>E-mail</h3><Badge on={status.email.connected} /></div>
      </div>
    );
  }
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card stack" style={{ gap: 8 }}>
        <div className="spread"><h3 style={{ margin: 0 }}>WhatsApp Business (API oficial)</h3><Badge on={status.whatsapp.connected} /></div>
        <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
          <li>Em <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com</a>, crie um app do tipo <strong>Empresa</strong> e adicione o produto <strong>WhatsApp</strong>.</li>
          <li>Em <strong>WhatsApp → Configuração da API</strong>, adicione o número da empresa e copie o <strong>ID do número de telefone</strong>.</li>
          <li>Em <strong>Configurações do negócio → Usuários do sistema</strong>, crie um usuário admin, gere um <strong>token permanente</strong> com as permissões <em>whatsapp_business_messaging</em> e <em>whatsapp_business_management</em>.</li>
          <li>Para receber mensagens: em <strong>WhatsApp → Configuração → Webhook</strong>, cole a URL e o código abaixo e assine o campo <strong>messages</strong>.</li>
        </ol>
        <label>ID do número de telefone<input value={w.phoneId} onChange={(x) => setW({ ...w, phoneId: x.target.value })} placeholder="ex.: 109876543210987" /></label>
        <label>Token de acesso permanente<input type="password" autoComplete="off" value={w.token} onChange={(x) => setW({ ...w, token: x.target.value })} placeholder={status.whatsapp.connected ? '•••••• (salvo — cole outro para trocar)' : 'EAAG…'} /></label>
        <label>Chave secreta do app (obrigatória para receber mensagens)<input type="password" autoComplete="off" value={w.appSecret} onChange={(x) => setW({ ...w, appSecret: x.target.value })} placeholder={status.whatsapp.hasAppSecret ? '•••••• (salva)' : 'Configurações do app → Básico → Chave secreta'} /></label>
        <label>Número exibido (opcional)<input value={w.displayPhone} onChange={(x) => setW({ ...w, displayPhone: x.target.value })} placeholder="(11) 99999-9999" /></label>
        <label className="row" style={{ gap: 8, alignItems: 'center', fontWeight: 400 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={w.autoLead} onChange={(x) => setW({ ...w, autoLead: x.target.checked })} />
          <span className="small">Quem mandar mensagem e não for aluno nem lead vira <strong>lead novo no CRM</strong> (origem WhatsApp)</span>
        </label>
        <div className="row">
          <button className="btn primary" onClick={() => save({ whatsapp: w }, 'WhatsApp salvo.')}>Salvar</button>
          {status.whatsapp.connected && <button className="btn" onClick={() => confirm('Desconectar o WhatsApp?') && save({ whatsapp: { disconnect: true } }, 'WhatsApp desconectado.')}>Desconectar</button>}
        </div>
        {status.whatsapp.verifyToken && (
          <div className="stack" style={{ gap: 4 }}>
            <div className="small"><strong>Webhook</strong> (para receber mensagens)</div>
            {!status.whatsapp.hasAppSecret && <div className="alert danger small">Falta a <strong>chave secreta do app</strong>. Sem ela o sistema recusa as mensagens recebidas, porque não consegue provar que vieram da Meta.</div>}
            <div className="row"><input readOnly value={status.webhookUrl} style={{ flex: 1 }} /><button className="btn sm" onClick={() => copy(status.webhookUrl)}>Copiar URL</button></div>
            <div className="row"><input readOnly value={status.whatsapp.verifyToken} style={{ flex: 1 }} /><button className="btn sm" onClick={() => copy(status.whatsapp.verifyToken)}>Copiar código</button></div>
          </div>
        )}
        <div className="muted small">Regra do WhatsApp: mensagens livres só podem ser enviadas até 24h depois da última mensagem do cliente. Fora disso, é preciso um modelo aprovado pela Meta.</div>
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <div className="spread"><h3 style={{ margin: 0 }}>E-mail (SMTP)</h3><Badge on={status.email.connected} /></div>
        <div className="small">Use um e-mail da empresa. Para e-mail da Hostinger: servidor <strong>smtp.hostinger.com</strong>, porta <strong>465</strong>, usuário = o endereço completo e a senha da caixa de e-mail. Gmail: servidor <strong>smtp.gmail.com</strong>, porta 465 e uma <em>senha de app</em>.</div>
        <div className="grid g2">
          <label>Servidor SMTP<input value={e.host} onChange={(x) => setE({ ...e, host: x.target.value })} /></label>
          <label>Porta<input value={e.port} onChange={(x) => setE({ ...e, port: x.target.value })} /></label>
        </div>
        <label>Usuário (e-mail)<input value={e.user} onChange={(x) => setE({ ...e, user: x.target.value })} placeholder="contato@treinadoragika.com" /></label>
        <label>Senha<input type="password" autoComplete="off" value={e.pass} onChange={(x) => setE({ ...e, pass: x.target.value })} placeholder={status.email.connected ? '•••••• (salva — digite outra para trocar)' : ''} /></label>
        <div className="grid g2">
          <label>Remetente (e-mail)<input value={e.from} onChange={(x) => setE({ ...e, from: x.target.value })} placeholder="igual ao usuário" /></label>
          <label>Nome do remetente<input value={e.fromName} onChange={(x) => setE({ ...e, fromName: x.target.value })} placeholder="Gika Treinadora" /></label>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => save({ email: e }, 'E-mail salvo.')}>Salvar</button>
          {status.email.connected && <button className="btn" onClick={test}>Enviar teste</button>}
          {status.email.connected && <button className="btn" onClick={() => confirm('Desconectar o e-mail?') && save({ email: { disconnect: true } }, 'E-mail desconectado.')}>Desconectar</button>}
        </div>
        <div className="muted small">Senhas e tokens ficam criptografados no servidor e não aparecem de novo na tela.</div>
      </div>
    </div>
  );
}

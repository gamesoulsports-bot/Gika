import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, qs } from '../../api.js';
import { useLoad, Modal, useToast } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { CONVERSATION_STATUS, WA_STATUS, label } from '@shared/crm.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, NEUTRAL, CoTag, OwnerSelect, dt, money } from './common.jsx';
import { NewContactModal } from './forms.jsx';
import { ContactDrawer } from './ContactDrawer.jsx';

const POLL_MS = 10000;
const STATUS_ICON = { enviado: '✓', entregue: '✓✓', lido: '✓✓ lido', erro: '⚠ falhou' };

function WhatsApp() {
  const meta = useMeta();
  const { user } = useAuth();
  const [co, setCo] = useCompany();
  const [sp, setSp] = useSearchParams();
  const [f, setF] = useState({ status: '', assignee: '', q: '', unread: '' });
  const sel = sp.get('conv');
  const setSel = (id) => { const n = new URLSearchParams(sp); if (id) n.set('conv', id); else n.delete('conv'); setSp(n, { replace: true }); };
  const list = useLoad(() => api(`/crm/whatsapp/conversations${qs({ business: co, ...f })}`), [co, f.status, f.assignee, f.q, f.unread]);
  useEffect(() => { const t = setInterval(() => list.reload(), POLL_MS); return () => clearInterval(t); }, [co, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const accounts = co === 'todas' ? meta.companies.map((c) => c.key) : [co];
  const disconnected = accounts.filter((b) => meta.whatsapp[b]?.status !== 'conectado');
  const colors = co !== 'todas' ? coOf(meta, co).colors : NEUTRAL;
  const rows = list.data || [];
  return (
    <div className="crm" style={themeStyle(colors)}>
      <CrmHead title="Central de atendimento — WhatsApp" co={co} setCo={setCo} counts={meta.unread} />
      {disconnected.length > 0 && (
        <div className="alert warn" style={{ marginBottom: 12 }}>
          {disconnected.map((b) => `${coOf(meta, b).short}: ${WA_STATUS[meta.whatsapp[b]?.status] || 'não configurado'}`).join(' · ')}.
          {' '}Sem conexão validada com a API oficial da Meta, o número não envia nem recebe mensagens por aqui.
          {can(user, 'crm_config', 'ver') && <> <Link to="/g3-config?tab=whatsapp">Configurar números</Link></>}
        </div>
      )}
      <div className={`inbox ${sel ? 'has-sel' : ''}`}>
        <div className="list">
          <div className="filters">
            <input type="search" placeholder="Buscar nome ou número" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            <div className="row">
              <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} style={{ flex: 1 }}>
                <option value="">Abertas</option>{CONVERSATION_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="todas">Todas</option>
              </select>
              <select value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} style={{ flex: 1 }}>
                <option value="">Qualquer responsável</option><option value="eu">Minhas</option><option value="ninguem">Sem responsável</option>
              </select>
            </div>
            <label className="row small" style={{ flexDirection: 'row' }}><input type="checkbox" checked={!!f.unread} onChange={(e) => setF({ ...f, unread: e.target.checked ? '1' : '' })} style={{ width: 'auto' }} /> Só não lidas</label>
          </div>
          <div className="items">
            {list.data && !rows.length && <div className="muted small" style={{ padding: 14 }}>Nenhuma conversa. As conversas chegam pelo webhook da Meta quando um cliente escreve para um número conectado.</div>}
            {rows.map((v) => (
              <div key={v.id} className={`conv ${String(v.id) === sel ? 'sel' : ''}`} style={{ '--co-c': coOf(meta, v.business).colors.accent }} onClick={() => setSel(v.id)}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="name"><span>{v.contact_name || v.profile_name || v.wa_pretty}</span><span className="small muted">{dt(v.last_message_at)}</span></div>
                  <div className="row" style={{ gap: 4, marginTop: 2 }}>
                    {co === 'todas' && <CoTag co={v.business} />}
                    {v.unread > 0 && <span className="unread">{v.unread}</span>}
                    <span className="prev">{v.last_preview || ''}</span>
                  </div>
                  <div className="small muted">{v.assignee_name || 'Sem responsável'} · {label(CONVERSATION_STATUS, v.status)}{v.tags.length ? ` · ${v.tags.join(', ')}` : ''}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        {sel ? <Thread key={sel} id={sel} onBack={() => setSel(null)} onChanged={list.reload} /> : <div className="thread" style={{ alignItems: 'center', justifyContent: 'center' }}><span className="muted">Selecione uma conversa.</span></div>}
      </div>
    </div>
  );
}

function Thread({ id, onBack, onChanged }) {
  const meta = useMeta();
  const { user } = useAuth();
  const toast = useToast();
  const st = useLoad(() => api(`/crm/whatsapp/conversations/${id}`), [id]);
  const [v, setV] = useState(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [tags, setTags] = useState('');
  const msgs = useRef();
  useEffect(() => { if (st.data) { setV(st.data); setTags(st.data.tags.join(', ')); } }, [st.data]);
  useEffect(() => { const t = setInterval(() => api(`/crm/whatsapp/conversations/${id}`).then(setV).catch(() => {}), POLL_MS); return () => clearInterval(t); }, [id]);
  useEffect(() => { if (msgs.current) msgs.current.scrollTop = msgs.current.scrollHeight; }, [v?.messages?.length]);
  const qr = useLoad(() => (v ? api(`/crm/whatsapp/quick-replies/${v.business}`) : Promise.resolve([])), [v?.business]);
  if (st.error) return <div className="thread"><div className="alert danger">{st.error.message}</div></div>;
  if (!v) return <div className="thread"><div className="empty">Carregando…</div></div>;
  const canSend = can(user, 'crm_whatsapp', 'cadastrar');
  const canEdit = can(user, 'crm_whatsapp', 'editar');
  const connected = v.account.status === 'conectado';
  const update = async (body) => {
    try { setV(await api(`/crm/whatsapp/conversations/${id}`, { method: 'PUT', body })); onChanged(); } catch (e) { toast(e.message, 'error'); }
  };
  const send = async (extra) => {
    setBusy(true);
    try {
      const form = new FormData();
      if (text.trim()) form.append('text', text.trim());
      if (file && !extra) form.append('file', file);
      if (extra?.template) form.append('template', JSON.stringify(extra.template));
      setV(await api(`/crm/whatsapp/conversations/${id}/send`, { method: 'POST', form }));
      setText(''); setFile(null); setTplOpen(false);
      onChanged();
    } catch (e) {
      toast(e.message, 'error');
      api(`/crm/whatsapp/conversations/${id}`).then(setV).catch(() => {});
    } finally {
      setBusy(false);
    }
  };
  const onText = (e) => {
    const val = e.target.value;
    const m = val.match(/^\/([a-z0-9_-]{2,30})\s$/);
    const hit = m && (qr.data || []).find((q) => q.shortcut === m[1]);
    setText(hit ? hit.body : val);
  };
  const c = coOf(meta, v.business);
  return (
    <>
      <div className="thread" style={themeStyle(c.colors)}>
        <header>
          <div className="row">
            <button className="btn ghost sm only-mobile" onClick={onBack} aria-label="Voltar">←</button>
            <div>
              <strong>{v.contact?.full_name || v.profile_name || v.wa_pretty}</strong>
              <div className="small muted">{v.wa_pretty} · via <CoTag co={v.business} /> {v.account.display_phone || ''}</div>
            </div>
          </div>
          <div className="row">
            {canEdit && <select value={v.status} onChange={(e) => update({ status: e.target.value })}>{CONVERSATION_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
            {canEdit && (v.move_to || []).map((b) => (
              <button key={b} className="btn sm" title="Este número atende mais de uma empresa" onClick={() => confirm(`Transferir esta conversa para ${coOf(meta, b).name}? O contato passa a ser lead de ${coOf(meta, b).name}.`) && update({ business: b })}>Transferir para {coOf(meta, b).short || coOf(meta, b).name}</button>
            ))}
          </div>
        </header>
        <div className="msgs" ref={msgs}>
          {!v.messages.length && <div className="muted small" style={{ textAlign: 'center' }}>Sem mensagens ainda.</div>}
          {v.messages.map((m) => (
            <div key={m.id} className={`bubble ${m.direction === 'in' ? 'in' : 'out'} ${m.status === 'erro' ? 'err' : ''}`}>
              {m.has_media ? <Media m={m} /> : null}
              {m.template_name && <div className="small muted">Modelo: {m.template_name}</div>}
              {m.body}
              {!m.body && !m.has_media && <span className="muted">[{m.type}]</span>}
              <div className="meta">{m.direction === 'out' && m.user_name ? `${m.user_name} · ` : ''}{dt(m.at)} {m.direction === 'out' && (STATUS_ICON[m.status] || m.status)}</div>
              {m.error && <div className="small" style={{ color: 'var(--danger)' }}>{m.error}</div>}
            </div>
          ))}
        </div>
        {canSend && (
          <div className="composer">
            {!connected && <div className="window-warn">O WhatsApp da {c.short} não está conectado. Nenhuma mensagem pode ser enviada até a conexão ser validada.</div>}
            {connected && !v.window_open && <div className="window-warn">Fora da janela de 24 horas desde a última mensagem do cliente. Pelas regras da Meta, só é possível enviar um <strong>modelo aprovado</strong>. <button className="btn sm" onClick={() => setTplOpen(true)}>Enviar modelo</button></div>}
            {connected && v.window_open && (
              <>
                {!!qr.data?.length && <div className="qr">{qr.data.slice(0, 8).map((q) => <button key={q.id} className="btn sm" title={q.body} onClick={() => setText(q.body)}>/{q.shortcut}</button>)}</div>}
                <textarea rows={2} placeholder="Mensagem (digite /atalho + espaço para resposta rápida). Enter envia, Shift+Enter quebra linha." value={text} onChange={onText}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim() || file) send(); } }} />
                <div className="spread">
                  <span className="row">
                    <label className="btn sm" style={{ cursor: 'pointer' }}>📎 Anexo<input type="file" hidden accept="image/jpeg,image/png,video/mp4,video/3gpp,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={(e) => setFile(e.target.files[0] || null)} /></label>
                    {file && <span className="small">{file.name} <button className="btn ghost sm" onClick={() => setFile(null)}>✕</button></span>}
                    <button className="btn sm" onClick={() => setTplOpen(true)}>Modelos</button>
                  </span>
                  <button className="btn primary" disabled={busy || (!text.trim() && !file)} onClick={() => send()}>{busy ? 'Enviando…' : 'Enviar'}</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <aside className="side">
        <h3 style={{ marginTop: 0 }}>Contato</h3>
        {v.contact ? (
          <div className="stack" style={{ gap: 6 }}>
            <strong>{v.contact.full_name}</strong>
            <span className="muted">{v.contact.email || ''}</span>
            <span className="small">{v.contact.consent_whatsapp ? '✔ Consentimento registrado' : 'Sem consentimento registrado para mensagens ativas'}</span>
            <div className="row"><button className="btn sm" onClick={() => setContactOpen(true)}>Abrir cadastro</button>{canEdit && <button className="btn ghost sm" onClick={() => update({ contact_id: null })}>Desvincular</button>}</div>
          </div>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            <span className="muted">Conversa ainda não associada a um cadastro.</span>
            {canEdit && <button className="btn sm" onClick={() => setLinkOpen(true)}>Associar / cadastrar contato</button>}
          </div>
        )}
        <h3>Atendimento</h3>
        <div className="stack" style={{ gap: 8 }}>
          <label className="fld">Responsável<OwnerSelect co={v.business} value={v.assignee_id} onChange={(val) => canEdit && update({ assignee_id: val })} /></label>
          <label className="fld">Etiquetas<input value={tags} disabled={!canEdit} onChange={(e) => setTags(e.target.value)} onBlur={() => tags !== v.tags.join(', ') && update({ tags })} placeholder="orçamento, suporte…" /></label>
        </div>
        {!!v.deals.length && (
          <>
            <h3>Oportunidades</h3>
            {v.deals.map((d) => <div key={d.id} className="small"><Link to={`/g3-funil?co=${v.business}&deal=${d.id}`}>{d.title}</Link> — {money(d.value)} ({d.status})</div>)}
          </>
        )}
      </aside>
      {tplOpen && <TemplateModal business={v.business} onClose={() => setTplOpen(false)} onSend={(template) => send({ template })} busy={busy} />}
      {linkOpen && <LinkContact v={v} onClose={() => setLinkOpen(false)} onLinked={(cid) => { setLinkOpen(false); update({ contact_id: cid }); }} />}
      {contactOpen && v.contact && <ContactDrawer id={v.contact.id} co={v.business} onClose={() => setContactOpen(false)} />}
    </>
  );
}

function Media({ m }) {
  const src = `/api/crm/whatsapp/media/${m.id}`;
  if (m.type === 'image' || m.type === 'sticker') return <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={m.media_name || 'imagem'} loading="lazy" /></a>;
  if (m.type === 'video') return <video src={src} controls preload="none" />;
  if (m.type === 'audio') return <audio src={src} controls preload="none" />;
  return <a href={src} className="btn sm">📄 {m.media_name || 'Documento'}</a>;
}

function TemplateModal({ business, onClose, onSend, busy }) {
  const st = useLoad(() => api(`/crm/whatsapp/templates/${business}`), [business]);
  const [t, setT] = useState(null);
  const [params, setParams] = useState([]);
  const approved = (st.data || []).filter((x) => x.status === 'APPROVED');
  return (
    <Modal title="Enviar modelo aprovado pela Meta" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!t || busy || params.slice(0, t.params).some((p) => !p?.trim())} onClick={() => onSend({ name: t.name, language: t.language, params })}>Enviar</button></>}>
      {st.data && !approved.length && <div className="alert warn">Nenhum modelo aprovado para esta empresa. Crie os modelos no Gerenciador do WhatsApp (Meta Business) e clique em “Sincronizar modelos” em Configurações › WhatsApp.</div>}
      <div className="stack">
        {approved.map((x) => (
          <label key={x.id} className="card row" style={{ padding: 10, flexDirection: 'row', alignItems: 'flex-start', cursor: 'pointer' }}>
            <input type="radio" name="tpl" checked={t?.id === x.id} onChange={() => { setT(x); setParams(Array(x.params).fill('')); }} style={{ width: 'auto' }} />
            <div><strong>{x.name}</strong> <span className="small muted">{x.language} · {x.category}</span><div className="small" style={{ whiteSpace: 'pre-wrap' }}>{x.body_text}</div></div>
          </label>
        ))}
        {t && t.params > 0 && params.map((p, i) => <label key={i} className="fld">Variável {`{{${i + 1}}}`}<input value={p} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
      </div>
    </Modal>
  );
}

function LinkContact({ v, onClose, onLinked }) {
  const [q, setQ] = useState(v.wa_id.slice(-8));
  const [creating, setCreating] = useState(false);
  const st = useLoad(() => (q.trim().length >= 2 ? api(`/crm/contacts?business=${v.business}&q=${encodeURIComponent(q)}&limit=10`) : Promise.resolve([])), [q]);
  if (creating) return <NewContactModal co={v.business} preset={{ business: v.business, full_name: v.profile_name || '', whatsapp: v.wa_id, source: 'whatsapp' }} onClose={onClose} onSaved={(r) => onLinked(r.id)} />;
  return (
    <Modal title="Associar conversa a um contato" onClose={onClose} footer={<button className="btn primary" onClick={() => setCreating(true)}>Cadastrar novo contato</button>}>
      <div className="stack">
        <input placeholder="Buscar por nome, telefone ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        {(st.data || []).map((c) => <button key={c.id} className="btn" style={{ textAlign: 'left' }} onClick={() => onLinked(c.id)}>{c.full_name} <span className="muted small">{c.whatsapp ? `+${c.whatsapp}` : c.email || ''}</span></button>)}
        {st.data && !st.data.length && q.trim().length >= 2 && <div className="small muted">Nenhum contato desta empresa encontrado.</div>}
      </div>
    </Modal>
  );
}

export default function WhatsAppPage() {
  return <CrmProvider><WhatsApp /></CrmProvider>;
}

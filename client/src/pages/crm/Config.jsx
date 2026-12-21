import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useLoad, Tabs, Modal, useToast } from '../../components/ui.jsx';
import { useAuth, can } from '../../auth.js';
import { STAGE_KINDS, WA_STATUS, CRM_BUSINESSES, ACTIVITY_TYPES, label } from '@shared/crm.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, CoTag, Field, dt } from './common.jsx';
import { useSubmit } from './forms.jsx';

function Config() {
  const meta = useMeta();
  const { user } = useAuth();
  const [co, setCo] = useCompany({ allowAll: false });
  const [sp, setSp] = useSearchParams();
  const isAdmin = user?.role === 'admin';
  const tabs = [
    ['empresas', 'Empresas'], ['whatsapp', 'WhatsApp'], ['etapas', 'Etapas do funil'], ['respostas', 'Respostas rápidas e modelos'],
    ['automacoes', 'Automações'], ['equipe', 'Equipe e permissões'], ...(isAdmin && user?.app_mode !== 'crm' ? [['importar', 'Importar dados existentes']] : []),
  ];
  const tab = tabs.some(([k]) => k === sp.get('tab')) ? sp.get('tab') : 'empresas';
  const setTab = (t) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }); };
  const perCompany = !['equipe', 'importar', 'whatsapp'].includes(tab);
  return (
    <div className="crm" style={themeStyle(coOf(meta, co).colors)}>
      <CrmHead title="Configurações do CRM" co={perCompany ? co : null} setCo={perCompany ? setCo : null} allowAll={false} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'empresas' && <Empresa key={co} co={co} />}
      {tab === 'whatsapp' && <WhatsAppAccounts />}
      {tab === 'etapas' && <Etapas key={co} co={co} />}
      {tab === 'respostas' && <Respostas key={co} co={co} />}
      {tab === 'automacoes' && <Automacoes key={co} co={co} />}
      {tab === 'equipe' && <Equipe />}
      {tab === 'importar' && isAdmin && user?.app_mode !== 'crm' && <Importar />}
      {!can(user, 'crm_config', 'editar') && <p className="small muted">Você tem acesso de leitura às configurações.</p>}
    </div>
  );
}

// ---------- Empresas ----------
function Empresa({ co }) {
  const meta = useMeta();
  const { user } = useAuth();
  const c = coOf(meta, co);
  const [f, setF] = useState({ name: c.name, short: c.short, segment: c.segment || '', goal: c.goal || '', colors: { ...c.colors } });
  const s = useSubmit();
  const edit = can(user, 'crm_config', 'administrar');
  const save = async () => { await s.run(() => api(`/crm/companies/${co}`, { method: 'PUT', body: f }), 'Empresa salva.'); meta.reload(); };
  return (
    <div className="grid g2">
      <div className="card stack">
        <div className="form-grid">
          <Field label="Nome"><input value={f.name} disabled={!edit} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Nome curto"><input value={f.short} disabled={!edit} onChange={(e) => setF({ ...f, short: e.target.value })} /></Field>
          <Field label="Segmento" full><textarea rows={2} value={f.segment} disabled={!edit} onChange={(e) => setF({ ...f, segment: e.target.value })} /></Field>
          <Field label="Objetivo comercial" full><textarea rows={3} value={f.goal} disabled={!edit} onChange={(e) => setF({ ...f, goal: e.target.value })} /></Field>
          {[['primary', 'Cor principal'], ['accent', 'Cor de destaque'], ['text', 'Cor do texto sobre a principal']].map(([k, l]) => (
            <Field key={k} label={l} error={s.errors[k]}>
              <span className="row"><input type="color" value={f.colors[k] || '#000000'} disabled={!edit} onChange={(e) => setF({ ...f, colors: { ...f.colors, [k]: e.target.value } })} style={{ width: 48, padding: 2 }} /><code>{f.colors[k]}</code></span>
            </Field>
          ))}
        </div>
        {edit && <div><button className="btn primary" disabled={s.busy} onClick={save}>Salvar</button></div>}
      </div>
      <div className="co-panel crm" data-co={co} style={themeStyle(f.colors)}>
        <header><h2>{f.name}</h2></header>
        <div className="body stack"><div className="small muted">Pré-visualização da identidade desta empresa no CRM.</div><div><span className="g3-brand"><span className="dot" />{f.short}</span></div></div>
      </div>
    </div>
  );
}

// ---------- WhatsApp (Meta Cloud API) ----------
function WhatsAppAccounts() {
  const meta = useMeta();
  const st = useLoad(() => api('/crm/whatsapp/accounts'), []);
  if (st.error) return <div className="alert danger">{st.error.message}</div>;
  if (!st.data) return <div className="empty">Carregando…</div>;
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="alert">
        Integração pela <strong>API oficial do WhatsApp Business Platform (Meta Cloud API)</strong>. Cada conector é um número de WhatsApp e pode ser conectado ou desconectado separadamente.
        Um número pode atender mais de uma empresa: as conversas de cliente novo entram na primeira empresa do conector, e quem atende transfere para a outra com um clique na central de WhatsApp.
        O status “Conectado e validado” só aparece depois que o sistema consulta a Meta com as credenciais informadas e recebe resposta válida. Tokens e chaves ficam criptografados no servidor e nunca voltam para o navegador.
      </div>
      {(() => {
        const list = st.data.filter((a) => !a.shares_with || !st.data.some((o) => o.business === a.shares_with));
        return list.map((a, i) => <WaCard key={a.business} n={i + 1} a={a} all={st.data} onChange={() => { st.reload(); meta.reload(); }} />);
      })()}
      <div className="card">
        <h2>Passo a passo na Meta (para cada número)</h2>
        <ol className="steps">
          <li>No <strong>Meta Business Manager</strong> (business.facebook.com), confirme a empresa e crie/abra a <strong>conta do WhatsApp Business (WABA)</strong>.</li>
          <li>Em developers.facebook.com, crie um app do tipo “Empresa” e adicione o produto <strong>WhatsApp</strong>.</li>
          <li>Adicione o número à WABA e verifique-o por SMS/ligação. <em>O número não pode estar ativo no aplicativo WhatsApp comum ao mesmo tempo</em> (para a Gika, avalie a migração do número atual ou a coexistência com o app WhatsApp Business, se disponível para a conta).</li>
          <li>Copie o <strong>Phone Number ID</strong> e o <strong>ID da conta WhatsApp Business</strong> (WhatsApp › Configuração da API).</li>
          <li>Em Configurações do negócio › Usuários do sistema, crie um usuário do sistema, dê acesso ao app e à WABA e gere um <strong>token permanente</strong> com as permissões <code>whatsapp_business_messaging</code> e <code>whatsapp_business_management</code>.</li>
          <li>Em Configurações do app › Básico, copie a <strong>Chave secreta do app</strong> (App Secret) — usada para conferir a assinatura dos webhooks.</li>
          <li>Preencha os campos acima, salve e clique em <strong>Validar conexão</strong>.</li>
          <li>Em WhatsApp › Configuração do app, informe a <strong>URL de callback</strong> e o <strong>token de verificação</strong> mostrados no cartão da empresa e assine o campo <code>messages</code>. Depois clique em <strong>Assinar webhooks</strong>.</li>
          <li>Crie os <strong>modelos de mensagem</strong> no Gerenciador do WhatsApp, aguarde a aprovação da Meta e clique em “Sincronizar modelos” (aba Respostas rápidas e modelos).</li>
        </ol>
      </div>
    </div>
  );
}

function WaCard({ a, n, all, onChange }) {
  const meta = useMeta();
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const [f, setF] = useState({ phone_number_id: a.phone_number_id || '', waba_id: a.waba_id || '', display_phone: a.display_phone || '', token: '', app_secret: '', auto_lead: a.auto_lead });
  const s = useSubmit();
  const c = coOf(meta, a.business);
  useEffect(() => { setF((x) => ({ ...x, phone_number_id: a.phone_number_id || '', waba_id: a.waba_id || '', display_phone: a.display_phone || '', auto_lead: a.auto_lead, token: '', app_secret: '' })); }, [a]);
  const act = async (path, body, msg) => { await s.run(() => api(`/crm/whatsapp/accounts/${a.business}${path}`, { method: path ? 'POST' : 'PUT', body }), msg).catch(() => {}); onChange(); };
  const copy = (txt) => navigator.clipboard?.writeText(txt).then(() => toast('Copiado.'));
  return (
    <div className="wa-card" style={themeStyle(c.colors)}>
      <header>
        <strong>Conector {n} · WhatsApp {[a.business, ...(a.shared_by || [])].map((b) => coOf(meta, b).name).join(' + ')}</strong>
        <span className={`st ${a.status}`}>{WA_STATUS[a.status] || a.status}</span>
      </header>
      <div className="body">
        <div className="small">
          {a.status === 'conectado' ? <>Número <strong>{a.display_phone}</strong>{a.verified_name ? ` · nome verificado: ${a.verified_name}` : ''}{a.quality_rating ? ` · qualidade: ${a.quality_rating}` : ''} · validado em {dt(a.last_validated_at)}</> : a.business === 'gika' ? 'Número já existente da Gika: informe as credenciais da Meta para conectar.' : 'Novo número exclusivo: será conectado assim que for registrado na Meta e as credenciais forem informadas.'}
        </div>
        {a.shares_with && <div className="small">Esta empresa usa o número da <strong>{coOf(meta, a.shares_with).name}</strong>. A configuração é feita no conector da {coOf(meta, a.shares_with).name}.</div>}
        {isAdmin && !a.shares_with && <WaSharing a={a} all={all} onChange={onChange} />}
        {a.last_error && <div className="alert danger">Último erro: {a.last_error}</div>}
        <div className="small muted">Último webhook recebido: {dt(a.last_webhook_at)} · webhooks assinados: {a.webhook_subscribed_at ? dt(a.webhook_subscribed_at) : 'não'} · modelos sincronizados: {a.templates}</div>
        {a.shares_with ? null : isAdmin ? (
          <>
            <div className="form-grid">
              <Field label="Phone Number ID *" error={s.errors.phone_number_id}><input value={f.phone_number_id} onChange={(e) => setF({ ...f, phone_number_id: e.target.value.trim() })} inputMode="numeric" /></Field>
              <Field label="ID da conta WhatsApp Business (WABA)" error={s.errors.waba_id}><input value={f.waba_id} onChange={(e) => setF({ ...f, waba_id: e.target.value.trim() })} inputMode="numeric" /></Field>
              <Field label="Número (exibição)"><input value={f.display_phone} onChange={(e) => setF({ ...f, display_phone: e.target.value })} placeholder="Preenchido pela Meta na validação" /></Field>
              <Field label={`Access Token ${a.has_token ? '(salvo — deixe em branco para manter)' : '*'}`}><input type="password" autoComplete="new-password" value={f.token} onChange={(e) => setF({ ...f, token: e.target.value })} placeholder={a.has_token ? '••••••••' : 'Token permanente do usuário do sistema'} /></Field>
              <Field label={`App Secret ${a.has_app_secret ? '(salvo — deixe em branco para manter)' : ''}`}><input type="password" autoComplete="new-password" value={f.app_secret} onChange={(e) => setF({ ...f, app_secret: e.target.value })} placeholder={a.has_app_secret ? '••••••••' : 'Chave secreta do app (assinatura dos webhooks)'} /></Field>
              <label className="row" style={{ flexDirection: 'row', alignSelf: 'end', color: 'var(--text)' }}><input type="checkbox" checked={f.auto_lead} onChange={(e) => setF({ ...f, auto_lead: e.target.checked })} style={{ width: 'auto' }} /> Cadastrar automaticamente como lead quem escrever pela primeira vez</label>
            </div>
            <div className="row">
              <button className="btn primary" disabled={s.busy} onClick={() => act('', f, 'Configuração salva. Agora valide a conexão.')}>Salvar</button>
              <button className="btn" disabled={s.busy || !a.has_token || !a.phone_number_id} onClick={() => act('/validate', {}, 'Conexão validada com a Meta.')}>Validar conexão</button>
              <button className="btn" disabled={s.busy || a.status !== 'conectado' || !a.waba_id} onClick={() => act('/subscribe', {}, 'App assinado para receber webhooks desta WABA.')}>Assinar webhooks</button>
              {a.business === 'gika' && user?.app_mode !== 'crm' && <button className="btn ghost" disabled={s.busy} onClick={() => act('/import-legacy', {}, 'Credenciais copiadas de Comunicação › Integrações. Valide a conexão.')}>Usar credenciais de Comunicação › Integrações</button>}
              {a.status !== 'nao_configurado' && <button className="btn danger" disabled={s.busy} onClick={() => { const wipe = confirm('Desconectar este número. Deseja também APAGAR as credenciais salvas? (OK = apagar, Cancelar = só desconectar)'); act('/disconnect', { wipe }, 'Número desconectado.'); }}>Desconectar</button>}
            </div>
            <div className="card stack" style={{ padding: 12, background: 'var(--bg)' }}>
              <div className="small"><strong>Webhook (configure no app da Meta)</strong></div>
              <div className="copy"><input readOnly value={a.webhook_url || ''} /><button className="btn sm" onClick={() => copy(a.webhook_url)}>Copiar URL</button></div>
              <div className="copy"><input readOnly value={a.verify_token || ''} /><button className="btn sm" onClick={() => copy(a.verify_token)}>Copiar token de verificação</button></div>
              <div className="small muted">A mesma URL atende todos os conectores: o sistema identifica a empresa pelo Phone Number ID de cada mensagem e confere a assinatura com o App Secret. Mensagens de números não conectados são ignoradas.</div>
            </div>
          </>
        ) : <div className="small muted">Somente o administrador geral altera credenciais da Meta.</div>}
        {!a.shares_with && <WaBot business={a.business} connected={a.status === 'conectado'} />}
      </div>
    </div>
  );
}

/** Robô de primeiro atendimento do número: saudação + menu numerado; cada opção pode levar a conversa para uma empresa. */
function WaBot({ business, connected }) {
  const meta = useMeta();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const st = useLoad(() => api(`/crm/whatsapp/bot/${business}`), [business]);
  const [f, setF] = useState(null);
  const [open, setOpen] = useState(false);
  const s = useSubmit();
  useEffect(() => { if (st.data) setF(st.data); }, [st.data]);
  if (!f) return null;
  const shared = (f.group || []).length > 1;
  const setOpt = (i, k, v) => setF({ ...f, options: f.options.map((o, j) => (j === i ? { ...o, [k]: v } : o)) });
  const save = async (enabled = f.enabled) => { await s.run(() => api(`/crm/whatsapp/bot/${business}`, { method: 'PUT', body: { ...f, enabled } }), enabled ? 'Robô ligado.' : 'Robô salvo.').catch(() => {}); st.reload(); };
  const preview = `${(f.greeting || '').replaceAll('{{nome}}', ', Ana')}\n\n${f.options.filter((o) => o.label).map((o, i) => `${i + 1} - ${o.label}`).join('\n')}`;
  return (
    <div className="card stack" style={{ padding: 12, background: 'var(--bg)' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="small"><strong>Robô de primeiro atendimento</strong> · {st.data?.enabled ? <span style={{ color: 'var(--ok, #15803d)' }}>ligado</span> : 'desligado'}{st.data?.enabled && !connected ? ' (começa a responder quando o número estiver conectado)' : ''}</div>
        <button className="btn sm" onClick={() => setOpen(!open)}>{open ? 'Fechar' : isAdmin ? 'Configurar robô' : 'Ver robô'}</button>
      </div>
      {open && (
        <>
          <div className="small muted">Quando alguém escreve pela primeira vez (ou depois de {f.idle_hours} h sem conversa), o robô responde com a saudação e o menu. A escolha do cliente marca uma etiqueta{shared ? ', leva a conversa para a empresa certa' : ''} e envia a resposta da opção. Depois disso, ou assim que um atendente responder, o robô para naquela conversa. Ele só responde a quem escreveu, dentro da janela de 24 h aberta pelo cliente, como a Meta permite.</div>
          <Field label="Saudação ({{nome}} = primeiro nome do cliente)"><textarea rows={2} value={f.greeting} disabled={!isAdmin} onChange={(e) => setF({ ...f, greeting: e.target.value })} /></Field>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Nº</th><th>Opção do menu</th><th>Resposta do robô</th>{shared && <th>Empresa</th>}<th>Etiqueta</th><th /></tr></thead>
            <tbody>
              {f.options.map((o, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><input value={o.label} disabled={!isAdmin} onChange={(e) => setOpt(i, 'label', e.target.value)} /></td>
                  <td><input value={o.reply} disabled={!isAdmin} onChange={(e) => setOpt(i, 'reply', e.target.value)} placeholder="Em branco: usa a mensagem final" /></td>
                  {shared && <td><select value={o.business || f.business} disabled={!isAdmin} onChange={(e) => setOpt(i, 'business', e.target.value)}>{f.group.map((b) => <option key={b} value={b}>{coOf(meta, b).name}</option>)}</select></td>}
                  <td><input value={o.tag} disabled={!isAdmin} onChange={(e) => setOpt(i, 'tag', e.target.value)} style={{ width: 120 }} /></td>
                  <td>{isAdmin && <button className="btn ghost sm danger" onClick={() => setF({ ...f, options: f.options.filter((_, j) => j !== i) })}>Remover</button>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {isAdmin && f.options.length < 9 && <div><button className="btn sm" onClick={() => setF({ ...f, options: [...f.options, { label: '', reply: '', tag: '', business: f.business }] })}>+ Opção</button></div>}
          <div className="form-grid">
            <Field label="Mensagem final (quando a opção não tem resposta própria, ou depois de 2 respostas que o robô não entendeu)"><textarea rows={2} value={f.fallback} disabled={!isAdmin} onChange={(e) => setF({ ...f, fallback: e.target.value })} /></Field>
            <Field label="Quando não entender a resposta (o menu é repetido em seguida)"><textarea rows={2} value={f.invalid} disabled={!isAdmin} onChange={(e) => setF({ ...f, invalid: e.target.value })} /></Field>
            <Field label="Recomeçar o menu depois de quantas horas sem conversa"><input type="number" min="1" max="168" value={f.idle_hours} disabled={!isAdmin} onChange={(e) => setF({ ...f, idle_hours: e.target.value })} /></Field>
          </div>
          <div className="small"><strong>Prévia da primeira mensagem</strong></div>
          <pre className="small" style={{ whiteSpace: 'pre-wrap', margin: 0, padding: 10, background: 'var(--card, #fff)', borderRadius: 8, border: '1px solid var(--line, #e5e7eb)' }}>{preview}</pre>
          {isAdmin && (
            <div className="row">
              <button className="btn" disabled={s.busy} onClick={() => save()}>Salvar</button>
              {st.data?.enabled ? <button className="btn danger" disabled={s.busy} onClick={() => save(false)}>Desligar robô</button> : <button className="btn primary" disabled={s.busy} onClick={() => save(true)}>Salvar e ligar robô</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Empresas atendidas pelo número: separar uma delas ou incluir outra que ainda não tem número. */
function WaSharing({ a, all, onChange }) {
  const meta = useMeta();
  const s = useSubmit();
  const share = async (biz, owner, msg) => { await s.run(() => api(`/crm/whatsapp/accounts/${biz}`, { method: 'PUT', body: { shares_with: owner } }), msg).catch(() => {}); onChange(); };
  const addable = all.filter((o) => o.business !== a.business && !o.shares_with && !(o.shared_by || []).length && o.status === 'nao_configurado' && !o.phone_number_id);
  return (
    <div className="row small" style={{ gap: 8, alignItems: 'center' }}>
      <span>Empresas neste número: <strong>{[a.business, ...(a.shared_by || [])].map((b) => coOf(meta, b).name).join(', ')}</strong></span>
      {(a.shared_by || []).map((b) => (
        <button key={b} className="btn ghost sm" disabled={s.busy} onClick={() => confirm(`A ${coOf(meta, b).name} passa a precisar de um número próprio. Continuar?`) && share(b, '', `${coOf(meta, b).name} separada: configure o número próprio dela.`)}>Separar {coOf(meta, b).name}</button>
      ))}
      {addable.map((o) => (
        <button key={o.business} className="btn ghost sm" disabled={s.busy} onClick={() => share(o.business, a.business, `${coOf(meta, o.business).name} passa a usar este número.`)}>+ Usar também para {coOf(meta, o.business).name}</button>
      ))}
    </div>
  );
}

// ---------- Etapas do funil ----------
function Etapas({ co }) {
  const meta = useMeta();
  const { user } = useAuth();
  const st = useLoad(() => api(`/crm/stages/${co}?all=1`), [co]);
  const [rows, setRows] = useState(null);
  const s = useSubmit();
  useEffect(() => { if (st.data) setRows(st.data.map((x) => ({ ...x }))); }, [st.data]);
  const edit = can(user, 'crm_config', 'editar');
  if (!rows) return <div className="empty">Carregando…</div>;
  const mv = (i, d) => { const r = [...rows]; [r[i], r[i + d]] = [r[i + d], r[i]]; setRows(r); };
  const save = async () => { await s.run(() => api(`/crm/stages/${co}`, { method: 'PUT', body: { stages: rows } }), 'Etapas salvas.'); st.reload(); meta.reload(); };
  return (
    <div className="card stack">
      <p className="small muted" style={{ margin: 0 }}>Etapas do funil de <strong>{coOf(meta, co).name}</strong>. O tipo define as regras: “Proposta” registra a data da proposta; “Fechado — ganho” e “Pós-venda” contam como venda; “Fechado — perdido” exige motivo. Etapas que já têm oportunidades não são apagadas: ficam inativas.</p>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Ordem</th><th>Nome</th><th>Tipo</th><th>Ativa</th><th /></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id || `n${i}`}>
              <td className="nowrap"><button className="btn ghost sm" disabled={!edit || i === 0} onClick={() => mv(i, -1)}>↑</button><button className="btn ghost sm" disabled={!edit || i === rows.length - 1} onClick={() => mv(i, 1)}>↓</button></td>
              <td><input value={r.name} disabled={!edit} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
              <td><select value={r.kind} disabled={!edit} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))}>{STAGE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
              <td><input type="checkbox" checked={r.active !== false} disabled={!edit} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} style={{ width: 'auto' }} /></td>
              <td>{edit && <button className="btn ghost sm danger" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remover</button>}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {edit && <div className="row"><button className="btn" onClick={() => setRows([...rows, { name: 'Nova etapa', kind: 'aberta', active: true }])}>+ Etapa</button><button className="btn primary" disabled={s.busy} onClick={save}>Salvar etapas</button></div>}
    </div>
  );
}

// ---------- Respostas rápidas e modelos ----------
function Respostas({ co }) {
  const { user } = useAuth();
  const qr = useLoad(() => api(`/crm/whatsapp/quick-replies/${co}`), [co]);
  const tpl = useLoad(() => api(`/crm/whatsapp/templates/${co}`), [co]);
  const [f, setF] = useState(null);
  const s = useSubmit();
  const edit = can(user, 'crm_config', 'editar');
  const save = async () => {
    await s.run(() => (f.id ? api(`/crm/whatsapp/quick-replies/${co}/${f.id}`, { method: 'PUT', body: f }) : api(`/crm/whatsapp/quick-replies/${co}`, { method: 'POST', body: f })), 'Resposta salva.');
    setF(null); qr.reload();
  };
  const del = async (r) => { if (confirm(`Excluir /${r.shortcut}?`)) { await s.run(() => api(`/crm/whatsapp/quick-replies/${co}/${r.id}`, { method: 'DELETE' })); qr.reload(); } };
  const sync = async () => { await s.run(() => api(`/crm/whatsapp/templates/${co}/sync`, { method: 'POST' }), 'Modelos sincronizados com a Meta.').catch(() => {}); tpl.reload(); };
  return (
    <div className="grid g2">
      <div className="card stack">
        <div className="spread"><h2 style={{ margin: 0 }}>Respostas rápidas</h2>{edit && <button className="btn sm" onClick={() => setF({ shortcut: '', body: '' })}>+ Nova</button>}</div>
        <div className="small muted">Usadas dentro da janela de 24 horas. Na conversa, digite <code>/atalho</code> e espaço.</div>
        {qr.data && !qr.data.length && <div className="small muted">Nenhuma resposta rápida cadastrada.</div>}
        {(qr.data || []).map((r) => (
          <div key={r.id} className="spread" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            <div><strong>/{r.shortcut}</strong><div className="small" style={{ whiteSpace: 'pre-wrap' }}>{r.body}</div></div>
            {edit && <span className="row"><button className="btn ghost sm" onClick={() => setF(r)}>Editar</button><button className="btn ghost sm danger" onClick={() => del(r)}>✕</button></span>}
          </div>
        ))}
      </div>
      <div className="card stack">
        <div className="spread"><h2 style={{ margin: 0 }}>Modelos aprovados pela Meta</h2>{edit && <button className="btn sm" disabled={s.busy} onClick={sync}>Sincronizar modelos</button>}</div>
        <div className="small muted">Os modelos são criados e aprovados no Gerenciador do WhatsApp (Meta). Aqui só aparecem os que a Meta devolve para a conta conectada; apenas os “APPROVED” podem ser enviados.</div>
        {tpl.data && !tpl.data.length && <div className="small muted">Nenhum modelo sincronizado.</div>}
        {(tpl.data || []).map((t) => (
          <div key={t.id} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            <div className="spread"><strong>{t.name}</strong><span className={`badge ${t.status === 'APPROVED' ? 'ok' : t.status === 'REJECTED' ? 'danger' : 'warn'}`}>{t.status}</span></div>
            <div className="small muted">{t.language} · {t.category}</div>
            <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{t.body_text}</div>
          </div>
        ))}
      </div>
      {f && (
        <Modal title={f.id ? 'Editar resposta rápida' : 'Nova resposta rápida'} onClose={() => setF(null)} footer={<><button className="btn" onClick={() => setF(null)}>Cancelar</button><button className="btn primary" disabled={s.busy} onClick={save}>Salvar</button></>}>
          <div className="form-grid">
            <Field label="Atalho (sem /)" error={s.errors.shortcut}><input value={f.shortcut} onChange={(e) => setF({ ...f, shortcut: e.target.value })} placeholder="preco" /></Field>
            <Field label="Texto" error={s.errors.body} full><textarea rows={5} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- Automações ----------
function Automacoes({ co }) {
  const { user } = useAuth();
  const st = useLoad(() => api(`/crm/automations/${co}`), [co]);
  const tpl = useLoad(() => api(`/crm/whatsapp/templates/${co}`), [co]);
  const s = useSubmit();
  const edit = can(user, 'crm_config', 'editar');
  const approved = (tpl.data || []).filter((t) => t.status === 'APPROVED');
  if (st.error) return <div className="alert danger">{st.error.message}</div>;
  if (!st.data) return <div className="empty">Carregando…</div>;
  const runNow = async () => { await s.run(() => api(`/crm/automations/${co}/run`, { method: 'POST' }), 'Regras executadas.'); st.reload(); };
  return (
    <div className="stack">
      <div className="alert">
        As automações rodam a cada 5 minutos e são configuradas por empresa. Por padrão criam <strong>tarefas e notificações para a equipe</strong>.
        Mensagens automáticas no WhatsApp seguem as regras da Meta: a boas-vindas só responde quem acabou de escrever (janela de 24 h aberta pelo cliente); pós-venda, reativação e renovação só enviam <strong>modelo aprovado</strong> e apenas para contatos com <strong>consentimento registrado</strong>.
      </div>
      {st.data.items.map((a) => <AutoCard key={a.kind} a={a} co={co} edit={edit} approved={approved} onSaved={st.reload} />)}
      <div className="card">
        <div className="spread"><h2 style={{ margin: 0 }}>Registro das automações</h2>{can(user, 'crm_config', 'administrar') && <button className="btn sm" disabled={s.busy} onClick={runNow}>Executar agora</button>}</div>
        {!st.data.log.length && <div className="small muted">Nada executado ainda.</div>}
        {st.data.log.map((l) => <div key={l.id} className="small" style={{ borderBottom: '1px solid var(--border)', padding: '4px 0' }}>{dt(l.at)} · {l.summary}</div>)}
      </div>
    </div>
  );
}

function AutoCard({ a, co, edit, approved, onSaved }) {
  const [f, setF] = useState({ enabled: a.enabled, params: { ...a.params } });
  const s = useSubmit();
  const save = async (next = f) => { await s.run(() => api(`/crm/automations/${co}/${a.kind}`, { method: 'PUT', body: next }), 'Automação salva.').catch(() => setF({ enabled: a.enabled, params: { ...a.params } })); onSaved(); };
  return (
    <div className="card">
      <div className="spread">
        <div><strong>{a.label}</strong><div className="small muted">{a.desc}</div></div>
        <label className="row" style={{ flexDirection: 'row' }}>
          <input type="checkbox" checked={f.enabled} disabled={!edit || s.busy} onChange={(e) => { const n = { ...f, enabled: e.target.checked }; setF(n); save(n); }} style={{ width: 'auto' }} />
          {f.enabled ? 'Ligada' : 'Desligada'}
        </label>
      </div>
      {!!a.params.length && (
        <div className="form-grid" style={{ marginTop: 10 }}>
          {a.params.map((p) => (
            <Field key={p.name} label={p.label} full={p.type === 'textarea'}>
              {p.type === 'textarea' ? <textarea rows={3} disabled={!edit} value={f.params[p.name] || ''} onChange={(e) => setF({ ...f, params: { ...f.params, [p.name]: e.target.value } })} />
                : p.type === 'template' ? (
                  <select disabled={!edit} value={f.params[p.name] || ''} onChange={(e) => setF({ ...f, params: { ...f.params, [p.name]: e.target.value } })}>
                    <option value="">Não enviar mensagem (só tarefa)</option>{approved.map((t) => <option key={t.id} value={t.name}>{t.name} ({t.language})</option>)}
                  </select>
                ) : <input type="number" min={1} max={365} disabled={!edit} value={f.params[p.name] ?? ''} onChange={(e) => setF({ ...f, params: { ...f.params, [p.name]: e.target.value } })} />}
            </Field>
          ))}
          {edit && <div style={{ alignSelf: 'end' }}><button className="btn sm" disabled={s.busy} onClick={() => save()}>Salvar parâmetros</button></div>}
        </div>
      )}
      {a.last_run_at && <div className="small muted" style={{ marginTop: 6 }}>Última execução: {dt(a.last_run_at)}</div>}
    </div>
  );
}

// ---------- Equipe e permissões ----------
const MODULE_LABEL = { crm_painel: 'Painel', crm_contatos: 'Contatos', crm_funil: 'Funil', crm_tarefas: 'Tarefas', crm_whatsapp: 'WhatsApp', crm_relatorios: 'Relatórios', crm_config: 'Configurações' };

function Equipe() {
  const meta = useMeta();
  const { user } = useAuth();
  const st = useLoad(() => api('/crm/team'), []);
  const [open, setOpen] = useState(null);
  const [hist, setHist] = useState(null);
  const isAdmin = user?.role === 'admin';
  const profileLabel = (k, role) => meta.profiles.find((p) => p.key === k)?.label || (role === 'admin' ? 'Administrador geral' : 'Sem perfil do CRM');
  return (
    <div className="stack">
      <div className="grid g3">
        {meta.profiles.map((p) => <div key={p.key} className="card" style={{ padding: 12 }}><strong>{p.label}</strong><div className="small muted">{p.desc}</div></div>)}
      </div>
      <div className="card flush">
        <div className="spread" style={{ padding: '12px 16px' }}>
          <h2 style={{ margin: 0 }}>Funcionários e colaboradores</h2>
          {isAdmin && <button className="btn primary" onClick={() => setOpen({})}>+ Cadastrar funcionário</button>}
        </div>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Nome</th><th>Perfil no CRM</th><th>Empresas</th><th>Módulos do CRM</th><th>Último acesso</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {(st.data || []).map((u) => (
              <tr key={u.id}>
                <td><strong>{u.name}</strong><div className="small muted">{u.email}{u.job_title ? ` · ${u.job_title}` : ''}</div></td>
                <td>{profileLabel(u.crm_profile, u.role)}</td>
                <td>{u.role === 'admin' || !u.businesses ? <span className="small">Todas</span> : <span className="row">{u.businesses.filter((b) => CRM_BUSINESSES.includes(b)).map((b) => <CoTag key={b} co={b} />)}</span>}</td>
                <td className="small">{u.role === 'admin' ? 'Todos' : Object.keys(u.crm_grants).map((k) => MODULE_LABEL[k]).join(', ') || '—'}</td>
                <td className="small nowrap">{dt(u.last_login_at)}</td>
                <td>{u.active ? (u.invite_pending ? <span className="badge warn">Convite pendente</span> : <span className="badge ok">Ativo</span>) : <span className="badge danger">Desativado</span>}</td>
                <td className="nowrap">
                  <button className="btn ghost sm" onClick={async () => setHist({ u, data: await api(`/crm/team/${u.id}/history`) })}>Histórico</button>
                  {isAdmin && !u.is_owner && <button className="btn ghost sm" onClick={() => setOpen(u)}>Editar</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <p className="small muted">As permissões detalhadas de todos os módulos do sistema continuam em Administração › Usuários. Aqui o perfil do CRM preenche as permissões dos módulos do CRM e as empresas definem quais dados a pessoa vê.</p>
      {open && <MemberModal u={open.id ? open : null} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); st.reload(); meta.reload(); }} />}
      {hist && (
        <Modal title={`Histórico — ${hist.u.name}`} wide onClose={() => setHist(null)}>
          <h3>Atividades no CRM</h3>
          {!hist.data.activities.length && <div className="small muted">Nenhuma atividade registrada.</div>}
          {hist.data.activities.map((a, i) => <div key={i} className="small" style={{ borderBottom: '1px solid var(--border)', padding: '4px 0' }}>{dt(a.at)} · <CoTag co={a.business} /> {label(ACTIVITY_TYPES, a.type)} · {a.summary}{a.contact_name ? ` (${a.contact_name})` : ''}</div>)}
          {isAdmin && <><h3>Auditoria</h3>{!hist.data.audit.length && <div className="small muted">Sem registros.</div>}{hist.data.audit.map((a, i) => <div key={i} className="small" style={{ borderBottom: '1px solid var(--border)', padding: '4px 0' }}>{dt(a.at)} · {a.summary}</div>)}</>}
        </Modal>
      )}
    </div>
  );
}

function MemberModal({ u, onClose, onSaved }) {
  const meta = useMeta();
  const editing = !!u;
  const crmOf = (list) => (list ? list.filter((b) => CRM_BUSINESSES.includes(b)) : meta.companies.map((c) => c.key));
  const [f, setF] = useState(() => ({
    name: u?.name || '', email: u?.email || '', phone: u?.phone || '', job_title: u?.job_title || '',
    crm_profile: u?.crm_profile || (u?.role === 'admin' ? 'admin_geral' : 'comercial'), companies: crmOf(u?.businesses), active: u ? !!u.active : true, mode: 'convite', password: '',
  }));
  const s = useSubmit();
  const toggleCo = (k) => setF({ ...f, companies: f.companies.includes(k) ? f.companies.filter((x) => x !== k) : [...f.companies, k] });
  const save = async () => {
    const body = { name: f.name, email: f.email, phone: f.phone, job_title: f.job_title, crm_profile: f.crm_profile };
    if (f.crm_profile !== 'admin_geral') {
      const allCrm = CRM_BUSINESSES.every((b) => f.companies.includes(b));
      const others = (u?.businesses || []).filter((b) => !CRM_BUSINESSES.includes(b));
      if (!(editing && !u.businesses && allCrm)) body.businesses = allCrm && !editing ? ['grupo', ...f.companies] : [...others, ...f.companies];
    }
    if (editing) {
      body.active = f.active;
      if (f.password) body.password = f.password;
      await s.run(() => api(`/admin/users/${u.id}`, { method: 'PUT', body }), 'Funcionário atualizado.');
    } else {
      Object.assign(body, { mode: f.mode, password: f.mode === 'senha' ? f.password : undefined, employee: { business: f.companies.length === 1 ? f.companies[0] : 'grupo' } });
      const r = await s.run(() => api('/admin/users', { method: 'POST', body }), 'Funcionário cadastrado.');
      if (r.invite?.link && !r.invite.emailed) prompt(`${r.invite.email_error || 'Convite não enviado por e-mail.'} Copie e envie este link para a pessoa criar a senha:`, r.invite.link);
    }
    onSaved();
  };
  return (
    <Modal title={editing ? `Editar — ${u.name}` : 'Cadastrar funcionário'} onClose={onClose} wide footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={s.busy || (f.crm_profile !== 'admin_geral' && !f.companies.length)} onClick={save}>Salvar</button></>}>
      <div className="form-grid">
        <Field label="Nome *" error={s.errors.name}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="E-mail (login) *" error={s.errors.email}><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Telefone" error={s.errors.phone}><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Cargo"><input value={f.job_title} onChange={(e) => setF({ ...f, job_title: e.target.value })} /></Field>
        <Field label="Perfil no CRM *" error={s.errors.crm_profile} full>
          <select value={f.crm_profile} onChange={(e) => setF({ ...f, crm_profile: e.target.value })}>{meta.profiles.map((p) => <option key={p.key} value={p.key}>{p.label} — {p.desc}</option>)}</select>
        </Field>
        {f.crm_profile !== 'admin_geral' && (
          <div className="full fld">Empresas de atuação *
            <div className="row">{meta.companies.map((c) => <label key={c.key} className="row" style={{ flexDirection: 'row', color: 'var(--text)' }}><input type="checkbox" checked={f.companies.includes(c.key)} onChange={() => toggleCo(c.key)} style={{ width: 'auto' }} />{c.name}</label>)}</div>
          </div>
        )}
        {!editing && (
          <Field label="Como criar o acesso">
            <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="convite">Enviar convite (a pessoa cria a senha)</option><option value="senha">Definir senha inicial</option></select>
          </Field>
        )}
        {(f.mode === 'senha' || editing) && <Field label={editing ? 'Nova senha (opcional)' : 'Senha inicial *'} error={s.errors.password}><input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>}
        {editing && <label className="row" style={{ flexDirection: 'row', color: 'var(--text)' }}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} style={{ width: 'auto' }} /> Usuário ativo</label>}
      </div>
    </Modal>
  );
}

// ---------- Importação ----------
function Importar() {
  const st = useLoad(() => api('/crm/import'), []);
  const [sel, setSel] = useState([]);
  const [res, setRes] = useState(null);
  const s = useSubmit();
  const meta = useMeta();
  const run = async () => { setRes(await s.run(() => api('/crm/import', { method: 'POST', body: { sources: sel } }), 'Importação concluída.')); st.reload(); meta.reload(); };
  return (
    <div className="card stack">
      <p className="small muted" style={{ margin: 0 }}>Copia para o CRM os registros <strong>reais</strong> que já existem no sistema (nenhum dado é inventado). Pode rodar novamente: o que já foi importado não duplica, e pessoas com o mesmo WhatsApp/e-mail viram um único cadastro com relacionamento em cada empresa. Os módulos de origem continuam funcionando normalmente.</p>
      {(st.data || []).map((x) => (
        <label key={x.key} className="row" style={{ flexDirection: 'row', color: 'var(--text)' }}>
          <input type="checkbox" disabled={!x.pending} checked={sel.includes(x.key)} onChange={(e) => setSel(e.target.checked ? [...sel, x.key] : sel.filter((k) => k !== x.key))} style={{ width: 'auto' }} />
          {x.label} — <span className="muted">{x.total} registro(s), {x.pending} ainda não importado(s)</span>
        </label>
      ))}
      <div><button className="btn primary" disabled={!sel.length || s.busy} onClick={run}>Importar selecionados</button></div>
      {res && <div className="alert">Importado: {Object.entries(res).map(([k, n]) => `${k}: ${n}`).join(' · ') || 'nada novo'}.</div>}
    </div>
  );
}

export default function ConfigPage() {
  return <CrmProvider><Config /></CrmProvider>;
}

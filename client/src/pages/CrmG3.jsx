// CRM Grupo G3 (treinadoragika.online) dentro de cada empresa: resumo lido do outro site + atalhos.
import { useState } from 'react';
import { BUSINESSES } from '@shared/schema.js';
import { api } from '../api.js';
import { Loading, PageHead, useLoad, useToast } from '../components/ui.jsx';
import { useBusiness } from '../components/office.jsx';

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const SOURCES = { whatsapp: 'WhatsApp', instagram: 'Instagram', indicacao: 'Indicação', site: 'Site', google: 'Google', marketplace: 'Marketplace', evento: 'Evento', importacao: 'Importado', outros: 'Outros', sem_origem: 'Sem origem' };
const dt = (s) => (s ? new Date(String(s).replace(' ', 'T')).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '');

export default function CrmG3() {
  const [biz] = useBusiness();
  const b = ['gika', 'gfit', 'gamesoul'].includes(biz) ? biz : 'gika';
  const name = BUSINESSES.find((x) => x[0] === b)?.[1] || b;
  const [rk, setRk] = useState(0);
  const cfg = useLoad(() => api('/crm-g3/config'), [rk]);
  return (
    <div className="stack">
      <PageHead title={`CRM Grupo G3 · ${name}`} sub="Leads, funil, conversas e tarefas desta empresa no CRM (treinadoragika.online)." />
      <Loading state={cfg}>
        {(c) => (c.email && c.hasPassword
          ? <Summary b={b} cfg={c} onChange={() => setRk((x) => x + 1)} />
          : <Connect cfg={c} onSaved={() => setRk((x) => x + 1)} />)}
      </Loading>
    </div>
  );
}

function Connect({ cfg, onSaved, onCancel }) {
  const toast = useToast();
  const [f, setF] = useState({ url: cfg.url, email: cfg.email, password: '' });
  const [busy, setBusy] = useState(false);
  if (!cfg.canEdit) return <div className="card empty">O CRM Grupo G3 ainda não foi conectado. Peça para a administradora conectar.</div>;
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api('/crm-g3/config', { method: 'PUT', body: f }); toast('CRM conectado.'); onSaved(); } catch (er) { toast(er.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <form className="card g3-connect" onSubmit={save}>
      <h3 style={{ marginTop: 0 }}>Conectar o CRM Grupo G3</h3>
      <div className="small muted" style={{ marginBottom: 10 }}>Use o e-mail e a senha de um usuário <strong>do CRM</strong> (treinadoragika.online). O ideal é criar lá um usuário só para esta ligação. A senha fica guardada criptografada e não aparece mais.</div>
      <label>Endereço do CRM<input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
      <label>E-mail do usuário no CRM<input type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
      <label>Senha{cfg.hasPassword ? ' (deixe em branco para manter)' : ''}<input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required={!cfg.hasPassword} /></label>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={busy}>{busy ? 'Testando…' : 'Conectar e testar'}</button>
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  );
}

function Summary({ b, cfg, onChange }) {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(false);
  const st = useLoad(() => api(`/crm-g3/${b}${rk ? '?fresh=1' : ''}`), [b, rk]);
  const open = (path) => `${cfg.url}${path}?co=${b}`;
  const disconnect = async () => {
    if (!window.confirm('Desconectar o CRM Grupo G3? Os dados no CRM não são apagados.')) return;
    try { await api('/crm-g3/config', { method: 'DELETE' }); onChange(); } catch (e) { toast(e.message, 'error'); }
  };
  if (editing) return <Connect cfg={cfg} onSaved={() => { setEditing(false); onChange(); }} onCancel={() => setEditing(false)} />;
  return (
    <>
      <div className="g3-bar">
        <a className="btn primary" href={open('/g3')} target="_blank" rel="noreferrer">Abrir no CRM ↗</a>
        <a className="btn" href={open('/g3-funil')} target="_blank" rel="noreferrer">Funil</a>
        <a className="btn" href={open('/g3-contatos')} target="_blank" rel="noreferrer">Contatos</a>
        <a className="btn" href={open('/g3-whatsapp')} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="btn" href={open('/g3-tarefas')} target="_blank" rel="noreferrer">Tarefas</a>
        <span className="grow" />
        <button className="btn ghost sm" onClick={() => setRk((x) => x + 1)}>↻ Atualizar</button>
        {cfg.canEdit && <button className="btn ghost sm" onClick={() => setEditing(true)}>⚙ Conexão</button>}
        {cfg.canEdit && <button className="btn ghost sm" onClick={disconnect}>Desconectar</button>}
      </div>
      <Loading state={st}>
        {(d) => {
          const k = d.kpis;
          const max = Math.max(1, ...d.funnel.map((s) => s.n));
          return (
            <div className="stack">
              <div className="g3-kpis">
                <Kpi label="Leads hoje" v={k.leads_today} />
                <Kpi label="Novos no mês" v={k.new_contacts} />
                <Kpi label="Aguardando resposta" v={k.awaiting_reply} tone={k.awaiting_reply ? 'warn' : ''} />
                <Kpi label="Em atendimento" v={k.in_progress} />
                <Kpi label="Negócios em aberto" v={k.open_deals} sub={brl(k.open_value)} />
                <Kpi label="Vendas no mês" v={k.sales} sub={brl(k.revenue)} tone="ok" />
                <Kpi label="Conversão" v={k.conversion == null ? '—' : `${k.conversion}%`} />
                <Kpi label="Retornos vencidos" v={k.followups_pending} tone={k.followups_pending ? 'bad' : ''} />
              </div>
              <div className="g3-cols">
                <div className="card">
                  <h3 style={{ marginTop: 0 }}>Funil de vendas</h3>
                  {d.funnel.length ? d.funnel.map((s) => (
                    <div key={s.name} className={`g3-stage ${s.kind}`}>
                      <span className="g3-stage-n">{s.name}</span>
                      <span className="g3-stage-bar"><i style={{ width: `${(s.n / max) * 100}%` }} /></span>
                      <span className="g3-stage-c">{s.n}{s.v ? ` · ${brl(s.v)}` : ''}</span>
                    </div>
                  )) : <div className="small muted">Nenhuma etapa configurada no CRM.</div>}
                  {!!d.sources.length && <div className="g3-src">{d.sources.map((s) => <span key={s.source}>{SOURCES[s.source] || s.source}: <strong>{s.n}</strong></span>)}</div>}
                </div>
                <div className="stack">
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Negócios em aberto</h3>
                    {d.deals.length ? d.deals.map((x) => (
                      <a key={x.id} className="g3-row" href={`${cfg.url}/g3-funil?co=${b}`} target="_blank" rel="noreferrer">
                        <span className="grow"><strong>{x.contact || x.title}</strong>{x.title && x.contact ? <span className="muted"> · {x.title}</span> : null}<span className="g3-sub">{x.stage}</span></span>
                        {!!x.value && <span className="g3-val">{brl(x.value)}</span>}
                      </a>
                    )) : <div className="small muted">Nenhum negócio em aberto.</div>}
                  </div>
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Próximas tarefas</h3>
                    {d.tasks.length ? d.tasks.map((t) => (
                      <a key={t.id} className="g3-row" href={`${cfg.url}/g3-tarefas?co=${b}`} target="_blank" rel="noreferrer">
                        <span className="grow">{t.title}{t.contact ? <span className="muted"> · {t.contact}</span> : null}</span>
                        <span className={`g3-due ${t.late ? 'late' : ''}`}>{t.late ? 'atrasada' : dt(t.due)}</span>
                      </a>
                    )) : <div className="small muted">Nenhuma tarefa em aberto.</div>}
                  </div>
                </div>
              </div>
              <div className="small muted">Dados do CRM Grupo G3, de {dt(d.from)} a {dt(d.to)}. Atualiza a cada minuto. Para cadastrar ou mudar algo, use os botões acima (abre o CRM).</div>
            </div>
          );
        }}
      </Loading>
    </>
  );
}

function Kpi({ label, v, sub, tone = '' }) {
  return <div className={`g3-kpi ${tone}`}><span>{label}</span><strong>{v}</strong>{sub && <em>{sub}</em>}</div>;
}

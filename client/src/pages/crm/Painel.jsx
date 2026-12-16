import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, qs, todayStr, addDays } from '../../api.js';
import { useLoad } from '../../components/ui.jsx';
import { CRM_SOURCES } from '@shared/crm.js';
import { CrmProvider, CrmHead, useCompany, useMeta, coOf, themeStyle, NEUTRAL, money, pct, srcLabel, OwnerSelect, CoTag, d10 } from './common.jsx';

const METRICS = [
  ['leads_today', 'Leads recebidos hoje'],
  ['new_contacts', 'Novos contatos no período'],
  ['in_progress', 'Atendimentos em andamento'],
  ['awaiting_reply', 'Clientes aguardando resposta', 'alert'],
  ['proposals', 'Propostas enviadas'],
  ['sales', 'Vendas realizadas', 'hl'],
  ['conversion', 'Taxa de conversão', 'hl', pct],
  ['followups_pending', 'Follow-ups pendentes', 'alert'],
  ['lost', 'Oportunidades perdidas'],
  ['reactivated', 'Clientes reativados'],
  ['revenue', 'Faturamento comercial registrado', 'hl', money],
];

function periodPreset(p) {
  const t = todayStr();
  if (p === 'hoje') return [t, t];
  if (p === '7') return [addDays(t, -6), t];
  if (p === '30') return [addDays(t, -29), t];
  if (p === 'ano') return [`${t.slice(0, 4)}-01-01`, t];
  return [`${t.slice(0, 8)}01`, t];
}

function Painel() {
  const meta = useMeta();
  const [co, setCo] = useCompany();
  const [preset, setPreset] = useState('mes');
  const [[from, to], setRange] = useState(periodPreset('mes'));
  const [owner, setOwner] = useState('');
  const [source, setSource] = useState('');
  const [stage, setStage] = useState('');
  const st = useLoad(() => api(`/crm/dashboard${qs({ business: co, from, to, owner_id: owner, source, stage_id: co !== 'todas' ? stage : '' })}`), [co, from, to, owner, source, stage]);
  const d = st.data;
  const single = co !== 'todas';
  const colors = single ? coOf(meta, co).colors : NEUTRAL;
  return (
    <div className="crm" style={themeStyle(colors)}>
      <CrmHead title={single ? 'Painel comercial' : 'Painel central do grupo'} co={co} setCo={(v) => { setCo(v); setStage(''); }} counts={meta.unread} />
      <div className="g3-filters">
        <label>Período
          <select value={preset} onChange={(e) => { setPreset(e.target.value); if (e.target.value !== 'custom') setRange(periodPreset(e.target.value)); }}>
            <option value="hoje">Hoje</option><option value="7">Últimos 7 dias</option><option value="mes">Este mês</option><option value="30">Últimos 30 dias</option><option value="ano">Este ano</option><option value="custom">Personalizado</option>
          </select>
        </label>
        {preset === 'custom' && <><label>De<input type="date" value={from} onChange={(e) => setRange([e.target.value, to])} /></label><label>Até<input type="date" value={to} onChange={(e) => setRange([from, e.target.value])} /></label></>}
        <label>Responsável<OwnerSelect co={co} value={owner} onChange={(v) => setOwner(v || '')} placeholder="Todos" /></label>
        <label>Origem do contato
          <select value={source} onChange={(e) => setSource(e.target.value)}><option value="">Todas</option>{CRM_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {single && (
          <label>Etapa do funil
            <select value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Todas</option>{(meta.stages[co] || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
        )}
      </div>
      {st.error && <div className="alert danger">{st.error.message}</div>}
      {!d ? <div className="empty">Carregando…</div> : (
        <div className="stack" style={{ gap: 18 }}>
          {!single && d.businesses.length > 1 && <Compare d={d} />}
          {d.businesses.map((b) => <CompanyPanel key={b} b={b} data={d.per[b]} />)}
          <Upcoming rows={d.upcoming} />
          <p className="small muted">Período: {d10(d.from)} a {d10(d.to)}. Conversão = vendas fechadas no período ÷ oportunidades criadas no período. Faturamento = soma dos valores das oportunidades ganhas registradas no CRM (não substitui o Financeiro).</p>
        </div>
      )}
    </div>
  );
}

function Compare({ d }) {
  const meta = useMeta();
  return (
    <div className="card flush">
      <div style={{ padding: '14px 16px 0' }}><h2>Visão consolidada — cada empresa em sua coluna</h2></div>
      <div className="table-wrap">
        <table className="table compare">
          <thead><tr><th>Indicador</th>{d.businesses.map((b) => <th key={b} className="co" style={themeStyle(coOf(meta, b).colors)}>{coOf(meta, b).short}</th>)}</tr></thead>
          <tbody>
            {METRICS.map(([k, l, , fmt]) => (
              <tr key={k}><td>{l}</td>{d.businesses.map((b) => <td key={b} className="n">{(fmt || ((x) => x ?? '—'))(d.per[b][k])}</td>)}</tr>
            ))}
            <tr><td>Oportunidades abertas (valor)</td>{d.businesses.map((b) => <td key={b} className="n">{d.per[b].open_pipeline.n} · {money(d.per[b].open_pipeline.v)}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompanyPanel({ b, data }) {
  const meta = useMeta();
  const c = coOf(meta, b);
  const maxF = Math.max(1, ...data.funnel.map((s) => s.n));
  const maxS = Math.max(1, ...data.by_source.map((s) => s.n));
  const wa = meta.whatsapp[b];
  return (
    <section className="co-panel crm" data-co={b} style={themeStyle(c.colors)}>
      <header>
        <h2>{c.name}</h2>
        <span className="grow" />
        <span className="small" style={{ opacity: 0.85 }}>WhatsApp: {wa?.status === 'conectado' ? `conectado ${wa.display_phone || ''}` : 'não conectado'}</span>
      </header>
      <div className="body stack">
        <div className="mini-kpis">
          {METRICS.map(([k, l, tone, fmt]) => (
            <div key={k} className={`mini-kpi ${tone === 'hl' ? 'hl' : ''} ${tone === 'alert' && data[k] > 0 ? 'alert' : ''}`}>
              <div className="l">{l}</div>
              <div className="v">{(fmt || ((x) => x ?? '—'))(data[k])}</div>
            </div>
          ))}
          <div className="mini-kpi"><div className="l">Funil em aberto</div><div className="v">{data.open_pipeline.n}</div><div className="small muted">{money(data.open_pipeline.v)}</div></div>
        </div>
        <div className="grid g2">
          <div>
            <h3>Funil de vendas</h3>
            <div className="bars">
              {data.funnel.map((s) => (
                <Link key={s.id} to={`/g3-funil?co=${b}`} className="bar-row" style={{ color: 'inherit' }}>
                  <span>{s.name}</span><span className="track"><span className="fill" style={{ width: `${(s.n / maxF) * 100}%`, background: s.kind === 'perdido' ? 'var(--danger)' : s.kind === 'ganho' ? 'var(--ok)' : undefined }} /></span><span className="num">{s.n}</span>
                </Link>
              ))}
            </div>
          </div>
          <div>
            <h3>Leads por origem</h3>
            {!data.by_source.length ? <div className="muted small">Nenhum lead no período.</div> : (
              <div className="bars">
                {data.by_source.map((s) => <div key={s.source} className="bar-row"><span>{s.source === 'sem_origem' ? 'Sem origem' : srcLabel(s.source)}</span><span className="track"><span className="fill" style={{ width: `${(s.n / maxS) * 100}%` }} /></span><span className="num">{s.n}</span></div>)}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Upcoming({ rows }) {
  return (
    <div className="card">
      <div className="spread"><h2 style={{ margin: 0 }}>Próximas tarefas</h2><Link to="/g3-tarefas" className="btn sm">Ver todas</Link></div>
      {!rows.length ? <div className="muted small" style={{ marginTop: 8 }}>Nenhuma tarefa aberta.</div> : (
        <div className="table-wrap"><table className="table"><tbody>
          {rows.map((t) => (
            <tr key={t.id}><td><CoTag co={t.business} /></td><td>{t.title}{t.contact_name && <div className="small muted">{t.contact_name}</div>}</td><td className="nowrap">{t.due_at ? t.due_at.replace('T', ' ').split(' ').map((x, i) => (i ? x : d10(x))).join(' ') : '—'}</td><td>{t.state === 'atrasada' ? <span className="badge danger">Atrasada</span> : <span className="badge">{t.owner_name || 'Sem responsável'}</span>}</td></tr>
          ))}
        </tbody></table></div>
      )}
    </div>
  );
}

export default function PainelPage() {
  return <CrmProvider><Painel /></CrmProvider>;
}

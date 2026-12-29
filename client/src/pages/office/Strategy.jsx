import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { br, data } from '../../api.js';
import { EntityForm, EntityTable, Loading, PageHead, Tabs, useLoad } from '../../components/ui.jsx';
import StrategicPlan from './Plan.jsx';
import FinancePlan from './FinancePlan.jsx';
import { BizTag, BusinessTabs, Progress, useBusiness } from '../../components/office.jsx';

const GF = Object.fromEntries(ENTITIES.goals.fields.map((f) => [f.name, f]));

function Goals({ business }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const state = useLoad(() => data.list('goals', business ? { business } : {}), [business, rk]);
  return (
    <div className="stack">
      <div className="spread"><h2 style={{ margin: 0 }}>Metas e prioridades em andamento</h2></div>
      <div className="row">
        <button className="btn primary" onClick={() => setEditing({ business: business || 'grupo' })}>+ Nova meta</button>
        <label className="check small"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Mostrar concluídas/canceladas</label>
      </div>
      <Loading state={state}>
        {(rows) => {
          const list = rows.filter((g) => showDone || ['aberta', 'atrasada'].includes(g.status));
          if (!list.length) return <div className="empty">Nenhuma meta cadastrada.</div>;
          return GF.horizon.options.filter(([h]) => list.some((g) => g.horizon === h)).map(([h, label]) => (
            <div key={h} className="card">
              <h2>{label}</h2>
              <div className="stack" style={{ gap: 10 }}>
                {list.filter((g) => g.horizon === h).map((g) => (
                  <div key={g.id} className="clickable" onClick={() => setEditing(g)} style={{ cursor: 'pointer' }}>
                    <div className="spread small">
                      <span><BizTag value={g.business} /> <strong>{g.title}</strong>{g.target ? <span className="muted"> — {g.target}</span> : null}</span>
                      <span className="muted">{optionLabel(GF.status.options, g.status)}{g.due_date ? ` · até ${br(g.due_date)}` : ''} · {Math.round(g.progress || 0)}% <button className="btn sm ghost edit-btn" title="Editar" onClick={(e) => { e.stopPropagation(); setEditing(g); }}>Editar</button></span>
                    </div>
                    <Progress value={g.progress} />
                  </div>
                ))}
              </div>
            </div>
          ));
        }}
      </Loading>
      {editing && <EntityForm entity="goals" initial={editing.id ? editing : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

const BIZ_COLOR = { gika: '#7c3aed', gfit: '#2563eb', gamesoul: '#e11d48', grupo: '#f59e0b' };
const MODEL_FIELDS = [['client', 'Cliente'], ['sells', 'O que vende'], ['revenue', 'Como ganha dinheiro'], ['channels', 'Canal de aquisição'], ['monthly_target', 'Meta mensal'], ['role', 'Função'], ['promise', 'Promessa'], ['main_client', 'Principal cliente']];

/** Modelo de negócio: na empresa escolhida, os detalhes de cada marca; no Grupo, a visão geral do ecossistema. */
function BusinessModels({ business }) {
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const isGroup = business === 'grupo';
  const state = useLoad(() => Promise.all([data.list('business_models', isGroup ? {} : { business }), isGroup ? data.list('culture_items', { business: 'grupo', section: 'missao' }) : []]), [business, rk]);
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEditing({ business })}>+ Novo negócio / marca</button></div>
      <Loading state={state}>
        {([rows, mission]) => {
          const brands = rows.filter((r) => r.business !== 'grupo');
          if (!rows.length) return <div className="empty">Cadastre cliente, o que vende, como ganha dinheiro, canal de aquisição e meta mensal.</div>;
          if (!isGroup) {
            return (
              <div className="grid g2">
                {rows.map((m) => (
                  <div key={m.id} className="card">
                    <div className="spread"><h2 style={{ margin: 0 }}>{m.name}{m.essence ? <span style={{ color: BIZ_COLOR[m.business], fontWeight: 600 }}> = {m.essence}</span> : null}</h2><button className="btn sm ghost" onClick={() => setEditing(m)}>Editar</button></div>
                    {m.essence_note && <div className="small muted">({m.essence_note})</div>}
                    <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                      {MODEL_FIELDS.filter(([k]) => m[k]).map(([k, l]) => (
                        <div key={k}><div className="small muted" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>{l}</div><div className="pre">{m[k]}</div></div>
                      ))}
                      {m.funnel_stage && <div><div className="small muted" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>Funil — {m.funnel_stage}</div><div className="pre">{m.funnel_text}</div></div>}
                    </div>
                  </div>
                ))}
              </div>
            );
          }
          return (
            <>
              {mission[0] && <div className="card"><h2>Missão do Ecossistema</h2><div className="pre">{mission[0].content}</div></div>}
              <div className="card">
                <h2>Produtos do Ecossistema</h2>
                <div className="grid g3">
                  {rows.map((m) => (
                    <div key={m.id} className="card clickable" style={{ padding: 12, cursor: 'pointer' }} onClick={() => setEditing(m)}>
                      <div className="spread"><strong>{m.name}</strong><button className="btn sm ghost edit-btn" title="Editar" onClick={(e) => { e.stopPropagation(); setEditing(m); }}>Editar</button></div>
                      {m.essence && <div style={{ color: BIZ_COLOR[m.business], fontWeight: 600 }}>= {m.essence}</div>}
                      {m.essence_note && <div className="small muted">({m.essence_note})</div>}
                    </div>
                  ))}
                </div>
              </div>
              {brands.some((m) => m.funnel_stage) && (
                <div className="card">
                  <h2>Funil do Ecossistema</h2>
                  <div className="small muted" style={{ marginBottom: 8 }}>Cada negócio alimenta o próximo.</div>
                  <div className="row" style={{ alignItems: 'stretch', flexWrap: 'wrap' }}>
                    {brands.filter((m) => m.funnel_stage).map((m, i, arr) => (
                      <div key={m.id} className="row" style={{ alignItems: 'center', flex: '1 1 200px' }}>
                        <div className="card" style={{ padding: 12, flex: 1, borderTop: `4px solid ${BIZ_COLOR[m.business]}` }}>
                          <strong style={{ color: BIZ_COLOR[m.business] }}>{m.name.toUpperCase()}</strong>
                          <div className="small muted" style={{ textTransform: 'uppercase', margin: '4px 0' }}>{m.funnel_stage}</div>
                          <div className="pre small">{m.funnel_text}</div>
                        </div>
                        {i < arr.length - 1 && <span className="muted">›</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="card">
                <h2>Portfólio de serviços / produtos</h2>
                <table className="table">
                  <thead><tr><th>Marca</th><th>Função</th><th>Promessa</th><th>Principal cliente</th><th>Meta mensal</th><th /></tr></thead>
                  <tbody>
                    {brands.map((m) => (
                      <tr key={m.id} className="clickable" onClick={() => setEditing(m)} style={{ cursor: 'pointer' }}>
                        <td><strong>{m.name}</strong> <BizTag value={m.business} /></td><td>{m.role || '—'}</td><td>{m.promise || '—'}</td><td>{m.main_client || '—'}</td><td>{m.monthly_target || '—'}</td><td className="actions"><button className="btn sm ghost" onClick={(e) => { e.stopPropagation(); setEditing(m); }}>Editar</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      </Loading>
      {editing && <EntityForm entity="business_models" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

export default function Strategy() {
  const [business, setBusiness] = useBusiness();
  const [sp, setSp] = useSearchParams();
  const tab0 = sp.get('tab') || 'planejamento';
  // Nas empresas, ideias e melhorias ficam no Roadmap de cada uma (Grupo e Pessoal seguem aqui).
  const company = ['gika', 'gfit', 'gamesoul'].includes(business);
  const tab = tab0 === 'anotacoes' || (company && (tab0 === 'ideias' || tab0 === 'melhorias')) ? 'planejamento' : tab0;
  const setTab = (t) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }); };
  const bp = business ? { business } : {};
  return (
    <div>
      <PageHead title="Estratégia" sub="Planejamento do ano, modelo de negócio, metas, indicadores e ideias de cada empresa." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <Tabs tabs={[['planejamento', 'Planejamento'], ['financeiro', 'Planejamento financeiro'], ['modelo', 'Modelo de negócio'], ...(company ? [] : [['melhorias', 'Melhorias']]), ['metas', 'Metas e prioridades'], ['indicadores', 'Indicadores'], ...(company ? [] : [['ideias', 'Banco de ideias']])]} value={tab} onChange={setTab} />
      {company && <div className="small muted" style={{ margin: '-4px 0 12px' }}>As ideias e melhorias desta empresa ficam no <Link to={`/gfit-produto?empresa=${business}`}>Roadmap</Link>.</div>}
      {tab === 'planejamento' && <StrategicPlan business={business} />}
      {tab === 'financeiro' && <FinancePlan business={business} />}
      {tab === 'modelo' && <BusinessModels business={business} />}
      {tab === 'melhorias' && <EntityTable key={business} entity="ideas" params={{ ...bp, category: 'processo' }} fixed={{ ...bp, category: 'processo' }} createLabel="Nova melhoria" />}
      {tab === 'metas' && <Goals business={business} />}
      {tab === 'indicadores' && <EntityTable entity="business_kpis" params={bp} createLabel="Novo indicador" />}
      {tab === 'ideias' && <EntityTable entity="ideas" params={bp} createLabel="Nova ideia" />}
    </div>
  );
}

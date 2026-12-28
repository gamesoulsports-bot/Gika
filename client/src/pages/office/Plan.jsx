import { useState } from 'react';
import { PLAN_SECTIONS } from '@shared/schema.js';
import { data, todayStr } from '../../api.js';
import { EntityForm, Loading, TrashIcon, useLoad } from '../../components/ui.jsx';
import { BizTag, Progress } from '../../components/office.jsx';

const SEC = Object.fromEntries(PLAN_SECTIONS);
const CHECKABLE = new Set(['objetivos', 'prioridades', 'trimestre', 'metas', 'fundadora', 'resultado']);
const QCOLOR = ['#0f766e', '#2563eb', '#7c3aed', '#e11d48'];
const BIZ_NAME = { grupo: 'Grupo G3', gika: 'Gika Treinadora', gfit: 'GFIT Trainer', gamesoul: 'Game Soul Sports', pessoal: 'Pessoal' };

/** Planejamento estratégico do ano: Grupo (visão completa) ou empresa (função, prioridades, metas e indicadores). */
export default function StrategicPlan({ business }) {
  const biz = business || 'grupo';
  const [year, setYear] = useState(2027);
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [editingGoal, setEditingGoal] = useState(null);
  const reload = () => setRk((x) => x + 1);
  const state = useLoad(() => Promise.all([
    data.list('plan_items', { business: biz, year }),
    data.list('goals', { business: biz }),
    biz === 'grupo' ? [] : data.list('plan_items', { business: 'grupo', year, section: 'trimestre' }),
  ]), [biz, year, rk]);

  const toggle = async (it) => { await data.update('plan_items', it.id, { status: it.status === 'concluido' ? 'pendente' : 'concluido' }); reload(); };
  const remove = async (it) => { if (!window.confirm(`Excluir "${it.title}"?`)) return; await data.remove('plan_items', it.id); reload(); };
  const add = (section, extra = {}) => setEditing({ business: biz, year, section, status: 'pendente', ...extra });

  const Item = ({ it, check = CHECKABLE.has(it.section), numbered, compact }) => (
    <div className="plan-item">
      {check && <input type="checkbox" checked={it.status === 'concluido'} onChange={() => toggle(it)} title="Marcar como concluído" />}
      {numbered != null && <span className="plan-num">{numbered}</span>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className={it.status === 'concluido' ? 'plan-done' : ''} style={{ fontWeight: it.content ? 600 : 400, cursor: compact ? 'pointer' : undefined }} title={compact ? 'Clique para editar' : undefined} onClick={compact ? () => setEditing(it) : undefined}>{it.title}</div>
        {it.content && <div className="pre small muted">{it.content}</div>}
      </div>
      <div className="plan-actions">
        {compact ? <button className="btn sm ghost edit-btn" title="Editar" onClick={(e) => { e.stopPropagation(); setEditing(it); }}>Editar</button> : <button className="btn sm ghost" onClick={() => setEditing(it)}>Editar</button>}
        <button className="btn sm ghost danger" title="Excluir" aria-label="Excluir" onClick={() => remove(it)}><TrashIcon /></button>
      </div>
    </div>
  );

  const Section = ({ section, items, numbered, title, children, extra }) => (
    <div className="card">
      <div className="card-head">
        <h2 style={{ margin: 0, minWidth: 0 }}>{title || SEC[section]}</h2>
        <div className="row" style={{ flexShrink: 0 }}>
          {CHECKABLE.has(section) && items.length > 0 && <span className="small muted">{items.filter((i) => i.status === 'concluido').length}/{items.length}</span>}
          <button className="btn sm" title="Adicionar" onClick={() => add(section, extra)}>+</button>
        </div>
      </div>
      {children}
      {items.length ? <div className="stack" style={{ gap: 2 }}>{items.map((it, i) => <Item key={it.id} it={it} numbered={numbered ? i + 1 : null} />)}</div> : <div className="muted small">Nada cadastrado.</div>}
    </div>
  );

  return (
    <Loading state={state}>
      {([rows, goals, groupQ]) => {
        const by = (s) => rows.filter((r) => r.section === s).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
        const yearGoals = goals.filter((g) => String(g.due_date || '').startsWith(String(year)) && g.horizon === 'ano');
        const actionable = rows.filter((r) => CHECKABLE.has(r.section) && !(r.section === 'trimestre' && !r.position));
        const done = actionable.filter((r) => r.status === 'concluido').length;
        const goalPct = yearGoals.length ? Math.round(yearGoals.reduce((s, g) => s + (Number(g.progress) || (g.status === 'concluida' ? 100 : 0)), 0) / yearGoals.length) : 0;
        const today = todayStr();
        const curQ = today.startsWith(String(year)) ? Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1 : null;
        const quarters = biz === 'grupo' ? rows.filter((r) => r.section === 'trimestre') : groupQ;
        const empty = !rows.length && !yearGoals.length;

        const Quarters = () => (
          <div className="card">
            <div className="card-head"><h2 style={{ margin: 0 }}>Plano por trimestre{biz !== 'grupo' ? ' (Grupo G3)' : ''}</h2>{curQ && <span className="badge ok">Agora: {curQ}º trimestre</span>}</div>
            <div className="grid g4">
              {[1, 2, 3, 4].map((q) => {
                const head = quarters.find((r) => r.quarter === q && !r.position);
                const acts = quarters.filter((r) => r.quarter === q && r.position).sort((a, b) => a.position - b.position);
                const n = acts.filter((a) => a.status === 'concluido').length;
                return (
                  <div key={q} className={`plan-q${curQ === q ? ' current' : ''}`} style={{ borderTopColor: QCOLOR[q - 1] }}>
                    <div className="spread" style={{ alignItems: 'flex-start' }}>
                      <div style={{ minWidth: 0 }}>
                        <div className="small muted" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>{q}º trimestre</div>
                        <strong>{head?.title || '—'}</strong>
                      </div>
                      {head && biz === 'grupo' && <button className="btn sm ghost" onClick={() => setEditing(head)}>Editar</button>}
                    </div>
                    {head?.content && <div className="small muted" style={{ margin: '4px 0 6px' }}>{head.content}</div>}
                    <Progress value={acts.length ? (n / acts.length) * 100 : 0} />
                    <div className="small muted" style={{ margin: '4px 0' }}>{n}/{acts.length} ações</div>
                    {acts.map((a) => biz === 'grupo' ? <Item key={a.id} it={a} compact /> : (
                      <div key={a.id} className="plan-item"><span className={a.status === 'concluido' ? 'plan-done small' : 'small'}>{a.status === 'concluido' ? '✓ ' : '• '}{a.title}</span></div>
                    ))}
                    {biz === 'grupo' && <button className="btn sm ghost" style={{ marginTop: 4 }} onClick={() => add('trimestre', { quarter: q, position: (acts.at(-1)?.position || 0) + 1 })}>+ Ação</button>}
                  </div>
                );
              })}
            </div>
          </div>
        );

        const Goals = () => (
          <div className="card">
            <div className="card-head">
              <h2 style={{ margin: 0 }}>Metas {year}</h2>
              <button className="btn sm" onClick={() => setEditingGoal({ business: biz, horizon: 'ano', status: 'aberta', due_date: `${year}-12-31` })}>+</button>
            </div>
            {yearGoals.length ? (
              <div className="stack" style={{ gap: 10 }}>
                {yearGoals.map((g) => (
                  <div key={g.id} className="clickable" style={{ cursor: 'pointer' }} onClick={() => setEditingGoal(g)}>
                    <div className="spread small" style={{ gap: 8 }}>
                      <span style={{ minWidth: 0 }} className={g.status === 'concluida' ? 'plan-done' : ''}>{g.title}{g.target ? <span className="muted"> — {g.target}</span> : null}</span>
                      <span className="muted" style={{ flexShrink: 0 }}>{g.status === 'concluida' ? 'Concluída' : `${Math.round(g.progress || 0)}%`} <button className="btn sm ghost edit-btn" title="Editar" onClick={(e) => { e.stopPropagation(); setEditingGoal(g); }}>Editar</button></span>
                    </div>
                    <Progress value={g.status === 'concluida' ? 100 : g.progress} />
                  </div>
                ))}
              </div>
            ) : <div className="muted small">Nenhuma meta para {year}.</div>}
            {by('observacao').length > 0 && biz === 'grupo' && <div className="small muted" style={{ marginTop: 10 }}>{by('observacao')[0].content} <button className="btn sm ghost edit-btn" title="Editar" onClick={(e) => { e.stopPropagation(); setEditing(by('observacao')[0]); }}>Editar</button></div>}
          </div>
        );

        const swot = by('swot');
        const mapa = by('mapa');
        const extra = swot.length > 0;
        const SWOT_TONE = { 'Forças': '#0f766e', 'Fraquezas': '#e11d48', 'Oportunidades': '#2563eb', 'Ameaças': '#b45309' };

        const Swot = () => (
          <div className="card">
            <div className="card-head"><h2 style={{ margin: 0 }}>Análise SWOT — Grupo G3</h2><button className="btn sm" title="Adicionar" onClick={() => add('swot')}>+</button></div>
            <div className="grid g2">
              {swot.map((q) => (
                <div key={q.id} className="plan-q" style={{ borderTopColor: SWOT_TONE[q.title] || 'var(--brand)' }}>
                  <div className="spread"><strong>{q.title}</strong><button className="btn sm ghost edit-btn" title="Editar" onClick={() => setEditing(q)}>Editar</button></div>
                  <div className="pre small" style={{ marginTop: 4 }}>{q.content}</div>
                </div>
              ))}
            </div>
          </div>
        );

        const Mapa = () => {
          const resumo = mapa.find((m) => m.title === 'Resumo do fluxo');
          const steps = mapa.filter((m) => m !== resumo);
          const main = steps.slice(0, Math.max(0, steps.length - 2));
          const last = steps.slice(-2);
          const Box = ({ m }) => (
            <div className="map-box clickable" title="Clique para editar" onClick={() => setEditing(m)}>
              <strong>{m.title}</strong>
              {m.content && <div className="pre small muted">{m.content}</div>}
            </div>
          );
          return (
            <div className="card">
              <div className="card-head"><h2 style={{ margin: 0 }}>Mapa visual de processos — Grupo G3 ({year})</h2><button className="btn sm" title="Adicionar etapa" onClick={() => add('mapa', { position: (mapa.at(-1)?.position || 0) + 1 })}>+</button></div>
              <div className="map-flow">
                {main.map((m) => <div key={m.id} className="map-step"><Box m={m} /><div className="map-arrow">↓</div></div>)}
                {last.length > 0 && <div className="map-split">{last.map((m) => <Box key={m.id} m={m} />)}</div>}
              </div>
              {resumo && <div className="small muted clickable" style={{ marginTop: 12, cursor: 'pointer' }} onClick={() => setEditing(resumo)}><strong>Resumo do fluxo:</strong> {resumo.content} <span className="edit-btn">Editar</span></div>}
            </div>
          );
        };

        const Text = ({ section, title }) => {
          const it = by(section)[0];
          return (
            <div className="card">
              <div className="card-head"><h2 style={{ margin: 0 }}>{title || SEC[section]}</h2>{it ? <button className="btn sm ghost" onClick={() => setEditing(it)}>Editar</button> : <button className="btn sm" onClick={() => add(section, { title: SEC[section] })}>+</button>}</div>
              {it ? <div className="pre">{it.content || it.title}</div> : <div className="muted small">Nada cadastrado.</div>}
            </div>
          );
        };

        return (
          <div className="stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row">
                <span className="muted">Ano:</span>
                <select style={{ width: 'auto' }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {[2026, 2027, 2028].map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <BizTag value={biz} />
              </div>
              {!empty && (
                <div className="row small muted">
                  <span>Ações concluídas: <strong>{done}/{actionable.length}</strong></span>
                  <span>Metas: <strong>{goalPct}%</strong></span>
                </div>
              )}
            </div>

            {empty && (
              <div className="empty">
                Nenhum planejamento de {BIZ_NAME[biz]} para {year}.{' '}
                <button className="btn sm" onClick={() => add(biz === 'grupo' ? 'direcionamento' : 'funcao')}>Começar</button>
              </div>
            )}

            {!empty && biz === 'grupo' && (
              <>
                <div className="card plan-hero">
                  <div className="small" style={{ textTransform: 'uppercase', letterSpacing: '.08em', opacity: 0.8 }}>Planejamento estratégico {year} · Grupo G3</div>
                  <h2 style={{ margin: '4px 0 8px' }}>{by('direcionamento')[1]?.content || 'Direcionamento do ano'}</h2>
                  <div className="pre">{by('direcionamento')[0]?.content}</div>
                  <div className="row" style={{ marginTop: 8 }}>
                    {by('direcionamento')[1] && <button className="btn sm" onClick={() => setEditing(by('direcionamento')[1])}>Editar lema</button>}
                    {by('direcionamento')[0] && <button className="btn sm" onClick={() => setEditing(by('direcionamento')[0])}>Editar direcionamento</button>}
                  </div>
                </div>
                <div className="grid g3">
                  <Text section="proposito" />
                  <Text section="visao" title={`Visão ${year}`} />
                  <div className="card">
                    <div className="card-head"><h2 style={{ margin: 0 }}>Valores</h2><button className="btn sm" onClick={() => add('valores')}>+</button></div>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                      {by('valores').filter((v) => !v.content).map((v) => <span key={v.id} className="badge clickable" style={{ cursor: 'pointer' }} title="Clique para editar" onClick={() => setEditing(v)}>{v.title}</span>)}
                    </div>
                    {by('valores').filter((v) => v.content).map((v) => <div key={v.id} className="small muted clickable" style={{ marginTop: 10, cursor: 'pointer' }} onClick={() => setEditing(v)}><strong>{v.title}:</strong> {v.content} <button className="btn sm ghost edit-btn" title="Editar" onClick={(e) => { e.stopPropagation(); setEditing(v); }}>Editar</button></div>)}
                  </div>
                </div>
                <div className="grid g2">
                  <Section section="objetivos" items={by('objetivos')} numbered />
                  {by('metas').length ? <Section section="metas" items={by('metas')} title={`Metas gerais ${year}`} /> : <Goals />}
                </div>
                {swot.length > 0 && <Swot />}
                <Quarters />
                <div className="grid g2">
                  <Section section="pilares" items={by('pilares')} numbered />
                  <Section section="kpis" items={by('kpis')} />
                </div>
                {(by('fundadora').length > 0 || by('resultado').length > 0) && (
                  <div className="grid g2">
                    <Section section="fundadora" items={by('fundadora')} title="Organização pessoal da fundadora">
                      {by('direcionamento')[1] && <div className="small" style={{ marginBottom: 6 }}><strong>{by('direcionamento')[1].title}:</strong> {by('direcionamento')[1].content}</div>}
                    </Section>
                    <Section section="resultado" items={by('resultado')} title={`Resultado esperado em dez/${year}`} />
                  </div>
                )}
                {mapa.length > 0 && <Mapa />}
                {(!extra || by('ordem').length > 0 || by('estrutura').length > 0) && (
                  <div className="grid g2">
                    <Section section="ordem" items={by('ordem')} numbered title="Ordem de execução recomendada" />
                    <Section section="estrutura" items={by('estrutura')} />
                  </div>
                )}
                {(!extra || by('final').length > 0) && <Section section="final" items={by('final')} />}
                {extra && by('observacao').length > 0 && <Section section="observacao" items={by('observacao')} title="Anotações" />}
              </>
            )}

            {!empty && biz !== 'grupo' && (
              <>
                <div className="grid g2">
                  <Text section="funcao" />
                  <Text section="posicionamento" />
                </div>
                <div className="grid g2">
                  <Section section="prioridades" items={by('prioridades')} title={`Prioridades ${year}`} />
                  <Goals />
                </div>
                <div className="grid g2">
                  <Section section="responsabilidades" items={by('responsabilidades')} />
                  <div className="stack">
                    <Section section="kpis" items={by('kpis')} />
                    {by('observacao').length > 0 && <Section section="observacao" items={by('observacao')} />}
                    <Section section="final" items={by('final')} title="Onde chegar até o fim do ano" />
                  </div>
                </div>
                {quarters.length > 0 && <Quarters />}
              </>
            )}

            {editing && <EntityForm entity="plan_items" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {editingGoal && <EntityForm entity="goals" initial={editingGoal} onClose={() => setEditingGoal(null)} onSaved={() => { setEditingGoal(null); reload(); }} />}
          </div>
        );
      }}
    </Loading>
  );
}



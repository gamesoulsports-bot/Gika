// Aba "Onboarding do app" (só GFIT): o caminho de quem começa a usar o app GFIT Trainer,
// em 4 etapas — Cadastro e acesso, Treinador, Aluno e Suporte. Cada passo tem o "como fazer" para copiar e enviar.
import { useState } from 'react';
import { data } from '../api.js';
import { useAuth, can } from '../auth.js';
import { EntityForm, Loading, useLoad, useToast } from '../components/ui.jsx';

const SECTIONS = [
  ['cadastro', '🔐', 'Cadastro e acesso', 'Para todo mundo: treinador e aluno.'],
  ['treinador', '🏋️', 'Treinador', 'Do primeiro acesso até publicar o treino.'],
  ['aluno', '📱', 'Aluno', 'Do convite até acompanhar os treinos.'],
  ['suporte', '🛟', 'Suporte', 'Quando algo der errado ou surgir dúvida.'],
];

const asText = (title, steps) => `${title}\n\n${steps.map((s) => `${s.step}. ${s.title}${s.guide ? `\n${s.guide}` : ''}`).join('\n\n')}`;

export default function AppOnboarding() {
  const { user } = useAuth();
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [openId, setOpenId] = useState(null);
  const state = useLoad(() => data.list('app_onboarding', { business: 'gfit' }), []);
  const mayEdit = can(user, 'onboarding', 'editar');
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast(`${what} copiado.`); } catch { toast('Não foi possível copiar.', 'error'); }
  };

  return (
    <Loading state={state}>
      {(rows) => {
        const active = rows.filter((r) => r.active);
        const bySec = (k) => rows.filter((r) => r.section === k).sort((a, b) => (a.step || 0) - (b.step || 0));
        const all = SECTIONS.map(([k, , t]) => asText(t, bySec(k).filter((r) => r.active))).join('\n\n— — —\n\n');
        return (
          <div className="stack">
            <div className="card">
              <div className="spread">
                <div>
                  <h2 style={{ margin: 0 }}>📱 Onboarding do app GFIT Trainer</h2>
                  <p className="muted small" style={{ margin: '4px 0 0' }}>O caminho de quem começa a usar o app, em 4 etapas. Clique num passo para ver o "como fazer", copie para mandar ao treinador ou ao aluno, e ajuste os textos no ✎.</p>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => copy(`Onboarding GFIT Trainer\n\n${all}`, 'Onboarding completo')}>📋 Copiar tudo</button>
                  {mayEdit && <button className="btn sm primary" onClick={() => setEdit({})}>+ Novo passo</button>}
                </div>
              </div>
              <div className="aob-flow">
                {SECTIONS.map(([k, icon, title], i) => (
                  <a key={k} href={`#aob-${k}`} className="aob-chip">
                    <span className="aob-num">{i + 1}</span> {icon} {title} <span className="muted small">({bySec(k).filter((r) => r.active).length})</span>
                  </a>
                ))}
              </div>
              <div className="muted small" style={{ marginTop: 8 }}>{active.length} passos em uso.</div>
            </div>

            <div className="aob-grid">
              {SECTIONS.map(([k, icon, title, sub], i) => {
                const list = bySec(k);
                return (
                  <section key={k} id={`aob-${k}`} className={`card aob-sec aob-${k}`}>
                    <div className="spread">
                      <div>
                        <div className="aob-kicker">Etapa {i + 1}</div>
                        <h3 style={{ margin: 0 }}>{icon} {title}</h3>
                        <div className="muted small">{sub}</div>
                      </div>
                      <div className="row" style={{ gap: 4 }}>
                        <button className="btn sm ghost" title={`Copiar a etapa ${title}`} onClick={() => copy(asText(title, list.filter((r) => r.active)), `Etapa "${title}"`)}>📋</button>
                        {mayEdit && <button className="btn sm ghost" title="Novo passo nesta etapa" onClick={() => setEdit({ section: k, step: list.length + 1 })}>＋</button>}
                      </div>
                    </div>
                    <ol className="aob-steps">
                      {list.map((s) => (
                        <li key={s.id} className={`${s.active ? '' : 'off'} ${openId === s.id ? 'open' : ''}`}>
                          <button type="button" className="aob-step" onClick={() => setOpenId(openId === s.id ? null : s.id)} aria-expanded={openId === s.id}>
                            <span className="aob-n">{s.step}</span>
                            <span className="grow">{s.title}{!s.active && <span className="badge" style={{ marginLeft: 6 }}>pausado</span>}</span>
                            <span className="muted" aria-hidden="true">{openId === s.id ? '▾' : '▸'}</span>
                          </button>
                          {openId === s.id && (
                            <div className="aob-guide">
                              {s.guide ? <div className="pre">{s.guide}</div> : <div className="muted small">Sem passo a passo ainda.</div>}
                              {s.media_url && <a href={s.media_url} target="_blank" rel="noopener noreferrer" className="small">▶ Ver vídeo / print</a>}
                              <div className="row" style={{ gap: 6, marginTop: 8 }}>
                                <button className="btn sm" onClick={() => copy(`${s.title}\n${s.guide || ''}`, 'Passo')}>📋 Copiar</button>
                                {mayEdit && <button className="btn sm" onClick={() => setEdit(s)}>✎ Editar</button>}
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                      {!list.length && <li className="muted small" style={{ listStyle: 'none' }}>Nenhum passo ainda.</li>}
                    </ol>
                  </section>
                );
              })}
            </div>

            {edit && (
              <EntityForm entity="app_onboarding" initial={edit.id ? edit : null} fixed={edit.id ? {} : { business: 'gfit', ...(edit.section ? { section: edit.section, step: edit.step } : {}) }}
                onClose={() => setEdit(null)} onSaved={() => { setEdit(null); state.reload(); }} onDeleted={() => { setEdit(null); state.reload(); }} />
            )}
          </div>
        );
      }}
    </Loading>
  );
}

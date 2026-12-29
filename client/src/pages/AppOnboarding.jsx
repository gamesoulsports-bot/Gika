// Onboarding em 4 etapas, por empresa: app (GFIT), aluno (Gika) e cliente (Game Soul).
// Cada passo tem o "como fazer" para copiar e enviar.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { data } from '../api.js';
import { useAuth, can } from '../auth.js';
import { EntityForm, Loading, useLoad, useToast } from '../components/ui.jsx';

const CONFIG = {
  gfit: {
    title: 'Onboarding do app GFIT Trainer', copyTitle: 'Onboarding GFIT Trainer',
    intro: 'O caminho de quem começa a usar o app, em 4 etapas. Clique num passo para ver o "como fazer", copie para mandar ao treinador ou ao aluno, e ajuste os textos no ✎.',
    sections: [
      ['cadastro', 'Cadastro e acesso', 'Para todo mundo: treinador e aluno.'],
      ['treinador', 'Treinador', 'Do primeiro acesso até publicar o treino.'],
      ['aluno', 'Aluno', 'Do convite até acompanhar os treinos.'],
      ['suporte', 'Suporte', 'Quando algo der errado ou surgir dúvida.'],
    ],
    auto: {
      sub: 'Depois do cadastro, o perfil é identificado e cada um segue o seu fluxo, com 5 e-mails nos primeiros 5 dias.',
      emails: '/crm?aba=comunicacao&tab=onboarding', start: 'Cadastro GFIT', split: ['Identificar o perfil', 'treinador ou aluno'],
      leaves: [['Fluxo do treinador', ['Configurar', 'Cadastrar aluno', 'Publicar treinos']], ['Fluxo do aluno', ['Acessar', 'Localizar', 'Realizar treinos']]],
      timeline: [['Imediato', 'Boas-vindas'], ['Mesmo dia', 'Configure sua conta'], ['2º dia', 'Aprenda a usar a GFIT'], ['3º dia', 'Seu 1º resultado'], ['5º dia', 'Precisa de ajuda? + 20% Game Soul']],
      diffTitle: 'O que muda entre treinador e aluno', diffHead: ['Treinador', 'Aluno'],
      diff: [['Configurar o perfil profissional', 'Acessar a conta'], ['Cadastrar ou convidar alunos', 'Localizar o treino'], ['Criar e publicar treinos', 'Assistir aos vídeos'], ['Organizar sua rotina na GFIT', 'Consultar as orientações']],
    },
    gifts: ['Brindes e fidelidade', 'Presentes para quem continua com a GFIT. Os itens do kit vêm da Game Soul.'],
  },
  gika: {
    title: 'Onboarding do aluno — Gika Treinadora', copyTitle: 'Onboarding do aluno Gika',
    intro: 'A jornada do aluno do primeiro contato até a renovação, em 4 etapas. Clique num passo para ver o "como fazer", copie para mandar ao aluno, e ajuste os textos no ✎.',
    sections: [
      ['entrada', 'Entrada no programa', 'Cadastro, contrato, pagamento e acesso ao app.'],
      ['diagnostico', 'Diagnóstico e planejamento', 'Anamnese, avaliação, classificação e plano do ciclo.'],
      ['acompanhamento', 'Execução e acompanhamento', 'Treinos, check-ins e ajustes.'],
      ['renovacao', 'Reavaliação e renovação', 'Comparar resultados e planejar o próximo ciclo.'],
    ],
    auto: {
      sub: 'Depois da matrícula, a modalidade é identificada e o aluno segue o seu fluxo, com 5 mensagens no primeiro mês.',
      emails: '/onboarding?empresa=gika&so=1&aba=clientes', start: 'Matrícula Gika', split: ['Identificar a modalidade', 'presencial ou online'],
      leaves: [['Fluxo presencial', ['Avaliação presencial', 'Agendar as aulas', 'Treinar com a Gika']], ['Fluxo online', ['Avaliação', 'Treino no app', 'Check-ins']]],
      timeline: [['Imediato', 'Boas-vindas'], ['Mesmo dia', 'Responda a anamnese'], ['2º dia', 'Agende sua avaliação'], ['7º dia', 'Como foi a primeira semana?'], ['30º dia', 'Primeiro check-in mensal']],
      diffTitle: 'O que muda entre presencial e online', diffHead: ['Presencial', 'Online'],
      diff: [['Avaliação no estúdio', 'Avaliação por vídeo e fotos'], ['Aulas 2, 3 ou 4 vezes por semana', 'Treino no app com vídeos'], ['Ajustes durante a aula', 'Ajustes pelo check-in'], ['Reposição de aulas pelo plano', 'Retorno em até 48h no check-in']],
    },
    gifts: ['Fidelidade', 'Reconhecimento para quem continua treinando com a Gika.'],
  },
  gamesoul: {
    title: 'Onboarding do cliente — Game Soul Sports', copyTitle: 'Onboarding do cliente Game Soul',
    intro: 'A jornada do cliente da compra ao pós-venda, em 4 etapas. Clique num passo para ver o "como fazer", copie para mandar ao cliente, e ajuste os textos no ✎.',
    sections: [
      ['compra', 'Compra e pagamento', 'Do pedido até o pagamento aprovado.'],
      ['envio', 'Separação e envio', 'Conferir, embalar, postar e enviar o rastreio.'],
      ['entrega', 'Entrega e pós-venda', 'Acompanhar a entrega, avaliação e recompra.'],
      ['suporte', 'Troca, devolução e suporte', 'Quando o cliente precisa de ajuda.'],
    ],
    auto: {
      sub: 'Depois do pedido, o canal é identificado e o cliente segue o seu fluxo, com 5 mensagens até a recompra.',
      emails: '/onboarding?empresa=gamesoul&so=1&aba=clientes', start: 'Pedido Game Soul', split: ['Identificar o canal', 'loja própria ou marketplace'],
      leaves: [['Loja, Instagram e WhatsApp', ['Confirmar pagamento', 'Enviar rastreio', 'Pedir avaliação e cupom']], ['Marketplace', ['Seguir as regras do canal', 'Atualizar o status', 'Responder no canal']]],
      timeline: [['Imediato', 'Pedido confirmado'], ['1º dia útil', 'Pedido enviado + rastreio'], ['Na entrega', 'Chegou! Dicas de uso'], ['7º dia', 'Avalie sua compra'], ['30º dia', 'Cupom para a próxima compra']],
      diffTitle: 'O que muda entre loja própria e marketplace', diffHead: ['Loja própria', 'Marketplace'],
      diff: [['Mensagens pelo WhatsApp e e-mail', 'Mensagens só pelo chat do canal'], ['Rastreio enviado pela equipe', 'Rastreio atualizado no canal'], ['Cupom de recompra', 'Avaliação no canal'], ['Troca direto com a Game Soul', 'Troca pelas regras do canal']],
    },
    gifts: ['Fidelidade e recompra', 'Benefícios para quem volta a comprar.'],
  },
};

// Fluxo da automação do onboarding (folha da dona): cadastro → perfil → fluxo do treinador ou do aluno.
function AutomationFlow({ cfg }) {
  const a = cfg.auto;
  return (
    <div className="card aob-auto">
      <div className="spread">
        <div>
          <h2 style={{ margin: 0 }}>Automação do onboarding</h2>
          <p className="muted small" style={{ margin: '4px 0 0' }}>{a.sub}</p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Link className="btn sm" to={a.emails}>Ver os e-mails</Link>
          <Link className="btn sm" to="/automacoes">Ligar a automação</Link>
        </div>
      </div>
      <div className="aob-tree">
        <div className="aob-node">{a.start}</div>
        <div className="aob-arrow" aria-hidden="true">↓</div>
        <div className="aob-node">{a.split[0]}<span>{a.split[1]}</span></div>
        <div className="aob-branch">
          {a.leaves.map(([t, items]) => <div key={t} className="aob-leaf"><strong>{t}</strong><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
        </div>
      </div>
      <div className="aob-two">
        <div>
          <h3 className="aob-h">As {a.timeline.length} mensagens</h3>
          <ol className="aob-time">
            {a.timeline.map(([when, what], i) => <li key={i}><span className="aob-when">Mensagem {i + 1} · {when}</span>{what}</li>)}
          </ol>
        </div>
        <div>
          <h3 className="aob-h">{a.diffTitle}</h3>
          <table className="table aob-diff">
            <thead><tr><th>{a.diffHead[0]}</th><th>{a.diffHead[1]}</th></tr></thead>
            <tbody>{a.diff.map(([t, a]) => <tr key={t}><td>{t}</td><td>{a}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const asText = (title, steps) => `${title}\n\n${steps.map((s) => `${s.step}. ${s.title}${s.guide ? `\n${s.guide}` : ''}`).join('\n\n')}`;

export default function AppOnboarding({ business = 'gfit' }) {
  const cfg = CONFIG[business] || CONFIG.gfit;
  const SECTIONS = cfg.sections;
  const { user } = useAuth();
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [openId, setOpenId] = useState(null);
  const state = useLoad(() => data.list('app_onboarding', { business }), [business]);
  const mayEdit = can(user, 'onboarding', 'editar');
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast(`${what} copiado.`); } catch { toast('Não foi possível copiar.', 'error'); }
  };

  return (
    <Loading state={state}>
      {(rows) => {
        const active = rows.filter((r) => r.active && r.section !== 'brinde');
        const bySec = (k) => rows.filter((r) => r.section === k).sort((a, b) => (a.step || 0) - (b.step || 0));
        const all = SECTIONS.map(([k, t]) => asText(t, bySec(k).filter((r) => r.active))).join('\n\n— — —\n\n');
        return (
          <div className="stack">
            <div className="card">
              <div className="spread">
                <div>
                  <h2 style={{ margin: 0 }}>{cfg.title}</h2>
                  <p className="muted small" style={{ margin: '4px 0 0' }}>{cfg.intro}</p>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => copy(`${cfg.copyTitle}\n\n${all}`, 'Onboarding completo')}>Copiar tudo</button>
                  {mayEdit && <button className="btn sm primary" onClick={() => setEdit({})}>+ Novo passo</button>}
                </div>
              </div>
              <div className="aob-flow">
                {SECTIONS.map(([k, title], i) => (
                  <a key={k} href={`#aob-${k}`} className="aob-chip">
                    <span className="aob-num">{i + 1}</span> {title} <span className="muted small">({bySec(k).filter((r) => r.active).length})</span>
                  </a>
                ))}
              </div>
              <div className="muted small" style={{ marginTop: 8 }}>{active.length} passos em uso.</div>
            </div>

            <AutomationFlow cfg={cfg} />
            <div className="aob-grid">
              {SECTIONS.map(([k, title, sub], i) => {
                const list = bySec(k);
                return (
                  <section key={k} id={`aob-${k}`} className={`card aob-sec aob-${k}`}>
                    <div className="spread">
                      <div>
                        <div className="aob-kicker">Etapa {i + 1}</div>
                        <h3 style={{ margin: 0 }}>{title}</h3>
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
                                <button className="btn sm" onClick={() => copy(`${s.title}\n${s.guide || ''}`, 'Passo')}>Copiar</button>
                                {mayEdit && <button className="btn sm" onClick={() => setEdit(s)}>Editar</button>}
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

            <div className="card aob-gift">
              <div className="spread">
                <div>
                  <h3 style={{ margin: 0 }}>{cfg.gifts[0]}</h3>
                  <div className="muted small">{cfg.gifts[1]}</div>
                </div>
                {mayEdit && <button className="btn sm ghost" title="Novo brinde" onClick={() => setEdit({ section: 'brinde', step: bySec('brinde').length + 1 })}>＋</button>}
              </div>
              <div className="aob-gifts">
                {bySec('brinde').map((g) => (
                  <div key={g.id} className={`aob-giftcard ${g.active ? '' : 'off'}`}>
                    <div className="spread"><strong>{g.title}</strong>{mayEdit && <button className="btn sm ghost" title="Editar" onClick={() => setEdit(g)}>Editar</button>}</div>
                    {g.guide && <div className="pre small muted">{g.guide}</div>}
                  </div>
                ))}
                {!bySec('brinde').length && <div className="muted small">Nenhum brinde cadastrado.</div>}
              </div>
            </div>

            {edit && (
              <EntityForm entity="app_onboarding" initial={edit.id ? edit : null} fixed={edit.id ? {} : { business, ...(edit.section ? { section: edit.section, step: edit.step } : {}) }}
                onClose={() => setEdit(null)} onSaved={() => { setEdit(null); state.reload(); }} onDeleted={() => { setEdit(null); state.reload(); }} />
            )}
          </div>
        );
      }}
    </Loading>
  );
}

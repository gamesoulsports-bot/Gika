// Programas de serviço da Gika Treinadora: uma metodologia, três aplicações.
import { createContext, useContext, useState } from 'react';
import { ENTITIES, optionLabel } from '@shared/schema.js';
import { api, data } from '../api.js';
import { EntityForm, EntityTable, Loading, Modal, Tabs, useLoad, useToast, Ic } from '../components/ui.jsx';

const F = Object.fromEntries(ENTITIES.service_programs.fields.map((f) => [f.name, f]));
const SF = Object.fromEntries(ENTITIES.program_steps.fields.map((f) => [f.name, f]));
const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);

const JOURNEY = [
  ['Entrada no programa', 'Cadastro, contrato, pagamento e acesso ao aplicativo.'],
  ['Diagnóstico inicial', 'Anamnese, avaliação física, postural e funcional.'],
  ['Classificação', 'Identificação do nível, objetivo e necessidades prioritárias.'],
  ['Planejamento', 'Definição do ciclo, frequência e estratégia de treinamento.'],
  ['Execução', 'Aplicação do treinamento presencial ou online.'],
  ['Acompanhamento', 'Controle de frequência, percepção, evolução e ajustes.'],
  ['Reavaliação', 'Comparação dos resultados com a avaliação inicial.'],
  ['Renovação', 'Apresentação da evolução e planejamento do próximo ciclo.'],
];
const PHASES = [
  ['Semanas 1–3', 'Adaptação', ['Aprendizagem dos movimentos', 'Controle motor', 'Ajuste de intensidade', 'Desenvolvimento da base']],
  ['Semanas 4–6', 'Desenvolvimento', ['Evolução do volume', 'Desenvolvimento de força', 'Ampliação das capacidades físicas']],
  ['Semanas 7–9', 'Progressão', ['Aumento progressivo da demanda', 'Exercícios mais complexos quando indicados', 'Estímulos específicos ao objetivo']],
  ['Semanas 10–12', 'Consolidação', ['Consolidação dos ganhos', 'Ajuste de carga', 'Reavaliação e planejamento seguinte']],
];
const FIXED = [
  ['Metodologia', 'Objetivo'], ['Etapas do programa', 'Necessidades'], ['Duração dos ciclos', 'Nível de treinamento'], ['Tipos de avaliação', 'Resultados da avaliação'],
  ['Biblioteca de exercícios', 'Escolha dos exercícios'], ['Modelos de treino', 'Cargas e volumes'], ['Critérios de progressão', 'Ritmo de evolução'],
  ['Frequência de acompanhamento', 'Disponibilidade'], ['Regras de atendimento', 'Restrições e adaptações'], ['Modelo de comunicação', 'Feedback individual'],
];
const EVAL = [
  ['Anamnese', '✓', '✓', '✓'], ['Avaliação postural', '✓', '✓', '✓'], ['Qualidade do movimento', '✓', '✓', '✓'],
  ['Composição corporal', 'Conforme objetivo', 'Conforme objetivo', 'Conforme objetivo'], ['Perimetria', 'Conforme objetivo', 'Conforme objetivo', 'Conforme objetivo'],
  ['Testes de força', 'Básicos', '✓', '✓'], ['Testes de potência', 'Conforme necessidade', '✓', '✓'], ['Testes de salto', 'Conforme necessidade', 'Conforme necessidade', '✓'],
  ['Velocidade', 'Quando indicada', 'Quando indicada', '✓'], ['Mudança de direção', 'Quando indicada', 'Quando indicada', '✓'],
  ['Histórico de lesões', '✓', '✓', '✓'], ['Percepção do aluno', '✓', '✓', '✓'],
];
const REPORT = ['Situação inicial', 'Objetivo estabelecido', 'Indicadores acompanhados', 'Resultados atuais', 'Comparativo de evolução', 'Pontos que melhoraram', 'Pontos que precisam de atenção', 'Próxima etapa do programa'];
const SCRIPT = [
  ['Entender', 'Me conta um pouco sobre o seu objetivo. O que você gostaria de melhorar no seu corpo ou no seu desempenho?'],
  ['Identificar', 'Hoje você já pratica alguma atividade física ou está buscando retomar os treinos?'],
  ['Direcionar', 'Pelo que você está me contando, o programa Corpo Forte e Sem Dor pode ser uma opção. Ele foi pensado para desenvolver força, melhorar a qualidade dos movimentos e proporcionar mais autonomia no dia a dia.'],
  ['Apresentar o serviço', 'O acompanhamento começa com uma avaliação individual. A partir dela, organizamos seu planejamento, seu treinamento e as etapas de evolução.'],
  ['Apresentar a modalidade', 'Esse programa pode ser realizado presencialmente ou por consultoria online. A frequência e o formato serão definidos de acordo com sua necessidade e disponibilidade.'],
  ['Apresentar o investimento', 'O investimento depende da modalidade e da frequência escolhidas. Vou te apresentar as opções disponíveis para o seu acompanhamento.'],
];
const KPIS = [
  ['Tempo de elaboração', 'Quanto tempo você economiza'], ['Alunos por programa', 'Qual programa tem maior demanda'], ['Taxa de adesão', 'Se o aluno segue o planejamento'],
  ['Evolução física', 'Se a metodologia funciona'], ['Renovação', 'Se o aluno continua'], ['Cancelamento', 'Onde existem falhas'], ['Ticket médio', 'Quanto cada aluno gera de receita'],
  ['Receita por hora', 'Quanto seu tempo gera financeiramente'], ['Horas administrativas', 'Quanto tempo você deixa de gastar na operação'],
];
const CHANGE = [
  ['Quantidade de aulas', 'Jornada de acompanhamento'], ['Treino criado individualmente do zero', 'Modelos-base personalizados'], ['Avaliação sem estrutura única', 'Protocolo definido'],
  ['Atendimento dependente de você', 'Metodologia documentada'], ['Renovação por vencimento', 'Renovação por evolução'], ['Venda de tempo', 'Venda de serviço estruturado'],
  ['Conhecimento centralizado', 'Conhecimento replicável'], ['Crescimento pela agenda', 'Crescimento pela capacidade operacional'],
];

// Seções editáveis: o texto padrão vem acima; o que você editar fica salvo no sistema.
const DEFAULTS = { journey: JOURNEY, phases: PHASES, fixed: FIXED, eval: EVAL, report: REPORT.map((x) => [x]), script: SCRIPT, change: CHANGE, kpis: KPIS };
const HINT = {
  journey: 'Uma etapa por linha: Título | Descrição',
  phases: 'Uma fase por linha: Semanas | Nome | item; item; item',
  fixed: 'Uma linha por par: Preestabelecido | Individualizado',
  eval: 'Uma avaliação por linha: Avaliação | Corpo forte | Força e performance | Performance esportiva',
  report: 'Um item do relatório por linha',
  script: 'Uma etapa por linha: Nome da etapa | Mensagem',
  change: 'Uma linha por par: Hoje | Futuro',
  kpis: 'Um indicador por linha: Indicador | O que queremos entender',
};
const Ctx = createContext(null);
const toText = (rows) => rows.map((r) => r.map((c) => (Array.isArray(c) ? c.join('; ') : c)).join(' | ')).join('\n');
const fromText = (key, txt) => txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const cols = l.split('|').map((x) => x.trim());
  if (key === 'phases') return [cols[0] || '', cols[1] || '', String(cols[2] || '').split(';').map((x) => x.trim()).filter(Boolean)];
  return cols;
});
function useSection(key) {
  const ctx = useContext(Ctx);
  return ctx?.content?.[key] || DEFAULTS[key];
}
function EditBtn({ k, title }) {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  return <button className="btn sm ghost" onClick={() => ctx.edit(k, title)} title={`Editar ${title}`}>Editar</button>;
}
function SectionEditor({ k, title, rows, custom, onClose, onSaved }) {
  const toast = useToast();
  const [txt, setTxt] = useState(toText(rows));
  const save = async (value) => {
    try { const d = await api(`/metodologia/${k}`, { method: 'PUT', body: { rows: value } }); toast(value === null ? 'Texto padrão restaurado.' : 'Salvo.'); onSaved(d); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Modal title={`Editar: ${title}`} onClose={onClose} wide footer={
      <div className="row" style={{ justifyContent: 'space-between', width: '100%' }}>
        {custom ? <button className="btn ghost" onClick={() => { if (window.confirm('Voltar ao texto padrão desta seção?')) save(null); }}>Restaurar padrão</button> : <span />}
        <div className="row"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={() => save(fromText(k, txt))}>Salvar</button></div>
      </div>
    }>
      <div className="small muted" style={{ marginBottom: 6 }}>{HINT[k]}</div>
      <textarea className="sp-editor" rows={Math.min(22, Math.max(8, rows.length + 3))} value={txt} onChange={(e) => setTxt(e.target.value)} />
    </Modal>
  );
}

export default function ServicePrograms() {
  const [content, setContent] = useState(null);
  const [editing, setEditing] = useState(null);
  const st = useLoad(() => api('/metodologia').then((d) => { setContent(d); return d; }), []);
  const ctx = { content: content || st.data, edit: (k, title) => setEditing({ k, title }) };
  return (
    <Ctx.Provider value={ctx}>
      <ServiceProgramsInner />
      {editing && <SectionEditor k={editing.k} title={editing.title} rows={ctx.content?.[editing.k] || DEFAULTS[editing.k]} custom={!!ctx.content?.[editing.k]} onClose={() => setEditing(null)} onSaved={(d) => { setContent(d); setEditing(null); }} />}
    </Ctx.Provider>
  );
}

function ServiceProgramsInner() {
  const [tab, setTab] = useState('fichas');
  return (
    <div className="stack sp">
      <div className="card sp-hero">
        <div className="sp-kicker">Gika Treinadora · metodologia própria de treinamento</div>
        <h2 style={{ margin: '2px 0 4px' }}>Uma metodologia, três programas</h2>
        <div className="muted">Mesma avaliação, acompanhamento, evolução e reavaliação. O <strong>programa</strong> é a estratégia; a <strong>modalidade</strong> (presencial, online ou híbrido) é a forma de entrega. Você encaixa o aluno no programa certo e personaliza a aplicação.</div>
      </div>
      <Tabs tabs={[['fichas', 'Fichas dos programas'], ['jornada', 'Jornada e ciclo'], ['modelos', 'Modelos-base'], ['avaliacoes', 'Avaliações'], ['comercial', 'Comercial'], ['implantacao', 'Implantação'], ['indicadores', 'Indicadores']]} value={tab} onChange={setTab} />
      {tab === 'fichas' && <Fichas />}
      {tab === 'jornada' && <Journey />}
      {tab === 'modelos' && (
        <div className="stack">
          <div className="card small muted">Em vez de criar centenas de treinos, você cria <strong>modelos-base por programa, nível e objetivo</strong> (9 no início). Cada modelo pode ter Treino A, B, C (e D), aquecimento, preparação neuromuscular, parte principal, complementares, progressões, regressões e critérios de evolução. Clique num modelo para escrever a estrutura dele.</div>
          <EntityTable entity="program_models" createLabel="Novo modelo-base" />
        </div>
      )}
      {tab === 'avaliacoes' && <Evaluations />}
      {tab === 'comercial' && <Commercial />}
      {tab === 'implantacao' && <Steps />}
      {tab === 'indicadores' && <Indicators />}
    </div>
  );
}

const STATUS_TONE = { ideia: '', construcao: 'warn', validando: 'info', ativo: 'ok' };
function Fichas() {
  const [rk, setRk] = useState(0);
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => Promise.all([data.list('service_programs'), data.list('programs'), data.list('students', { status: 'ativo' })]), [rk]);
  return (
    <Loading state={state}>
      {([progs, plans, students]) => {
        const cur = progs.find((p) => p.id === open) || null;
        return (
          <div className="stack">
            <div className="sp-progs">
              {progs.map((p) => {
                const linked = plans.filter((pl) => pl.service_program_id === p.id);
                const alunos = students.filter((s) => linked.some((pl) => pl.id === s.program_id)).length;
                return (
                  <button key={p.id} className={`sp-prog ${open === p.id ? 'on' : ''}`} onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <div className="sp-prog-top"><span className="sp-num">Programa {String(p.number || '').padStart(2, '0')}</span><span className={`sp-st ${STATUS_TONE[p.status] || ''}`}>{optionLabel(F.status.options, p.status)}</span></div>
                    <div className="sp-prog-name">{p.name}</div>
                    <div className="sp-prog-obj">{p.objective}</div>
                    <div className="sp-prog-foot"><span>{p.priority ? `Prioridade: ${optionLabel(F.priority.options, p.priority).toLowerCase()}` : ''}</span><span>{linked.length} plano(s) · {alunos} aluno(s)</span></div>
                  </button>
                );
              })}
            </div>
            {cur ? <Ficha p={cur} plans={plans.filter((pl) => pl.service_program_id === cur.id)} onEdit={() => setEditing(cur)} /> : <div className="card empty">Clique num programa para ver a ficha oficial completa.</div>}
            <div className="row"><button className="btn" onClick={() => setEditing({ number: progs.length + 1 })}>+ Novo programa de serviço</button></div>
            {editing && <EntityForm entity="service_programs" initial={editing.id ? editing : null} fixed={editing.id ? {} : { number: editing.number }} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} onDeleted={() => { setEditing(null); setOpen(null); setRk((x) => x + 1); }} />}
          </div>
        );
      }}
    </Loading>
  );
}

function Ficha({ p, plans, onEdit }) {
  const block = (label, value, list = true) => {
    const items = list ? lines(value) : [];
    if (list ? !items.length : !value) return <div className="sp-f"><div className="sp-f-l">{label}</div><div className="sp-f-empty">A definir</div></div>;
    return <div className="sp-f"><div className="sp-f-l">{label}</div>{list ? <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul> : <div className="sp-f-v">{value}</div>}</div>;
  };
  return (
    <div className="card sp-ficha">
      <div className="spread">
        <div>
          <div className="sp-kicker">Gika Treinadora — Programa {String(p.number || '').padStart(2, '0')} · ficha oficial</div>
          <h2 style={{ margin: '2px 0 0' }}>{p.name}</h2>
        </div>
        <button className="btn" onClick={onEdit}>Editar ficha</button>
      </div>
      {(p.is_not || p.is_text) && (
        <div className="sp-isnot">
          {p.is_not && <div><span>Não é</span>{p.is_not}</div>}
          {p.is_text && <div className="is"><span>É</span>{p.is_text}</div>}
        </div>
      )}
      <div className="sp-grid">
        {block('Objetivo / propósito', p.objective, false)}
        {block('Público-alvo', p.audience)}
        {block('Critérios de entrada', p.entry, false)}
        {block('Duração', p.duration, false)}
        {block('O que o aluno compra', p.buys)}
        {block('Entregas', p.deliveries)}
        {block('Avaliações', p.evaluations)}
        {block('Metodologia / etapas', p.methodology)}
        {block('Modalidades e frequência', p.modalities)}
        {block('Acompanhamento', p.follow_up, false)}
        {block('Reavaliação', p.reassessment, false)}
        {block('Limites do serviço', p.limits, false)}
        {block('Indicadores', p.indicators)}
        {block('Valor conforme modalidade', p.price_note, false)}
        {block('Resultado esperado', p.expected, false)}
        {block('Renovação / próxima etapa', p.next_step, false)}
      </div>
      {p.care && <div className="sp-care">{p.care}</div>}
      <div className="small muted" style={{ marginTop: 10 }}>
        Planos ligados a este programa: {plans.length ? plans.map((pl) => pl.name).join(', ') : 'nenhum ainda (edite um plano na aba Planos e valores e escolha o programa de serviço).'}
      </div>
    </div>
  );
}

function Journey() {
  const JOURNEY = useSection('journey'); const PHASES = useSection('phases'); const FIXED = useSection('fixed');
  return (
    <div className="stack">
      <div className="card">
        <div className="spread"><h3 style={{ margin: 0 }}>Jornada padrão do aluno</h3><EditBtn k="journey" title="Jornada padrão do aluno" /></div>
        <div className="small muted" style={{ marginBottom: 10 }}>Independentemente do programa, todo aluno percorre o mesmo caminho.</div>
        <div className="sp-journey">
          {JOURNEY.map(([t, d], i) => <div key={`${t}${i}`} className="sp-step"><span className="sp-step-n">{String(i + 1).padStart(2, '0')}</span><strong>{t}</strong><span>{d}</span></div>)}
        </div>
      </div>
      <div className="card">
        <div className="spread" style={{ marginBottom: 10 }}><h3 style={{ margin: 0 }}>Modelo de ciclo — 12 semanas</h3><EditBtn k="phases" title="Modelo de ciclo" /></div>
        <div className="sp-phases">
          {PHASES.map(([w, t, items], i) => (
            <div key={`${t}${i}`} className={`sp-phase ph${i % 4}`}><div className="sp-phase-w">{w}</div><strong>{t}</strong><ul>{(items || []).map((x) => <li key={x}>{x}</li>)}</ul></div>
          ))}
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>As fases são uma referência organizacional, não uma periodização obrigatória: ajuste conforme a resposta individual do aluno.</div>
      </div>
      <div className="card">
        <div className="spread" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>O que é preestabelecido e o que é individualizado</h3><EditBtn k="fixed" title="Preestabelecido × individualizado" /></div>
        <table className="table sp-table"><thead><tr><th>Preestabelecido pela Gika</th><th>Individualizado para o aluno</th></tr></thead>
          <tbody>{FIXED.map(([a, b], i) => <tr key={`${a}${i}`}><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
        <div className="small muted" style={{ marginTop: 8 }}>Você não precisa inventar um novo serviço a cada matrícula: encaixa o aluno no programa correto e personaliza a aplicação.</div>
      </div>
    </div>
  );
}

function Evaluations() {
  const EVAL = useSection('eval'); const REPORT = useSection('report').map((r) => r[0]);
  return (
    <div className="stack">
      <div className="card">
        <div className="spread" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>Avaliações de cada programa</h3><EditBtn k="eval" title="Avaliações de cada programa" /></div>
        <table className="table sp-table"><thead><tr><th>Avaliação</th><th>Corpo forte</th><th>Força e performance</th><th>Performance esportiva</th></tr></thead>
          <tbody>{EVAL.map((r, j) => <tr key={`${r[0]}${j}`}>{r.map((c, i) => <td key={i} className={c === '✓' ? 'sp-yes' : ''}>{c}</td>)}</tr>)}</tbody></table>
      </div>
      <div className="card">
        <div className="spread" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>Entrega ao aluno: relatório de evolução</h3><EditBtn k="report" title="Relatório de evolução" /></div>
        <div className="sp-chips">{REPORT.map((x) => <span key={x}>{x}</span>)}</div>
        <div className="small muted" style={{ marginTop: 8 }}>O resumo da evolução em PDF já está na ficha de cada aluno, em Acompanhamento e evolução.</div>
      </div>
    </div>
  );
}

function Commercial() {
  const toast = useToast();
  const SCRIPT = useSection('script'); const CHANGE = useSection('change');
  const all = SCRIPT.map(([, t]) => t).join('\n\n');
  return (
    <div className="stack">
      <div className="card">
        <div className="spread"><h3 style={{ margin: 0 }}>Roteiro de atendimento pelo WhatsApp</h3><div className="row"><EditBtn k="script" title="Roteiro de atendimento" /><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(all); toast('Roteiro copiado'); }}>Copiar tudo</button></div></div>
        <div className="small muted" style={{ margin: '4px 0 10px' }}>A conversa começa pelo objetivo, não por "quantas vezes por semana".</div>
        <div className="sp-script">
          {SCRIPT.map(([t, m], i) => (
            <div key={`${t}${i}`} className="sp-msg">
              <div className="sp-msg-h"><span>Etapa {i + 1} — {t}</span><button className="pf-ic" title="Copiar" onClick={() => { navigator.clipboard?.writeText(m); toast('Copiado'); }}><Ic n="copy" /></button></div>
              <div className="sp-bubble">{m}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="spread" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>O que muda no negócio</h3><EditBtn k="change" title="O que muda no negócio" /></div>
        <table className="table sp-table"><thead><tr><th>Hoje: venda de atendimento</th><th>Futuro: venda de programa</th></tr></thead>
          <tbody>{CHANGE.map(([a, b], i) => <tr key={`${a}${i}`}><td>{a}</td><td><strong>{b}</strong></td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

function Steps() {
  const toast = useToast();
  const [rk, setRk] = useState(0);
  const [adding, setAdding] = useState(null);
  const [text, setText] = useState('');
  const state = useLoad(() => data.list('program_steps'), [rk]);
  const toggle = async (s) => { try { await data.update('program_steps', s.id, { ...s, done: !s.done }); setRk((x) => x + 1); } catch (e) { toast(e.message, 'error'); } };
  const ren = async (s) => { const t = window.prompt('Editar item', s.text); if (!t || !t.trim() || t.trim() === s.text) return; try { await data.update('program_steps', s.id, { ...s, text: t.trim() }); setRk((x) => x + 1); } catch (e) { toast(e.message, 'error'); } };
  const del = async (s) => { if (!window.confirm(`Apagar "${s.text}"?`)) return; await data.remove('program_steps', s.id).catch((e) => toast(e.message, 'error')); setRk((x) => x + 1); };
  const add = async (e, stage, n) => { e.preventDefault(); if (!text.trim()) return; try { await data.create('program_steps', { stage, text: text.trim(), position: n, done: false }); setText(''); setAdding(null); setRk((x) => x + 1); } catch (er) { toast(er.message, 'error'); } };
  return (
    <Loading state={state}>
      {(rows) => {
        const done = rows.filter((r) => r.done).length;
        return (
          <div className="stack">
            <div className="card">
              <div className="spread"><h3 style={{ margin: 0 }}>Construir por etapas, sem se sobrecarregar</h3><span className="small muted">{done} de {rows.length} feitos</span></div>
              <div className="pf-bar" style={{ marginTop: 8 }}><i style={{ width: `${rows.length ? Math.round((done / rows.length) * 100) : 0}%` }} /></div>
              <div className="small muted" style={{ marginTop: 6 }}>Comece com 3 programas, 9 modelos-base e uma jornada única. Construa e valide o Programa 01 antes dos outros.</div>
            </div>
            <div className="sp-stages">
              {SF.stage.options.map(([k, label]) => {
                const list = rows.filter((r) => String(r.stage) === k);
                const ok = list.filter((r) => r.done).length;
                return (
                  <div key={k} className="card sp-stage">
                    <div className="spread"><strong>{label}</strong><span className={`sp-st ${list.length && ok === list.length ? 'ok' : ''}`}>{ok}/{list.length}</span></div>
                    {list.map((s) => (
                      <div key={s.id} className={`sp-check ${s.done ? 'done' : ''}`}>
                        <button className={`pf-cb ${s.done ? 'on' : ''}`} onClick={() => toggle(s)} aria-label={s.done ? 'Desfazer' : 'Marcar como feito'}>{s.done ? '✓' : ''}</button>
                        <span className="grow">{s.text}</span>
                        <button className="pf-ic sp-del" title="Editar" onClick={() => ren(s)}>Editar</button>
                        <button className="pf-ic sp-del" title="Apagar" onClick={() => del(s)}>Excluir</button>
                      </div>
                    ))}
                    {adding === k ? (
                      <form className="row" style={{ marginTop: 6 }} onSubmit={(e) => add(e, k, list.length)}><input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Novo item" style={{ flex: 1 }} /><button className="btn sm primary">Salvar</button></form>
                    ) : <button className="linkish small" style={{ marginTop: 6 }} onClick={() => { setAdding(k); setText(''); }}>+ item</button>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      }}
    </Loading>
  );
}

function Indicators() {
  const KPIS = useSection('kpis');
  return (
    <div className="card">
      <div className="spread" style={{ marginBottom: 8 }}><h3 style={{ margin: 0 }}>O que medir para saber se está funcionando</h3><EditBtn k="kpis" title="Indicadores" /></div>
      <table className="table sp-table"><thead><tr><th>Indicador</th><th>O que queremos entender</th></tr></thead>
        <tbody>{KPIS.map(([a, b], i) => <tr key={`${a}${i}`}><td><strong>{a}</strong></td><td>{b}</td></tr>)}</tbody></table>
      <div className="small muted" style={{ marginTop: 8 }}>Principalmente receita por hora de trabalho e tempo administrativo: o objetivo não é só ter mais alunos, mas melhorar a eficiência da Gika. O ticket médio já aparece no Financeiro.</div>
    </div>
  );
}

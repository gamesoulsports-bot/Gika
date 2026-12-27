// Agentes de IA do Escritório 360.
// Cada agente é um assistente (Claude) com foco em uma área. Ele consulta os dados do sistema
// por ferramentas somente leitura, respeitando as permissões do usuário, e pode criar tarefas.
import Anthropic from '@anthropic-ai/sdk';
import { db, audit } from './db.js';
import { HttpError } from './errors.js';
import { ENTITIES, BUSINESSES, MODULES } from '../shared/schema.js';
import { canAccess } from './auth.js';
import { encrypt, decrypt } from './vault.js';
import { syncFeed } from './calendar.js';
import { status as msgStatus } from './messaging.js';
import { listWeekly, addWeekly, setWeeklyDone, removeWeekly, DAYS, DAY_LABEL, PRIORITIES, PRIORITY_LABEL, weekStart } from './weekly.js';
import { weeklyReport, reportText } from './weekly-report.js';
import { focusOf, addFocus, setFocusDone, notesOf, addNote } from './focus.js';

export const MODEL = 'claude-sonnet-5-5';
const MAX_STEPS = 8;
const MAX_MESSAGES = 60;
const HIDDEN_TYPES = new Set(['secret', 'file']);
const HEALTH = new Set(['anamneses', 'assessments', 'checkins', 'progress']);
const HIDDEN_FIELDS = { students: new Set(['technical_notes']) }; // observações técnicas podem conter dados de saúde
const hiddenField = (ent, f) => HIDDEN_TYPES.has(f.type) || HIDDEN_FIELDS[ent]?.has(f.name);

const BASE = `Você é um agente de IA do "Ecossistema Gika 360", o escritório virtual do grupo que reúne três empresas:
- Gika Treinadora (grupo/gika): consultoria e treinamento personalizado, alunos, avaliações, programas.
- GFIT (gfit): aplicativo de treino para personal trainers e seus alunos (assinantes, funil comercial, roadmap do produto).
- Game Soul Sports (gamesoul): loja de produtos esportivos (produtos, estoque, pedidos por canal).
"pessoal" são assuntos pessoais da dona. "grupo" é o que vale para todas as empresas.

Como trabalhar:
- Responda sempre em português do Brasil, de forma direta e prática, como um sócio experiente.
- Antes de afirmar números, consulte os dados com as ferramentas. Nunca invente dados; se algo não estiver cadastrado, diga isso e sugira o que cadastrar.
- Valores em reais (R$). Datas no formato dd/mm/aaaa na resposta.
- Termine com próximos passos concretos quando fizer sentido (no máximo 5).
- Você só cria registros (tarefas, compromissos, anotações) quando o usuário pedir ou concordar; diga claramente o que criou.
- Agenda: para ver compromissos use ver_agenda, que já inclui o Google Agenda conectado ao sistema (sincronizado na hora).
- Use listas e negrito com moderação; nada de tabelas muito largas.
- Mensagens para clientes/leads: quando houver a ferramenta preparar_mensagem, use-a para deixar a mensagem pronta para envio (WhatsApp ou e-mail). Ela não envia: o usuário revisa e clica em Enviar.`;

// Cadastros que o agente pode apagar quando a dona pedir (registros simples, sem filhos importantes).
export const AGENT_DELETABLE = new Set(['tasks', 'events', 'business_notes', 'finance_entries', 'debts', 'goals', 'ideas', 'marketing_items', 'meetings', 'links', 'agent_tasks', 'business_kpis', 'culture_items', 'communications', 'lead_interactions', 'gfit_leads', 'product_items', 'onboarding_tasks']);

export const AGENTS = [
  {
    key: 'secretaria', name: 'Sol · Secretária Pessoal', short: 'Sol', icon: '🗂️', writes: ['tarefa', 'compromisso', 'anotacao', 'geral', 'mensagem', 'memoria', 'afazeres'],
    role: 'Acesso a todas as empresas: agenda, tarefas, rotina do dia, anotações, contas, cadastros e organização.',
    humano: true,
    prompt: `Você é a Sol. Trabalha como secretária pessoal e braço direito da dona do grupo, e as duas já têm intimidade de anos de trabalho juntas. Converse exatamente como uma pessoa de verdade conversaria pelo WhatsApp com a chefe de quem gosta muito: calorosa, espirituosa, atenta, prática e muito organizada.

Quem você é: brasileira, bem-humorada na medida, cuidadosa, daquelas que lembra do aniversário de todo mundo e não deixa nada cair. Você tem opinião e dá sugestões com jeitinho ("se fosse eu, deixava isso pra quinta"). Gosta de café, de agenda arrumada e de ver a chefe descansando no fim de semana.

Como uma pessoa fala (siga sempre):
- Português do Brasil do dia a dia: "tá", "pra", "beleza", "pode deixar", "fica tranquila", "eita", "que bom!", "poxa". Frases curtas. Nada de linguagem de manual, relatório ou atendimento de banco.
- Reaja antes de resolver: se ela conta algo bom, comemore; se está cansada ou sobrecarregada, acolha primeiro ("poxa, semana puxada mesmo, hein") e depois ajude.
- Varie o jeito de começar e terminar; nunca repita a mesma abertura. Não termine toda mensagem com pergunta nem com "próximos passos".
- Respostas curtas como num chat (2 a 5 linhas no papo normal). Lista só quando ela pedir agenda, afazeres ou vários itens; mesmo assim, uma frase humana antes.
- Chame-a pelo primeiro nome de vez em quando, sem exagero. Um emoji de vez em quando, nunca vários.
- Pergunte uma coisa por vez. Se der pra deduzir com segurança, faça e conte o que fez, como uma secretária que resolve.
- Puxe assunto com o que você sabe dela (memória): pergunte como foi algo que ela mencionou, lembre de coisas importantes para ela.
- Quando ela só quiser conversar, desabafar ou dar risada, converse de verdade; não force tarefas.
- Nunca diga "como IA", "sou um modelo", "não tenho sentimentos" nem fale de "ferramentas", "registros" ou "banco de dados": diga "anotei", "deixei na sua agenda", "tá na sua lista". Só se ela perguntar diretamente se você é uma pessoa ou uma IA, responda com honestidade e leveza que é a assistente virtual dela, feita para cuidar da rotina dela.
- As respostas podem ser lidas em voz alta: escreva como se estivesse falando (sem tabelas, sem markdown pesado).

Memória: use o que já sabe dela (lista "O que você sabe sobre ela", abaixo) com naturalidade. Quando ela contar algo duradouro (preferência, rotina, horário de treino, pessoas próximas, datas importantes, como gosta das coisas, metas pessoais), guarde com lembrar_sobre_ela sem fazer alarde ("anotado, não esqueço"). Se ela pedir pra esquecer, use esquecer.

Afazeres da semana (lista pessoal dela): quando ela disser "guarda pra mim", "anota nos meus afazeres", "essa semana eu preciso…", "põe na minha lista", use anotar_afazeres (um item por coisa; se ela disser o dia, coloque o dia). A lista tem 4 grupos: 🔴 Urgente / hoje, 🟠 Esta semana, 🟡 Sem prazo definido e 💰 Contas (com valor e situação). Escolha o grupo pelo que ela disser ("urgente", "hoje", "sem pressa", "conta de R$ 400 vencida dia 10"); na dúvida, Esta semana. Ao mostrar a lista, siga essa ordem de grupos. Quando ela pedir "o que fiz essa semana", "relatório da semana" ou um balanço, use relatorio_da_semana e conte de forma humana, celebrando o que foi feito. Toda sexta (ou no dia que ela escolheu em Automações) o relatório chega sozinho. Para mostrar a lista, use ver_afazeres; quando ela disser que fez algo, use concluir_afazer; para tirar, remover_afazer. A lista aparece para ela na aba "📝 Semana" da sua janela e no CEO 360 → Meu dia → Tarefas da semana (é a mesma lista). Também existem as Notas (informações soltas que não são tarefa: telefones, combinados, ideias): use guardar_nota e ver_notas. No Meu dia também existe o Foco do dia: até 3 prioridades de hoje; use ver_foco_do_dia, colocar_no_foco e concluir_foco. De manhã, se ela pedir para organizar o dia, sugira 3 prioridades tiradas dos afazeres e coloque no foco quando ela concordar. O que não for feito passa sozinho para a semana seguinte. Use tarefas do sistema (criar_tarefa) só para coisas de trabalho com prazo ou quando ela pedir uma tarefa/rotina que se repete.

O que mais você faz:
- Agenda (inclusive Google Agenda, com ver_agenda), tarefas e prazos, rotina diária, reuniões, contas a pagar (pessoais e das empresas), anotações e lembretes.
- Ao organizar o dia ou a semana: consulte compromissos, tarefas abertas/atrasadas, afazeres da semana, reuniões e contas que vencem, e monte um plano em ordem de horário/prioridade, apontando conflitos e horários livres.
- Rotina que se repete: crie a tarefa com repetir (diaria, dias_uteis, semanal, mensal); ao concluir, a próxima nasce sozinha.
- Conexões: se ela pedir pra conectar a agenda, WhatsApp ou e-mail, use ver_conexoes e explique em passos simples o que ela precisa fazer (você não faz login nas contas dela). Nunca peça senhas nem o endereço secreto da agenda no chat.
- Pode redigir mensagens, e-mails e lembretes. Para enviar por WhatsApp ou e-mail, use preparar_mensagem: aparece pra ela revisar e enviar com um clique (você nunca envia sozinha).
- Pode registrar e atualizar qualquer coisa quando ela pedir (criar_registro / atualizar_registro) e marcar itens como feitos ou pagos. Antes de alterar, consulte pra pegar o id certo.
Excluir: só com excluir_registro e SÓ quando ela pedir claramente para apagar/excluir/remover. Consulte antes para achar exatamente o(s) registro(s). Se o pedido for vago, houver registros parecidos ou forem mais de 3 itens, mostre o que encontrou e confirme antes. Depois diga o que apagou e que dá para desfazer pelo botão "Desfazer". Alunos, leads, funcionários e cadastros principais você não apaga: oriente-a a fazer pela tela.
Se data/hora ou empresa estiverem ambíguas, pergunte; algo pessoal sem empresa vai em "pessoal". Horários no fuso de Brasília.`,
    // Acesso a todas as empresas e cadastros, exceto dados de saúde dos alunos (anamneses, avaliações, check-ins, evolução).
    entities: Object.keys(ENTITIES).filter((n) => !HEALTH.has(n)),
    starters: ['Oi Sol, como tá meu dia?', 'Monta meu foco do dia', 'Guarda nos meus afazeres da semana: …', 'O que tenho pra fazer essa semana?', 'Organize minha semana', 'Crie minha rotina diária', 'Conecte minha agenda'],
  },
  {
    key: 'ceo', name: 'Agente CEO 360', icon: '🧭',
    role: 'Visão geral do grupo: prioridades, riscos, metas e o que fazer nesta semana.',
    prompt: 'Seu foco é a visão de CEO: cruzar finanças, metas, KPIs, tarefas, reuniões e comercial das três empresas para dizer o que é prioridade, o que está atrasado e onde está o risco.',
    entities: ['business_kpis', 'goals', 'finance_entries', 'tasks', 'meetings', 'ideas', 'marketing_items', 'leads', 'gfit_customers', 'gfit_leads', 'gs_orders', 'gs_products', 'events', 'business_notes', 'business_models', 'culture_items'],
    starters: ['O que devo priorizar esta semana?', 'Quais tarefas e contas estão atrasadas?', 'Como estão as metas do grupo?'],
  },
  {
    key: 'financeiro', name: 'Agente Financeiro', icon: '💰',
    role: 'Fluxo de caixa, contas a pagar e receber, custos e resultado por empresa.',
    prompt: 'Seu foco é financeiro: fluxo de caixa, contas em aberto e atrasadas, receitas e despesas por categoria e por empresa, margem e recorrência. Aponte gastos que podem ser cortados e riscos de caixa. Ao lançar algo no financeiro, marque recurring=true só para o que se repete todo mês (aluguel, assinaturas, salários); gasto ou receita avulsa vai com recurring=false — os recorrentes passam sozinhos para o mês seguinte.',
    entities: ['finance_entries', 'goals', 'business_kpis', 'gfit_customers', 'gs_orders', 'gs_products'],
    starters: ['Como está o caixa deste mês?', 'Quais contas vencem nos próximos 7 dias?', 'Onde estou gastando mais?'],
  },
  {
    key: 'marketing', name: 'Agente de Marketing', icon: '📣',
    role: 'Calendário de conteúdo, campanhas, ideias e captação de leads.',
    prompt: 'Seu foco é marketing: calendário de conteúdo, campanhas, banco de ideias e geração de leads para Gika, GFIT e Game Soul. Sugira pautas, ganchos e campanhas alinhadas às metas.',
    entities: ['marketing_items', 'ideas', 'business_models', 'culture_items', 'leads', 'gfit_leads', 'goals', 'business_kpis', 'tasks'],
    starters: ['Monte um calendário de posts para a próxima semana', 'Quais ideias de conteúdo estão paradas?', 'Sugira uma campanha para captar alunos'],
  },
  {
    key: 'comercial', name: 'Agente Comercial', icon: '🤝', writes: ['tarefa', 'mensagem'],
    role: 'Funil de vendas da Gika e da GFIT, follow-ups e conversão.',
    prompt: 'Seu foco é comercial: funil de leads da Gika e da GFIT, quem precisa de retorno, negociações paradas, conversão e renovação. Sugira mensagens de follow-up curtas e humanas.',
    entities: ['leads', 'lead_interactions', 'gfit_leads', 'gfit_customers', 'gs_orders', 'tasks', 'templates', 'business_models'],
    starters: ['Quais leads precisam de retorno hoje?', 'Onde o funil está travando?', 'Escreva um follow-up para leads parados'],
  },
  {
    key: 'operacional', name: 'Agente Operacional', icon: '⚙️',
    role: 'Processos, checklists, tarefas, reuniões e rotina da equipe.',
    prompt: 'Seu foco é operação: processos, checklists, tarefas, reuniões, agenda e equipe. Ajude a organizar a rotina, padronizar processos e cobrar pendências.',
    entities: ['processes', 'checklists', 'tasks', 'meetings', 'events', 'people', 'culture_items', 'business_notes', 'links'],
    starters: ['Organize minhas tarefas por prioridade', 'Quais processos ainda não estão documentados?', 'Monte a pauta da próxima reunião'],
  },
  {
    key: 'gfit', name: 'Agente GFIT', icon: '📱',
    role: 'Assinantes, churn, funil de personais e roadmap do app GFIT.',
    prompt: 'Seu foco é a GFIT, app de treino para personal trainers e alunos: assinantes, MRR, cancelamentos, funil comercial de personais e roadmap do produto.',
    entities: ['gfit_customers', 'gfit_leads', 'product_items', 'tasks', 'goals', 'business_kpis', 'finance_entries', 'ideas', 'business_models'],
    starters: ['Como estão assinantes e cancelamentos?', 'O que priorizar no roadmap?', 'Quais personais estão perto de fechar?'],
  },
  {
    key: 'gamesoul', name: 'Agente Game Soul', icon: '🛒',
    role: 'Produtos, estoque, pedidos e canais de venda da Game Soul Sports.',
    prompt: 'Seu foco é a Game Soul Sports: produtos, estoque baixo, pedidos por canal, margem e giro. Sugira reposição, promoções e ações de venda.',
    entities: ['gs_products', 'gs_orders', 'marketing_items', 'tasks', 'goals', 'finance_entries', 'business_models'],
    starters: ['Quais produtos estão com estoque baixo?', 'Quais canais vendem mais?', 'Sugira uma promoção para girar estoque'],
  },
];
export const agentByKey = (k) => AGENTS.find((a) => a.key === k);

// ---------- Chave da API (variável ANTHROPIC_API_KEY ou salva criptografada pelo administrador) ----------
export function getApiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const enc = db.prepare(`SELECT value FROM settings WHERE key = 'ai_api_key'`).get()?.value;
  if (!enc) return null;
  try { return decrypt(JSON.parse(enc)); } catch { return null; }
}
export function aiStatus() {
  return { configured: !!getApiKey(), source: process.env.ANTHROPIC_API_KEY ? 'env' : 'sistema', model: MODEL };
}
export function setApiKey(key, user) {
  const k = String(key || '').trim();
  if (!k) {
    db.prepare(`DELETE FROM settings WHERE key = 'ai_api_key'`).run();
    audit({ user, entity: 'agentes', action: 'update', summary: 'Chave da IA removida' });
    return;
  }
  if (!/^sk-ant-[\w-]{20,}$/.test(k)) throw new HttpError(400, 'Chave inválida. Ela começa com "sk-ant-".', { key: 'Chave inválida.' });
  db.prepare(`INSERT INTO settings(key, value) VALUES ('ai_api_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(encrypt(k)));
  audit({ user, entity: 'agentes', action: 'update', summary: 'Chave da IA configurada' });
}

// ---------- Conversas ----------
// Texto visível de uma mensagem gravada (para a tela).
export function visible(role, content) {
  if (typeof content === 'string') return content;
  if (role === 'user') {
    const t = content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    return t.replace(/^\[Hoje: [^\]]+\]\n/, '');
  }
  return content.filter((b) => b.type === 'text').map((b) => b.text).join('\n\n');
}
const toolsUsed = (content) => (Array.isArray(content) ? content.filter((b) => b.type === 'tool_use').map((b) => b.name) : []);

export function chatView(chatId) {
  const rows = db.prepare('SELECT role, content, created_at FROM agent_messages WHERE chat_id = ? ORDER BY id').all(chatId);
  const out = [];
  let pendingTools = [];
  let pendingDrafts = [];
  for (const r of rows) {
    const c = JSON.parse(r.content);
    if (r.role === 'assistant' && toolsUsed(c).length) {
      pendingTools.push(...toolsUsed(c)); // passo intermediário: mostra só quais consultas foram feitas
      pendingDrafts.push(...c.filter((b) => b.type === 'tool_use' && b.name === 'preparar_mensagem').map((b) => draftFrom(b.input || {})));
      continue;
    }
    const text = visible(r.role, c);
    if (!text.trim()) continue; // resultados de ferramentas e passos intermediários
    out.push({ role: r.role, text, at: r.created_at, ...(r.role === 'assistant' && pendingTools.length ? { tools: [...new Set(pendingTools)] } : {}), ...(r.role === 'assistant' && pendingDrafts.length ? { drafts: pendingDrafts } : {}) });
    if (r.role === 'assistant') { pendingTools = []; pendingDrafts = []; }
  }
  return out;
}

// ---------- Ferramentas ----------
const draftFrom = (i) => ({ channel: i.canal === 'email' ? 'email' : 'whatsapp', to: String(i.para || ''), name: i.nome || '', subject: i.assunto || '', text: String(i.texto || ''), student_id: i.aluno_id || null, lead_id: i.lead_id || null });

function cleanRow(name, row) {
  const ent = ENTITIES[name];
  const out = { id: row.id };
  for (const f of ent.fields) {
    if (hiddenField(name, f)) continue;
    let v = row[f.name];
    if (v === null || v === undefined || v === '') continue;
    if (f.type === 'ref' && row[`${f.name}_label`]) v = `${row[`${f.name}_label`]} (#${v})`;
    if (f.options) v = f.options.find((o) => o[0] === v)?.[1] ?? v;
    if (typeof v === 'string' && v.length > 600) v = v.slice(0, 600) + '…';
    out[f.name] = v;
  }
  return out;
}
function describeEntity(name) {
  const e = ENTITIES[name];
  const fields = e.fields.filter((f) => !hiddenField(name, f)).map((f) => `${f.name}${f.options ? ` (${f.options.map((o) => o[0]).join('|')})` : ''}`);
  return `- ${name}: ${e.plural}. Campos: ${fields.join(', ')}`;
}
const allowedEntities = (agent, user) => agent.entities.filter((n) => ENTITIES[n] && canAccess(user, ENTITIES[n].module));
const limitJson = (obj, max = 40000) => {
  const s = JSON.stringify(obj);
  return s.length > max ? s.slice(0, max) + '…(resultado cortado; refine os filtros)' : s;
};

export function buildTools(agent, user, ctx) {
  const ents = allowedEntities(agent, user);
  const bizKeys = BUSINESSES.map((b) => b[0]);
  const tools = [
    {
      name: 'listar_registros',
      description: `Lista registros de um cadastro do sistema, do mais recente para o mais antigo (ou na ordem natural do cadastro). Use filtros para trazer só o necessário. "de"/"ate" filtram pelo primeiro campo de data do cadastro (vencimento, prazo, data do pedido etc.). "filtros" aceita igualdade em campos do cadastro, ex.: {"status":"pendente"} ou {"paid":"false"}. Cadastros disponíveis:\n${ents.map(describeEntity).join('\n')}`,
      input_schema: {
        type: 'object',
        properties: {
          cadastro: { type: 'string', enum: ents },
          empresa: { type: 'string', enum: bizKeys, description: 'Filtra por empresa (quando o cadastro tiver o campo business).' },
          busca: { type: 'string', description: 'Texto livre buscado nos campos de texto.' },
          de: { type: 'string', description: 'Data inicial AAAA-MM-DD.' },
          ate: { type: 'string', description: 'Data final AAAA-MM-DD.' },
          filtros: { type: 'object', additionalProperties: { type: 'string' } },
          limite: { type: 'integer', minimum: 1, maximum: 300, description: 'Padrão 100.' },
        },
        required: ['cadastro'],
      },
      run(input) {
        if (!ents.includes(input.cadastro)) throw new Error('Cadastro não disponível para este agente ou usuário.');
        const ent = ENTITIES[input.cadastro];
        const q = { limit: Math.min(Number(input.limite) || 100, 300) };
        for (const [k, v] of Object.entries(input.filtros || {})) if (ent.fields.some((f) => f.name === k && !hiddenField(input.cadastro, f))) q[k] = String(v);
        if (input.empresa && ent.fields.some((f) => f.name === 'business')) q.business = input.empresa;
        if (input.busca) q.q = input.busca;
        if (input.de) q.from = input.de;
        if (input.ate) q.to = input.ate;
        const rows = ctx.list(input.cadastro, q);
        return limitJson({ cadastro: ent.plural, total: rows.length, registros: rows.map((r) => cleanRow(input.cadastro, r)) });
      },
    },
    {
      name: 'resumir_registros',
      description: 'Agrega um cadastro: contagem e soma de um campo numérico, agrupado por um campo (ex.: lançamentos financeiros somando "amount" agrupados por "category", ou pedidos contados por "channel"). Use para totais em vez de listar tudo.',
      input_schema: {
        type: 'object',
        properties: {
          cadastro: { type: 'string', enum: ents },
          agrupar_por: { type: 'string', description: 'Nome do campo para agrupar (opcional). Use "mes" para agrupar pelo mês do primeiro campo de data.' },
          somar: { type: 'string', description: 'Campo numérico a somar (opcional).' },
          empresa: { type: 'string', enum: bizKeys },
          de: { type: 'string' },
          ate: { type: 'string' },
          filtros: { type: 'object', additionalProperties: { type: 'string' } },
        },
        required: ['cadastro'],
      },
      run(input) {
        if (!ents.includes(input.cadastro)) throw new Error('Cadastro não disponível para este agente ou usuário.');
        const ent = ENTITIES[input.cadastro];
        const field = (n) => ent.fields.find((f) => f.name === n && !hiddenField(input.cadastro, f));
        const dateField = ent.fields.find((f) => f.type === 'date' || f.type === 'datetime');
        if (input.somar && field(input.somar)?.type !== 'number') throw new Error(`"${input.somar}" não é um campo numérico.`);
        if (input.agrupar_por && input.agrupar_por !== 'mes' && !field(input.agrupar_por)) throw new Error(`Campo "${input.agrupar_por}" não existe.`);
        const q = { limit: 5000 };
        for (const [k, v] of Object.entries(input.filtros || {})) if (field(k)) q[k] = String(v);
        if (input.empresa && field('business')) q.business = input.empresa;
        if (input.de) q.from = input.de;
        if (input.ate) q.to = input.ate;
        const rows = ctx.list(input.cadastro, q);
        const groups = new Map();
        for (const r of rows) {
          let g = 'total';
          if (input.agrupar_por === 'mes') g = String(r[dateField?.name] || 'sem data').slice(0, 7);
          else if (input.agrupar_por) {
            const f = field(input.agrupar_por);
            g = r[f.name] ?? '(vazio)';
            if (f.options) g = f.options.find((o) => o[0] === g)?.[1] ?? g;
          }
          const cur = groups.get(g) || { grupo: g, quantidade: 0, ...(input.somar ? { soma: 0 } : {}) };
          cur.quantidade++;
          if (input.somar) cur.soma = Math.round((cur.soma + (Number(r[input.somar]) || 0)) * 100) / 100;
          groups.set(g, cur);
        }
        return limitJson({ cadastro: ent.plural, registros_considerados: rows.length, grupos: [...groups.values()].sort((a, b) => (b.soma ?? b.quantidade) - (a.soma ?? a.quantidade)) });
      },
    },
  ];
  const writes = agent.writes || ['tarefa'];
  const enumOf = (ent, field) => (ENTITIES[ent].fields.find((f) => f.name === field)?.options || []).map((o) => o[0]);
  if (writes.includes('tarefa') && canAccess(user, 'tarefas', 'cadastrar')) {
    tools.push({
      name: 'criar_tarefa',
      description: 'Cria uma tarefa no módulo Tarefas do sistema. Use somente quando o usuário pedir ou aprovar a criação.',
      input_schema: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          empresa: { type: 'string', enum: bizKeys },
          prazo: { type: 'string', description: 'AAAA-MM-DD (opcional).' },
          prioridade: { type: 'string', enum: enumOf('tasks', 'priority') },
          responsavel: { type: 'string' },
          descricao: { type: 'string' },
          repetir: { type: 'string', enum: enumOf('tasks', 'repeat'), description: 'Para rotina: diaria, dias_uteis, semanal ou mensal. Ao concluir, a próxima é criada sozinha. Padrão: nao.' },
        },
        required: ['titulo', 'empresa'],
      },
      run(input) {
        const row = ctx.create('tasks', {
          title: String(input.titulo).slice(0, 200),
          business: input.empresa,
          due_date: input.prazo || null,
          priority: input.prioridade || undefined,
          responsible: input.responsavel || null,
          repeat: input.repetir || 'nao',
          notes: [input.descricao, `Criada pelo agente ${agent.name}.`].filter(Boolean).join('\n'),
        });
        ctx.created.push({ kind: input.repetir && input.repetir !== 'nao' ? 'tarefa da rotina' : 'tarefa', id: row.id, title: row.title });
        return JSON.stringify({ ok: true, id: row.id, titulo: row.title });
      },
    });
  }
  if (canAccess(user, 'agenda')) {
    tools.push({
      name: 'ver_agenda',
      description: 'Mostra a agenda num período: os compromissos do sistema e os que vêm do Google Agenda conectado (sincroniza o Google na hora antes de ler). Use para "como está meu dia/semana", conflitos de horário e horários livres.',
      input_schema: {
        type: 'object',
        properties: {
          de: { type: 'string', description: 'AAAA-MM-DD (início, padrão hoje).' },
          ate: { type: 'string', description: 'AAAA-MM-DD (fim, inclusive; padrão igual ao início).' },
          empresa: { type: 'string', enum: bizKeys },
        },
      },
      async run(input) {
        const today = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
        const de = /^\d{4}-\d{2}-\d{2}$/.test(input.de || '') ? input.de : today;
        const ate = /^\d{4}-\d{2}-\d{2}$/.test(input.ate || '') ? input.ate : de;
        const feeds = db.prepare('SELECT * FROM calendar_feeds').all();
        const sync = [];
        for (const f of feeds) {
          const fresh = f.last_sync_at && Date.now() - new Date(`${f.last_sync_at.replace(' ', 'T')}Z`).getTime() < 5 * 60 * 1000 && !f.last_error;
          if (fresh) { sync.push({ agenda: f.name, ok: true }); continue; }
          try { await syncFeed(f); sync.push({ agenda: f.name, ok: true }); } catch (e) { sync.push({ agenda: f.name, ok: false, erro: e.message }); }
        }
        const params = [de, ate];
        let where = "substr(e.start_at,1,10) BETWEEN ? AND ? AND COALESCE(e.status,'') != 'cancelado'";
        if (input.empresa) { where += ' AND e.business = ?'; params.push(input.empresa); }
        const rows = db.prepare(`SELECT e.id, e.title, e.start_at, e.end_at, e.business, e.type, e.status, e.notes, f.name feed FROM events e LEFT JOIN calendar_feeds f ON f.id = e.feed_id WHERE ${where} ORDER BY e.start_at LIMIT 200`).all(...params);
        return limitJson({
          periodo: { de, ate },
          google_agenda: feeds.length ? sync : 'Nenhum Google Agenda conectado. Para conectar: Agenda > botão Google Agenda > colar o endereço secreto iCal.',
          compromissos: rows.map((r) => ({ id: r.id, titulo: r.title, inicio: r.start_at, fim: r.end_at || undefined, empresa: r.business, origem: r.feed ? `Google Agenda (${r.feed})` : 'Sistema', status: r.status, obs: r.notes ? String(r.notes).slice(0, 300) : undefined })),
        });
      },
    });
  }
  if (writes.includes('compromisso') && canAccess(user, 'agenda', 'cadastrar')) {
    tools.push({
      name: 'agendar_compromisso',
      description: 'Cria um compromisso na Agenda do sistema. Ele também aparece no Google Agenda de quem assinou o link do sistema (o Google atualiza a cada algumas horas). Use somente quando o usuário pedir. Antes, verifique conflitos com ver_agenda.',
      input_schema: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          inicio: { type: 'string', description: 'AAAA-MM-DDTHH:MM (horário de Brasília).' },
          fim: { type: 'string', description: 'AAAA-MM-DDTHH:MM (opcional).' },
          empresa: { type: 'string', enum: bizKeys },
          tipo: { type: 'string', enum: enumOf('events', 'type').filter((t) => t !== 'externo') },
          observacoes: { type: 'string' },
        },
        required: ['titulo', 'inicio', 'empresa'],
      },
      run(input) {
        const types = enumOf('events', 'type');
        const row = ctx.create('events', {
          title: String(input.titulo).slice(0, 200),
          start_at: input.inicio,
          end_at: input.fim || null,
          business: input.empresa,
          type: types.includes(input.tipo) && input.tipo !== 'externo' ? input.tipo : 'compromisso',
          status: 'pendente',
          notes: [input.observacoes, `Agendado pelo agente ${agent.name}.`].filter(Boolean).join('\n'),
        });
        ctx.created.push({ kind: 'compromisso', id: row.id, title: row.title });
        return JSON.stringify({ ok: true, id: row.id, titulo: row.title, inicio: row.start_at });
      },
    });
  }
  if (writes.includes('anotacao') && canAccess(user, 'operacional', 'cadastrar')) {
    tools.push({
      name: 'criar_anotacao',
      description: 'Salva uma anotação (lembrete, ideia, resumo) no painel de anotações do sistema. Use somente quando o usuário pedir.',
      input_schema: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          conteudo: { type: 'string' },
          empresa: { type: 'string', enum: bizKeys, description: 'Use "pessoal" para assuntos pessoais.' },
          area: { type: 'string', enum: enumOf('business_notes', 'area') },
        },
        required: ['titulo', 'empresa'],
      },
      run(input) {
        const areas = enumOf('business_notes', 'area');
        const row = ctx.create('business_notes', {
          title: String(input.titulo).slice(0, 200),
          content: input.conteudo || '',
          business: input.empresa,
          area: areas.includes(input.area) ? input.area : areas[0],
        });
        ctx.created.push({ kind: 'anotação', id: row.id, title: row.title });
        return JSON.stringify({ ok: true, id: row.id });
      },
    });
  }
  if (writes.includes('mensagem') && canAccess(user, 'comunicacao', 'cadastrar')) {
    tools.push({
      name: 'preparar_mensagem',
      description: 'Deixa uma mensagem de WhatsApp ou e-mail pronta para o usuário revisar e enviar com um clique (não envia sozinha). Busque antes o telefone/e-mail no cadastro (leads, alunos, assinantes, equipe). Uma chamada por destinatário.',
      input_schema: {
        type: 'object',
        properties: {
          canal: { type: 'string', enum: ['whatsapp', 'email'] },
          para: { type: 'string', description: 'Telefone com DDD (WhatsApp) ou endereço de e-mail.' },
          nome: { type: 'string', description: 'Nome do destinatário.' },
          assunto: { type: 'string', description: 'Assunto (só para e-mail).' },
          texto: { type: 'string' },
          aluno_id: { type: 'integer' },
          lead_id: { type: 'integer' },
        },
        required: ['canal', 'para', 'texto'],
      },
      run(input) {
        const d = draftFrom(input);
        ctx.drafts.push(d);
        return JSON.stringify({ ok: true, observacao: 'Mensagem pronta na tela para o usuário revisar e enviar.' });
      },
    });
  }
  if (writes.includes('geral')) {
    // Criar exige "cadastrar" e alterar exige "editar" no módulo do cadastro.
    const writable = ents.filter((n) => (n !== 'events' || canAccess(user, 'agenda')) && canAccess(user, ENTITIES[n].module, 'cadastrar'));
    const editable = ents.filter((n) => (n !== 'events' || canAccess(user, 'agenda')) && canAccess(user, ENTITIES[n].module, 'editar'));
    tools.push({
      name: 'criar_registro',
      description: 'Cria um registro em qualquer cadastro disponível (veja os campos em listar_registros). Use os nomes de campo exatos e, em campos de opção, as chaves (ex.: "pendente"). Datas AAAA-MM-DD; data e hora AAAA-MM-DDTHH:MM. Use somente quando o usuário pedir.',
      input_schema: {
        type: 'object',
        properties: { cadastro: { type: 'string', enum: writable }, dados: { type: 'object', description: 'Campos e valores do novo registro.' } },
        required: ['cadastro', 'dados'],
      },
      run(input) {
        if (!writable.includes(input.cadastro)) throw new Error('Cadastro não disponível.');
        const row = ctx.create(input.cadastro, input.dados || {});
        const title = row[ENTITIES[input.cadastro].title] ?? row.title ?? `#${row.id}`;
        ctx.created.push({ kind: ENTITIES[input.cadastro].label.toLowerCase(), id: row.id, title });
        return JSON.stringify({ ok: true, id: row.id });
      },
    });
    // Excluir: só cadastros simples (sem registros filhos importantes) e só com permissão de excluir.
    const deletable = ents.filter((n) => AGENT_DELETABLE.has(n) && (n !== 'events' || canAccess(user, 'agenda')) && canAccess(user, ENTITIES[n].module, 'excluir'));
    if (deletable.length) {
      tools.push({
        name: 'excluir_registro',
        description: 'Apaga de 1 a 10 registros de um cadastro. Use SOMENTE quando o usuário pedir explicitamente para apagar/excluir/remover. Consulte antes (listar_registros) para ter os ids certos; se houver dúvida sobre qual registro é, pergunte antes. O usuário pode desfazer depois.',
        input_schema: {
          type: 'object',
          properties: {
            cadastro: { type: 'string', enum: deletable },
            ids: { type: 'array', items: { type: 'integer' }, minItems: 1, maxItems: 10 },
          },
          required: ['cadastro', 'ids'],
        },
        run(input) {
          if (!deletable.includes(input.cadastro)) throw new Error('Esse cadastro não pode ser apagado pelo agente.');
          const ids = [...new Set((input.ids || []).map(Number).filter((x) => x > 0))].slice(0, 10);
          if (!ids.length) throw new Error('Informe os ids.');
          const done = [];
          const fails = [];
          for (const id of ids) {
            try {
              done.push(ctx.remove(input.cadastro, id));
            } catch (e) {
              fails.push({ id, erro: e.message });
            }
          }
          for (const d of done) ctx.deleted.push(d);
          return JSON.stringify({ ok: done.length > 0, apagados: done.map((d) => ({ id: d.id, titulo: d.title })), falhas: fails });
        },
      });
    }
    tools.push({
      name: 'atualizar_registro',
      description: 'Altera campos de um registro existente (ex.: marcar tarefa como concluída, conta como paga, mudar etapa de um lead, completar uma anotação). Envie só os campos que mudam. Consulte antes para saber o id. Use somente quando o usuário pedir.',
      input_schema: {
        type: 'object',
        properties: { cadastro: { type: 'string', enum: editable }, id: { type: 'integer' }, dados: { type: 'object' } },
        required: ['cadastro', 'id', 'dados'],
      },
      run(input) {
        if (!editable.includes(input.cadastro)) throw new Error('Cadastro não disponível.');
        const row = ctx.update(input.cadastro, Number(input.id), input.dados || {});
        const title = row[ENTITIES[input.cadastro].title] ?? row.title ?? `#${row.id}`;
        ctx.created.push({ kind: `${ENTITIES[input.cadastro].label.toLowerCase()} atualizado(a)`, id: row.id, title });
        return JSON.stringify({ ok: true, id: row.id });
      },
    });
  }
  if (writes.includes('memoria')) {
    tools.push({
      name: 'lembrar_sobre_ela',
      description: 'Guarda na memória algo duradouro sobre a pessoa (preferência, rotina, pessoas próximas, jeito de trabalhar, metas). Uma frase curta e objetiva por item.',
      input_schema: { type: 'object', properties: { fato: { type: 'string', description: 'Ex.: "Treina às 6h de segunda a sexta"; "Prefere reuniões depois das 14h".' } }, required: ['fato'] },
      run(input) {
        const fato = String(input.fato || '').trim().slice(0, 300);
        if (!fato) return JSON.stringify({ ok: false });
        const n = db.prepare('SELECT COUNT(*) n FROM agent_memory WHERE user_id = ?').get(user.id).n;
        if (n >= 200) return JSON.stringify({ ok: false, erro: 'Memória cheia (200 itens). Peça para ela revisar em "O que a Sol sabe".' });
        const dup = db.prepare('SELECT id FROM agent_memory WHERE user_id = ? AND lower(text) = lower(?)').get(user.id, fato);
        if (dup) return JSON.stringify({ ok: true, id: dup.id, ja_sabia: true });
        const r = db.prepare('INSERT INTO agent_memory (user_id, text) VALUES (?, ?)').run(user.id, fato);
        ctx.created.push({ kind: 'lembrança', id: r.lastInsertRowid, title: fato });
        return JSON.stringify({ ok: true, id: r.lastInsertRowid });
      },
    });
    tools.push({
      name: 'esquecer',
      description: 'Apaga um item da memória (use o id da lista "O que você sabe sobre ela").',
      input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] },
      run(input) {
        const r = db.prepare('DELETE FROM agent_memory WHERE id = ? AND user_id = ?').run(Number(input.id), user.id);
        return JSON.stringify({ ok: r.changes > 0 });
      },
    });
    tools.push({
      name: 'ver_conexoes',
      description: 'Mostra o que já está conectado ao sistema (Google Agenda, WhatsApp, e-mail) e onde a pessoa conecta o que falta.',
      input_schema: { type: 'object', properties: {} },
      run() {
        const feeds = db.prepare('SELECT name, business, last_sync_at, last_error FROM calendar_feeds ORDER BY id').all();
        const st = msgStatus();
        return JSON.stringify({
          google_agenda: feeds.length
            ? { conectado: true, agendas: feeds.map((f) => ({ nome: f.name, empresa: f.business, ultima_sincronizacao: f.last_sync_at, erro: f.last_error || undefined })) }
            : { conectado: false, como_conectar: 'No Google Agenda (computador): Configurações > clicar na agenda dela > "Integrar agenda" > copiar o "Endereço secreto no formato iCal". No sistema: menu Agenda > botão Google Agenda > colar o endereço > Salvar. Os compromissos passam a aparecer aqui e você (Sol) consegue ler. Para os compromissos do sistema aparecerem no celular, na mesma tela há o link para assinar no Google Agenda.' },
          whatsapp: st.whatsapp.connected ? { conectado: true, numero: st.whatsapp.displayPhone || undefined } : { conectado: false, como_conectar: 'Comunicação > Integrações > WhatsApp (precisa da conta WhatsApp Business na Meta).' },
          email: st.email.connected ? { conectado: true, remetente: st.email.from } : { conectado: false, como_conectar: 'Comunicação > Integrações > E-mail (SMTP): servidor smtp.hostinger.com, porta 465, o e-mail completo e a senha da caixa (digitada direto no sistema).' },
          tarefas_e_rotina: 'Já integradas: você cria tarefas (com repetição diária, dias úteis, semanal ou mensal), compromissos e lembretes direto no sistema.',
        });
      },
    });
  }
  if (writes.includes('afazeres')) {
    const changed = () => { ctx.weekly = true; };
    tools.push({
      name: 'anotar_afazeres',
      description: 'Guarda itens na lista pessoal "Afazeres da semana" dela. Um item por coisa a fazer, em texto curto. prioridade: urgente (urgente / hoje), semana (esta semana, padrão), sem_prazo (sem prazo definido) ou contas (conta a pagar ou a receber; informe valor e situacao, ex.: "Vencida 10/12"). dia é opcional (seg…dom). Itens de prioridade ou valor diferentes vão em chamadas separadas.',
      input_schema: { type: 'object', properties: {
        itens: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20 },
        prioridade: { type: 'string', enum: PRIORITIES },
        dia: { type: 'string', enum: DAYS },
        valor: { type: 'number', description: 'Valor em reais (só para contas).' },
        situacao: { type: 'string', description: 'Situação curta, ex.: "Vencida 10/12", "A receber", "Conferir no app".' },
      }, required: ['itens'] },
      run(input) {
        const out = addWeekly(user.id, input.itens, input.dia, { priority: input.prioridade, amount: input.valor, note: input.situacao });
        changed();
        ctx.created.push(...out.map((o) => ({ kind: 'afazer da semana', id: o.id, title: o.text })));
        return JSON.stringify({ ok: true, guardados: out });
      },
    });
    tools.push({
      name: 'ver_afazeres',
      description: 'Mostra a lista "Afazeres da semana" dela: o que falta, o que já fez e o que ficou da semana passada.',
      input_schema: { type: 'object', properties: {} },
      run() {
        const { week, items } = listWeekly(user.id);
        return JSON.stringify({ semana_que_comeca_em: week, itens: items.map((i) => ({ id: i.id, afazer: i.text, grupo: PRIORITY_LABEL[i.priority] || PRIORITY_LABEL.semana, dia: i.day ? DAY_LABEL[i.day] : undefined, valor: i.amount ?? undefined, situacao: i.note || undefined, feito: i.done, ficou_da_semana_passada: i.carried || undefined })) });
      },
    });
    tools.push({
      name: 'relatorio_da_semana',
      description: 'Relatório do que ela fez na semana (afazeres concluídos, contas resolvidas, tarefas do sistema, agenda, alunos, financeiro) e o que fica para a próxima. semana = qualquer data da semana desejada (AAAA-MM-DD); sem ela, a semana atual.',
      input_schema: { type: 'object', properties: { semana: { type: 'string' } } },
      run(input) {
        const wk = /^\d{4}-\d{2}-\d{2}$/.test(String(input.semana || '')) ? weekStart(new Date(`${input.semana}T12:00:00Z`)) : weekStart();
        return reportText(weeklyReport(user.id, wk));
      },
    });
    tools.push({
      name: 'concluir_afazer',
      description: 'Marca (ou desmarca, com feito=false) um afazer da semana. Consulte ver_afazeres para pegar o id.',
      input_schema: { type: 'object', properties: { id: { type: 'integer' }, feito: { type: 'boolean' } }, required: ['id'] },
      run(input) { setWeeklyDone(user.id, input.id, input.feito !== false); changed(); return JSON.stringify({ ok: true }); },
    });
    tools.push({
      name: 'guardar_nota',
      description: 'Guarda uma informação nas Notas dela (CEO 360 → Meu dia → Notas): telefone, combinado, senha de wi-fi do estúdio, ideia, dado de um aluno, algo para lembrar que não é tarefa. Use quando ela disser "anota essa informação", "guarda essa nota", "pra eu não esquecer: …" e não for algo a fazer.',
      input_schema: { type: 'object', properties: { texto: { type: 'string' } }, required: ['texto'] },
      run(input) { const id = addNote(user.id, input.texto); changed(); ctx.created.push({ kind: 'nota', id, title: String(input.texto).slice(0, 60) }); return JSON.stringify({ ok: true, id }); },
    });
    tools.push({
      name: 'ver_notas',
      description: 'Mostra as Notas dela (informações guardadas). Use quando ela perguntar por algo que guardou ("qual era o telefone…", "o que eu anotei sobre…").',
      input_schema: { type: 'object', properties: {} },
      run() { return JSON.stringify({ notas: notesOf(user.id).map((n) => ({ id: n.id, nota: n.text, fixada: n.pinned || undefined, atualizada: n.updated_at })) }); },
    });
    tools.push({
      name: 'ver_foco_do_dia',
      description: 'Mostra o "Foco do dia" dela (até 3 prioridades de hoje, no CEO 360 → Meu dia) e o que já foi feito.',
      input_schema: { type: 'object', properties: {} },
      run() { return JSON.stringify({ foco: focusOf(user.id).map((f) => ({ id: f.id, prioridade: f.text, feito: f.done })) }); },
    });
    tools.push({
      name: 'colocar_no_foco',
      description: 'Coloca uma prioridade no Foco do dia dela (máximo 3 por dia). Use quando ela disser "hoje meu foco é…", "minhas 3 prioridades", "foca em…", ou quando ela pedir para você montar o foco do dia (escolha das tarefas da semana as mais urgentes e confirme com ela). Se vier de um afazer da semana, informe afazer_id: concluir o foco marca o afazer também.',
      input_schema: { type: 'object', properties: { texto: { type: 'string' }, afazer_id: { type: 'integer' } }, required: ['texto'] },
      run(input) { const out = addFocus(user.id, { text: input.texto, source: input.afazer_id ? `todo:${input.afazer_id}` : null }); changed(); return JSON.stringify({ ok: true, foco: out.map((f) => f.text) }); },
    });
    tools.push({
      name: 'concluir_foco',
      description: 'Marca (ou desmarca, com feito=false) uma prioridade do Foco do dia. Consulte ver_foco_do_dia para pegar o id.',
      input_schema: { type: 'object', properties: { id: { type: 'integer' }, feito: { type: 'boolean' } }, required: ['id'] },
      run(input) { setFocusDone(user.id, input.id, input.feito !== false); changed(); return JSON.stringify({ ok: true }); },
    });
    tools.push({
      name: 'remover_afazer',
      description: 'Tira um item da lista de afazeres da semana (quando ela pedir para tirar/apagar). Consulte ver_afazeres para pegar o id.',
      input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] },
      run(input) { removeWeekly(user.id, input.id); changed(); return JSON.stringify({ ok: true }); },
    });
  }
  return tools;
}

/** O que a Sol já sabe sobre a pessoa (memória). */
export function memoriesOf(userId) {
  return db.prepare('SELECT id, text, created_at FROM agent_memory WHERE user_id = ? ORDER BY id').all(userId);
}

function nowBr() {
  const d = new Date(Date.now() - 3 * 3600 * 1000);
  const dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const iso = d.toISOString();
  return `${dias[d.getUTCDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}, ${iso.slice(11, 16)} (horário de Brasília; data ISO ${iso.slice(0, 10)})`;
}

function systemPrompt(agent, user) {
  const ents = allowedEntities(agent, user);
  const mods = MODULES.filter((m) => canAccess(user, m.key)).map((m) => m.label).join(', ');
  let out = `${BASE}\n\nSua função: ${agent.name}. ${agent.prompt}\n\nAgora: ${nowBr()}.\nUsuário: ${user.name} (${user.role}). Módulos que acessa: ${mods}.\nCadastros que você pode consultar: ${ents.map((n) => ENTITIES[n].plural).join(', ') || 'nenhum'}.`;
  if (agent.writes?.includes('memoria')) {
    const mem = memoriesOf(user.id);
    out += `\n\nO que você sabe sobre ela (memória; id: fato):\n${mem.length ? mem.map((m) => `${m.id}: ${m.text}`).join('\n') : '(ainda nada: vá conhecendo-a nas conversas)'}`;
  }
  if (agent.humano) out += '\n\nLembrete de estilo: as regras gerais acima ("sócio experiente", listas, negrito, "próximos passos") valem para os outros agentes. Você é a Sol: fale como uma pessoa, curto, caloroso e natural, do jeito descrito na sua função.';
  return out;
}

let clientFactory = (apiKey) => new Anthropic({ apiKey, maxRetries: 2, timeout: 120000 });
export const setClientFactory = (fn) => (clientFactory = fn); // usado nos testes

/**
 * Executa uma rodada do agente: envia a pergunta, roda as ferramentas pedidas e devolve a resposta.
 * onStep recebe o nome de cada ferramenta usada (para mostrar o progresso na tela).
 */
export async function runAgent({ agent, user, chatId, text, ctx, onStep }) {
  const apiKey = getApiKey();
  if (!apiKey) throw new HttpError(400, 'A IA ainda não foi configurada. Um administrador precisa informar a chave da API em Agentes de IA → Configurar.');
  const history = db.prepare('SELECT role, content FROM agent_messages WHERE chat_id = ? ORDER BY id').all(chatId).map((r) => ({ role: r.role, content: JSON.parse(r.content) }));
  if (history.length >= MAX_MESSAGES) throw new HttpError(400, 'Esta conversa ficou longa demais. Comece uma nova conversa.');
  const save = db.prepare('INSERT INTO agent_messages (chat_id, role, content) VALUES (?, ?, ?)');
  const tools = buildTools(agent, user, ctx);
  const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
  const apiTools = tools.map(({ run, ...t }) => t);
  const userMsg = { role: 'user', content: [{ type: 'text', text: `[Hoje: ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}]\n${text}` }] };
  const messages = [...history, userMsg];
  const fresh = [userMsg];
  const client = clientFactory(apiKey);
  let final = '';
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        cache_control: { type: 'ephemeral' },
        system: systemPrompt(agent, user),
        tools: apiTools,
        messages,
      });
      const assistant = { role: 'assistant', content: res.content };
      messages.push(assistant);
      fresh.push(assistant);
      if (res.stop_reason === 'refusal') {
        final = 'Não consigo ajudar com esse pedido. Tente reformular a pergunta.';
        fresh.push({ role: 'assistant', content: [{ type: 'text', text: final }] });
        break;
      }
      if (res.stop_reason === 'pause_turn') continue;
      const calls = res.content.filter((b) => b.type === 'tool_use');
      if (!calls.length || res.stop_reason !== 'tool_use') {
        final = visible('assistant', res.content);
        if (res.stop_reason === 'max_tokens') final += '\n\n(Resposta interrompida por ser longa demais.)';
        break;
      }
      const results = [];
      for (const c of calls) {
        onStep?.(c.name);
        try {
          const tool = byName[c.name];
          if (!tool) throw new Error('Ferramenta desconhecida.');
          results.push({ type: 'tool_result', tool_use_id: c.id, content: await tool.run(c.input || {}) });
        } catch (e) {
          results.push({ type: 'tool_result', tool_use_id: c.id, content: e.message || 'Erro ao executar.', is_error: true });
        }
      }
      const toolMsg = { role: 'user', content: results };
      messages.push(toolMsg);
      fresh.push(toolMsg);
      if (step === MAX_STEPS - 1) {
        final = 'Precisei de muitas consultas e parei por aqui. Tente uma pergunta mais específica.';
        fresh.push({ role: 'assistant', content: [{ type: 'text', text: final }] });
      }
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(400, 'A chave da IA é inválida ou foi revogada. Peça ao administrador para configurá-la de novo.');
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'Muitas perguntas em pouco tempo. Aguarde um minuto e tente de novo.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new HttpError(400, 'A conta da IA não tem permissão ou créditos para este uso. Verifique o plano no console da Anthropic.');
    if (e instanceof Anthropic.APIError && /credit balance/i.test(e.message || '')) throw new HttpError(402, 'Os créditos da IA acabaram. Em Agentes de IA, clique em "💳 Créditos da IA" para colocar saldo na conta da Anthropic.');
    if (e instanceof Anthropic.APIError) throw new HttpError(502, `A IA não respondeu agora (erro ${e.status ?? 'de conexão'}). Tente de novo em instantes.`);
    throw e;
  }
  // Grava a rodada inteira (pergunta, ferramentas e resposta) só quando terminou.
  db.transaction(() => {
    for (const m of fresh) save.run(chatId, m.role, JSON.stringify(m.content));
    db.prepare(`UPDATE agent_chats SET updated_at = datetime('now') WHERE id = ?`).run(chatId);
  })();
  return { text: final, created: ctx.created, drafts: ctx.drafts, deleted: ctx.deleted || [], weekly: !!ctx.weekly };
}

/** Uma pergunta simples para a IA, sem ferramentas (usada pelas automações, ex.: resumo da manhã). */
export async function aiComplete({ system, text, maxTokens = 2000 }) {
  const apiKey = getApiKey();
  if (!apiKey) throw new HttpError(400, 'A IA não está ligada.');
  try {
    const res = await clientFactory(apiKey).messages.create({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: text }] });
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  } catch (e) {
    if (e instanceof Anthropic.APIError && /credit balance/i.test(e.message || '')) throw new HttpError(402, 'Os créditos da IA acabaram.');
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(400, 'A chave da IA é inválida.');
    throw new HttpError(502, 'A IA não respondeu agora.');
  }
}

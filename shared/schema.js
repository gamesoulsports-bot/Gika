// Definição única das entidades do sistema.
// Usada pelo servidor (criação de tabelas + validação) e pelo cliente (formulários + tabelas).
// Para adicionar um campo ou uma entidade nova, basta editar este arquivo:
// as colunas ausentes são criadas automaticamente na próxima inicialização.

export const MODULE_GROUPS = [
  ['escritorio', 'Escritório 360'],
  ['gika', 'Gika Treinadora'],
  ['gfit', 'GFIT Trainer'],
  ['gamesoul', 'Game Soul Sports'],
  ['sistema', 'Sistema'],
];

export const SUBSCRIPTION_TYPES = [['sistemas', 'Sistemas e apps'], ['ia', 'Inteligência artificial'], ['hospedagem', 'Hospedagem e domínio'], ['marketing', 'Marketing e redes'], ['design', 'Design e vídeo'], ['comunicacao', 'Telefone e internet'], ['streaming', 'Streaming e música'], ['outros', 'Outros']];
export const SUBSCRIPTION_CYCLES = [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual']];
export const CYCLE_MONTHS = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };

export const PLAN_SECTIONS = [
  ['direcionamento', 'Direcionamento estratégico'], ['proposito', 'Propósito'], ['visao', 'Visão do ano'], ['valores', 'Valores'],
  ['funcao', 'Função estratégica'], ['posicionamento', 'Posicionamento'], ['responsabilidades', 'Responsabilidades-chave'],
  ['prioridades', 'Prioridades do ano'], ['objetivos', 'Objetivos estratégicos'], ['pilares', 'Pilares estratégicos'],
  ['trimestre', 'Plano por trimestre'], ['kpis', 'Indicadores (KPIs)'], ['estrutura', 'Estrutura de gestão'],
  ['ordem', 'Ordem de execução'], ['final', 'Direcionamento final'], ['observacao', 'Observações'],
  ['metas', 'Metas gerais'], ['swot', 'Análise SWOT'], ['fundadora', 'Organização pessoal da fundadora'], ['resultado', 'Resultado esperado'], ['mapa', 'Mapa visual de processos'],
];

export const MODULES = [
  // Escritório 360 — visão de todo o grupo (Gika, GFIT, Game Soul)
  { key: 'ceo', label: 'CEO 360', path: '/', group: 'escritorio' },
  { key: 'agentes', label: 'Agentes de IA', path: '/agentes', group: 'escritorio' },
  { key: 'automacoes', label: 'Automações', path: '/automacoes', group: 'escritorio', access: 'configuracoes' },
  { key: 'escritorio_3d', label: 'Escritório 3D', path: '/escritorio-3d', group: 'escritorio', access: 'agentes', menu: false },
  { key: 'tarefas', label: 'Checklists', path: '/tarefas', group: 'escritorio' },
  { key: 'reunioes', label: 'Reuniões', path: '/reunioes', group: 'escritorio' },
  { key: 'agenda', label: 'Agenda', path: '/agenda', group: 'escritorio' },
  { key: 'marketing', label: 'Marketing', path: '/marketing', group: 'escritorio' },
  { key: 'financeiro', label: 'Financeiro', path: '/financeiro', group: 'escritorio' },
  { key: 'operacional', label: 'Operacional & Comercial', path: '/operacional', group: 'escritorio', menu: false },
  { key: 'cultura', label: 'Cultura & Pessoas', path: '/cultura', group: 'escritorio' },
  { key: 'onboarding', label: 'Onboarding Equipe', path: '/onboarding', group: 'escritorio' },
  { key: 'estrategia', label: 'Estratégia', path: '/estrategia', group: 'escritorio' },
  { key: 'processos', label: 'Processos, Operacional & Comercial', path: '/processos', group: 'escritorio' },
  { key: 'documentos', label: 'Documentos', path: '/documentos', group: 'escritorio' },
  { key: 'documentacao', label: 'Documentação e Links', path: '/documentacao', group: 'escritorio' },
  { key: 'acessos', label: 'Acessos (cofre)', path: '/acessos', group: 'escritorio' },
  // Gika Treinadora — operação técnica e comercial da treinadora
  { key: 'dashboard', label: 'Dashboard Gika', path: '/gika', group: 'gika' },
  { key: 'escritorio_virtual', label: 'Escritório (agentes)', path: '/escritorio-virtual', group: 'gika', menu: false },
  { key: 'crm', label: 'CRM e Comercial', path: '/crm', group: 'gika' },
  { key: 'crm_g3', label: 'CRM Grupo G3', path: '/crm-g3', group: 'gika' },
  { key: 'alunos', label: 'Alunos', path: '/alunos', group: 'gika' },
  { key: 'consultoria', label: 'Consultoria Online', path: '/consultoria', group: 'gika' },
  { key: 'programas', label: 'Programas e Serviços', path: '/programas', group: 'gika' },
  { key: 'avaliacoes', label: 'Avaliações', path: '/avaliacoes', group: 'gika', menu: false }, // fica na ficha do aluno
  { key: 'treinamentos', label: 'Treinamentos', path: '/treinamentos', group: 'gika' },
  { key: 'evolucao', label: 'Acompanhamento e Evolução', path: '/evolucao', group: 'gika', menu: false }, // fica na ficha do aluno
  { key: 'comunicacao', label: 'Comunicação', path: '/comunicacao', group: 'gika', menu: false }, // fica como aba em CRM e Comercial
  { key: 'indicadores', label: 'Indicadores e Relatórios', path: '/indicadores', group: 'gika' },
  // GFIT Trainer — plataforma para profissionais
  { key: 'gfit', label: 'Painel GFIT', path: '/gfit', group: 'gfit' },
  { key: 'gfit_clientes', label: 'Assinantes', path: '/gfit-assinantes', group: 'gfit' },
  { key: 'gfit_comercial', label: 'Comercial (funil)', path: '/gfit-comercial', group: 'gfit' },
  { key: 'gfit_produto', label: 'Roadmap (ideias e melhorias)', path: '/gfit-produto', group: 'gfit' },
  // Game Soul Sports — loja de produtos
  { key: 'gamesoul', label: 'Painel Game Soul', path: '/gamesoul', group: 'gamesoul' },
  { key: 'gs_pedidos', label: 'Pedidos', path: '/gamesoul-pedidos', group: 'gamesoul' },
  { key: 'gs_produtos', label: 'Produtos e estoque', path: '/gamesoul-produtos', group: 'gamesoul' },
  { key: 'usuarios', label: 'Painel administrativo', path: '/admin', group: 'sistema', access: 'configuracoes' },
  { key: 'configuracoes', label: 'Configurações', path: '/configuracoes', group: 'sistema' },
  { key: 'seguranca', label: 'Segurança e LGPD', path: '/seguranca', group: 'sistema' },
];

/** Atalhos dentro de cada seção do menu para telas do Escritório já filtradas pela empresa. */
export const MENU_SHORTCUTS = {
  escritorio: [['comunicacao', 'WhatsApp e e-mail', '/comunicacao']],
  gika: [['processos', 'Processos Gika', '/processos?empresa=gika&so=1'], ['onboarding', 'Onboarding Gika', '/onboarding?empresa=gika&so=1']],
  gfit: [['crm', 'CRM e Comercial', '/crm?empresa=gfit&so=1'], ['processos', 'Processos GFIT', '/processos?empresa=gfit&so=1'], ['onboarding', 'Onboarding GFIT', '/onboarding?empresa=gfit&so=1']],
  gamesoul: [['crm', 'CRM e Comercial', '/crm?empresa=gamesoul&so=1'], ['processos', 'Processos Game Soul', '/processos?empresa=gamesoul&so=1'], ['onboarding', 'Onboarding Game Soul', '/onboarding?empresa=gamesoul&so=1']],
};

/** Páginas do sistema que uma tarefa de onboarding pode mostrar no tour guiado (setinha). */
export const SYSTEM_PAGES = [
  ...MODULES.filter((m) => m.menu !== false && m.key !== 'onboarding').map((m) => [m.path, `${MODULE_GROUPS.find((g) => g[0] === m.group)?.[1]} › ${m.label}`]),
  ...Object.entries(MENU_SHORTCUTS).flatMap(([g, list]) => list.filter(([mod]) => mod !== 'onboarding').map(([, label, to]) => [to, `${MODULE_GROUPS.find((x) => x[0] === g)?.[1]} › ${label}`])),
  // Telas do Escritório filtradas por empresa: saíram do menu, mas continuam valendo para o tour do onboarding.
  ...[['gika', 'Gika'], ['gfit', 'GFIT'], ['gamesoul', 'Game Soul']].flatMap(([k, n]) => [
    [`/financeiro?empresa=${k}`, `Escritório 360 › Financeiro (${n})`],
    [`/marketing?empresa=${k}`, `Escritório 360 › Marketing (${n})`],
    [`/tarefas?empresa=${k}`, `Escritório 360 › Checklists (${n})`],
  ]),
];
export const ONBOARDING_STAGES = [['1', '1. Boas-vindas'], ['2', '2. Conhecer o sistema'], ['3', '3. Rotinas e tarefas'], ['4', '4. Autonomia']];
export const ONBOARDING_STATUS = [['pendente', 'A fazer'], ['andamento', 'Em andamento'], ['aguardando', 'Aguardando confirmação'], ['concluida', 'Concluída']];
export const PRIORITIES = [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']];

// ---- Funcionários reais (pessoas da equipe; não confundir com os agentes de IA) ----
export const SECTORS = [
  ['gestao', 'Gestão'], ['financeiro', 'Financeiro'], ['marketing', 'Marketing'], ['comercial', 'Comercial'],
  ['operacional', 'Operacional'], ['atendimento', 'Atendimento'], ['tecnologia', 'Tecnologia'], ['produto', 'Produto'], ['pessoas', 'Pessoas'],
];
export const EMPLOYEE_STATUS = [['integracao', 'Em integração'], ['ativo', 'Ativo'], ['afastado', 'Afastado'], ['desligado', 'Desligado']];
export const CONTRACT_KINDS = [['clt', 'CLT'], ['pj', 'PJ'], ['estagio', 'Estágio'], ['freelancer', 'Freelancer'], ['socio', 'Sócio(a)']];
/** Etapas da integração de cada funcionário (Onboarding de Equipe). */
export const TEAM_STEPS = [
  ['documentos', 'Contrato e documentos'],
  ['acesso', 'Acesso ao sistema criado'],
  ['cultura', 'Apresentação da cultura e das empresas'],
  ['funcao', 'Função, responsabilidades e metas explicadas'],
  ['trilha', 'Trilha de tarefas iniciada'],
  ['acompanhamento', 'Acompanhamento da 1ª semana'],
  ['avaliacao', 'Avaliação de 30 dias'],
];
/** Níveis de acesso prontos; "personalizado" é montado módulo a módulo. */
export const ACCESS_LEVELS = [
  ['admin', 'Administrador', 'Acesso total, inclusive ao Painel administrativo e às Configurações.'],
  ['gestor', 'Gestor', 'Visualiza, cadastra, edita, exclui e administra os módulos escolhidos.'],
  ['colaborador', 'Colaborador', 'Visualiza, cadastra e edita nos módulos escolhidos. Não exclui.'],
  ['leitura', 'Somente leitura', 'Só visualiza os módulos escolhidos.'],
  ['personalizado', 'Personalizado', 'Você escolhe cada ação em cada módulo.'],
];
export const PERMISSION_ACTIONS = [['ver', 'Visualizar'], ['cadastrar', 'Cadastrar'], ['editar', 'Editar'], ['excluir', 'Excluir'], ['administrar', 'Administrar']];
export const LEVEL_ACTIONS = { gestor: ['ver', 'cadastrar', 'editar', 'excluir', 'administrar'], colaborador: ['ver', 'cadastrar', 'editar'], leitura: ['ver'] };

export const BUSINESSES = [
  ['grupo', 'Grupo / Ecossistema'],
  ['gika', 'Gika Treinadora'],
  ['gfit', 'GFIT Trainer'],
  ['gamesoul', 'Game Soul Sports'],
  ['pessoal', 'Pessoal'],
];
export const GFIT_STAGES = [['novo', 'Novo lead'], ['qualificado', 'Qualificado'], ['demonstracao', 'Demonstração'], ['teste', 'Em teste grátis'], ['proposta', 'Plano apresentado'], ['fechado', 'Assinou'], ['perdido', 'Perdido']];
export const ROADMAP_STATUS = [['backlog', 'Backlog'], ['planejado', 'Planejado'], ['fazendo', 'Em desenvolvimento'], ['testes', 'Em testes'], ['publicado', 'Publicado']];
export const GS_CHANNELS = [['nuvemshop', 'Loja online (Nuvemshop)'], ['mercadolivre', 'Mercado Livre'], ['shopee', 'Shopee'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['presencial', 'Presencial / evento'], ['outro', 'Outro']];
export const GS_ORDER_STATUS = [['novo', 'Novo'], ['pago', 'Pago'], ['enviado', 'Enviado'], ['entregue', 'Entregue'], ['em_troca', 'Em troca'], ['cancelado', 'Cancelado'], ['devolvido', 'Devolvido']];
export const GS_RETURN_STATUS = [['aberta', 'Aberta'], ['aguardando', 'Aguardando produto'], ['recebida', 'Recebido e conferido'], ['resolvida', 'Resolvida'], ['recusada', 'Recusada']];
export const GS_RETURN_REASONS = [['tamanho', 'Tamanho / modelo'], ['defeito', 'Defeito'], ['avaria', 'Avaria no transporte'], ['arrependimento', 'Arrependimento'], ['errado', 'Produto errado'], ['outro', 'Outro']];
export const NOTE_AREAS = [
  ['geral', 'Geral'],
  ['operacional', 'Operacional'],
  ['comercial', 'Comercial'],
  ['produto', 'Produto'],
  ['financeiro', 'Financeiro'],
  ['marketing', 'Marketing'],
  ['estrategia', 'Estratégia'],
  ['pessoas', 'Pessoas'],
  ['pessoal', 'Pessoal'],
];
const BUSINESS = (def = 'gika', extra = {}) => ({ name: 'business', label: 'Empresa', type: 'select', options: BUSINESSES, required: true, default: def, list: true, filter: true, ...extra });

export const ROLES = { admin: 'Administrador', profissional: 'Profissional', aluno: 'Aluno' };

export const LEAD_STAGES = [
  ['novo', 'Novo lead'],
  ['primeiro_contato', 'Primeiro contato'],
  ['qualificacao', 'Em qualificação'],
  ['avaliacao_agendada', 'Avaliação agendada'],
  ['proposta_enviada', 'Proposta enviada'],
  ['negociacao', 'Em negociação'],
  ['fechado', 'Fechado'],
  ['perdido', 'Perdido'],
];

export const SOURCES = [
  ['instagram', 'Instagram'],
  ['whatsapp', 'WhatsApp'],
  ['indicacao', 'Indicação'],
  ['site', 'Site'],
  ['outros', 'Outros'],
];

export const CATEGORIES = [
  ['presencial', 'Presencial'],
  ['online', 'Consultoria online'],
  ['performance', 'Performance esportiva'],
  ['reabilitacao', 'Reabilitação funcional'],
];

// Programas: as categorias dos alunos + cursos (não viram aluno de acompanhamento).
export const PROGRAM_CATEGORIES = [...CATEGORIES, ['curso', 'Curso']];

export const STUDENT_STATUS = [
  ['ativo', 'Ativo'],
  ['pausado', 'Pausado'],
  ['cancelado', 'Cancelado'],
  ['inativo', 'Inativo'],
  ['arquivado', 'Arquivado'],
];

export const CONSULTING_STEPS = [
  'Venda confirmada',
  'Cadastro do aluno',
  'Envio do onboarding',
  'Preenchimento da anamnese',
  'Avaliação inicial',
  'Planejamento',
  'Montagem do treinamento',
  'Entrega do programa',
  'Check-in semanal',
  'Ajustes',
  'Reavaliação',
  'Renovação',
];

export const EVENT_TYPES = [
  ['treino', 'Treinamento presencial'],
  ['avaliacao', 'Avaliação'],
  ['reavaliacao', 'Reavaliação'],
  ['checkin', 'Check-in'],
  ['entrega', 'Entrega de programa'],
  ['reuniao', 'Reunião'],
  ['retorno_comercial', 'Retorno comercial'],
  ['renovacao', 'Renovação'],
  ['lembrete', 'Lembrete'],
  ['compromisso', 'Compromisso'], ['externo', 'Google Agenda / externo'],
];

export const TEMPLATE_CATEGORIES = [
  ['boas_vindas', 'Boas-vindas'],
  ['onboarding', 'Onboarding'],
  ['solicitacao_avaliacao', 'Solicitação de avaliação'],
  ['checkin', 'Check-in semanal'],
  ['feedback', 'Feedback'],
  ['reavaliacao', 'Reavaliação'],
  ['renovacao', 'Renovação'],
  ['encerramento', 'Encerramento do acompanhamento'],
];

export const DOC_CATEGORIES = [
  ['anamnese', 'Anamnese'],
  ['avaliacao', 'Avaliação'],
  ['relatorio', 'Relatório'],
  ['planejamento', 'Planejamento'],
  ['onboarding', 'Onboarding'],
  ['protocolo', 'Protocolo de treinamento'],
  ['procedimento', 'Procedimento operacional'],
  ['modelo_comunicacao', 'Modelo de comunicação'],
  ['outros', 'Outros'],
];

export const PROCESS_AREAS = [['gestao', 'Gestão'], ['financeiro', 'Financeiro'], ['pessoas', 'Pessoas'], ['marketing', 'Marketing'], ['comercial', 'Comercial'], ['gamesoul', 'Game Soul'], ['gfit', 'GFIT'], ['gika', 'Gika Treinadora'], ['tecnologia', 'Tecnologia'], ['atendimento', 'Atendimento'], ['documentacao', 'Documentação'], ['indicadores', 'Indicadores']];
const FREQ = [['diario', 'Diário'], ['semanal', 'Semanal'], ['quinzenal', 'Quinzenal'], ['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['anual', 'Anual'], ['sob_demanda', 'Sob demanda']];

// Tipos de campo: text, email, phone, url, textarea, date, datetime, number, select, bool, ref, json
export const ENTITIES = {
  leads: {
    label: 'Lead', plural: 'Leads', module: 'crm', title: 'name', order: 'entry_date DESC, id DESC',
    fields: [
      BUSINESS('gika', { list: false }),
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'phone', label: 'Telefone', type: 'phone', list: true },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'instagram', label: 'Instagram', type: 'text' },
      { name: 'entry_date', label: 'Data de entrada', type: 'date', required: true, default: 'today', list: true },
      { name: 'source', label: 'Origem do contato', type: 'select', options: SOURCES, required: true, list: true, filter: true },
      { name: 'modality_interest', label: 'Modalidade de interesse', type: 'select', options: CATEGORIES, list: true, filter: true },
      { name: 'goal', label: 'Objetivo principal', type: 'textarea' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
      { name: 'next_action', label: 'Próxima ação', type: 'text', list: true },
      { name: 'next_contact_date', label: 'Data do próximo contato', type: 'date', list: true },
      { name: 'stage', label: 'Status comercial', type: 'select', options: LEAD_STAGES, required: true, default: 'novo', list: true, filter: true },
      { name: 'lost_reason', label: 'Motivo da perda', type: 'text' },
      { name: 'stage_changed_at', label: 'Mudança de etapa', type: 'datetime', system: true },
      { name: 'proposal_sent_at', label: 'Proposta enviada em', type: 'date', system: true },
      { name: 'qualified_at', label: 'Qualificado em', type: 'date', system: true },
      { name: 'closed_at', label: 'Fechado em', type: 'date', system: true },
      { name: 'student_id', label: 'Aluno gerado', type: 'ref', ref: 'students', system: true },
    ],
  },
  lead_interactions: {
    label: 'Interação', plural: 'Histórico de conversas', module: 'crm', parent: 'lead_id', order: 'date DESC, id DESC',
    fields: [
      { name: 'lead_id', label: 'Lead', type: 'ref', ref: 'leads', required: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'channel', label: 'Canal', type: 'select', options: [['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['telefone', 'Telefone'], ['email', 'E-mail'], ['presencial', 'Presencial']], list: true },
      { name: 'summary', label: 'Resumo da conversa', type: 'textarea', required: true, list: true },
    ],
  },
  service_programs: {
    label: 'Programa de serviço', plural: 'Programas de serviço', module: 'programas', title: 'name', order: 'number, id',
    fields: [
      { name: 'number', label: 'Número', type: 'number', list: true },
      { name: 'name', label: 'Nome do programa', type: 'text', required: true, list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['ideia', 'Ideia'], ['construcao', 'Em construção'], ['validando', 'Validando com alunos'], ['ativo', 'Ativo']], default: 'ideia', list: true },
      { name: 'priority', label: 'Prioridade de construção', type: 'select', options: [['1', 'Primeira'], ['2', 'Segunda'], ['3', 'Terceira']], list: true },
      { name: 'objective', label: 'Objetivo', type: 'textarea' },
      { name: 'audience', label: 'Público (um por linha)', type: 'textarea' },
      { name: 'entry', label: 'Critérios de entrada', type: 'textarea' },
      { name: 'buys', label: 'O que o aluno compra (um por linha)', type: 'textarea' },
      { name: 'is_not', label: 'Não é', type: 'text' },
      { name: 'is_text', label: 'É', type: 'text' },
      { name: 'duration', label: 'Duração do ciclo', type: 'text', default: '12 semanas' },
      { name: 'evaluations', label: 'Avaliações (uma por linha)', type: 'textarea' },
      { name: 'methodology', label: 'Metodologia / etapas (uma por linha)', type: 'textarea' },
      { name: 'modalities', label: 'Modalidades e frequência (uma por linha)', type: 'textarea' },
      { name: 'deliveries', label: 'Entregas (uma por linha)', type: 'textarea' },
      { name: 'follow_up', label: 'Acompanhamento (quando e como)', type: 'textarea' },
      { name: 'reassessment', label: 'Reavaliação (critérios e periodicidade)', type: 'textarea' },
      { name: 'limits', label: 'Limites do serviço (o que não está incluído)', type: 'textarea' },
      { name: 'indicators', label: 'Indicadores (um por linha)', type: 'textarea' },
      { name: 'price_note', label: 'Valor conforme modalidade', type: 'textarea' },
      { name: 'expected', label: 'Resultado esperado', type: 'textarea' },
      { name: 'next_step', label: 'Renovação / próxima etapa', type: 'textarea' },
      { name: 'care', label: 'Cuidados na comunicação', type: 'textarea' },
    ],
  },
  program_models: {
    label: 'Modelo-base de treino', plural: 'Biblioteca de modelos-base', module: 'programas', title: 'code', order: 'code',
    fields: [
      { name: 'code', label: 'Código', type: 'text', required: true, list: true },
      { name: 'service_program_id', label: 'Programa', type: 'ref', ref: 'service_programs', list: true, filter: true },
      { name: 'level', label: 'Nível', type: 'select', options: [['iniciante', 'Iniciante'], ['intermediario', 'Intermediário'], ['avancado', 'Avançado']], list: true, filter: true },
      { name: 'model', label: 'Modelo', type: 'text', list: true },
      { name: 'phase', label: 'Fase', type: 'select', options: [['adaptacao', 'Adaptação'], ['desenvolvimento', 'Desenvolvimento'], ['progressao', 'Progressão'], ['consolidacao', 'Consolidação']] },
      { name: 'structure', label: 'Estrutura do treino (bloco: exercício-base, um por linha)', type: 'textarea' },
      { name: 'adjust', label: 'O que ajustar para cada aluno', type: 'textarea' },
      { name: 'status', label: 'Situação', type: 'select', options: [['a_criar', 'A criar'], ['rascunho', 'Rascunho'], ['pronto', 'Pronto']], default: 'a_criar', list: true },
    ],
  },
  program_steps: {
    label: 'Etapa de implantação', plural: 'Implantação dos programas', module: 'programas', title: 'text', order: 'stage, position, id',
    fields: [
      { name: 'stage', label: 'Etapa', type: 'select', options: [['1', '1 · Estrutura principal'], ['2', '2 · Construir o programa 01'], ['3', '3 · Validar com alunos atuais'], ['4', '4 · Estruturar o comercial'], ['5', '5 · Replicar para os programas 02 e 03']], required: true, list: true, filter: true },
      { name: 'text', label: 'Item', type: 'text', required: true, list: true },
      { name: 'done', label: 'Feito', type: 'bool', default: false, list: true },
      { name: 'position', label: 'Ordem', type: 'number', default: 0 },
    ],
  },
  programs: {
    label: 'Programa', plural: 'Programas', module: 'programas', title: 'name', order: 't.position IS NULL, t.position, t.id',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'category', label: 'Categoria', type: 'select', options: PROGRAM_CATEGORIES, list: true, filter: true },
      { name: 'audience', label: 'Público', type: 'textarea', list: true },
      { name: 'components', label: 'Componentes (um por linha)', type: 'json' },
      { name: 'cycles', label: 'Ciclos disponíveis (semanas)', type: 'text', default: '8,12,24', list: true },
      { name: 'reassessment_weeks', label: 'Reavaliar a cada (semanas)', type: 'number', default: 8 },
      { name: 'price', label: 'Valor de referência (R$)', type: 'number' },
      { name: 'service_program_id', label: 'Programa de serviço (metodologia)', type: 'ref', ref: 'service_programs' },
      { name: 'active', label: 'Ativo', type: 'bool', default: true, list: true },
      { name: 'position', label: 'Posição na tela', type: 'number', hidden: true },
    ],
  },
  students: {
    label: 'Aluno', plural: 'Alunos', module: 'alunos', title: 'full_name', order: 'full_name',
    fields: [
      { name: 'full_name', label: 'Nome completo', type: 'text', required: true, list: true },
      { name: 'birth_date', label: 'Data de nascimento', type: 'date' },
      { name: 'phone', label: 'Telefone', type: 'phone', list: true },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'category', label: 'Classificação', type: 'select', options: CATEGORIES, required: true, list: true, filter: true },
      { name: 'program_id', label: 'Programa contratado', type: 'ref', ref: 'programs', list: true, filter: true },
      { name: 'cycle_weeks', label: 'Ciclo (semanas)', type: 'number' },
      { name: 'goal', label: 'Objetivo', type: 'textarea' },
      { name: 'sport', label: 'Esporte praticado', type: 'text' },
      { name: 'sport_level', label: 'Nível esportivo', type: 'select', options: [['iniciante', 'Iniciante'], ['amador', 'Amador'], ['semiprofissional', 'Semiprofissional'], ['profissional', 'Profissional'], ['nao_atleta', 'Não atleta']] },
      { name: 'start_date', label: 'Data de início', type: 'date', default: 'today', list: true },
      { name: 'contract_end_date', label: 'Fim do contrato / renovação', type: 'date' },
      { name: 'billing_period', label: 'Plano de cobrança', type: 'select', options: [['mensal', 'Mensal'], ['bimestral', 'Bimestral'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual'], ['avulso', 'Avulso']], filter: true },
      { name: 'monthly_fee', label: 'Mensalidade / valor (R$)', type: 'number', list: true },
      { name: 'payment_due_date', label: 'Vencimento', type: 'date', list: true },
      { name: 'payment_status', label: 'Pagamento', type: 'select', options: [['pago', 'Pago'], ['pendente', 'Não pago']], list: true, filter: true },
      { name: 'recurring_billing', label: 'Cobrança recorrente', type: 'bool', default: false },
      { name: 'follow_type', label: 'Tipo de acompanhamento', type: 'select', options: [['presencial', 'Presencial'], ['online', 'Online'], ['hibrido', 'Híbrido']] },
      { name: 'frequency', label: 'Frequência (sessões/semana)', type: 'number' },
      { name: 'status', label: 'Status', type: 'select', options: STUDENT_STATUS, required: true, default: 'ativo', list: true, filter: true },
      { name: 'inactive_since', label: 'Inativo desde', type: 'date', system: true },
      { name: 'source', label: 'Origem', type: 'select', options: SOURCES },
      { name: 'technical_notes', label: 'Observações técnicas', type: 'textarea' },
      // Dupla: segunda pessoa que treina junto no mesmo cadastro (o pagamento fica neste cadastro).
      { name: 'partner_name', label: 'Dupla — nome completo', type: 'text', section: 'dupla' },
      { name: 'partner_birth_date', label: 'Dupla — data de nascimento', type: 'date', section: 'dupla' },
      { name: 'partner_phone', label: 'Dupla — telefone', type: 'phone', section: 'dupla' },
      { name: 'partner_email', label: 'Dupla — e-mail', type: 'email', section: 'dupla' },
      { name: 'partner_goal', label: 'Dupla — objetivo', type: 'textarea', section: 'dupla' },
      { name: 'partner_sport', label: 'Dupla — esporte praticado', type: 'text', section: 'dupla' },
      { name: 'partner_sport_level', label: 'Dupla — nível esportivo', type: 'select', options: [['iniciante', 'Iniciante'], ['amador', 'Amador'], ['semiprofissional', 'Semiprofissional'], ['profissional', 'Profissional'], ['nao_atleta', 'Não atleta']], section: 'dupla' },
      { name: 'partner_technical_notes', label: 'Dupla — observações técnicas', type: 'textarea', section: 'dupla' },
      { name: 'partner_lgpd_consent', label: 'Dupla — consentimento LGPD registrado', type: 'bool', default: false, section: 'dupla' },
      { name: 'lgpd_consent', label: 'Consentimento LGPD registrado', type: 'bool', default: false },
      { name: 'lgpd_consent_date', label: 'Data do consentimento', type: 'date' },
      { name: 'lead_id', label: 'Lead de origem', type: 'ref', ref: 'leads', system: true },
    ],
  },
  anamneses: {
    label: 'Anamnese', plural: 'Anamneses', module: 'avaliacoes', parent: 'student_id', order: 'date DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true },
      { name: 'person', label: 'Pessoa', type: 'select', options: [['titular', 'Titular'], ['dupla', 'Segundo cadastro']], hidden: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'goals', label: 'Objetivos', type: 'textarea', list: true },
      { name: 'sport_history', label: 'Histórico esportivo', type: 'textarea' },
      { name: 'injury_history', label: 'Histórico de lesões', type: 'textarea' },
      { name: 'surgeries', label: 'Cirurgias', type: 'textarea' },
      { name: 'health_conditions', label: 'Condições de saúde informadas', type: 'textarea' },
      { name: 'medications', label: 'Medicamentos em uso', type: 'textarea' },
      { name: 'functional_limitations', label: 'Limitações funcionais', type: 'textarea' },
      { name: 'symptoms', label: 'Sintomas relatados', type: 'textarea' },
      { name: 'routine', label: 'Rotina (sono, trabalho, treinos)', type: 'textarea' },
      { name: 'medical_clearance', label: 'Possui liberação médica', type: 'bool' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  protocols: {
    label: 'Protocolo de avaliação', plural: 'Protocolos de avaliação', module: 'avaliacoes', parent: 'student_id', order: 'date DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true },
      { name: 'person', label: 'Pessoa', type: 'select', options: [['titular', 'Titular'], ['dupla', 'Segundo cadastro']], hidden: true },
      { name: 'kind', label: 'Protocolo', type: 'select', options: [['anamnese', 'Anamnese'], ['fisica', 'Avaliação física'], ['postural', 'Avaliação postural']], required: true, list: true, filter: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'answers', label: 'Respostas', type: 'object' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  assessments: {
    label: 'Avaliação', plural: 'Avaliações', module: 'avaliacoes', parent: 'student_id', order: 'date DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true, filter: true },
      { name: 'person', label: 'Pessoa', type: 'select', options: [['titular', 'Titular'], ['dupla', 'Segundo cadastro']], hidden: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'type', label: 'Tipo', type: 'select', options: [['inicial', 'Avaliação inicial'], ['reavaliacao', 'Reavaliação']], required: true, default: 'inicial', list: true, filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['agendada', 'Agendada'], ['realizada', 'Realizada']], required: true, default: 'realizada', list: true, filter: true },
      { name: 'goals', label: 'Objetivos', type: 'textarea' },
      { name: 'functional_limitations', label: 'Limitações funcionais', type: 'textarea' },
      { name: 'mobility', label: 'Mobilidade', type: 'textarea' },
      { name: 'stability', label: 'Estabilidade', type: 'textarea' },
      { name: 'strength', label: 'Força', type: 'textarea' },
      { name: 'motor_control', label: 'Controle motor', type: 'textarea' },
      { name: 'specific_tests', label: 'Testes específicos da modalidade', type: 'textarea' },
      { name: 'metrics', label: 'Medições', type: 'metrics' },
      { name: 'notes', label: 'Observações técnicas', type: 'textarea' },
      { name: 'file_link', label: 'Arquivo da avaliação (link do Drive, PDF ou Word)', type: 'url' },
      { name: 'next_reassessment', label: 'Próxima reavaliação', type: 'date', list: true },
    ],
  },
  exercises: {
    label: 'Exercício', plural: 'Biblioteca de exercícios', module: 'treinamentos', title: 'name', order: 'name',
    fields: [
      { name: 'name', label: 'Nome do exercício', type: 'text', required: true, list: true },
      { name: 'muscle_group', label: 'Grupo muscular', type: 'text', list: true, filter: true },
      { name: 'category', label: 'Categoria', type: 'select', options: [['forca', 'Força'], ['potencia', 'Potência'], ['mobilidade', 'Mobilidade'], ['estabilidade', 'Estabilidade'], ['resistencia', 'Resistência'], ['controle_motor', 'Controle motor'], ['pliometria', 'Pliometria'], ['velocidade', 'Velocidade/agilidade'], ['reabilitacao', 'Reabilitação'], ['aquecimento', 'Aquecimento']], list: true, filter: true },
      { name: 'objective', label: 'Objetivo', type: 'text' },
      { name: 'equipment', label: 'Equipamentos', type: 'text', list: true },
      { name: 'video_url', label: 'Vídeo demonstrativo (link)', type: 'url' },
      { name: 'default_sets', label: 'Séries (padrão)', type: 'text' },
      { name: 'default_reps', label: 'Repetições (padrão)', type: 'text' },
      { name: 'progression', label: 'Progressão', type: 'textarea' },
      { name: 'regression', label: 'Regressão', type: 'textarea' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  training_plans: {
    label: 'Programa de treino', plural: 'Programas de treino', module: 'treinamentos', parent: 'student_id', title: 'name', order: 'start_date DESC, id DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true, filter: true, withPartner: true },
      { name: 'person', label: 'Pessoa', type: 'select', options: [['titular', 'Titular'], ['dupla', 'Segundo cadastro']], hidden: true },
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'phase', label: 'Fase', type: 'text', list: true },
      { name: 'objective', label: 'Objetivo', type: 'text' },
      { name: 'cycle_weeks', label: 'Ciclo (semanas)', type: 'number', default: 8 },
      { name: 'start_date', label: 'Início', type: 'date', default: 'today', list: true },
      { name: 'end_date', label: 'Término', type: 'date' },
      { name: 'review_date', label: 'Vencimento do treino', type: 'date', list: true },
      { name: 'status', label: 'Status', type: 'select', options: [['entregue', 'Entregue / ativo'], ['rascunho', 'Em montagem'], ['vencido', 'Vencido'], ['encerrado', 'Encerrado']], required: true, default: 'rascunho', list: true, filter: true },
      { name: 'delivered_at', label: 'Entregue em', type: 'date' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  training_logs: {
    label: 'Registro do treino', plural: 'Observações do treino', module: 'treinamentos', parent: 'plan_id', order: 'date DESC, id DESC',
    fields: [
      { name: 'plan_id', label: 'Programa', type: 'ref', ref: 'training_plans', required: true },
      { name: 'date', label: 'Data', type: 'date', default: 'today', required: true, list: true },
      { name: 'notes', label: 'O que foi feito no treino', type: 'textarea', required: true, list: true },
    ],
  },
  plan_exercises: {
    label: 'Exercício do treino', plural: 'Exercícios do treino', module: 'treinamentos', parent: 'plan_id', order: 'week, day_label, position, id',
    fields: [
      { name: 'plan_id', label: 'Programa', type: 'ref', ref: 'training_plans', required: true },
      { name: 'exercise_id', label: 'Exercício', type: 'ref', ref: 'exercises', required: true, list: true },
      { name: 'week', label: 'Semana', type: 'number', default: 1, list: true },
      { name: 'day_label', label: 'Dia / sessão', type: 'text', default: 'Treino A', list: true },
      { name: 'position', label: 'Ordem', type: 'number', default: 1 },
      { name: 'sets', label: 'Séries', type: 'text', list: true },
      { name: 'reps', label: 'Repetições', type: 'text', list: true },
      { name: 'load', label: 'Carga', type: 'text', list: true },
      { name: 'duration', label: 'Tempo', type: 'text' },
      { name: 'rest', label: 'Intervalo', type: 'text', list: true },
      { name: 'notes', label: 'Observações', type: 'text' },
    ],
  },
  consulting: {
    label: 'Acompanhamento online', plural: 'Consultoria online', module: 'consultoria', parent: 'student_id', order: 'id DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true },
      { name: 'program_id', label: 'Programa contratado', type: 'ref', ref: 'programs', list: true },
      { name: 'start_date', label: 'Início', type: 'date', required: true, default: 'today', list: true },
      { name: 'end_date', label: 'Término', type: 'date', list: true },
      { name: 'goal', label: 'Objetivo', type: 'textarea' },
      { name: 'planning', label: 'Planejamento', type: 'textarea' },
      { name: 'current_plan_id', label: 'Treinamento atual', type: 'ref', ref: 'training_plans' },
      { name: 'checkin_frequency_days', label: 'Check-in a cada (dias)', type: 'number', default: 7 },
      { name: 'step', label: 'Etapa do fluxo', type: 'number', default: 1, list: true },
      { name: 'next_reassessment', label: 'Próxima reavaliação', type: 'date', list: true },
      { name: 'status', label: 'Status', type: 'select', options: [['ativo', 'Ativo'], ['encerrado', 'Encerrado']], default: 'ativo', required: true, list: true, filter: true },
    ],
  },
  checkins: {
    label: 'Check-in', plural: 'Check-ins', module: 'consultoria', parent: 'student_id', order: 'date DESC, id DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true, filter: true },
      { name: 'person', label: 'Pessoa', type: 'select', options: [['titular', 'Titular'], ['dupla', 'Segundo cadastro']], hidden: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'sessions_done', label: 'Sessões realizadas', type: 'number', list: true },
      { name: 'sessions_planned', label: 'Sessões planejadas', type: 'number' },
      { name: 'effort', label: 'Percepção de esforço (0-10)', type: 'number', min: 0, max: 10 },
      { name: 'feedback', label: 'Feedback do aluno', type: 'textarea', list: true },
      { name: 'difficulties', label: 'Dificuldades relatadas', type: 'textarea' },
      { name: 'adjustments', label: 'Ajustes necessários', type: 'textarea' },
      { name: 'status', label: 'Situação', type: 'select', options: [['pendente', 'Aguardando análise'], ['analisado', 'Analisado']], required: true, default: 'pendente', list: true, filter: true },
    ],
  },
  progress: {
    label: 'Registro de evolução', plural: 'Registros de evolução', module: 'evolucao', parent: 'student_id', order: 'date DESC, id DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true, filter: true },
      { name: 'person', label: 'Pessoa', type: 'select', options: [['titular', 'Titular'], ['dupla', 'Segundo cadastro']], hidden: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'kind', label: 'Tipo', type: 'select', options: [['frequencia', 'Frequência'], ['carga', 'Carga utilizada'], ['desempenho', 'Desempenho'], ['funcional', 'Evolução funcional'], ['teste', 'Teste'], ['medida', 'Medida corporal']], required: true, list: true, filter: true },
      { name: 'metric', label: 'Indicador (ex.: Agachamento 1RM, Salto vertical)', type: 'text', required: true, list: true },
      { name: 'value', label: 'Valor', type: 'number', list: true },
      { name: 'unit', label: 'Unidade', type: 'text', list: true },
      { name: 'feedback', label: 'Feedback do aluno', type: 'textarea' },
      { name: 'difficulties', label: 'Dificuldades', type: 'textarea' },
      { name: 'notes', label: 'Observações técnicas', type: 'textarea' },
    ],
  },
  events: {
    label: 'Compromisso', plural: 'Agenda', module: 'agenda', title: 'title', order: 'start_at',
    fields: [
      BUSINESS('gika'),
      { name: 'title', label: 'Título', type: 'text', required: true, list: true },
      { name: 'type', label: 'Tipo', type: 'select', options: EVENT_TYPES, required: true, list: true, filter: true },
      { name: 'start_at', label: 'Início', type: 'datetime', required: true, list: true },
      { name: 'end_at', label: 'Término', type: 'datetime' },
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', list: true },
      { name: 'lead_id', label: 'Lead', type: 'ref', ref: 'leads' },
      { name: 'status', label: 'Situação', type: 'select', options: [['pendente', 'Pendente'], ['concluido', 'Concluído'], ['cancelado', 'Cancelado']], required: true, default: 'pendente', list: true, filter: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
      { name: 'feed_id', label: 'Agenda externa', type: 'number', system: true },
      { name: 'external_uid', label: 'ID externo', type: 'text', system: true },
    ],
  },
  communications: {
    label: 'Registro de comunicação', plural: 'Comunicação', module: 'comunicacao', parent: 'student_id', order: 'date DESC, id DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', list: true, filter: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'type', label: 'Tipo', type: 'select', options: [['contato', 'Contato realizado'], ['feedback', 'Feedback'], ['solicitacao', 'Solicitação'], ['duvida', 'Dúvida'], ['reclamacao', 'Reclamação'], ['ajuste', 'Ajuste solicitado'], ['mensagem', 'Mensagem importante']], required: true, list: true, filter: true },
      { name: 'channel', label: 'Canal', type: 'select', options: [['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['presencial', 'Presencial'], ['instagram', 'Instagram']], list: true },
      { name: 'summary', label: 'Descrição', type: 'textarea', required: true, list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['aberto', 'Em aberto'], ['resolvido', 'Resolvido']], default: 'resolvido', required: true, list: true, filter: true },
    ],
  },
  templates: {
    label: 'Modelo de mensagem', plural: 'Modelos de comunicação', module: 'comunicacao', title: 'name', order: 'category, name',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'category', label: 'Finalidade', type: 'select', options: TEMPLATE_CATEGORIES, required: true, list: true, filter: true },
      { name: 'subject', label: 'Assunto (e-mail)', type: 'text' },
      { name: 'body', label: 'Texto — variáveis: {{nome}}, {{programa}}, {{data}}', type: 'textarea', required: true },
    ],
  },
  faqs: {
    label: 'Pergunta frequente', plural: 'FAQ', module: 'processos', title: 'question', order: 'id',
    fields: [
      BUSINESS('gamesoul'),
      { name: 'category', label: 'Assunto', type: 'select', options: [['troca', 'Troca e devolução'], ['frete', 'Frete e entrega'], ['pedido', 'Pedido e pagamento'], ['produto', 'Produto'], ['assinatura', 'Planos e assinatura'], ['acesso', 'Acesso e app'], ['alunos', 'Alunos e treinos'], ['pagamento', 'Pagamento'], ['cancelamento', 'Cancelamento'], ['programas', 'Programas e serviços'], ['avaliacao', 'Avaliação'], ['aulas', 'Aulas e horários'], ['consultoria', 'Consultoria online'], ['outros', 'Outros']], default: 'outros', list: true, filter: true },
      { name: 'question', label: 'Pergunta', type: 'text', required: true, list: true },
      { name: 'answer', label: 'Resposta (pronta para enviar ao cliente)', type: 'textarea', required: true },
      { name: 'source', label: 'Documento de origem', type: 'text' },
    ],
  },
  processes: {
    label: 'Processo', plural: 'Processos operacionais', module: 'processos', title: 'name', order: 'id',
    fields: [
      BUSINESS('grupo'),
      { name: 'area', label: 'Área', type: 'select', options: PROCESS_AREAS, list: true, filter: true },
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'objective', label: 'Objetivo', type: 'textarea', list: true },
      { name: 'input', label: 'Entrada (o que dispara o processo)', type: 'text' },
      { name: 'steps', label: 'Etapas (uma por linha)', type: 'json' },
      { name: 'owner', label: 'Responsável', type: 'text', default: 'Gika', list: true },
      { name: 'frequency', label: 'Frequência', type: 'select', options: FREQ, list: true },
      { name: 'system_used', label: 'Sistema utilizado', type: 'text' },
      { name: 'expected_result', label: 'Resultado esperado', type: 'textarea' },
      { name: 'indicator', label: 'Indicador', type: 'text' },
      { name: 'related_docs', label: 'Documentação / POP relacionados (títulos separados por ;)', type: 'text' },
      { name: 'checklist', label: 'Checklist relacionado (nome)', type: 'text' },
      { name: 'status', label: 'Status', type: 'select', options: [['ativo', 'Ativo'], ['em_revisao', 'Em revisão'], ['inativo', 'Inativo']], default: 'ativo', required: true, list: true },
    ],
  },
  checklists: {
    label: 'Checklist', plural: 'Checklists', module: 'tarefas', title: 'name', order: 'id',
    fields: [
      BUSINESS('grupo'),
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'frequency', label: 'Frequência', type: 'select', options: [['diario', 'Diário'], ['semanal', 'Semanal'], ['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['atendimento', 'Por atendimento (comercial)']], required: true, list: true },
      { name: 'stage', label: 'Etapa do atendimento', type: 'select', options: [['venda', 'Venda'], ['pos_venda', 'Pós-venda'], ['cancelamento', 'Cancelamento']], list: true, filter: true },
      { name: 'items', label: 'Itens (um por linha)', type: 'json', required: true },
    ],
  },
  // ---------------- Onboarding de colaboradores (por empresa) ----------------
  privacy_consents: {
    label: 'Consentimento', plural: 'Consentimentos (LGPD)', module: 'seguranca', title: 'subject_name', order: 'date DESC, id DESC',
    fields: [
      { name: 'subject_type', label: 'Titular', type: 'select', options: [['aluno', 'Aluno'], ['lead', 'Lead / interessado'], ['funcionario', 'Funcionário'], ['cliente', 'Cliente (GFIT / Game Soul)'], ['parceiro', 'Parceiro'], ['outro', 'Outro']], required: true, default: 'aluno', list: true, filter: true },
      { name: 'subject_name', label: 'Nome do titular', type: 'text', required: true, list: true },
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students' },
      { name: 'purpose', label: 'Finalidade', type: 'select', options: [['prestacao_servico', 'Prestação do serviço (treino/consultoria)'], ['dados_saude', 'Dados de saúde e avaliação física'], ['imagem', 'Fotos e imagem'], ['marketing', 'Comunicação e marketing'], ['compartilhamento', 'Compartilhamento com terceiros'], ['outra', 'Outra']], required: true, list: true, filter: true },
      { name: 'legal_basis', label: 'Base legal', type: 'select', options: [['consentimento', 'Consentimento (art. 7º, I / art. 11, I)'], ['contrato', 'Execução de contrato (art. 7º, V)'], ['obrigacao_legal', 'Obrigação legal (art. 7º, II)'], ['legitimo_interesse', 'Legítimo interesse (art. 7º, IX)'], ['tutela_saude', 'Tutela da saúde (art. 11, II, f)']], required: true, default: 'consentimento', list: true },
      { name: 'granted', label: 'Consentiu', type: 'bool', default: true, list: true },
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'method', label: 'Como foi coletado', type: 'select', options: [['link_aluno', 'Link preenchido pelo aluno'], ['contrato', 'Contrato assinado'], ['presencial', 'Presencial (termo em papel)'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['sistema', 'Sistema']], list: true },
      { name: 'policy_version', label: 'Versão da política', type: 'text' },
      { name: 'evidence', label: 'Evidência (onde está o registro)', type: 'textarea' },
      { name: 'revoked_at', label: 'Revogado em', type: 'date', list: true },
    ],
  },
  data_requests: {
    label: 'Solicitação do titular', plural: 'Solicitações dos titulares (LGPD)', module: 'seguranca', title: 'subject_name', order: "CASE t.status WHEN 'aberta' THEN 0 WHEN 'em_andamento' THEN 1 ELSE 2 END, t.due_date, t.id DESC",
    fields: [
      { name: 'subject_name', label: 'Nome do titular', type: 'text', required: true, list: true },
      { name: 'student_id', label: 'Aluno (se for aluno)', type: 'ref', ref: 'students' },
      { name: 'contact', label: 'Contato', type: 'text' },
      { name: 'kind', label: 'Pedido', type: 'select', options: [['confirmacao', 'Confirmar se tratamos os dados'], ['acesso', 'Acesso aos dados'], ['correcao', 'Correção'], ['eliminacao', 'Eliminação / anonimização'], ['portabilidade', 'Portabilidade (cópia dos dados)'], ['revogacao', 'Revogar consentimento'], ['informacao', 'Com quem compartilhamos']], required: true, list: true, filter: true },
      { name: 'received_date', label: 'Recebido em', type: 'date', required: true, default: 'today', list: true },
      { name: 'due_date', label: 'Responder até (até 15 dias)', type: 'date', list: true },
      { name: 'channel', label: 'Canal', type: 'select', options: [['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['presencial', 'Presencial'], ['outro', 'Outro']] },
      { name: 'status', label: 'Situação', type: 'select', options: [['aberta', 'Aberta'], ['em_andamento', 'Em andamento'], ['concluida', 'Concluída'], ['negada', 'Negada (com justificativa)']], required: true, default: 'aberta', list: true, filter: true },
      { name: 'details', label: 'O que foi pedido', type: 'textarea' },
      { name: 'response', label: 'Resposta / o que foi feito', type: 'textarea' },
      { name: 'retention_note', label: 'Dados mantidos por obrigação legal (e por quê)', type: 'textarea' },
      { name: 'closed_date', label: 'Concluída em', type: 'date' },
    ],
  },
  security_incidents: {
    label: 'Incidente de segurança', plural: 'Incidentes de segurança', module: 'seguranca', title: 'title', order: "CASE t.status WHEN 'encerrado' THEN 1 ELSE 0 END, t.detected_at DESC",
    fields: [
      { name: 'title', label: 'O que aconteceu', type: 'text', required: true, list: true },
      { name: 'detected_at', label: 'Detectado em', type: 'datetime', required: true, list: true },
      { name: 'kind', label: 'Tipo', type: 'select', options: [['vazamento', 'Vazamento de dados'], ['acesso_indevido', 'Acesso indevido'], ['senha', 'Senha exposta / conta invadida'], ['perda', 'Perda ou exclusão de dados'], ['dispositivo', 'Celular / computador perdido ou roubado'], ['golpe', 'Golpe / phishing'], ['indisponibilidade', 'Sistema fora do ar'], ['outro', 'Outro']], required: true, list: true, filter: true },
      { name: 'severity', label: 'Gravidade', type: 'select', options: [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['critica', 'Crítica']], required: true, default: 'media', list: true, filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['aberto', 'Aberto'], ['contido', 'Contido'], ['notificado', 'Notificado'], ['encerrado', 'Encerrado']], required: true, default: 'aberto', list: true, filter: true },
      { name: 'data_affected', label: 'Dados afetados', type: 'textarea' },
      { name: 'subjects_affected', label: 'Quantas pessoas afetadas (aprox.)', type: 'number' },
      { name: 'sensitive_data', label: 'Envolve dados sensíveis (saúde, fotos)', type: 'bool', default: false, list: true },
      { name: 'containment', label: 'Contenção (o que foi feito na hora)', type: 'textarea' },
      { name: 'root_cause', label: 'Causa', type: 'textarea' },
      { name: 'actions', label: 'Ações para não repetir', type: 'textarea' },
      { name: 'anpd_notified', label: 'ANPD comunicada', type: 'bool', default: false },
      { name: 'anpd_notified_at', label: 'ANPD comunicada em', type: 'date' },
      { name: 'subjects_notified', label: 'Titulares avisados', type: 'bool', default: false },
      { name: 'owner', label: 'Responsável', type: 'text', list: true },
    ],
  },
  employees: {
    label: 'Funcionário', plural: 'Funcionários', module: 'onboarding', title: 'name', order: 'name',
    fields: [
      BUSINESS('grupo'),
      { name: 'name', label: 'Nome completo', type: 'text', required: true, list: true },
      { name: 'email', label: 'E-mail', type: 'email', list: true },
      { name: 'phone', label: 'Telefone', type: 'phone', list: true },
      { name: 'job_title', label: 'Cargo', type: 'text', required: true, list: true },
      { name: 'sector', label: 'Setor', type: 'select', options: SECTORS, default: 'operacional', required: true, list: true, filter: true },
      { name: 'specialty', label: 'Especialidade', type: 'text' },
      { name: 'responsibilities', label: 'Responsabilidades (uma por linha)', type: 'json' },
      { name: 'projects', label: 'Projetos em que atua (um por linha)', type: 'json' },
      { name: 'manager', label: 'Gestor(a) direto(a)', type: 'text', list: true },
      { name: 'contract', label: 'Vínculo', type: 'select', options: CONTRACT_KINDS, default: 'clt', list: true },
      { name: 'start_date', label: 'Data de entrada', type: 'date', default: 'today', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: EMPLOYEE_STATUS, default: 'integracao', required: true, list: true, filter: true },
      { name: 'steps_done', label: 'Etapas da integração concluídas', type: 'json' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  client_emails: {
    label: 'E-mail do onboarding de clientes', plural: 'Onboarding de clientes (e-mails)', module: 'comunicacao', title: 'subject', order: 'step, id',
    fields: [
      BUSINESS('gamesoul'),
      { name: 'audience', label: 'Para quem', type: 'select', options: [['todos', 'Todos'], ['treinador', 'Treinador'], ['aluno', 'Aluno']], default: 'todos', list: true, filter: true },
      { name: 'step', label: 'Ordem', type: 'number', required: true, list: true },
      { name: 'day_offset', label: 'Dias depois do cadastro (automação)', type: 'number', min: 0, max: 60 },
      { name: 'phase', label: 'Fase', type: 'text', required: true, list: true },
      { name: 'trigger_when', label: 'Quando disparar', type: 'text', list: true },
      { name: 'goal', label: 'Objetivo', type: 'text', list: true },
      { name: 'subject', label: 'Assunto', type: 'text', required: true, list: true },
      { name: 'body', label: 'Texto do e-mail', type: 'textarea', required: true },
      { name: 'active', label: 'Em uso', type: 'bool', default: true, list: true },
    ],
  },
  app_onboarding: {
    label: 'Passo do onboarding', plural: 'Onboarding (app GFIT, aluno Gika, cliente Game Soul)', module: 'onboarding', title: 'title', order: 'section, step, id',
    fields: [
      BUSINESS('gfit'),
      { name: 'section', label: 'Etapa', type: 'select', options: [['cadastro', 'Cadastro e acesso'], ['treinador', 'Treinador'], ['aluno', 'Aluno'], ['suporte', 'Suporte'], ['entrada', 'Entrada no programa (Gika)'], ['diagnostico', 'Diagnóstico e planejamento (Gika)'], ['acompanhamento', 'Execução e acompanhamento (Gika)'], ['renovacao', 'Reavaliação e renovação (Gika)'], ['compra', 'Compra e pagamento (Game Soul)'], ['envio', 'Separação e envio (Game Soul)'], ['entrega', 'Entrega e pós-venda (Game Soul)'], ['brinde', 'Brindes e fidelidade']], default: 'treinador', required: true, list: true, filter: true },
      { name: 'step', label: 'Ordem', type: 'number', required: true, list: true },
      { name: 'title', label: 'Passo', type: 'text', required: true, list: true },
      { name: 'guide', label: 'Como fazer (passo a passo)', type: 'textarea' },
      { name: 'media_url', label: 'Link do vídeo ou print (opcional)', type: 'url' },
      { name: 'active', label: 'Em uso', type: 'bool', default: true, list: true },
    ],
  },
  onboarding_tracks: {
    label: 'Trilha de onboarding', plural: 'Trilhas de onboarding', module: 'onboarding', title: 'name', order: 'id',
    fields: [
      BUSINESS('gika'),
      { name: 'name', label: 'Função / cargo', type: 'text', required: true, list: true },
      { name: 'collaborator', label: 'Colaborador(a)', type: 'text', list: true },
      { name: 'employee_id', label: 'Funcionário (cadastro)', type: 'ref', ref: 'employees' },
      { name: 'sector', label: 'Setor principal', type: 'select', options: NOTE_AREAS, default: 'operacional', list: true },
      { name: 'mentor', label: 'Responsável pelo acompanhamento', type: 'text', default: 'Gika', list: true },
      { name: 'start_date', label: 'Data de início', type: 'date', list: true },
      { name: 'presentation', label: 'Apresentação da função', type: 'textarea' },
      { name: 'objectives', label: 'Objetivos da função (um por linha)', type: 'json' },
      { name: 'responsibilities', label: 'Responsabilidades (uma por linha)', type: 'json' },
      { name: 'status', label: 'Situação', type: 'select', options: [['ativo', 'Em andamento'], ['concluido', 'Concluído'], ['modelo', 'Modelo']], default: 'ativo', required: true, list: true },
    ],
  },
  onboarding_tasks: {
    label: 'Tarefa de onboarding', plural: 'Tarefas de onboarding', module: 'onboarding', title: 'title', order: 't.stage, t.sort, t.id',
    fields: [
      BUSINESS('gika'),
      { name: 'track_id', label: 'Trilha', type: 'ref', ref: 'onboarding_tracks', required: true, list: true },
      { name: 'stage', label: 'Etapa', type: 'select', options: ONBOARDING_STAGES, default: '1', required: true, list: true, filter: true },
      { name: 'sector', label: 'Setor', type: 'select', options: NOTE_AREAS, default: 'operacional', list: true, filter: true },
      { name: 'title', label: 'Tarefa', type: 'text', required: true, list: true },
      { name: 'description', label: 'O que é e por que importa', type: 'textarea' },
      { name: 'page', label: 'Página do sistema (a setinha mostra)', type: 'select', options: SYSTEM_PAGES },
      { name: 'how_to', label: 'Passo a passo (um por linha — escreva o nome do botão entre aspas, ex.: Clique em "Novo aluno", para a setinha apontar)', type: 'json' },
      { name: 'checklist', label: 'Checklist de conclusão (um por linha)', type: 'json' },
      { name: 'done', label: 'Itens marcados', type: 'json' },
      { name: 'due_date', label: 'Prazo', type: 'date', list: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: PRIORITIES, default: 'media', list: true, filter: true },
      { name: 'responsible', label: 'Responsável', type: 'text', list: true },
      { name: 'employee_id', label: 'Responsável (funcionário)', type: 'ref', ref: 'employees', list: true, filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: ONBOARDING_STATUS, default: 'pendente', required: true, list: true, filter: true },
      { name: 'confirmed_by', label: 'Conclusão confirmada por', type: 'text' },
      { name: 'confirmed_at', label: 'Confirmada em', type: 'datetime' },
      { name: 'doubts', label: 'Dúvidas', type: 'textarea' },
      { name: 'feedback', label: 'Observações e feedback', type: 'textarea' },
      { name: 'sort', label: 'Ordem', type: 'number', default: 0 },
    ],
  },
  tasks: {
    label: 'Tarefa', plural: 'Tarefas', module: 'tarefas', title: 'title', order: "CASE status WHEN 'pendente' THEN 0 ELSE 1 END, due_date",
    fields: [
      BUSINESS('grupo'),
      { name: 'area', label: 'Área', type: 'select', options: NOTE_AREAS, default: 'geral', list: true, filter: true },
      { name: 'title', label: 'Tarefa', type: 'text', required: true, list: true },
      { name: 'due_date', label: 'Prazo', type: 'date', list: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], default: 'media', list: true, filter: true },
      { name: 'repeat', label: 'Repetir', type: 'select', options: [['nao', 'Não repete'], ['diaria', 'Todo dia'], ['dias_uteis', 'Dias úteis (seg a sex)'], ['semanal', 'Toda semana'], ['mensal', 'Todo mês']], default: 'nao', filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['pendente', 'Pendente'], ['concluida', 'Concluída']], default: 'pendente', required: true, list: true, filter: true },
      { name: 'student_id', label: 'Aluno relacionado', type: 'ref', ref: 'students', list: true },
      { name: 'responsible', label: 'Responsável', type: 'text', list: true },
      { name: 'process_id', label: 'Processo', type: 'ref', ref: 'processes' },
      { name: 'meeting_id', label: 'Reunião de origem', type: 'ref', ref: 'meetings' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  // ---------------- Escritório 360 (todo o grupo) ----------------
  meetings: {
    label: 'Reunião', plural: 'Reuniões', module: 'reunioes', title: 'title', order: 'date DESC, id DESC',
    fields: [
      BUSINESS('grupo'),
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'title', label: 'Pauta', type: 'text', required: true, list: true },
      { name: 'participants', label: 'Participantes', type: 'text', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['agendada', 'Agendada'], ['realizada', 'Realizada'], ['cancelada', 'Cancelada']], default: 'agendada', required: true, list: true, filter: true },
      { name: 'notes', label: 'Observações / ata', type: 'textarea' },
      { name: 'decisions', label: 'Decisões', type: 'textarea' },
    ],
  },
  finance_entries: {
    label: 'Lançamento', plural: 'Lançamentos financeiros', module: 'financeiro', title: 'description', order: 'due_date DESC, id DESC',
    fields: [
      BUSINESS('gika'),
      { name: 'kind', label: 'Tipo', type: 'select', options: [['receita', 'Receita'], ['despesa', 'Despesa']], required: true, default: 'despesa', list: true, filter: true },
      { name: 'description', label: 'Descrição', type: 'text', required: true, list: true },
      { name: 'category', label: 'Categoria', type: 'select', options: [['fixa', 'Fixa'], ['variavel', 'Variável'], ['pessoal', 'Pessoal'], ['investimento', 'Investimento'], ['marketing', 'Marketing'], ['ferramentas', 'Ferramentas / assinaturas'], ['impostos', 'Impostos'], ['servicos', 'Serviços / mensalidades'], ['vendas', 'Vendas'], ['outros', 'Outros']], default: 'outros', list: true, filter: true },
      { name: 'amount', label: 'Valor (R$)', type: 'number', required: true, min: 0, list: true },
      { name: 'due_date', label: 'Vencimento / competência', type: 'date', required: true, default: 'today', list: true },
      { name: 'paid', label: 'Pago / recebido', type: 'bool', list: true, filter: true },
      { name: 'paid_date', label: 'Data do pagamento', type: 'date' },
      { name: 'student_id', label: 'Aluno (mensalidade)', type: 'ref', ref: 'students' },
      { name: 'debt_id', label: 'Pagamento da dívida (Pessoal)', type: 'ref', ref: 'debts' },
      { name: 'recurring', label: 'Repete todo mês (vira sozinho para o mês seguinte)', type: 'bool', default: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  debts: {
    label: 'Dívida / empréstimo', plural: 'Dívidas e empréstimos', module: 'financeiro', title: 'title', order: "CASE status WHEN 'aberta' THEN 0 ELSE 1 END, CASE priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, target_date IS NULL, target_date",
    fields: [
      BUSINESS('pessoal'),
      { name: 'title', label: 'O que é', type: 'text', required: true, list: true },
      { name: 'creditor', label: 'Com quem (credor)', type: 'text', list: true },
      { name: 'kind', label: 'Tipo', type: 'select', options: [['emprestimo', 'Empréstimo'], ['cartao', 'Cartão de crédito'], ['financiamento', 'Financiamento'], ['pessoa', 'Pessoa / família'], ['conta', 'Conta atrasada'], ['outros', 'Outros']], default: 'emprestimo', list: true, filter: true },
      { name: 'total', label: 'Valor total da dívida (R$)', type: 'number', required: true, min: 0, list: true },
      { name: 'paid_amount', label: 'Já pago (R$)', type: 'number', min: 0, default: 0, list: true },
      { name: 'monthly', label: 'Quanto consigo pagar por mês (R$)', type: 'number', min: 0 },
      { name: 'target_date', label: 'Quero quitar até (opcional, sem data limite se vazio)', type: 'date', list: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], default: 'media', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['aberta', 'Em aberto'], ['quitada', 'Quitada']], default: 'aberta', required: true, list: true, filter: true },
      { name: 'plan', label: 'Plano de ação (como vou pagar)', type: 'textarea' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  subscriptions: {
    label: 'Assinatura', plural: 'Assinaturas pagas', module: 'financeiro', title: 'name', order: "CASE status WHEN 'ativa' THEN 0 WHEN 'pausada' THEN 1 ELSE 2 END, next_charge IS NULL, next_charge, name",
    fields: [
      BUSINESS('grupo'),
      { name: 'name', label: 'Serviço / ferramenta', type: 'text', required: true, list: true },
      { name: 'category', label: 'Tipo', type: 'select', options: SUBSCRIPTION_TYPES, default: 'sistemas', list: true, filter: true },
      { name: 'amount', label: 'Valor cobrado (R$)', type: 'number', required: true, min: 0, list: true },
      { name: 'cycle', label: 'Cobrança', type: 'select', options: SUBSCRIPTION_CYCLES, default: 'mensal', required: true, list: true },
      { name: 'next_charge', label: 'Próxima cobrança', type: 'date', list: true },
      { name: 'payment_method', label: 'Forma de pagamento', type: 'select', options: [['cartao', 'Cartão de crédito'], ['pix', 'Pix'], ['boleto', 'Boleto'], ['debito', 'Débito automático'], ['outro', 'Outro']], default: 'cartao' },
      { name: 'card', label: 'Cartão / conta usada', type: 'text' },
      { name: 'status', label: 'Situação', type: 'select', options: [['ativa', 'Ativa'], ['pausada', 'Pausada'], ['cancelada', 'Cancelada']], default: 'ativa', required: true, list: true, filter: true },
      { name: 'start_date', label: 'Assinou em', type: 'date' },
      { name: 'url', label: 'Site / link da conta', type: 'text' },
      { name: 'notes', label: 'Observações (para que usa, quem usa)', type: 'textarea' },
    ],
  },
  goals: {
    label: 'Meta', plural: 'Metas e planejamento', module: 'estrategia', title: 'title', order: "CASE horizon WHEN 'semana' THEN 0 WHEN 'mes' THEN 1 WHEN 'trimestre' THEN 2 WHEN 'semestre' THEN 3 ELSE 4 END, due_date",
    fields: [
      BUSINESS('grupo'),
      { name: 'horizon', label: 'Horizonte', type: 'select', options: [['semana', 'Semana'], ['mes', 'Mês'], ['trimestre', 'Trimestre'], ['semestre', 'Semestre'], ['ano', 'Ano']], required: true, default: 'mes', list: true, filter: true },
      { name: 'title', label: 'Meta / prioridade', type: 'text', required: true, list: true },
      { name: 'target', label: 'Alvo (texto)', type: 'text', list: true },
      { name: 'target_value', label: 'Alvo numérico', type: 'number' },
      { name: 'current_value', label: 'Realizado', type: 'number' },
      { name: 'progress', label: 'Progresso (%)', type: 'number', min: 0, max: 100, list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['aberta', 'Em andamento'], ['concluida', 'Concluída'], ['atrasada', 'Atrasada'], ['cancelada', 'Cancelada']], default: 'aberta', required: true, list: true, filter: true },
      { name: 'due_date', label: 'Prazo', type: 'date', list: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  business_kpis: {
    label: 'Indicador', plural: 'Indicadores das empresas', module: 'ceo', title: 'metric', order: 'month DESC, business, metric',
    fields: [
      BUSINESS('gika'),
      { name: 'month', label: 'Mês (AAAA-MM)', type: 'text', required: true, list: true, filter: true },
      { name: 'metric', label: 'Indicador', type: 'text', required: true, list: true },
      { name: 'value', label: 'Valor', type: 'number', list: true },
      { name: 'target', label: 'Meta', type: 'number', list: true },
      { name: 'unit', label: 'Unidade', type: 'text', list: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  marketing_items: {
    label: 'Ação de marketing', plural: 'Marketing', module: 'marketing', title: 'title', order: "CASE status WHEN 'publicado' THEN 1 ELSE 0 END, date",
    fields: [
      BUSINESS('gika'),
      { name: 'title', label: 'Título', type: 'text', required: true, list: true },
      { name: 'type', label: 'Tipo', type: 'select', options: [['conteudo', 'Conteúdo / post'], ['campanha', 'Campanha'], ['anuncio', 'Anúncio'], ['parceria', 'Parceria'], ['evento', 'Evento'], ['operacao', 'Operação / rotina'], ['outro', 'Outro']], default: 'conteudo', required: true, list: true, filter: true },
      { name: 'channel', label: 'Canal', type: 'select', options: [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['whatsapp', 'WhatsApp'], ['site', 'Site / blog'], ['email', 'E-mail'], ['google', 'Google'], ['meta_ads', 'Meta Ads'], ['outro', 'Outro']], list: true, filter: true },
      { name: 'date', label: 'Data prevista', type: 'date', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['ideia', 'Ideia'], ['producao', 'Em produção'], ['agendado', 'Agendado'], ['publicado', 'Publicado']], default: 'ideia', required: true, list: true, filter: true },
      { name: 'responsible', label: 'Responsável', type: 'text', list: true },
      { name: 'link', label: 'Link', type: 'url' },
      { name: 'result', label: 'Resultado (alcance, leads, vendas)', type: 'text' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  ideas: {
    label: 'Ideia', plural: 'Banco de ideias', module: 'estrategia', title: 'title', order: 'id DESC',
    fields: [
      BUSINESS('grupo'),
      { name: 'category', label: 'Categoria', type: 'select', options: [['conteudo', 'Conteúdo'], ['marketing', 'Marketing'], ['produto', 'Produto / serviço'], ['novos_negocios', 'Novos negócios'], ['processo', 'Processo / melhoria'], ['outro', 'Outro']], default: 'outro', required: true, list: true, filter: true },
      { name: 'title', label: 'Ideia', type: 'text', required: true, list: true },
      { name: 'description', label: 'Descrição', type: 'textarea' },
      { name: 'status', label: 'Situação', type: 'select', options: [['nova', 'Nova'], ['avaliando', 'Avaliando'], ['aprovada', 'Aprovada'], ['executada', 'Executada'], ['descartada', 'Descartada']], default: 'nova', required: true, list: true, filter: true },
    ],
  },
  business_models: {
    label: 'Negócio', plural: 'Modelo de negócio', module: 'estrategia', title: 'name', order: 'position, id',
    fields: [
      BUSINESS('gika'),
      { name: 'name', label: 'Negócio / marca', type: 'text', required: true, list: true },
      { name: 'essence', label: 'Papel no ecossistema (= …)', type: 'text', list: true },
      { name: 'essence_note', label: 'Complemento do papel', type: 'text' },
      { name: 'role', label: 'Função', type: 'text' },
      { name: 'promise', label: 'Promessa', type: 'textarea' },
      { name: 'main_client', label: 'Principal cliente', type: 'textarea' },
      { name: 'client', label: 'Cliente', type: 'textarea' },
      { name: 'sells', label: 'O que vende', type: 'textarea' },
      { name: 'revenue', label: 'Como ganha dinheiro', type: 'textarea' },
      { name: 'channels', label: 'Canal de aquisição', type: 'textarea' },
      { name: 'monthly_target', label: 'Meta mensal', type: 'text', list: true },
      { name: 'funnel_stage', label: 'Etapa no funil', type: 'text' },
      { name: 'funnel_text', label: 'Descrição no funil', type: 'textarea' },
      { name: 'position', label: 'Ordem', type: 'number' },
    ],
  },
  agent_tasks: {
    label: 'Tarefa de agente', plural: 'Tarefas dos agentes', module: 'agentes', title: 'title',
    order: "CASE status WHEN 'em_andamento' THEN 0 WHEN 'em_analise' THEN 1 WHEN 'a_fazer' THEN 2 WHEN 'aguardando' THEN 3 ELSE 4 END, due_date, id DESC",
    fields: [
      { name: 'agent', label: 'Agente', type: 'text', required: true, list: true, filter: true },
      { name: 'title', label: 'Tarefa', type: 'text', required: true, list: true },
      { name: 'project', label: 'Projeto', type: 'text', list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['a_fazer', 'A fazer'], ['em_andamento', 'Trabalhando'], ['em_analise', 'Analisando'], ['aguardando', 'Aguardando'], ['concluida', 'Concluída']], default: 'a_fazer', required: true, list: true, filter: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], default: 'media', list: true },
      { name: 'progress', label: 'Progresso (%)', type: 'number', default: 0, list: true },
      { name: 'due_date', label: 'Prazo', type: 'date', list: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  culture_items: {
    label: 'Item de cultura', plural: 'Cultura', module: 'cultura', title: 'title', order: 'section, position, id',
    fields: [
      BUSINESS('grupo'),
      { name: 'section', label: 'Seção', type: 'select', options: [['proposito', 'Propósito'], ['missao', 'Missão'], ['visao', 'Visão'], ['valores', 'Valores'], ['comunicacao', 'Comunicação'], ['manual', 'Manual / regras'], ['gestao', 'Gestão de pessoas'], ['outro', 'Outro']], required: true, list: true, filter: true },
      { name: 'title', label: 'Título', type: 'text', required: true, list: true },
      { name: 'content', label: 'Conteúdo', type: 'textarea' },
      { name: 'position', label: 'Ordem', type: 'number' },
    ],
  },
  people: {
    label: 'Pessoa', plural: 'Equipe e parceiros', module: 'cultura', title: 'name', order: 'name',
    fields: [
      BUSINESS('grupo'),
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'role', label: 'Função', type: 'text', list: true },
      { name: 'kind', label: 'Vínculo', type: 'select', options: [['socio', 'Sócio(a)'], ['colaborador', 'Colaborador(a)'], ['freelancer', 'Freelancer'], ['parceiro', 'Parceiro'], ['fornecedor', 'Fornecedor']], default: 'colaborador', list: true, filter: true },
      { name: 'phone', label: 'Telefone', type: 'phone', list: true },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'status', label: 'Situação', type: 'select', options: [['ativo', 'Ativo'], ['inativo', 'Inativo']], default: 'ativo', required: true, list: true, filter: true },
      { name: 'notes', label: 'Observações (feedbacks, combinados)', type: 'textarea' },
    ],
  },
  plan_items: {
    label: 'Item do planejamento', plural: 'Planejamento estratégico', module: 'estrategia', title: 'title', order: 'year, section, quarter, position, id',
    fields: [
      BUSINESS('grupo'),
      { name: 'year', label: 'Ano', type: 'number', required: true, default: 2027, list: true, filter: true },
      { name: 'section', label: 'Seção', type: 'select', options: PLAN_SECTIONS, required: true, list: true, filter: true },
      { name: 'quarter', label: 'Trimestre (1 a 4)', type: 'number', min: 1, max: 4 },
      { name: 'title', label: 'Título / item', type: 'text', required: true, list: true },
      { name: 'content', label: 'Detalhe', type: 'textarea' },
      { name: 'status', label: 'Situação', type: 'select', options: [['pendente', 'A fazer'], ['andamento', 'Em andamento'], ['concluido', 'Concluído']], default: 'pendente', list: true, filter: true },
      { name: 'position', label: 'Ordem', type: 'number' },
    ],
  },
  business_notes: {
    label: 'Anotação', plural: 'Anotações e painéis', module: 'operacional', title: 'title', order: 'area, title',
    fields: [
      BUSINESS('grupo'),
      { name: 'area', label: 'Área', type: 'select', options: NOTE_AREAS, required: true, list: true, filter: true },
      { name: 'title', label: 'Título', type: 'text', required: true, list: true },
      { name: 'content', label: 'Conteúdo', type: 'textarea' },
    ],
  },
  links: {
    label: 'Link', plural: 'Links e ferramentas', module: 'documentacao', title: 'title', order: 'business, area, title',
    fields: [
      BUSINESS('grupo'),
      { name: 'area', label: 'Área', type: 'select', options: [...NOTE_AREAS, ['onboarding', 'Onboarding']], required: true, default: 'geral', list: true, filter: true },
      { name: 'title', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'url', label: 'Endereço (URL)', type: 'url', required: true, list: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },

  // ---------------- GFIT Trainer ----------------
  gfit_customers: {
    label: 'Assinante', plural: 'Assinantes GFIT', module: 'gfit_clientes', title: 'name', order: "CASE status WHEN 'ativo' THEN 0 WHEN 'trial' THEN 1 WHEN 'inadimplente' THEN 2 ELSE 3 END, name",
    fields: [
      { name: 'name', label: 'Nome do profissional / empresa', type: 'text', required: true, list: true },
      { name: 'email', label: 'E-mail', type: 'email', list: true },
      { name: 'phone', label: 'Telefone', type: 'phone' },
      { name: 'cpf', label: 'CPF', type: 'text' },
      { name: 'cref', label: 'CREF', type: 'text', list: true },
      { name: 'plan', label: 'Plano', type: 'select', options: [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual']], default: 'mensal', required: true, list: true, filter: true },
      { name: 'amount', label: 'Valor por mês (R$)', type: 'number', min: 0, list: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['trial', 'Em teste'], ['ativo', 'Ativo'], ['inadimplente', 'Inadimplente'], ['cancelado', 'Cancelado'], ['teste', 'Cadastro de teste']], default: 'trial', required: true, list: true, filter: true },
      { name: 'start_date', label: 'Início', type: 'date', default: 'today', list: true },
      { name: 'renewal_date', label: 'Próxima renovação', type: 'date', list: true },
      { name: 'students_count', label: 'Alunos na plataforma', type: 'number', min: 0 },
      { name: 'source', label: 'Origem', type: 'select', options: SOURCES },
      { name: 'canceled_at', label: 'Data do cancelamento', type: 'date', system: true },
      { name: 'cancel_reason', label: 'Motivo do cancelamento', type: 'textarea' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  gfit_students: {
    label: 'Aluno da plataforma', plural: 'Alunos da plataforma GFIT', module: 'gfit_clientes', title: 'name', order: 'name',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'email', label: 'E-mail', type: 'email', list: true },
      { name: 'phone', label: 'Telefone', type: 'phone', list: true },
      { name: 'cpf', label: 'CPF', type: 'text' },
      { name: 'customer_id', label: 'Personal vinculado', type: 'ref', ref: 'gfit_customers', list: true, filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['ativo', 'Ativo'], ['inativo', 'Inativo'], ['teste', 'Cadastro de teste']], default: 'ativo', required: true, list: true, filter: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  gfit_leads: {
    label: 'Lead GFIT', plural: 'Funil GFIT', module: 'gfit_comercial', title: 'name', order: 'id DESC',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'company', label: 'Empresa / estúdio', type: 'text', list: true },
      { name: 'phone', label: 'Telefone', type: 'phone', list: true },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'stage', label: 'Etapa', type: 'select', options: GFIT_STAGES, default: 'novo', required: true, list: true, filter: true },
      { name: 'source', label: 'Origem', type: 'select', options: SOURCES, list: true },
      { name: 'next_contact', label: 'Próximo contato', type: 'date', list: true },
      { name: 'customer_id', label: 'Assinante gerado', type: 'ref', ref: 'gfit_customers', system: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  product_items: {
    label: 'Item do roadmap', plural: 'Roadmap', module: 'gfit_produto', title: 'title', order: "CASE priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, id DESC",
    fields: [
      BUSINESS('gfit'),
      { name: 'type', label: 'Tipo', type: 'select', options: [['funcionalidade', 'Funcionalidade'], ['melhoria', 'Melhoria'], ['bug', 'Bug'], ['ideia', 'Ideia']], default: 'funcionalidade', required: true, list: true, filter: true },
      { name: 'title', label: 'Título', type: 'text', required: true, list: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], default: 'media', required: true, list: true, filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: ROADMAP_STATUS, default: 'backlog', required: true, list: true, filter: true },
      { name: 'platform', label: 'Plataforma (GFIT)', type: 'select', options: [['todas', 'Todas'], ['web', 'Web / painel'], ['android', 'Android'], ['ios', 'iOS']], default: 'todas' },
      { name: 'due_date', label: 'Previsão', type: 'date', list: true },
      { name: 'responsible', label: 'Responsável', type: 'text' },
      { name: 'description', label: 'Descrição', type: 'textarea' },
    ],
  },

  // ---------------- Game Soul Sports ----------------
  gs_products: {
    label: 'Produto', plural: 'Produtos Game Soul', module: 'gs_produtos', title: 'name', order: 'name',
    fields: [
      { name: 'sku', label: 'Código (SKU)', type: 'text', list: true },
      { name: 'name', label: 'Produto', type: 'text', required: true, list: true },
      { name: 'category', label: 'Categoria', type: 'text', list: true },
      { name: 'cost', label: 'Custo (R$)', type: 'number', min: 0, list: true },
      { name: 'price', label: 'Preço de venda (R$)', type: 'number', min: 0, required: true, list: true },
      { name: 'stock', label: 'Estoque', type: 'number', default: 0, list: true },
      { name: 'min_stock', label: 'Estoque mínimo', type: 'number', min: 0, default: 0 },
      { name: 'status', label: 'Situação', type: 'select', options: [['ativo', 'Ativo'], ['inativo', 'Inativo']], default: 'ativo', required: true, list: true, filter: true },
      { name: 'supplier', label: 'Fornecedor', type: 'text' },
      { name: 'link', label: 'Link do anúncio', type: 'url' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  gs_returns: {
    label: 'Troca / devolução', plural: 'Trocas e devoluções', module: 'gs_pedidos', title: 'customer', order: 'opened_at DESC, id DESC',
    fields: [
      { name: 'order_id', label: 'Pedido', type: 'ref', ref: 'gs_orders', required: true },
      { name: 'customer', label: 'Cliente', type: 'text', required: true, list: true },
      { name: 'opened_at', label: 'Aberta em', type: 'date', required: true, default: 'today', list: true },
      { name: 'kind', label: 'Tipo', type: 'select', options: [['troca', 'Troca'], ['devolucao', 'Devolução (reembolso)'], ['garantia', 'Garantia / defeito']], required: true, default: 'troca', list: true, filter: true },
      { name: 'reason', label: 'Motivo', type: 'select', options: GS_RETURN_REASONS, required: true, default: 'tamanho', list: true, filter: true },
      { name: 'quantity', label: 'Quantidade que volta', type: 'number', min: 1, required: true, default: 1 },
      { name: 'return_method', label: 'Como o produto volta', type: 'select', options: [['postagem', 'Postagem reversa'], ['coleta', 'Coleta'], ['maos', 'Entrega em mãos']], default: 'postagem' },
      { name: 'tracking', label: 'Código da postagem / coleta', type: 'text' },
      { name: 'photos_link', label: 'Fotos do produto (link do Drive ou WhatsApp)', type: 'text' },
      { name: 'deadline', label: 'Prazo (pelas regras de troca)', type: 'date' },
      { name: 'status', label: 'Situação', type: 'select', options: GS_RETURN_STATUS, required: true, default: 'aberta', list: true, filter: true },
      { name: 'product_ok', label: 'Produto voltou em bom estado (volta para o estoque)', type: 'bool' },
      { name: 'resolution', label: 'Resolução', type: 'select', options: [['novo_produto', 'Enviar produto novo'], ['reembolso', 'Reembolso'], ['vale', 'Vale-compra']], default: 'novo_produto' },
      { name: 'refund_amount', label: 'Valor do reembolso (R$)', type: 'number', min: 0 },
      { name: 'notes', label: 'Observações', type: 'textarea' },
      { name: 'stock_in', label: 'Estoque devolvido', type: 'number', system: true },
      { name: 'stock_out', label: 'Produto novo baixado', type: 'number', system: true },
      { name: 'finance_id', label: 'Lançamento do reembolso', type: 'number', system: true },
    ],
  },
  gs_orders: {
    label: 'Pedido', plural: 'Pedidos Game Soul', module: 'gs_pedidos', title: 'customer', order: 'date DESC, id DESC',
    fields: [
      { name: 'date', label: 'Data', type: 'date', required: true, default: 'today', list: true },
      { name: 'customer', label: 'Cliente', type: 'text', required: true, list: true },
      { name: 'phone', label: 'Telefone', type: 'phone' },
      { name: 'channel', label: 'Canal', type: 'select', options: GS_CHANNELS, required: true, default: 'nuvemshop', list: true, filter: true },
      { name: 'product_id', label: 'Produto', type: 'ref', ref: 'gs_products', required: true, list: true },
      { name: 'quantity', label: 'Quantidade', type: 'number', min: 1, required: true, default: 1, list: true },
      { name: 'total', label: 'Valor total (R$)', type: 'number', min: 0, required: true, list: true },
      { name: 'shipping', label: 'Frete (R$)', type: 'number', min: 0 },
      { name: 'fees', label: 'Taxas do canal (R$)', type: 'number', min: 0 },
      { name: 'status', label: 'Situação', type: 'select', options: GS_ORDER_STATUS, default: 'novo', required: true, list: true, filter: true },
      { name: 'tracking', label: 'Código de rastreio', type: 'text' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },

};

export const optionLabel = (options, value) => {
  const o = (options || []).find((x) => x[0] === value);
  return o ? o[1] : value ?? '';
};

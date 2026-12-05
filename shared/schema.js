// Definição única das entidades do sistema.
// Usada pelo servidor (criação de tabelas + validação) e pelo cliente (formulários + tabelas).
// Para adicionar um campo ou uma entidade nova, basta editar este arquivo:
// as colunas ausentes são criadas automaticamente na próxima inicialização.

export const MODULES = [
  { key: 'dashboard', label: 'Dashboard', path: '/' },
  { key: 'escritorio', label: 'Escritório', path: '/escritorio' },
  { key: 'crm', label: 'CRM e Comercial', path: '/crm' },
  { key: 'alunos', label: 'Alunos', path: '/alunos' },
  { key: 'programas', label: 'Programas e Serviços', path: '/programas' },
  { key: 'avaliacoes', label: 'Avaliações', path: '/avaliacoes' },
  { key: 'treinamentos', label: 'Treinamentos', path: '/treinamentos' },
  { key: 'consultoria', label: 'Consultoria Online', path: '/consultoria' },
  { key: 'evolucao', label: 'Acompanhamento e Evolução', path: '/evolucao' },
  { key: 'agenda', label: 'Agenda', path: '/agenda' },
  { key: 'comunicacao', label: 'Comunicação', path: '/comunicacao' },
  { key: 'processos', label: 'Processos Operacionais', path: '/processos' },
  { key: 'indicadores', label: 'Indicadores e Relatórios', path: '/indicadores' },
  { key: 'documentacao', label: 'Documentação', path: '/documentacao' },
  { key: 'configuracoes', label: 'Configurações', path: '/configuracoes' },
];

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

export const STUDENT_STATUS = [
  ['ativo', 'Ativo'],
  ['pausado', 'Pausado'],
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

const FREQ = [['diario', 'Diário'], ['semanal', 'Semanal'], ['quinzenal', 'Quinzenal'], ['mensal', 'Mensal'], ['sob_demanda', 'Sob demanda']];

// Tipos de campo: text, email, phone, url, textarea, date, datetime, number, select, bool, ref, json
export const ENTITIES = {
  leads: {
    label: 'Lead', plural: 'Leads', module: 'crm', title: 'name', order: 'entry_date DESC, id DESC',
    fields: [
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
  programs: {
    label: 'Programa', plural: 'Programas', module: 'programas', title: 'name', order: 'id',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'category', label: 'Categoria', type: 'select', options: CATEGORIES, list: true },
      { name: 'audience', label: 'Público', type: 'textarea', list: true },
      { name: 'components', label: 'Componentes (um por linha)', type: 'json' },
      { name: 'cycles', label: 'Ciclos disponíveis (semanas)', type: 'text', default: '8,12,24', list: true },
      { name: 'reassessment_weeks', label: 'Reavaliar a cada (semanas)', type: 'number', default: 8 },
      { name: 'price', label: 'Valor de referência (R$)', type: 'number' },
      { name: 'active', label: 'Ativo', type: 'bool', default: true, list: true },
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
      { name: 'start_date', label: 'Data de início', type: 'date', required: true, default: 'today', list: true },
      { name: 'contract_end_date', label: 'Fim do contrato / renovação', type: 'date', list: true },
      { name: 'follow_type', label: 'Tipo de acompanhamento', type: 'select', options: [['presencial', 'Presencial'], ['online', 'Online'], ['hibrido', 'Híbrido']] },
      { name: 'frequency', label: 'Frequência (sessões/semana)', type: 'number' },
      { name: 'status', label: 'Status', type: 'select', options: STUDENT_STATUS, required: true, default: 'ativo', list: true, filter: true },
      { name: 'inactive_since', label: 'Inativo desde', type: 'date', system: true },
      { name: 'source', label: 'Origem', type: 'select', options: SOURCES },
      { name: 'technical_notes', label: 'Observações técnicas', type: 'textarea' },
      { name: 'lgpd_consent', label: 'Consentimento LGPD registrado', type: 'bool', default: false },
      { name: 'lgpd_consent_date', label: 'Data do consentimento', type: 'date' },
      { name: 'lead_id', label: 'Lead de origem', type: 'ref', ref: 'leads', system: true },
    ],
  },
  anamneses: {
    label: 'Anamnese', plural: 'Anamneses', module: 'avaliacoes', parent: 'student_id', order: 'date DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true },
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
  assessments: {
    label: 'Avaliação', plural: 'Avaliações', module: 'avaliacoes', parent: 'student_id', order: 'date DESC',
    fields: [
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true, filter: true },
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
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', required: true, list: true, filter: true },
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'phase', label: 'Fase', type: 'text', list: true },
      { name: 'objective', label: 'Objetivo', type: 'text' },
      { name: 'cycle_weeks', label: 'Ciclo (semanas)', type: 'number', default: 8 },
      { name: 'start_date', label: 'Início', type: 'date', default: 'today', list: true },
      { name: 'end_date', label: 'Término', type: 'date' },
      { name: 'review_date', label: 'Revisar / atualizar em', type: 'date', list: true },
      { name: 'status', label: 'Status', type: 'select', options: [['rascunho', 'Em montagem'], ['revisao', 'Em revisão'], ['entregue', 'Entregue / ativo'], ['encerrado', 'Encerrado']], required: true, default: 'rascunho', list: true, filter: true },
      { name: 'delivered_at', label: 'Entregue em', type: 'date' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
  plan_items: {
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
      { name: 'title', label: 'Título', type: 'text', required: true, list: true },
      { name: 'type', label: 'Tipo', type: 'select', options: EVENT_TYPES, required: true, list: true, filter: true },
      { name: 'start_at', label: 'Início', type: 'datetime', required: true, list: true },
      { name: 'end_at', label: 'Término', type: 'datetime' },
      { name: 'student_id', label: 'Aluno', type: 'ref', ref: 'students', list: true },
      { name: 'lead_id', label: 'Lead', type: 'ref', ref: 'leads' },
      { name: 'status', label: 'Situação', type: 'select', options: [['pendente', 'Pendente'], ['concluido', 'Concluído'], ['cancelado', 'Cancelado']], required: true, default: 'pendente', list: true, filter: true },
      { name: 'notes', label: 'Observações', type: 'textarea' },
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
  processes: {
    label: 'Processo', plural: 'Processos operacionais', module: 'processos', title: 'name', order: 'id',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'objective', label: 'Objetivo', type: 'textarea', list: true },
      { name: 'steps', label: 'Etapas (uma por linha)', type: 'json' },
      { name: 'owner', label: 'Responsável', type: 'text', default: 'Gika', list: true },
      { name: 'frequency', label: 'Frequência', type: 'select', options: FREQ, list: true },
      { name: 'system_used', label: 'Sistema utilizado', type: 'text' },
      { name: 'indicator', label: 'Indicador', type: 'text' },
      { name: 'related_docs', label: 'Documentação relacionada', type: 'text' },
      { name: 'status', label: 'Status', type: 'select', options: [['ativo', 'Ativo'], ['em_revisao', 'Em revisão'], ['inativo', 'Inativo']], default: 'ativo', required: true, list: true },
    ],
  },
  checklists: {
    label: 'Checklist', plural: 'Checklists', module: 'processos', title: 'name', order: 'id',
    fields: [
      { name: 'name', label: 'Nome', type: 'text', required: true, list: true },
      { name: 'frequency', label: 'Frequência', type: 'select', options: [['diario', 'Diário'], ['semanal', 'Semanal'], ['mensal', 'Mensal']], required: true, list: true },
      { name: 'items', label: 'Itens (um por linha)', type: 'json', required: true },
    ],
  },
  tasks: {
    label: 'Tarefa', plural: 'Tarefas operacionais', module: 'processos', title: 'title', order: "CASE status WHEN 'pendente' THEN 0 ELSE 1 END, due_date",
    fields: [
      { name: 'title', label: 'Tarefa', type: 'text', required: true, list: true },
      { name: 'due_date', label: 'Prazo', type: 'date', list: true },
      { name: 'priority', label: 'Prioridade', type: 'select', options: [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], default: 'media', list: true, filter: true },
      { name: 'status', label: 'Situação', type: 'select', options: [['pendente', 'Pendente'], ['concluida', 'Concluída']], default: 'pendente', required: true, list: true, filter: true },
      { name: 'student_id', label: 'Aluno relacionado', type: 'ref', ref: 'students', list: true },
      { name: 'process_id', label: 'Processo', type: 'ref', ref: 'processes' },
      { name: 'notes', label: 'Observações', type: 'textarea' },
    ],
  },
};

export const optionLabel = (options, value) => {
  const o = (options || []).find((x) => x[0] === value);
  return o ? o[1] : value ?? '';
};

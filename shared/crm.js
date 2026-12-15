// CRM Grupo G3 — definições compartilhadas entre servidor e interface.
// As três empresas usam as mesmas chaves do restante do sistema (gika, gfit, gamesoul), então o
// controle de "empresas que o usuário pode ver" (users.businesses) vale também para o CRM.

export const CRM_BUSINESSES = ['gika', 'gfit', 'gamesoul'];

/** Dados iniciais de cada empresa (editáveis em CRM › Configurações › Empresas). */
export const COMPANY_DEFAULTS = {
  gika: {
    name: 'Gika Personal / Gika Treinadora',
    short: 'Gika',
    segment: 'Treinamento físico, personal trainer, consultoria online, avaliação física e funcional e acompanhamento individualizado.',
    goal: 'Deixar de depender só da venda de horas e trabalhar com programas estruturados de acompanhamento.',
    colors: { primary: '#111111', accent: '#F2C200', text: '#FFFFFF' },
  },
  gfit: {
    name: 'GFIT Trainer',
    short: 'GFIT',
    segment: 'Tecnologia: aplicativo de treinamento físico para personal trainers e seus alunos. Feito por profissionais para profissionais.',
    goal: 'Validar o produto, conquistar os primeiros clientes pagantes, aumentar a base de treinadores e melhorar a retenção.',
    colors: { primary: '#0D0D0D', accent: '#1FB25A', text: '#FFFFFF' },
  },
  gamesoul: {
    name: 'Game Soul Sports',
    short: 'Game Soul',
    segment: 'Acessórios e produtos esportivos. Esporte, desempenho, atitude, execução e entrega.',
    goal: 'Desenvolver as vendas, estruturar o atendimento e ampliar a operação nos canais digitais e marketplaces.',
    colors: { primary: '#0B0B0B', accent: '#C8F31D', text: '#0B0B0B' },
  },
};

/** Etapas padrão do funil (cada empresa pode personalizar). kind define o comportamento da etapa. */
export const STAGE_KINDS = [
  ['aberta', 'Em andamento'],
  ['proposta', 'Proposta / oferta'],
  ['ganho', 'Fechado — ganho'],
  ['perdido', 'Fechado — perdido'],
  ['pos_venda', 'Pós-venda'],
];
export const DEFAULT_STAGES = [
  ['Novo contato', 'aberta'],
  ['Primeiro atendimento', 'aberta'],
  ['Em qualificação', 'aberta'],
  ['Oferta apresentada', 'proposta'],
  ['Aguardando decisão', 'proposta'],
  ['Em negociação', 'proposta'],
  ['Fechado — ganho', 'ganho'],
  ['Fechado — perdido', 'perdido'],
  ['Pós-venda', 'pos_venda'],
];

export const CONTACT_STATUS = [
  ['lead', 'Lead / interessado'],
  ['em_atendimento', 'Em atendimento'],
  ['cliente', 'Cliente'],
  ['inativo', 'Inativo'],
  ['perdido', 'Perdido'],
];

export const CRM_SOURCES = [
  ['whatsapp', 'WhatsApp'],
  ['instagram', 'Instagram'],
  ['indicacao', 'Indicação'],
  ['site', 'Site'],
  ['google', 'Google'],
  ['marketplace', 'Marketplace'],
  ['evento', 'Evento / presencial'],
  ['importacao', 'Importado do sistema'],
  ['outros', 'Outros'],
];

export const TASK_STATUS = [
  ['pendente', 'Pendente'],
  ['andamento', 'Em andamento'],
  ['concluida', 'Concluída'],
  ['atrasada', 'Atrasada'], // calculado: pendente/em andamento com prazo vencido
];
export const TASK_PRIORITY = [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']];

export const ACTIVITY_TYPES = [
  ['nota', 'Anotação'],
  ['ligacao', 'Ligação'],
  ['whatsapp', 'WhatsApp'],
  ['email', 'E-mail'],
  ['reuniao', 'Reunião'],
  ['avaliacao', 'Avaliação'],
  ['demonstracao', 'Demonstração'],
  ['proposta', 'Proposta'],
  ['etapa', 'Mudança de etapa'],
  ['reativacao', 'Reativação'],
  ['consentimento', 'Consentimento'],
  ['sistema', 'Sistema'],
];

export const TICKET_TYPES = [['solicitacao', 'Solicitação'], ['reclamacao', 'Reclamação'], ['suporte', 'Suporte'], ['troca', 'Troca / devolução'], ['cancelamento', 'Cancelamento']];
export const TICKET_STATUS = [['aberto', 'Aberto'], ['andamento', 'Em andamento'], ['resolvido', 'Resolvido']];

export const CONVERSATION_STATUS = [['aberta', 'Em atendimento'], ['pendente', 'Aguardando cliente'], ['resolvida', 'Resolvida']];

export const WA_STATUS = {
  nao_configurado: 'Não configurado',
  pendente_validacao: 'Aguardando validação',
  conectado: 'Conectado e validado',
  erro: 'Erro na validação',
  desconectado: 'Desconectado',
};

/** Produtos/serviços e campos próprios de cada empresa (oportunidades e vínculo do contato). */
export const COMPANY_PRODUCTS = {
  gika: ['Personal presencial', 'Consultoria online', 'Programa de acompanhamento', 'Avaliação física e funcional', 'Treinamento esportivo', 'Acompanhamento e reavaliação'],
  gfit: ['Demonstração do aplicativo', 'Teste gratuito', 'Assinatura mensal', 'Assinatura trimestral', 'Assinatura anual', 'Parceria com academia'],
  gamesoul: ['Pedido de produto', 'Recuperação de carrinho', 'Recompra', 'Venda em marketplace', 'Venda no atacado / equipe'],
};
export const DEAL_FIELDS = {
  gika: [
    { name: 'modalidade', label: 'Modalidade', type: 'select', options: [['presencial', 'Presencial'], ['online', 'Online'], ['hibrido', 'Híbrido']] },
    { name: 'periodo', label: 'Período do plano', type: 'select', options: [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['semestral', 'Semestral'], ['anual', 'Anual'], ['avulso', 'Avulso']] },
    { name: 'avaliacao_data', label: 'Data da avaliação', type: 'date' },
  ],
  gfit: [
    { name: 'plano', label: 'Plano', type: 'select', options: [['gratuito', 'Gratuito'], ['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['anual', 'Anual']] },
    { name: 'demo_data', label: 'Data da demonstração', type: 'date' },
    { name: 'teste_fim', label: 'Fim do teste gratuito', type: 'date' },
    { name: 'alunos', label: 'Nº de alunos do treinador', type: 'number' },
  ],
  gamesoul: [
    { name: 'canal', label: 'Canal', type: 'select', options: [['loja', 'Loja online'], ['mercadolivre', 'Mercado Livre'], ['shopee', 'Shopee'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['presencial', 'Presencial / evento']] },
    { name: 'pedido', label: 'Nº do pedido', type: 'text' },
    { name: 'pagamento', label: 'Pagamento', type: 'select', options: [['aguardando', 'Aguardando pagamento'], ['pago', 'Pago'], ['recusado', 'Recusado'], ['estornado', 'Estornado']] },
    { name: 'rastreio', label: 'Código de rastreio', type: 'text' },
  ],
};
export const LINK_FIELDS = {
  gika: [{ name: 'modalidade', label: 'Modalidade de atendimento', type: 'select', options: [['presencial', 'Presencial'], ['online', 'Consultoria online'], ['performance', 'Treinamento esportivo'], ['avaliacao', 'Avaliação']] }],
  gfit: [
    { name: 'perfil', label: 'Perfil', type: 'select', options: [['personal', 'Personal trainer'], ['academia', 'Academia / estúdio'], ['parceiro', 'Parceiro']] },
    { name: 'situacao_app', label: 'Situação no app', type: 'select', options: [['interessado', 'Interessado'], ['teste', 'Em teste'], ['gratuito', 'Usuário gratuito'], ['pagante', 'Pagante'], ['cancelado', 'Cancelado']] },
  ],
  gamesoul: [{ name: 'canal', label: 'Canal preferido', type: 'select', options: [['loja', 'Loja online'], ['marketplace', 'Marketplace'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp']] }],
};

/** Módulos do CRM (cada um com permissão própria). */
export const CRM_MODULE_KEYS = ['crm_painel', 'crm_contatos', 'crm_funil', 'crm_tarefas', 'crm_whatsapp', 'crm_relatorios', 'crm_config'];

/** Perfis do CRM: preenchem as permissões dos módulos do CRM. "admin_geral" vira administrador do sistema. */
const ALL = ['ver', 'cadastrar', 'editar', 'excluir', 'administrar'];
const RW = ['ver', 'cadastrar', 'editar'];
export const CRM_PROFILES = [
  ['admin_geral', 'Administrador geral', 'Acesso total a todas as empresas, configurações e integrações.', null],
  ['gestor', 'Gestor da empresa', 'Administra o CRM das empresas escolhidas: funil, equipe, automações e relatórios.', {
    crm_painel: ALL, crm_contatos: ALL, crm_funil: ALL, crm_tarefas: ALL, crm_whatsapp: ALL, crm_relatorios: ALL, crm_config: ALL,
  }],
  ['comercial', 'Comercial', 'Contatos, funil, tarefas e WhatsApp. Sem exclusão e sem configurações.', {
    crm_painel: ['ver'], crm_contatos: RW, crm_funil: RW, crm_tarefas: RW, crm_whatsapp: RW, crm_relatorios: ['ver'],
  }],
  ['atendimento', 'Atendimento', 'Caixa de entrada do WhatsApp, contatos e tarefas. Vê o funil.', {
    crm_painel: ['ver'], crm_contatos: RW, crm_funil: ['ver'], crm_tarefas: RW, crm_whatsapp: RW,
  }],
  ['suporte', 'Suporte', 'Solicitações, WhatsApp e tarefas de pós-venda.', {
    crm_contatos: ['ver', 'editar'], crm_tarefas: RW, crm_whatsapp: RW,
  }],
];

/** Automações disponíveis (configuráveis por empresa). */
export const AUTOMATIONS = [
  { kind: 'novo_lead', label: 'Notificação de novos leads', desc: 'Avisa a equipe da empresa (sino do sistema) quando um lead novo entra.', params: [] },
  { kind: 'primeiro_atendimento', label: 'Lembrete de primeiro atendimento', desc: 'Cria uma tarefa quando um lead fica sem nenhum atendimento registrado depois do prazo.', params: [{ name: 'hours', label: 'Horas sem atendimento', def: 2 }] },
  { kind: 'followup_proposta', label: 'Follow-up de propostas', desc: 'Cria tarefa de follow-up para oportunidades paradas numa etapa de proposta.', params: [{ name: 'days', label: 'Dias na etapa', def: 2 }] },
  { kind: 'sem_resposta', label: 'Clientes sem resposta', desc: 'Cria tarefa quando o cliente não responde a última mensagem enviada.', params: [{ name: 'days', label: 'Dias sem resposta', def: 3 }] },
  { kind: 'oportunidade_parada', label: 'Oportunidades paradas', desc: 'Cria tarefa para oportunidades abertas sem mudança de etapa.', params: [{ name: 'days', label: 'Dias parada', def: 7 }] },
  { kind: 'boas_vindas', label: 'Mensagem de boas-vindas', desc: 'Responde automaticamente a primeira mensagem de um contato novo no WhatsApp (dentro da janela de 24 h aberta pelo cliente).', params: [{ name: 'text', label: 'Texto da mensagem', def: '', type: 'textarea' }] },
  { kind: 'pos_venda', label: 'Pós-venda', desc: 'Cria tarefa de pós-venda após o fechamento. Opcional: envia um modelo aprovado pela Meta a quem deu consentimento.', params: [{ name: 'days', label: 'Dias após o fechamento', def: 7 }, { name: 'template', label: 'Modelo aprovado (opcional)', def: '', type: 'template' }] },
  { kind: 'reativacao', label: 'Reativação de clientes', desc: 'Cria tarefa para clientes sem interação há muito tempo. Opcional: modelo aprovado para quem deu consentimento.', params: [{ name: 'days', label: 'Dias sem interação', def: 60 }, { name: 'template', label: 'Modelo aprovado (opcional)', def: '', type: 'template' }] },
  { kind: 'renovacao', label: 'Lembrete de renovação', desc: 'Cria tarefa antes da data de renovação da oportunidade ganha. Opcional: modelo aprovado para quem deu consentimento.', params: [{ name: 'days', label: 'Dias antes da renovação', def: 15 }, { name: 'template', label: 'Modelo aprovado (opcional)', def: '', type: 'template' }] },
];

export const label = (options, value) => (options.find((o) => o[0] === value) || [null, value ?? ''])[1];

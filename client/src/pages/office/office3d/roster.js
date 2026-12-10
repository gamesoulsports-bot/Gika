// Equipe do Escritório Virtual de IA: setores, personagens e status.

export const SECTORS = [
  { key: 'gestao', label: 'Gestão', icon: '🧭', color: '#f6e7b8', accent: '#e8c547', x: -12, z: -7.5 },
  { key: 'financeiro', label: 'Financeiro', icon: '💰', color: '#d7ecd3', accent: '#4f9a5b', x: 0, z: -7.5 },
  { key: 'marketing', label: 'Marketing', icon: '📣', color: '#f7d9d2', accent: '#e07a5f', x: 12, z: -7.5 },
  { key: 'comercial', label: 'Comercial', icon: '🤝', color: '#d6e3f4', accent: '#3d6e9c', x: -12, z: 7.5 },
  { key: 'tecnologia', label: 'Tecnologia', icon: '💻', color: '#e2daf4', accent: '#7a4fa0', x: 0, z: 7.5 },
  { key: 'operacoes', label: 'Operações', icon: '⚙️', color: '#f2e4cf', accent: '#c2543a', x: 12, z: 7.5 },
];

// Status do personagem (o que ele está fazendo).
export const STATUS = [
  { key: 'trabalhando', label: 'Trabalhando', icon: '💻', color: '#22a35a' },
  { key: 'analisando', label: 'Analisando', icon: '🔍', color: '#2f80d1' },
  { key: 'aguardando', label: 'Aguardando', icon: '⏳', color: '#e0a020' },
  { key: 'concluido', label: 'Concluído', icon: '✅', color: '#8b5cf6' },
];

// Situação das tarefas (colunas do quadro).
export const TASK_STATUS = [
  { key: 'a_fazer', label: 'A fazer', color: '#9ca3af' },
  { key: 'em_andamento', label: 'Trabalhando', color: '#22a35a' },
  { key: 'em_analise', label: 'Analisando', color: '#2f80d1' },
  { key: 'aguardando', label: 'Aguardando', color: '#e0a020' },
  { key: 'concluida', label: 'Concluída', color: '#8b5cf6' },
];

// queue: setor do painel de pendências do sistema; ai: sala do agente de IA para conversar.
export const CHARS = [
  { key: 'cora', name: 'Cora', sector: 'gestao', role: 'CEO 360', specialty: 'Metas, estratégia e decisões do grupo', ai: 'ceo', queue: 'ceo', link: '/estrategia',
    look: { skin: '#f3d0b5', hair: '#111111', shirt: '#111111', pants: '#3a3a3a', long: true } },
  { key: 'sol', name: 'Sol', sector: 'gestao', role: 'Secretária executiva', specialty: 'Agenda, compromissos e organização do dia', ai: 'secretaria', queue: 'agenda', link: '/agenda',
    look: { skin: '#a8714e', hair: '#3a1f12', shirt: '#d17a9a', pants: '#2b2f3a', long: true } },
  { key: 'leo', name: 'Léo', sector: 'financeiro', role: 'Analista de mensalidades', specialty: 'Cobranças e recebimentos da Gika', ai: 'financeiro', queue: 'financeiro', link: '/financeiro',
    look: { skin: '#d9a17a', hair: '#26180f', shirt: '#0f766e', pants: '#2b2f3a' } },
  { key: 'nina', name: 'Nina', sector: 'financeiro', role: 'Controller do grupo', specialty: 'Contas, fluxo de caixa e fechamento', ai: 'financeiro', queue: 'financeiro_grupo', link: '/financeiro',
    look: { skin: '#f1c7a5', hair: '#111111', shirt: '#2b2b2b', pants: '#4b5563', bun: true, glasses: true } },
  { key: 'mel', name: 'Mel', sector: 'marketing', role: 'Estrategista de marketing', specialty: 'Conteúdo, campanhas e redes sociais', ai: 'marketing', queue: 'marketing', link: '/marketing',
    look: { skin: '#c68a62', hair: '#d9a441', shirt: '#e8c547', pants: '#2b2f3a', long: true } },
  { key: 'duda', name: 'Duda', sector: 'marketing', role: 'E-commerce Game Soul', specialty: 'Loja, produtos, estoque e pedidos', ai: 'gamesoul', queue: 'gamesoul', link: '/gamesoul',
    look: { skin: '#e8b48f', hair: '#8a6238', shirt: '#3c5a2a', pants: '#2b2f3a', long: true } },
  { key: 'bia', name: 'Bia', sector: 'comercial', role: 'Executiva comercial', specialty: 'Leads, propostas e fechamento', ai: 'comercial', queue: 'comercial', link: '/crm',
    look: { skin: '#f1c7a5', hair: '#3b2416', shirt: '#b88a2e', pants: '#2b2f3a', long: true } },
  { key: 'rafa', name: 'Rafa', sector: 'comercial', role: 'Relacionamento', specialty: 'Renovações e pós-venda', ai: 'comercial', queue: 'relacionamento', link: '/alunos',
    look: { skin: '#8d5a3b', hair: '#1d1310', shirt: '#2f7d6b', pants: '#3a3a3a' } },
  { key: 'gui', name: 'Gui', sector: 'comercial', role: 'Sucesso do cliente GFIT', specialty: 'Treinadores assinantes do app', ai: 'gfit', queue: 'gfit', link: '/gfit',
    look: { skin: '#c68a62', hair: '#1d1310', shirt: '#9bbf1f', pants: '#2b2f3a' } },
  { key: 'kai', name: 'Kai', sector: 'tecnologia', role: 'Engenheiro de sistemas', specialty: 'Integrações, backups e segurança', ai: 'operacional', queue: null, link: '/configuracoes',
    look: { skin: '#e8b48f', hair: '#2a2a2a', shirt: '#3d6e9c', pants: '#1f2937', glasses: true } },
  { key: 'iris', name: 'Íris', sector: 'tecnologia', role: 'Cientista de dados', specialty: 'Indicadores, relatórios e automações', ai: 'ceo', queue: null, link: '/indicadores',
    look: { skin: '#a8714e', hair: '#5b2a86', shirt: '#7a4fa0', pants: '#2b2f3a', long: true } },
  { key: 'ana', name: 'Ana', sector: 'operacoes', role: 'Avaliadora física', specialty: 'Avaliações e reavaliações', ai: 'operacional', queue: 'avaliacoes', link: '/avaliacoes',
    look: { skin: '#e8b48f', hair: '#7a3d1c', shirt: '#5b6fb5', pants: '#2b2f3a', long: true } },
  { key: 'teo', name: 'Téo', sector: 'operacoes', role: 'Treinador', specialty: 'Montagem e atualização de treinos', ai: 'operacional', queue: 'treinos', link: '/treinamentos',
    look: { skin: '#c68a62', hair: '#2a2a2a', shirt: '#c2543a', pants: '#1f2937' } },
  { key: 'clara', name: 'Clara', sector: 'operacoes', role: 'Consultora online', specialty: 'Check-ins e acompanhamento', ai: 'operacional', queue: 'consultoria', link: '/consultoria',
    look: { skin: '#f3d0b5', hair: '#d9a441', shirt: '#7a4fa0', pants: '#2b2f3a', long: true } },
  { key: 'davi', name: 'Davi', sector: 'operacoes', role: 'Analista de processos', specialty: 'Processos, checklists e tarefas', ai: 'operacional', queue: 'processos', link: '/processos',
    look: { skin: '#ecc19c', hair: '#5a5a5a', shirt: '#3d6e9c', pants: '#2b2f3a', glasses: true } },
];

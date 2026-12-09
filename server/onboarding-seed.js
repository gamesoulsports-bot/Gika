import { db } from './db.js';
import { create } from './crud.js';

// Trilhas iniciais de onboarding, uma por empresa. Cada uma pode ser editada ou duplicada para cada colaborador.
// No passo a passo, o texto entre aspas é o nome do botão/aba: a setinha do tour aponta para ele na tela.
const SYS = { id: null, name: 'sistema' };
const addDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

// [etapa, setor, título, descrição, página, passo a passo, checklist, prazo (dias), prioridade]
const T = (stage, sector, title, description, page, how_to, checklist, days, priority = 'media') => ({ stage, sector, title, description, page, how_to, checklist, days, priority });

const COMMON_START = (empresa, culturaPage = '/cultura') => [
  T('1', 'pessoas', `Conhecer a ${empresa}: propósito, valores e jeito de trabalhar`,
    'Antes de executar qualquer tarefa, entenda por que a empresa existe e como queremos que o cliente se sinta.',
    culturaPage,
    ['Abra a página Cultura & Pessoas no menu', 'Selecione a aba da empresa no topo da página', 'Leia propósito, missão, visão e valores', 'Leia o manual de comunicação'],
    ['Li propósito, missão, visão e valores', 'Li o manual de comunicação', 'Anotei minhas dúvidas no campo Dúvidas'], 1, 'alta'),
  T('1', 'operacional', 'Ler os processos da empresa',
    'Os processos mostram, etapa por etapa, como cada atividade deve ser feita. É a base para não haver retrabalho.',
    '/processos',
    ['Abra "Processos, Operacional & Comercial" no menu', 'Clique na aba da empresa no topo', 'Leia cada cartão de processo: objetivo, etapas, responsável e indicador', 'Clique em "Fluxograma" para ver o caminho completo de cada processo'],
    ['Li todos os processos ativos', 'Entendi quem é o responsável por cada um', 'Vi o fluxograma'], 2, 'alta'),
];

export const ONBOARDING = {
  gika: {
    track: {
      name: 'Assistente operacional e de atendimento', sector: 'operacional', mentor: 'Gika',
      presentation: 'Você vai apoiar a Gika no atendimento de leads e alunos, na organização da agenda, no controle das mensalidades e no acompanhamento da consultoria online. Seu trabalho garante que nenhum aluno fique sem resposta e que a operação rode todos os dias sem depender da Gika para cada detalhe.',
      objectives: ['Responder leads e alunos no mesmo dia', 'Manter cadastro, agenda e mensalidades sempre atualizados', 'Garantir que check-ins e treinos sejam entregues no prazo', 'Executar as rotinas diárias e semanais sem precisar de lembrete'],
      responsibilities: ['Atendimento comercial (CRM)', 'Cadastro e atualização de alunos', 'Agenda e confirmações', 'Cobrança e baixa de mensalidades', 'Apoio à consultoria online'],
    },
    tasks: [
      ...COMMON_START('Gika Treinadora'),
      T('2', 'geral', 'Conhecer o Dashboard Gika', 'É a primeira tela do dia: mostra mensalidades vencidas, treinos vencendo e o que precisa de atenção.', '/gika',
        ['Clique em "Dashboard Gika" no menu Gika Treinadora', 'Veja os indicadores do topo (alunos ativos, mensalidades, treinos)', 'Veja a lista de mensalidades vencidas e a receber'],
        ['Sei onde ver as mensalidades vencidas', 'Sei onde ver os treinos que vencem'], 3),
      T('2', 'comercial', 'Cadastrar e acompanhar um lead no CRM', 'Todo contato interessado vira um lead. O CRM mostra em que etapa cada um está e qual é a próxima ação.', '/crm',
        ['Clique em "CRM e Comercial" no menu', 'Clique em "Novo lead"', 'Preencha nome, telefone, origem e objetivo', 'Defina a próxima ação e a data do próximo contato', 'Arraste o cartão para a etapa certa do funil conforme a conversa avança'],
        ['Cadastrei um lead de teste', 'Movi o lead entre etapas', 'Registrei a próxima ação'], 4, 'alta'),
      T('2', 'operacional', 'Cadastrar um aluno e conhecer a ficha', 'A ficha do aluno reúne dados, avaliações, treinos, evolução e pagamentos.', '/alunos',
        ['Clique em "Alunos" no menu', 'Clique em "Novo aluno"', 'Preencha os dados, o programa e o dia de vencimento', 'Abra a ficha do aluno e passe por cada aba'],
        ['Cadastrei um aluno de teste', 'Conheci as abas da ficha do aluno'], 5),
      T('2', 'operacional', 'Usar a Agenda', 'Aulas, avaliações, check-ins e compromissos ficam na Agenda.', '/agenda',
        ['Clique em "Agenda" no menu Escritório 360', 'Veja os compromissos do dia e da semana', 'Crie um compromisso de teste'],
        ['Sei ver a agenda do dia', 'Criei um compromisso'], 5),
      T('2', 'operacional', 'Acompanhar a Consultoria Online', 'Mostra em que etapa está cada aluno online: onboarding, anamnese, avaliação, treino e check-ins.', '/consultoria',
        ['Clique em "Consultoria Online" no menu', 'Veja a etapa de cada aluno', 'Abra um aluno e veja os check-ins'],
        ['Sei identificar quem está com check-in pendente'], 6),
      T('3', 'operacional', 'Executar a rotina diária da Gika', 'Checklist que reinicia todo dia. Marque cada item conforme fizer.', '/tarefas',
        ['Clique em "Checklists" no menu Escritório 360', 'Selecione a aba "Gika Treinadora"', 'Faça cada item da "Rotina diária" e marque o quadradinho'],
        ['Fiz a rotina diária completa por 3 dias seguidos'], 7, 'alta'),
      T('3', 'financeiro', 'Cobrar e dar baixa nas mensalidades', 'Mensalidade vencida precisa de contato no mesmo dia; a paga precisa de baixa para o financeiro bater.', '/financeiro?empresa=gika',
        ['Abra "Financeiro Gika" no menu', 'Filtre os lançamentos a receber vencidos', 'Envie a mensagem de cobrança pelo WhatsApp', 'Quando pagar, clique na situação para dar baixa'],
        ['Cobrei as mensalidades vencidas', 'Dei baixa nas pagas'], 10, 'alta'),
      T('3', 'comercial', 'Enviar mensagens com os modelos de comunicação', 'Os modelos garantem o mesmo padrão de boas-vindas, onboarding, check-in e renovação.', '/comunicacao',
        ['Clique em "Comunicação" no menu', 'Escolha um modelo (boas-vindas, check-in, renovação)', 'Envie para um aluno de teste'],
        ['Conheci os modelos', 'Enviei uma mensagem usando um modelo'], 10),
      T('4', 'operacional', 'Rodar uma semana completa com autonomia', 'Executar as rotinas diárias e semanais sozinho(a), registrando dúvidas e melhorias.', '/tarefas',
        ['Faça a rotina diária todos os dias', 'Faça a rotina semanal', 'Registre aqui o que poderia melhorar'],
        ['Rotina diária feita a semana toda', 'Rotina semanal feita', 'Feedback registrado'], 14),
    ],
  },
  gfit: {
    track: {
      name: 'Assistente comercial e de suporte GFIT', sector: 'comercial', mentor: 'Gika',
      presentation: 'Você vai cuidar dos treinadores que usam ou testam o GFIT Trainer: responder leads, acompanhar o teste grátis, ajudar no primeiro acesso e registrar problemas e pedidos de melhoria para o produto.',
      objectives: ['Converter treinadores em teste em assinantes', 'Responder suporte no mesmo dia', 'Registrar todo bug e pedido de melhoria no roadmap', 'Reduzir cancelamentos com acompanhamento próximo'],
      responsibilities: ['Funil comercial do GFIT', 'Onboarding dos treinadores', 'Suporte a personais e alunos', 'Cobrança e inadimplência', 'Registro de melhorias do produto'],
    },
    tasks: [
      ...COMMON_START('GFIT Trainer'),
      T('2', 'geral', 'Conhecer o Painel GFIT', 'Mostra assinantes, MRR, testes em andamento e cancelamentos.', '/gfit',
        ['Clique em "Painel GFIT" no menu GFIT Trainer', 'Veja os indicadores de assinantes e MRR', 'Veja quem está em teste grátis'],
        ['Sei onde ver assinantes e MRR'], 3),
      T('2', 'comercial', 'Trabalhar o funil comercial', 'Cada treinador interessado entra no funil e avança até assinar.', '/gfit-comercial',
        ['Clique em "Comercial (funil)" no menu', 'Clique em "Novo lead"', 'Preencha os dados e a próxima ação', 'Arraste o cartão conforme a negociação avança'],
        ['Cadastrei um lead de teste', 'Movi o lead no funil'], 4, 'alta'),
      T('2', 'operacional', 'Cadastrar e acompanhar assinantes', 'A lista de assinantes mostra plano, situação e vencimento de cada treinador.', '/gfit-assinantes',
        ['Clique em "Assinantes" no menu', 'Clique em "Novo assinante"', 'Confira plano, situação e data de vencimento'],
        ['Sei cadastrar e atualizar um assinante'], 5),
      T('2', 'produto', 'Registrar bugs e melhorias no roadmap', 'Tudo o que os treinadores pedem ou reclamam vira item no roadmap.', '/gfit-produto',
        ['Clique em "Produto e roadmap" no menu', 'Clique em "Novo item"', 'Descreva o problema ou pedido e quem pediu'],
        ['Registrei um item de teste no roadmap'], 6),
      T('3', 'operacional', 'Executar a rotina diária do GFIT', 'Suporte, novos leads, pagamentos e erros do app — todos os dias.', '/tarefas?empresa=gfit',
        ['Abra "Checklists GFIT" no menu GFIT Trainer', 'Faça cada item da "GFIT — Rotina diária" e marque'],
        ['Fiz a rotina diária por 3 dias seguidos'], 7, 'alta'),
      T('3', 'comercial', 'Acompanhar treinadores em teste grátis', 'Contato no 3º e no 7º dia aumenta muito a conversão.', '/gfit-comercial',
        ['Abra "Comercial (funil)"', 'Veja os cartões na etapa "Em teste grátis"', 'Entre em contato no 3º e no 7º dia e registre a próxima ação'],
        ['Contatei todos os treinadores em teste'], 10, 'alta'),
      T('4', 'operacional', 'Rodar uma semana completa com autonomia', 'Executar as rotinas diárias e semanais sozinho(a) e registrar melhorias.', '/tarefas?empresa=gfit',
        ['Faça a rotina diária todos os dias', 'Faça a rotina semanal', 'Registre aqui o que poderia melhorar'],
        ['Rotina diária feita a semana toda', 'Rotina semanal feita', 'Feedback registrado'], 14),
    ],
  },
  gamesoul: {
    track: {
      name: 'Assistente de vendas e logística Game Soul', sector: 'operacional', mentor: 'Gika',
      presentation: 'Você vai cuidar do caminho do pedido na Game Soul Sports: atender o cliente, registrar a venda, separar, embalar, despachar, acompanhar a entrega e manter o estoque certo.',
      objectives: ['Responder clientes no mesmo dia', 'Despachar pedidos pagos em até 1 dia útil', 'Manter o estoque sempre atualizado', 'Resolver trocas e devoluções dentro do prazo'],
      responsibilities: ['Atendimento e vendas', 'Registro de pedidos', 'Separação, embalagem e envio', 'Pós-venda e trocas', 'Controle de estoque'],
    },
    tasks: [
      ...COMMON_START('Game Soul Sports'),
      T('2', 'geral', 'Conhecer o Painel Game Soul', 'Mostra vendas, pedidos a despachar e produtos com estoque baixo.', '/gamesoul',
        ['Clique em "Painel Game Soul" no menu Game Soul Sports', 'Veja vendas do mês e pedidos pendentes', 'Veja os produtos abaixo do estoque mínimo'],
        ['Sei onde ver os pedidos pendentes e o estoque baixo'], 3),
      T('2', 'comercial', 'Registrar um pedido', 'Todo pedido (loja, marketplace, WhatsApp ou Instagram) é registrado aqui.', '/gamesoul-pedidos',
        ['Clique em "Pedidos" no menu', 'Clique em "Novo pedido"', 'Preencha cliente, canal, produto, quantidade e valor', 'Atualize a situação: pago → enviado → entregue', 'Informe o código de rastreio quando enviar'],
        ['Registrei um pedido de teste', 'Atualizei a situação até "Entregue"'], 4, 'alta'),
      T('2', 'operacional', 'Conferir produtos e estoque', 'O estoque precisa bater com o físico para não vender o que não tem.', '/gamesoul-produtos',
        ['Clique em "Produtos e estoque" no menu', 'Confira estoque e estoque mínimo de cada produto', 'Atualize o estoque de um produto'],
        ['Conferi o estoque de todos os produtos'], 5),
      T('3', 'operacional', 'Executar a rotina diária da Game Soul', 'Mensagens, pagamentos, despacho e rastreamento — todos os dias.', '/tarefas?empresa=gamesoul',
        ['Abra "Checklists Game Soul" no menu Game Soul Sports', 'Faça cada item da "Game Soul — Rotina diária" e marque'],
        ['Fiz a rotina diária por 3 dias seguidos'], 7, 'alta'),
      T('3', 'operacional', 'Seguir o processo de separação e envio', 'Conferência e embalagem corretas evitam troca e reclamação.', '/processos',
        ['Abra "Processos, Operacional & Comercial"', 'Clique na aba "Game Soul Sports"', 'Leia o processo "Separação e envio" e siga as etapas no próximo pedido'],
        ['Despachei um pedido seguindo todas as etapas'], 10),
      T('4', 'operacional', 'Rodar uma semana completa com autonomia', 'Executar as rotinas diárias e semanais sozinho(a) e registrar melhorias.', '/tarefas?empresa=gamesoul',
        ['Faça a rotina diária todos os dias', 'Faça a rotina semanal', 'Registre aqui o que poderia melhorar'],
        ['Rotina diária feita a semana toda', 'Rotina semanal feita', 'Feedback registrado'], 14),
    ],
  },
  grupo: {
    track: {
      name: 'Assistente administrativo do grupo', sector: 'financeiro', mentor: 'Gika',
      presentation: 'Você vai apoiar a gestão do Ecossistema Gika 360 (Gika Treinadora, GFIT Trainer e Game Soul Sports): financeiro, agenda, reuniões e organização dos documentos e acessos.',
      objectives: ['Manter o financeiro das três empresas em dia', 'Organizar agenda e reuniões com pauta e tarefas', 'Manter documentos e links organizados'],
      responsibilities: ['Contas a pagar e a receber', 'Agenda e reuniões', 'Documentação e links', 'Rotinas de gestão'],
    },
    tasks: [
      ...COMMON_START('Grupo Gika'),
      T('2', 'geral', 'Conhecer o CEO 360', 'Visão geral do grupo: contas em atraso, tarefas, compromissos e resultado por empresa.', '/',
        ['Clique em "CEO 360" no menu Escritório 360', 'Veja contas em atraso, tarefas e compromissos do dia', 'Veja o resultado por empresa'],
        ['Sei ler o CEO 360'], 3),
      T('2', 'financeiro', 'Lançar e dar baixa no Financeiro', 'Cada empresa tem seu financeiro separado. Toda conta paga ou recebida precisa de baixa.', '/financeiro',
        ['Clique em "Financeiro" no menu', 'Escolha a empresa no topo', 'Adicione um lançamento', 'Clique na situação para marcar como pago'],
        ['Fiz um lançamento de teste', 'Dei baixa em um lançamento'], 4, 'alta'),
      T('2', 'operacional', 'Registrar uma reunião e as tarefas', 'Reunião sem registro vira retrabalho. Pauta, decisões e tarefas ficam aqui.', '/reunioes',
        ['Clique em "Reuniões" no menu', 'Clique em "Nova reunião"', 'Preencha pauta, decisões e próximos passos'],
        ['Registrei uma reunião de teste'], 5),
      T('2', 'geral', 'Organizar documentos e links', 'Contratos, modelos e links importantes de cada empresa ficam em um só lugar.', '/documentacao',
        ['Clique em "Documentação e Links" no menu', 'Clique em "Novo link"', 'Cadastre um link importante com a empresa certa'],
        ['Cadastrei um link'], 6),
      T('3', 'financeiro', 'Executar a rotina diária e mensal da gestão', 'Rotinas de gestão do grupo: CEO 360, baixas do dia e fechamento do mês.', '/tarefas',
        ['Clique em "Checklists" no menu', 'Selecione a aba "Grupo / Ecossistema"', 'Faça a "Gestão — Rotina diária" e marque cada item'],
        ['Fiz a rotina diária por 3 dias seguidos', 'Acompanhei um fechamento mensal'], 10, 'alta'),
      T('4', 'geral', 'Rodar uma semana completa com autonomia', 'Executar as rotinas sozinho(a) e registrar melhorias.', '/tarefas',
        ['Faça as rotinas da semana', 'Registre aqui o que poderia melhorar'],
        ['Rotinas da semana feitas', 'Feedback registrado'], 14),
    ],
  },
};

export function seedOnboarding() {
  const has = db.prepare('SELECT 1 FROM onboarding_tracks WHERE business = ?');
  for (const [business, { track, tasks }] of Object.entries(ONBOARDING)) {
    if (has.get(business)) continue;
    const t = create('onboarding_tracks', { business, status: 'ativo', start_date: addDays(0), ...track }, SYS);
    tasks.forEach(({ days, ...task }, i) => {
      create('onboarding_tasks', { business, track_id: t.id, responsible: 'Colaborador(a)', status: 'pendente', due_date: addDays(days), sort: i, done: [], ...task }, SYS);
    });
  }
}

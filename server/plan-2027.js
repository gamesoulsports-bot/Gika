// Planejamento Estratégico Grupo G3 — 2027 (documento enviado pela Gika).
// Cada linha vira um item de `plan_items`; as metas viram `goals` do ano.
import { db } from './db.js';
import { create } from './crud.js';

const YEAR = 2027;
const SYS = { id: null, name: 'sistema' };

const T = (title, content) => ({ title, content });

export const PLAN_2027 = {
  grupo: {
    direcionamento: [
      T('Direcionamento estratégico', 'Em 2026, o foco esteve na organização, estruturação de processos, validação de produtos e início da integração das três empresas. Para 2027, o Grupo G3 avançará para uma etapa de consolidação: fortalecer as operações, aumentar o faturamento, melhorar a conversão, desenvolver receitas recorrentes e reduzir a dependência da execução centralizada.\n\nO objetivo é construir empresas que cresçam com organização, previsibilidade financeira, processos claros e capacidade de delegação.'),
      T('Lema do ano', 'Consolidação • Profissionalização • Crescimento sustentável'),
    ],
    proposito: [T('Propósito do Grupo', 'Transformar a vida das pessoas por meio do movimento, da tecnologia e da educação física de qualidade, conectando treinamento, produtos e soluções digitais em um ecossistema integrado.')],
    visao: [T('Visão 2027', 'Consolidar o Grupo G3 como um ecossistema de referência em treinamento, reabilitação, performance e tecnologia, com empresas estruturadas, operações organizadas, clientes satisfeitos e crescimento financeiro sustentável.')],
    valores: [
      T('Saúde baseada em ciência'), T('Consistência acima da intensidade'), T('Ética e transparência'), T('Educação contínua'),
      T('Foco em resultados reais'), T('Relações humanas e próximas'), T('Empatia e responsabilidade'), T('Alta performance com equilíbrio'),
      T('Direcionamento cultural', 'Unir o cuidado com as pessoas e a busca por resultados. O Grupo G3 deve ter processos eficientes sem perder a proximidade humana.'),
    ],
    objetivos: [
      T('Profissionalizar a gestão', 'Estabelecer processos, responsáveis e rotinas de acompanhamento.'),
      T('Aumentar o faturamento', 'Melhorar vendas, conversão e recorrência nas três empresas.'),
      T('Reduzir a dependência operacional', 'Delegar atividades e diminuir a concentração de tarefas.'),
      T('Fortalecer as marcas', 'Aumentar autoridade, confiança e reconhecimento.'),
      T('Integrar as empresas comercialmente', 'Criar oportunidades de conexão entre os negócios sem misturar suas operações financeiras.'),
      T('Melhorar a experiência do cliente', 'Padronizar atendimento, onboarding, suporte e pós-venda.'),
      T('Tomar decisões com indicadores', 'Acompanhar resultados e corrigir rotas mensalmente.'),
    ],
    pilares: [
      T('Gestão financeira e sustentabilidade'), T('Processos simples e padronizados'), T('Vendas e conversão'), T('Recorrência e retenção'),
      T('Autoridade e posicionamento'), T('Tecnologia e automação'), T('Delegação e desenvolvimento de equipe'), T('Experiência do cliente'),
    ],
    trimestre: [
      [1, 'Estruturação (janeiro a março)', 'Organizar a operação e preparar as empresas para crescer.', ['Revisar processos e responsabilidades', 'Fechar o planejamento financeiro individual', 'Definir metas comerciais por empresa', 'Estruturar ofertas da Gika', 'Validar fluxos críticos do GFIT', 'Organizar estoque, fornecedores e produtos da Game Soul', 'Criar checklists e padrões de atendimento']],
      [2, 'Crescimento (abril a junho)', 'Aumentar vendas e conquistar clientes.', ['Intensificar a produção de conteúdo', 'Executar campanhas comerciais', 'Ampliar a base de alunos da Gika', 'Conquistar os primeiros clientes pagantes do GFIT e avançar na aquisição', 'Implantar marketplaces da Game Soul', 'Testar ofertas, kits e estratégias de conversão', 'Avaliar os resultados comerciais']],
      [3, 'Expansão (julho a setembro)', 'Melhorar a capacidade operacional e ampliar os canais de receita.', ['Delegar atividades recorrentes', 'Automatizar processos', 'Desenvolver parcerias comerciais', 'Ampliar a base de treinadores e alunos do GFIT', 'Escalar os produtos mais vendidos da Game Soul', 'Desenvolver cursos e programas da Gika', 'Implantar estratégias de cross-sell']],
      [4, 'Consolidação (outubro a dezembro)', 'Avaliar resultados e preparar 2028.', ['Revisar faturamento e lucratividade', 'Avaliar retenção e satisfação dos clientes', 'Revisar contratos, fornecedores e parcerias', 'Analisar desempenho dos produtos', 'Avaliar evolução tecnológica do GFIT', 'Consolidar processos e responsabilidades', 'Elaborar o planejamento estratégico de 2028']],
    ],
    kpis: [
      T('Financeiro', 'Faturamento, despesas, lucro, margem e fluxo de caixa.'),
      T('Comercial', 'Leads, conversão, vendas e ticket médio.'),
      T('Operacional', 'Tempo por tarefa, erros e processos concluídos.'),
      T('Marketing', 'Conteúdo publicado, alcance e leads gerados.'),
      T('Clientes', 'Retenção, cancelamentos e satisfação.'),
      T('Tecnologia', 'Disponibilidade, erros, usuários ativos e suporte.'),
    ],
    estrutura: [
      T('Gestão compartilhada', 'A gestão será compartilhada, mas cada empresa continuará com sua identidade, operação e controle financeiro próprios. O Grupo G3 compartilhará planejamento, organização administrativa, processos de gestão e indicadores consolidados.'),
      T('Gika Treinadora', 'Gestão prioritária: serviços e relacionamento.\nProcessos principais: alunos, treinos, vendas e renovações.'),
      T('GFIT Trainer', 'Gestão prioritária: produto e tecnologia.\nProcessos principais: plataforma, assinaturas, suporte e onboarding.'),
      T('Game Soul Sports', 'Gestão prioritária: comercial e logística.\nProcessos principais: produtos, estoque, pedidos e expedição.'),
    ],
    ordem: [
      T('Financeiro', 'Saber quanto cada empresa precisa faturar e gerar de resultado.'),
      T('Comercial', 'Estabelecer como cada empresa vai vender.'),
      T('Operacional', 'Garantir que as vendas possam ser atendidas sem sobrecarga.'),
      T('Equipe', 'Delegar o que não precisa ficar concentrado em uma única pessoa.'),
      T('Crescimento', 'Ampliar canais, produtos, clientes e parcerias.'),
    ],
    final: [
      T('Diretriz central de 2027: crescer sem centralizar tudo', 'O principal objetivo não será simplesmente fazer as três empresas crescerem em volume de tarefas. Será construir empresas que consigam crescer com organização, processos, previsibilidade financeira e capacidade de delegação.\n\nO resultado esperado é que o Grupo G3 tenha três operações organizadas, com metas próprias, responsabilidades claras e uma gestão que permita acompanhar os resultados sem precisar executar pessoalmente todas as tarefas.'),
      T('Grupo G3', 'Gestão financeira, processos documentados, indicadores e responsabilidades definidas.'),
    ],
    observacao: [T('Metas quantitativas', 'As metas quantitativas de faturamento e crescimento de clientes deverão ser definidas a partir dos resultados reais de fechamento de 2026. Assim, não serão estabelecidos números sem base financeira.')],
  },
  gika: {
    funcao: [T('Função estratégica', 'Autoridade, geração de demanda, prestação de serviços e educação.')],
    posicionamento: [T('Posicionamento', 'Especialista em movimento, força, reabilitação funcional, treinamento esportivo e longevidade.')],
    responsabilidades: ['Produção de conteúdo técnico e educativo', 'Captação e conversão de novos alunos', 'Venda de consultorias e programas', 'Desenvolvimento de programas de reabilitação, força e performance', 'Consultorias avaliativas', 'Desenvolvimento de cursos e produtos educacionais', 'Construção e organização de uma comunidade', 'Fidelização e acompanhamento dos alunos', 'Desenvolvimento de metodologia própria'].map((t) => T(t)),
    prioridades: ['Ter de 2 a 3 programas comerciais estruturados', 'Organizar uma jornada de atendimento e acompanhamento', 'Criar uma comunidade de alunos e clientes', 'Estruturar um processo comercial com acompanhamento dos leads', 'Delegar tarefas operacionais que não dependam diretamente da treinadora', 'Fortalecer a presença digital nos canais prioritários: Instagram, TikTok e Facebook'].map((t) => T(t)),
    kpis: [T('Indicadores da Gika', 'Alunos ativos, novos alunos, cancelamentos, renovações e consultorias vendidas.')],
    final: [T('Onde a Gika deve chegar', 'Serviços e programas bem estruturados, alunos recorrentes e autoridade consolidada.')],
  },
  gfit: {
    funcao: [T('Função estratégica', 'Tecnologia, recorrência, escalabilidade e conexão entre profissionais e alunos.')],
    posicionamento: [T('Posicionamento', 'Plataforma digital que conecta treinadores e alunos, facilitando a prescrição, o acompanhamento e a gestão dos treinamentos.')],
    responsabilidades: ['Evolução e estabilidade da plataforma', 'Aquisição de treinadores', 'Onboarding de profissionais e alunos', 'Gestão de assinaturas e pagamentos', 'Retenção e relacionamento com usuários', 'Atendimento e suporte', 'Desenvolvimento de novas funcionalidades', 'Integração da metodologia Gika à plataforma'].map((t) => T(t)),
    prioridades: ['Validar os fluxos críticos da plataforma', 'Melhorar cadastro, convites, navegação e reprodução dos vídeos', 'Padronizar o onboarding de treinadores e alunos', 'Criar uma boa experiência de boas-vindas', 'Implantar CRM e acompanhamento comercial', 'Desenvolver um padrão de atendimento', 'Criar estratégias de ativação e retenção', 'Estruturar uma rotina de análise de problemas e melhorias'].map((t) => T(t)),
    kpis: [T('Indicadores do GFIT', 'Treinadores cadastrados, assinantes pagantes, usuários ativos, inadimplência, retenção e cancelamentos.')],
    final: [T('Onde o GFIT deve chegar', 'Plataforma validada, clientes pagantes, retenção e receita recorrente.')],
  },
  gamesoul: {
    funcao: [T('Função estratégica', 'Comercialização de produtos, monetização complementar e expansão de canais de venda.')],
    posicionamento: [T('Posicionamento', 'Loja especializada em acessórios funcionais para treinamento, recuperação e performance.')],
    responsabilidades: ['Gestão de produtos e fornecedores', 'Controle de estoque', 'Precificação e análise de margem', 'Vendas pelo site e marketplaces', 'Atendimento e pós-venda', 'Gestão de pedidos e expedição', 'Produção de conteúdo demonstrativo', 'Integração comercial com GFIT, respeitando as operações e marcas separadas'].map((t) => T(t)),
    prioridades: ['Trabalhar com poucos produtos campeões', 'Identificar os produtos de maior margem e giro', 'Expandir as vendas em marketplaces', 'Padronizar o processo de compra, venda e envio', 'Criar vídeos demonstrativos dos produtos', 'Desenvolver guias de utilização e exercícios', 'Aumentar o ticket médio por meio de kits e combinações', 'Melhorar a experiência de compra e pós-venda'].map((t) => T(t)),
    kpis: [T('Indicadores da Game Soul', 'Pedidos, produtos vendidos, margem por produto, estoque e desempenho por canal.')],
    observacao: [T('Produtos para avaliação comercial', 'Super Band, Mini Band, extensor, tapete de yoga, kit de Pickleball e bola de futebol.')],
    final: [T('Onde a Game Soul deve chegar', 'Produtos campeões, canais de venda diversificados e operação comercial organizada.')],
  },
};

// Metas 2027 (SMART) — viram metas do ano em Estratégia › Metas e no CEO 360.
export const GOALS_2027 = {
  grupo: [
    ['Organização', '100% dos processos essenciais documentados'],
    ['Gestão', 'Reunião de acompanhamento mensal'],
    ['Financeiro', 'Controle individual de receitas, despesas e resultados'],
    ['Automação', 'Automatizar tarefas operacionais repetitivas'],
    ['Delegação', 'Transferir atividades operacionais para responsáveis definidos'],
    ['Integração', 'Criar ações comerciais entre as três marcas'],
    ['Indicadores', 'Painel de acompanhamento atualizado mensalmente'],
  ],
  gika: ['Consolidar 2 a 3 programas comerciais', 'Ter um funil de vendas ativo', 'Aumentar a base de alunos recorrentes', 'Desenvolver uma comunidade estruturada', 'Publicar conteúdo técnico semanalmente', 'Implantar acompanhamento de leads, conversões e cancelamentos', 'Estruturar a delegação de atividades administrativas'],
  gfit: ['Validar e estabilizar os principais fluxos da plataforma', 'Conquistar os primeiros clientes pagantes e ampliar a base', 'Padronizar o onboarding de treinadores e alunos', 'Implantar acompanhamento de assinaturas e pagamentos', 'Medir ativação, retenção e cancelamentos', 'Criar uma rotina mensal de melhorias', 'Estruturar o atendimento e suporte'],
  gamesoul: ['Selecionar de 3 a 5 produtos prioritários', 'Identificar a margem real de cada produto', 'Expandir a operação para pelo menos dois marketplaces', 'Padronizar estoque, pedidos e expedição', 'Criar vídeos demonstrativos dos produtos prioritários', 'Desenvolver kits comerciais', 'Acompanhar vendas, margem, devoluções e ticket médio'],
};

export const QUARTERLY_ROUTINE = ['Avaliar o cumprimento das metas estratégicas', 'Revisar posicionamento e ofertas', 'Avaliar necessidade de contratação', 'Revisar investimentos e prioridades', 'Ajustar o planejamento', 'Marcar no Planejamento as ações do trimestre concluídas'];

/** Grava o planejamento 2027 (só o que ainda não existe — nunca sobrescreve o que a Gika editou). */
export function seedPlan2027() {
  const hasPlan = db.prepare('SELECT COUNT(*) c FROM plan_items WHERE year = ?').get(YEAR).c > 0;
  if (!hasPlan) {
    for (const [business, sections] of Object.entries(PLAN_2027)) {
      for (const [section, items] of Object.entries(sections)) {
        if (section === 'trimestre') {
          let pos = 0;
          for (const [quarter, title, goal, actions] of items) {
            create('plan_items', { business, year: YEAR, section, quarter, title, content: goal, status: 'pendente', position: 0 }, SYS);
            for (const a of actions) create('plan_items', { business, year: YEAR, section, quarter, title: a, status: 'pendente', position: ++pos }, SYS);
          }
          continue;
        }
        items.forEach((it, i) => create('plan_items', { business, year: YEAR, section, title: it.title, content: it.content || null, status: 'pendente', position: i + 1 }, SYS));
      }
    }
  }
  const hasGoal = db.prepare('SELECT id FROM goals WHERE business = ? AND title = ?');
  for (const [business, list] of Object.entries(GOALS_2027)) {
    for (const g of list) {
      const [title, target] = Array.isArray(g) ? [`${g[0]}: ${g[1]}`, null] : [g, null];
      if (!hasGoal.get(business, title)) create('goals', { business, horizon: 'ano', title, target, status: 'aberta', progress: 0, due_date: `${YEAR}-12-31`, notes: `Planejamento estratégico ${YEAR}` }, SYS);
    }
  }
  const name = 'Gestão — Rotina trimestral';
  if (!db.prepare(`SELECT id FROM checklists WHERE business = 'grupo' AND name = ?`).get(name)) {
    create('checklists', { business: 'grupo', name, frequency: 'trimestral', items: QUARTERLY_ROUTINE }, SYS);
  }
}

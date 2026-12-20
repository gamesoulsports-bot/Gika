// Planejamento Estratégico Grupo G3 — 2026 (documento impresso com as anotações da Gika).
// Cada linha vira um item de `plan_items` do ano 2026. O que estava marcado com ✓ entra como concluído.
import { db } from './db.js';
import { create } from './crud.js';

const YEAR = 2026;
const SYS = { id: null, name: 'sistema' };
// [título, detalhe/anotação, concluído?]
const I = (title, content = null, done = false) => ({ title, content, done });

export const PLAN_2026 = {
  grupo: {
    direcionamento: [
      I('Empresas do Grupo', 'Gika Treinadora / Gica Personal — serviço, autoridade e acompanhamento\nGame Soul Sports — loja de acessórios esportivos\nGFit App — plataforma digital para treinadores e alunos\n\nAnotação: verificar a cada semana.'),
      I('Regra de ouro 2026', 'Você não faz tudo. Você decide, orienta e valida.'),
    ],
    proposito: [I('Propósito do Grupo', 'Transformar a vida das pessoas através do movimento, tecnologia e educação física de qualidade, integrando treino, produtos e soluções digitais em um único ecossistema.')],
    visao: [I('Visão 2026', 'Ser um ecossistema referência em treinamento, reabilitação e performance, conectando profissionais, alunos e produtos em uma experiência completa, simples e acessível.')],
    valores: [
      I('Saúde baseada em ciência'), I('Consistência acima de intensidade'), I('Ética e transparência'),
      I('Educação contínua'), I('Foco em resultado real'), I('Relação humana e próxima'),
      I('1 — Eu faço', 'Saúde baseada em ciência, consistência acima de intensidade, ética e transparência → emoções / empatia.'),
      I('2 — Alta performance', 'Educação contínua, foco em resultado real, relação humana e próxima → performance / resultado.'),
    ],
    objetivos: [
      I('Organizar processos e reduzir sobrecarga operacional'),
      I('Aumentar faturamento com foco em recorrência'),
      I('Construir autoridade digital forte'),
      I('Criar integração real entre as 3 empresas'),
      I('Ter clareza de metas, indicadores e prioridades'),
    ],
    metas: [
      I('Atingir estabilidade financeira mensal'),
      I('Ter pelo menos 2 fontes de receita recorrente', 'Anotação: automatizar.'),
      I('Reduzir tarefas operacionais em 40%'),
      I('Criar processos documentados (checklists e fluxos)', 'Anotação: fluxos e checklists.'),
    ],
    swot: [
      I('Forças', 'Autoridade técnica\nConhecimento profundo do mercado\nEcossistema completo\nMarca pessoal forte', true),
      I('Fraquezas', 'Acúmulo de funções\nFalta de processos claros\nPouca delegação\n\nAnotação: estão nas metas.', true),
      I('Oportunidades', 'Crescimento do mercado fitness digital\nTreinos online e híbridos\nProdutos de recuperação e longevidade\nEducação continuada para profissionais', true),
      I('Ameaças', 'Concorrência digital\nFalta de foco\nBurnout operacional', true),
    ],
    pilares: [I('Clareza de foco'), I('Processos simples e repetíveis'), I('Autoridade + conteúdo'), I('Recorrência'), I('Escala com tecnologia'), I('Experiência do aluno/cliente')],
    trimestre: [
      [1, 'Organização (até março)', null, [
        I('Mapeamento de processos', 'Lista de fechamento (Aline) ✓', true),
        I('Definição de ofertas', 'Definir onde ofertar: TikTok, Instagram, Facebook.'),
        I('Padronização de atendimento', 'Já tem — revisar.'),
        I('Checklist operacional'),
      ]],
      [2, 'Crescimento (abril a junho)', null, [
        I('Conteúdo estratégico', 'Aline.'),
        I('Funis de venda', 'Começar a pensar.'),
        I('Teste de ofertas'),
        I('Validação do GFit', 'Validar — onboard.'),
      ]],
      [3, 'Escala (julho a setembro)', null, [
        I('Otimização do app'), I('Parcerias'), I('Automação'), I('Cross-sell entre empresas'),
        I('Comprar sacos para envios + impressora para envio'),
      ]],
      [4, 'Consolidação (outubro a dezembro)', null, [
        I('Ajustes finais'), I('Planejamento 2027', null, true), I('Análise de métricas'), I('Fortalecimento da marca'),
        I('Validação do marketing'),
        I('Integração entre empresas', 'Gika + GFit + Game Soul + cursos.'),
      ]],
    ],
    kpis: [
      I('Financeiros', 'Faturamento mensal, receita recorrente e ticket médio.\nAnotação: estamos evoluindo e entendendo.'),
      I('Operacionais', 'Tempo gasto por tarefa, processos documentados e automação implementada.\nAnotação: isso já tem, mas agora precisa pensar.'),
      I('Marketing', 'Leads gerados, conversão e engajamento.\nAnotação: para o 2º trimestre.'),
      I('Produto / serviço', 'Retenção de alunos e satisfação do cliente.\nAnotação: verificar no fim de ano.'),
    ],
    fundadora: [
      I('Blocos de trabalho'), I('Prioridades semanais'), I('Tarefas delegáveis mapeadas'), I('Foco em estratégia e criação'),
    ],
    resultado: [
      I('Grupo G3 organizado'), I('Receita previsível'), I('Processos claros'), I('Menos sobrecarga'), I('Negócios integrados'), I('Você no controle, não no caos'),
    ],
    mapa: [
      I('Resumo do fluxo', 'Gika gera demanda → leads entram no funil → oferta converte → GFit retém e escala → Game Soul aumenta ticket → fidelização mantém o ecossistema girando. Tudo se conecta em um único funil.'),
      I('Gika Treinadora', 'Autoridade & conteúdo\nAnotação: contratar alguém para ajudar nisso + GFit.'),
      I('Captação de leads', 'Instagram • Site • LP'),
      I('Oferta principal', 'Consultoria / programas'),
      I('GFit App', 'Escala • Recorrência • Retenção'),
      I('Fidelização', 'Comunidade & suporte'),
      I('Game Soul Sports', 'Produtos & cross-sell'),
    ],
    observacao: [I('Anotações', 'Fraquezas → estão nas metas. Dar uma maior atenção à organização pessoal da fundadora (blocos de trabalho, prioridades semanais, tarefas delegáveis e foco em estratégia e criação). Resultado esperado = metas do negócio para o grupo.')],
  },
  gika: {
    funcao: [I('Função estratégica', 'Autoridade, geração de demanda, confiança e conteúdo.')],
    posicionamento: [I('Posicionamento', 'Especialista em movimento, força, reabilitação e longevidade.')],
    responsabilidades: [
      I('Produção de conteúdo educativo'),
      I('Captação de leads', 'Anotação: nesse ponto.'),
      I('Venda de consultorias e programas', 'Anotação: organizar programa e comunidade.'),
      I('Base para crescimento do GFit e Game Soul'),
    ],
    prioridades: [
      I('2 a 3 programas bem definidos (ex.: reabilitação, força, longevidade)', 'Anotação: consultoria, consulta avaliativa e comunidade.'),
      I('1 funil de vendas ativo e validado'),
      I('Conteúdo semanal consistente (educacional)'),
      I('Base sólida de alunos ativos e recorrentes'),
    ],
  },
  gfit: {
    funcao: [I('Função estratégica', 'Escala, recorrência e tecnologia.')],
    posicionamento: [I('Posicionamento', 'Plataforma inteligente que conecta treinadores e alunos, unindo treino, acompanhamento e educação.')],
    responsabilidades: [
      I('Receita recorrente (assinaturas)', 'Anotação: onboard — boas-vindas, cortininha.'),
      I('Retenção de alunos e treinadores', 'Anotação: brindes.'),
      I('Base tecnológica do grupo', 'Anotação: CRM + Game Soul.'),
      I('Escalabilidade do negócio', 'Anotação: padrão de atendimento.'),
    ],
    prioridades: [
      I('MVP (produto mínimo viável) funcional validado'),
      I('Primeiros treinadores usando a plataforma'),
      I('Modelo de assinatura definido'),
      I('Integração com metodologia Gika'),
    ],
    observacao: [I('Anotação', 'Verificar todos esses processos.')],
  },
  gamesoul: {
    funcao: [I('Função estratégica', 'Monetização complementar e solução prática.')],
    posicionamento: [I('Posicionamento', 'Loja especialista em acessórios funcionais para treino, recuperação e performance.')],
    responsabilidades: [
      I('Venda de produtos estratégicos'),
      I('Cross-sell com alunos e usuários do app'),
      I('Aumento do ticket médio do ecossistema'),
      I('Gravar vídeo com elástico (guia de exercício)'),
      I('Fazer marca com produtos AliExpress'),
      I('Vender no Mercado Livre'),
    ],
    prioridades: [
      I('Foco em poucos produtos campeões', 'Anotação: 3 a 4 produtos.'),
      I('Margem clara por produto'),
      I('Integração com conteúdos e app'),
      I('Processo simples de venda e pós-venda'),
    ],
    observacao: [
      I('Metas em off', 'As metas da Game Soul ficaram em off em 2026.'),
      I('Produtos vencedores', 'Extensor 11 peças, mini band, tapete de yoga, kit de Pickleball e bola de futebol.'),
    ],
  },
};

/** Copia o mapa visual de processos do Grupo para outro ano (se aquele ano ainda não tiver mapa). */
export function seedGroupMap(year) {
  if (db.prepare("SELECT COUNT(*) c FROM plan_items WHERE year = ? AND business = 'grupo' AND section = 'mapa'").get(year).c > 0) return;
  PLAN_2026.grupo.mapa.forEach((it, i) => create('plan_items', { business: 'grupo', year, section: 'mapa', title: it.title, content: it.content, status: 'pendente', position: i + 1 }, SYS));
}

const st = (it) => (it.done ? 'concluido' : 'pendente');

/** Coloca o planejamento de 2026. Pula a empresa que já tiver itens de 2026 (não mexe no que a pessoa cadastrou). */
export function seedPlan2026() {
  const has = db.prepare('SELECT COUNT(*) c FROM plan_items WHERE year = ? AND business = ?');
  for (const [business, sections] of Object.entries(PLAN_2026)) {
    if (has.get(YEAR, business).c > 0) continue;
    for (const [section, items] of Object.entries(sections)) {
      if (section === 'trimestre') {
        let pos = 0;
        for (const [quarter, title, goal, actions] of items) {
          create('plan_items', { business, year: YEAR, section, quarter, title, content: goal, status: 'pendente', position: 0 }, SYS);
          for (const a of actions) create('plan_items', { business, year: YEAR, section, quarter, title: a.title, content: a.content, status: st(a), position: ++pos }, SYS);
        }
        continue;
      }
      items.forEach((it, i) => create('plan_items', { business, year: YEAR, section, title: it.title, content: it.content, status: st(it), position: i + 1 }, SYS));
    }
  }
}

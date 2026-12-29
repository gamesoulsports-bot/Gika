import { seedAppOnboarding, seedBrindes, seedBusinessOnboarding } from './app-onboarding.js';
import { seedClientEmails, upgradeGfitEmails } from './client-emails.js';
import { SYSTEM_PAGES } from '../shared/schema.js';
import { db, getSettings, setSetting } from './db.js';
import { create, syncAllConsulting } from './crud.js';
import { syncAllCharges } from './student-billing.js';
import { seedGroupProcesses, seedPlan2027 } from './plan-2027.js';
import { seedPlan2026, seedGroupMap } from './plan-2026.js';
import { seedServicePrograms, linkPlansToServicePrograms, finishServicePrograms } from './service-programs.js';
import { syncSubscriptions } from './subscriptions.js';
import { importStudentsFile } from './importers/alunos.js';
import { importGfitFile } from './importers/gfit.js';
import { seedOnboarding } from './onboarding-seed.js';
import { seedOwnerWeekly } from './weekly.js';
import { seedProcessMap } from './processes-seed.js';

// Dados de referência inseridos apenas quando a tabela correspondente está vazia.
// Nenhum aluno, lead ou registro operacional fictício é criado.
const empty = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c === 0;
const SYS = { id: null, name: 'sistema' };

export function seed() {
  seedBase();
  upgrades();
  try {
    const r = importStudentsFile();
    if (r) console.log('Planilha de alunos importada', r);
  } catch (e) {
    console.error('Falha ao importar a planilha de alunos', e);
  }
  try {
    const r = importGfitFile();
    if (r) console.log('Cadastros GFIT importados', r);
  } catch (e) {
    console.error('Falha ao importar os cadastros GFIT', e);
  }
  try {
    seedOwnerWeekly();
  } catch (e) {
    console.error('Falha ao colocar a lista da semana', e);
  }
}

// Atualizações de dados de referência para bancos já existentes (executadas uma única vez).
function upgrades() {
  const version = Number(getSettings().seed_version || 1);
  if (version < 2) {
    db.transaction(() => {
      // Os processos e rotinas iniciais são da Gika Treinadora (antes ficavam como "Grupo").
      db.prepare(`UPDATE processes SET business = 'gika' WHERE business = 'grupo' AND system_used = 'Sistema Gika Treinadora'`).run();
      db.prepare(`UPDATE checklists SET business = 'gika' WHERE business = 'grupo' AND name IN ('Rotina diária', 'Rotina semanal', 'Rotina mensal')`).run();
      seedGfit();
      setSetting('seed_version', 2);
    })();
  }
  if (version < 3) {
    db.transaction(() => {
      seedDez26();
      seedPlans();
      setSetting('seed_version', 3);
    })();
  }
  if (version < 4) {
    db.transaction(() => {
      seedCulture();
      setSetting('seed_version', 4);
    })();
  }
  if (version < 5) {
    db.transaction(() => {
      moveDez26ToGfit();
      setSetting('seed_version', 5);
    })();
  }
  if (version < 6) {
    db.transaction(() => {
      seedStrategy();
      setSetting('seed_version', 6);
    })();
  }
  if (version < 7) {
    db.transaction(() => {
      seedSalesChecklists();
      setSetting('seed_version', 7);
    })();
  }
  if (version < 8) {
    db.transaction(() => {
      seedSalesChecklists();
      seedGameSoul();
      setSetting('seed_version', 8);
    })();
  }
  if (version < 9) {
    db.transaction(() => {
      seedGsProducts();
      setSetting('seed_version', 9);
    })();
  }
  if (version < 10) {
    db.transaction(() => {
      seedCompanyGoals();
      setSetting('seed_version', 10);
    })();
  }
  if (version < 11) {
    syncAllConsulting(); // alunos "Consultoria online" já cadastrados entram na Consultoria
    setSetting('seed_version', 11);
  }
  if (version < 12) {
    syncAllCharges(); // mensalidades dos alunos ativos viram "a receber" no Financeiro da Gika
    setSetting('seed_version', 12);
  }
  if (version < 13) {
    fillProgramPrices();
    setSetting('seed_version', 13);
  }
  if (version < 14) {
    db.transaction(() => {
      seedOperations();
      setSetting('seed_version', 14);
    })();
  }
  if (version < 15) {
    db.transaction(() => {
      seedOpsRoutines();
      setSetting('seed_version', 15);
    })();
  }
  if (version < 16) {
    db.transaction(() => {
      seedOpsRoutines(); // inclui a rotina mensal da gestão
      setSetting('seed_version', 16);
    })();
  }
  if (version < 17) {
    db.transaction(() => {
      seedBusinessCulture();
      setSetting('seed_version', 17);
    })();
  }
  if (version < 18) {
    db.transaction(() => {
      seedPlan2027();
      setSetting('seed_version', 18);
    })();
  }
  if (version < 19) {
    db.transaction(() => {
      seedGroupProcesses();
      setSetting('seed_version', 19);
    })();
  }
  if (version < 20) {
    db.transaction(() => {
      seedOnboarding(); // trilhas de onboarding de colaboradores, uma por empresa
      setSetting('seed_version', 20);
    })();
  }
  if (version < 21) {
    db.transaction(() => {
      seedProcessMap(); // mapa de processos das fotos (financeiro, pessoas, gestão, acessos, documentação, marketing, GFIT)
      setSetting('seed_version', 21);
    })();
  }
  if (version < 22) {
    db.transaction(() => {
      // Primeiras tarefas da equipe do Escritório 3D (podem ser editadas ou excluídas).
      if (!db.prepare('SELECT COUNT(*) n FROM agent_tasks').get().n) {
        const ins = db.prepare('INSERT INTO agent_tasks (agent, title, project, status, priority, progress) VALUES (?, ?, ?, ?, ?, ?)');
        [
          ['cora', 'Revisar as metas do 1º trimestre de 2027', 'Planejamento 2027', 'em_analise', 'alta', 40],
          ['sol', 'Organizar a agenda da semana', 'Rotina da gestão', 'em_andamento', 'media', 60],
          ['leo', 'Conferir mensalidades vencidas da Gika', 'Fechamento de dezembro', 'em_andamento', 'alta', 50],
          ['nina', 'Fechamento financeiro de dezembro', 'Fechamento de dezembro', 'em_analise', 'alta', 30],
          ['mel', 'Calendário de conteúdo de janeiro', 'Marketing janeiro', 'em_andamento', 'media', 35],
          ['duda', 'Revisar estoque e preços da Game Soul', 'Loja Game Soul', 'a_fazer', 'media', 0],
          ['bia', 'Retornar os leads da semana', 'Funil comercial', 'em_andamento', 'alta', 45],
          ['rafa', 'Contatar alunos com contrato vencendo', 'Renovações', 'a_fazer', 'media', 0],
          ['gui', 'Plano de renovação dos treinadores GFIT', 'GFIT 2027', 'aguardando', 'media', 20],
          ['kai', 'Conferir backups e integrações do sistema', 'Tecnologia', 'em_andamento', 'media', 70],
          ['iris', 'Montar o painel de indicadores do mês', 'Indicadores', 'em_analise', 'media', 25],
          ['ana', 'Agendar as reavaliações do mês', 'Avaliações', 'a_fazer', 'media', 0],
          ['teo', 'Atualizar os treinos vencidos', 'Treinos', 'em_andamento', 'alta', 55],
          ['clara', 'Analisar os check-ins da semana', 'Consultoria online', 'em_analise', 'media', 30],
          ['davi', 'Documentar os processos essenciais', 'Processos 2027', 'concluida', 'media', 100],
        ].forEach((t) => ins.run(...t));
      }
      setSetting('seed_version', 22);
    })();
  }
  if (version < 23) {
    db.transaction(() => {
      seedOwnerTasks();
      setSetting('seed_version', 23);
    })();
  }
  if (version < 24) {
    db.transaction(() => {
      seedClientEmails();
      setSetting('seed_version', 24);
    })();
  }
  if (version < 25) {
    db.transaction(() => {
      seedAppOnboarding();
      setSetting('seed_version', 25);
    })();
  }
  if (version < 26) {
    db.transaction(() => {
      seedBrindes();
      upgradeGfitEmails();
      setSetting('seed_version', 26);
    })();
  }
  if (version < 27) {
    db.transaction(() => {
      seedPlan2026();
      setSetting('seed_version', 27);
    })();
  }
  if (version < 28) {
    db.transaction(() => {
      seedGroupMap(2027);
      setSetting('seed_version', 28);
    })();
  }
  if (version < 29) {
    db.transaction(() => {
      // Leads antigos sem empresa ficam na Gika (o CRM agora separa por empresa).
      db.prepare("UPDATE leads SET business = 'gika' WHERE business IS NULL OR business = ''").run();
      setSetting('seed_version', 29);
    })();
  }
  if (version < 30) {
    db.transaction(() => {
      syncSubscriptions(); // assinaturas pagas a partir das despesas "Ferramentas / assinaturas"
      setSetting('seed_version', 30);
    })();
  }
  if (version < 31) {
    db.transaction(() => {
      seedServicePrograms(); // Programas de serviço da Gika (Corpo Forte, Força e Performance, Performance Esportiva)
      setSetting('seed_version', 31);
    })();
  }
  if (version < 32) {
    db.transaction(() => {
      linkPlansToServicePrograms(); // planos atuais ligados aos programas de serviço
      setSetting('seed_version', 32);
    })();
  }
  if (version < 33) {
    db.transaction(() => {
      finishServicePrograms(); // fichas dos 3 programas e os 9 modelos-base completos (só o que estava vazio)
      setSetting('seed_version', 33);
    })();
  }
  if (version < 34) {
    db.transaction(() => {
      // Status do treino igual às pastinhas: "Esperando aprovação" passa a ser "Em montagem".
      db.prepare("UPDATE training_plans SET status = 'rascunho' WHERE status = 'revisao'").run();
      setSetting('seed_version', 34);
    })();
  }
  if (version < 35) {
    db.transaction(() => {
      // Banco de ideias, Melhorias e anotações de cada empresa passam para o Roadmap da empresa.
      const CAT = { conteudo: 'Conteúdo', marketing: 'Marketing', produto: 'Produto / serviço', novos_negocios: 'Novos negócios', processo: 'Processo / melhoria' };
      const ST = { nova: 'backlog', avaliando: 'backlog', aprovada: 'planejado', executada: 'publicado', descartada: 'backlog' };
      const ins = db.prepare(`INSERT INTO product_items (business, type, title, priority, status, platform, description) VALUES (?, ?, ?, 'media', ?, 'todas', ?)`);
      for (const i of db.prepare("SELECT * FROM ideas WHERE business IN ('gika','gfit','gamesoul')").all()) {
        const desc = [i.description, `Veio do Banco de ideias da Estratégia (${CAT[i.category] || 'Outros'}).`, i.status === 'descartada' ? 'Estava marcada como descartada.' : null].filter(Boolean).join('\n');
        ins.run(i.business, i.category === 'processo' ? 'melhoria' : 'ideia', i.title, ST[i.status] || 'backlog', desc);
        db.prepare('DELETE FROM ideas WHERE id = ?').run(i.id);
      }
      db.prepare("UPDATE business_notes SET area = 'produto' WHERE area = 'estrategia' AND business IN ('gika','gfit','gamesoul')").run();
      setSetting('seed_version', 35);
    })();
  }
  if (version < 36) {
    // Game Soul: processos com documentos, checklists de envio/troca/logística e FAQ
    db.transaction(() => { seedGameSoul(); setSetting('seed_version', 36); })();
  }
  if (version < 37) {
    // GFIT: checklists por processo (cada um ganha aba no Checklist operacional)
    db.transaction(() => {
      const C = (name, items) => {
        if (!db.prepare("SELECT 1 FROM checklists WHERE business = 'gfit' AND name = ?").get(name)) create('checklists', { business: 'gfit', name, frequency: 'diario', items }, SYS);
      };
      C('GFIT — Novo assinante', ['Cadastro e plano conferidos', 'Pagamento confirmado', 'Mensagem de boas-vindas enviada', 'Acesso ao app testado com o personal', 'Primeiro aluno cadastrado junto com ele', 'Primeiro treino montado no app', 'Contato de acompanhamento depois de 7 dias']);
      C('GFIT — Suporte', ['Chamado registrado (quem, o quê, prints)', 'Classificado: dúvida, erro ou pedido de melhoria', 'Resposta enviada (até 24h)', 'Erro reproduzido e registrado no Roadmap como Bug', 'Personal avisado quando resolver', 'Chamado encerrado']);
      C('GFIT — Cobrança', ['Falha de pagamento identificada', 'Aviso amigável enviado ao personal', 'Novo link de pagamento enviado', 'Lembrete depois de 3 dias', 'Acesso suspenso se não houver retorno (pela regra do plano)', 'Situação atualizada em Gestão de Assinantes']);
      C('GFIT — Cancelamento', ['Motivo do cancelamento registrado', 'Oferta de retenção feita (pausa, plano menor, ajuda)', 'Cancelamento feito na plataforma de pagamento', 'Dados e alunos exportados, se o personal pedir', 'Situação atualizada em Gestão de Assinantes', 'Pesquisa de saída enviada']);
      C('GFIT — Nova versão', ['Mudanças testadas no ambiente de teste', 'Testado no Android e no iOS', 'Publicado nas lojas e na web', 'Itens do Roadmap marcados como Publicado', 'Novidades comunicadas aos personais', 'Erros acompanhados nas primeiras 48h']);
      setSetting('seed_version', 37);
    })();
  }
  if (version < 38) {
    // GFIT: FAQ com respostas prontas para os personais
    db.transaction(() => {
      if (!db.prepare("SELECT 1 FROM faqs WHERE business = 'gfit'").get()) {
        const F = (category, question, answer) => create('faqs', { business: 'gfit', category, question, answer, source: 'GFIT Trainer' }, SYS);
        F('assinatura', 'O que é a GFIT Trainer?', 'A GFIT Trainer é uma plataforma para personal trainers: você cadastra seus alunos, monta e envia os treinos pelo app e acompanha a evolução de cada um em um só lugar.');
        F('assinatura', 'Quais planos existem e quanto custam?', 'Temos planos de acordo com a quantidade de alunos que você atende. Me conta quantos alunos você tem hoje que eu te indico o plano ideal e te passo os valores atualizados.');
        F('assinatura', 'Posso testar antes de assinar?', 'Pode sim! Você começa com um período de teste para conhecer a plataforma, cadastrar alguns alunos e montar treinos. Se tiver dúvidas nesse período, é só me chamar aqui.');
        F('assinatura', 'Posso trocar de plano depois?', 'Pode. Se o número de alunos crescer ou diminuir, é só me avisar que ajustamos o seu plano. A mudança vale a partir da próxima cobrança.');
        F('acesso', 'Como acesso a plataforma?', 'Você acessa pelo app (Android e iOS) ou pelo navegador, com o e-mail e a senha do cadastro. Se ainda não recebeu o acesso, me avisa que eu reenvio.');
        F('acesso', 'Esqueci minha senha. O que faço?', 'Na tela de entrada, toque em "Esqueci minha senha" e siga o link que chega no seu e-mail. Se não chegar em alguns minutos, confira a caixa de spam ou me chama aqui que eu te ajudo.');
        F('acesso', 'O app está com erro. Como resolvo?', 'Primeiro, feche e abra o app de novo e confira se ele está atualizado na loja. Se o erro continuar, me manda um print da tela e me conta o que estava fazendo, que eu encaminho para a equipe resolver.');
        F('alunos', 'Como cadastro meus alunos?', 'No app, vá em Alunos e toque em Novo aluno. Preencha nome e contato e o aluno recebe o acesso para ver os treinos que você montar.');
        F('alunos', 'Meus alunos pagam alguma coisa para usar o app?', 'Não. Quem assina a GFIT é o personal. Seus alunos usam o app para ver os treinos sem pagar nada.');
        F('alunos', 'Como monto e envio um treino?', 'Escolha o aluno, toque em Novo treino, adicione os exercícios com séries, repetições e observações e salve. O treino aparece na hora no app do aluno.');
        F('pagamento', 'Quais as formas de pagamento?', 'A assinatura é cobrada de forma recorrente. Na hora de assinar você escolhe a forma de pagamento disponível na plataforma. Se tiver qualquer dificuldade, me chama que eu te ajudo.');
        F('pagamento', 'Meu pagamento não passou. E agora?', 'Sem problema! Eu te envio um novo link de pagamento para você atualizar os dados. Enquanto isso, seu acesso continua normal por alguns dias.');
        F('cancelamento', 'Como cancelo a assinatura?', 'Você pode cancelar quando quiser, sem multa. Me avisa por aqui e eu faço o cancelamento. Antes, se quiser, posso te ajudar com o que não estiver funcionando bem ou ver um plano que encaixe melhor.');
        F('cancelamento', 'Se eu cancelar, perco os dados dos meus alunos?', 'Antes do cancelamento, se você quiser, exportamos os dados e os treinos dos seus alunos para você guardar. Depois do cancelamento, o acesso à plataforma é encerrado.');
      }
      setSetting('seed_version', 38);
    })();
  }
  if (version < 39) {
    // Gika Treinadora: FAQ com respostas prontas para alunos e interessados
    db.transaction(() => {
      if (!db.prepare("SELECT 1 FROM faqs WHERE business = 'gika'").get()) {
        const F = (category, question, answer) => create('faqs', { business: 'gika', category, question, answer, source: 'Gika Treinadora' }, SYS);
        F('programas', 'Como funciona o acompanhamento com a Gika?', 'Tudo começa com uma avaliação individual. A partir dela eu organizo o seu planejamento, monto o treino e acompanho a sua evolução, com reavaliações ao longo do ciclo para ajustar o que for preciso.');
        F('programas', 'Quais programas vocês têm?', 'Trabalho com três programas: Corpo Forte e Sem Dor (força, qualidade de movimento e autonomia no dia a dia), Força e Performance (para quem já treina e quer evoluir força e potência) e Performance Esportiva (para atletas e quem pratica esporte). Me conta o seu objetivo que eu te indico o mais adequado.');
        F('programas', 'Qual programa é o ideal para mim?', 'Depende do seu objetivo e do seu momento. Me conta o que você quer melhorar e se já pratica alguma atividade, que eu te indico o programa e a melhor forma de fazer: presencial, online ou híbrido.');
        F('assinatura', 'Quanto custa?', 'O investimento depende do programa, da modalidade (presencial, online ou híbrido) e da frequência por semana. Me conta como você prefere treinar que eu te passo as opções e os valores atualizados.');
        F('aulas', 'Quantas vezes por semana posso treinar?', 'No presencial, você pode treinar 2, 3 ou 4 vezes por semana. A frequência é definida junto com você, de acordo com o seu objetivo e a sua disponibilidade.');
        F('aulas', 'Quais são os horários disponíveis?', 'Os horários variam conforme a agenda da semana. Me diz os dias e períodos que ficam melhores para você que eu verifico o que tenho livre.');
        F('aulas', 'E se eu faltar a uma aula?', 'Me avisa com antecedência, sempre que possível. A reposição segue as regras do seu plano e é combinada de acordo com os horários disponíveis.');
        F('avaliacao', 'Como é a avaliação inicial?', 'A avaliação tem anamnese (seu histórico de saúde, lesões e rotina), avaliação física, postural e de movimento. Com esses resultados eu defino o seu nível, as prioridades e o planejamento do treino.');
        F('avaliacao', 'De quanto em quanto tempo tem reavaliação?', 'O acompanhamento é organizado em ciclos e a reavaliação acontece ao final de cada ciclo. Nela comparamos os resultados com a avaliação anterior e planejamos a próxima etapa.');
        F('avaliacao', 'Preciso de atestado médico para começar?', 'Na anamnese eu pergunto sobre a sua saúde. Dependendo das respostas, posso pedir uma liberação médica antes de começar, para treinar com segurança.');
        F('consultoria', 'Como funciona a consultoria online?', 'Você faz a avaliação, recebe o treino pelo app com os vídeos e orientações dos exercícios e envia o seu check-in com o retorno dos treinos. Com isso eu ajusto o planejamento ao longo do ciclo.');
        F('consultoria', 'O que é o check-in?', 'É um formulário rápido em que você conta como foram os treinos: frequência, esforço, cargas, dores, sono e alimentação. Eu uso essas respostas para ajustar o seu treino.');
        F('alunos', 'Tenho dor ou lesão. Posso treinar?', 'Na maioria dos casos, sim, com o treino adaptado. Na avaliação eu entendo o seu histórico e organizo os exercícios com segurança. Quando necessário, trabalho junto com a orientação do seu médico ou fisioterapeuta.');
        F('pagamento', 'Quais as formas de pagamento?', 'O pagamento é mensal, com vencimento combinado na matrícula. Me chama que eu te passo as formas de pagamento disponíveis.');
        F('cancelamento', 'Como faço para cancelar ou pausar?', 'É só me avisar por aqui. Cancelamento e pausa seguem as condições do seu contrato. Antes, se quiser, podemos ajustar a frequência ou a modalidade para encaixar melhor na sua rotina.');
      }
      setSetting('seed_version', 39);
    })();
  }
  if (version < 40) {
    // Onboarding do aluno (Gika) e do cliente (Game Soul), no mesmo formato do onboarding do app GFIT
    seedBusinessOnboarding();
    setSetting('seed_version', 40);
  }
  if (version < 41) {
    // Gika Treinadora: checklists de operação (cada um ganha aba no Checklist operacional)
    db.transaction(() => {
      const C = (name, items) => {
        if (!db.prepare("SELECT 1 FROM checklists WHERE business = 'gika' AND name = ?").get(name)) create('checklists', { business: 'gika', name, frequency: 'diario', items }, SYS);
      };
      C('Gika — Novo aluno', ['Cadastro completo no sistema (dados, programa e modalidade)', 'Contrato enviado e assinado', 'Pagamento confirmado e vencimento registrado', 'Termo de consentimento (LGPD) aceito', 'Link da anamnese enviado', 'Acesso ao app enviado e testado', 'Mensagem de boas-vindas enviada']);
      C('Gika — Avaliação', ['Anamnese respondida e lida', 'Avaliação agendada', 'Avaliação física registrada', 'Avaliação postural registrada', 'Avaliação de movimento registrada', 'Nível, objetivo e prioridades definidos', 'Liberação médica pedida, se necessário']);
      C('Gika — Entrega de treino', ['Modelo-base do programa escolhido', 'Exercícios, séries, cargas e descanso ajustados ao aluno', 'Treino publicado no app', 'Orientações e vídeos conferidos', 'Aluno avisado do treino novo', 'Data da próxima atualização registrada']);
      C('Gika — Check-in da consultoria', ['Check-in recebido', 'Respostas lidas (frequência, esforço, dor, sono, alimentação)', 'Retorno enviado ao aluno (até 48h)', 'Ajustes feitos no treino, se necessário', 'Observações registradas na ficha do aluno']);
      C('Gika — Reavaliação e renovação', ['Reavaliação agendada no fim do ciclo', 'Reavaliação registrada e comparada', 'Relatório de evolução (PDF) gerado e apresentado', 'Próximo ciclo planejado', 'Proposta de renovação enviada', 'Novo contrato e pagamento registrados']);
      C('Gika — Cancelamento', ['Motivo do cancelamento registrado', 'Oferta de ajuste feita (frequência, modalidade, pausa)', 'Situação do aluno atualizada no sistema', 'Cobranças futuras canceladas', 'Mensagem de despedida e porta aberta enviada']);
      setSetting('seed_version', 41);
    })();
  }
}

// Primeiras tarefas da proprietária em "Minhas tarefas" (Onboarding Equipe). Liga o usuário dela a um cadastro na equipe se ainda não tiver.
export function seedOwnerTasks() {
  const owner = db.prepare('SELECT * FROM users WHERE is_owner = 1').get();
  if (!owner) return;
  let empId = owner.employee_id;
  if (!empId || !db.prepare('SELECT 1 FROM employees WHERE id = ?').get(empId)) {
    empId = create('employees', {
      business: 'grupo', name: owner.name, email: owner.email, phone: owner.phone || null, job_title: 'Proprietária / CEO', sector: 'gestao',
      status: 'ativo', steps_done: ['documentos', 'acesso', 'cultura', 'funcao', 'trilha', 'acompanhamento', 'avaliacao'],
    }, SYS).id;
    db.prepare('UPDATE users SET employee_id = ? WHERE id = ?').run(empId, owner.id);
  }
  if (db.prepare('SELECT 1 FROM onboarding_tasks WHERE employee_id = ?').get(empId)) return;
  const track = create('onboarding_tracks', {
    business: 'grupo', name: 'Proprietária / CEO', collaborator: owner.name, employee_id: empId, sector: 'estrategia', mentor: owner.name, status: 'ativo',
    presentation: 'Rotina da proprietária: fechar 2026, deixar 2027 pronto e organizar a equipe dentro do sistema.',
  }, SYS);
  const pages = new Set(SYSTEM_PAGES.map(([k]) => k));
  const tasks = [
    ['Renovar o plano de e-mail do gfitrainer.com.br', 'O plano de e-mail da Hostinger vence em 25/12/2026. Sem ele, o e-mail do sistema (convites, avisos) para de funcionar.', null, '2026-12-20', 'alta', 'geral', ['Entre no painel da Hostinger', 'Abra E-mails › gfitrainer.com.br', 'Renove o plano antes de 25/12']],
    ['Conectar o e-mail da Hostinger ao sistema', 'Com o e-mail conectado, os convites para funcionários saem automaticamente.', '/comunicacao', '2026-12-15', 'alta', 'geral', ['Abra Comunicação › Integrações', 'No quadro E-mail (SMTP): servidor smtp.hostinger.com, porta 465', 'Usuário = endereço completo e a senha da caixa', 'Clique em "Salvar" e depois em "Enviar teste"']],
    ['Fechamento financeiro de dezembro', 'Dar baixa nas contas do mês e conferir o resultado de cada empresa.', '/financeiro', '2026-12-31', 'alta', 'financeiro', ['Abra o Financeiro', 'Dê baixa no que foi pago e recebido', 'Confira o resultado por empresa na aba Resumo']],
    ['Cadastrar a equipe no Onboarding Equipe', 'Cada funcionário com o próprio login e só o acesso que precisa.', '/admin', '2026-12-18', 'media', 'pessoas', ['Abra o Painel administrativo', 'Clique em "Adicionar Funcionário"', 'Escolha o nível de acesso e as permissões', 'Envie o convite']],
    ['Revisar as metas e o plano de 2027', 'Conferir os objetivos, as metas por empresa e as ações do 1º trimestre.', '/estrategia', '2026-12-28', 'media', 'estrategia', ['Abra a Estratégia › Planejamento', 'Revise as metas de 2027', 'Marque o que já está encaminhado para o 1º trimestre']],
    ['Ligar a IA dos agentes', 'Para os agentes de IA responderem, conversarem e ajudarem nas rotinas.', '/agentes', '2026-12-22', 'baixa', 'geral', ['Abra Agentes de IA', 'Clique em "Ligar a IA"', 'Informe a chave da Anthropic']],
  ];
  tasks.forEach(([title, description, page, due_date, priority, sector, how_to], i) => {
    create('onboarding_tasks', {
      track_id: track.id, stage: '3', sector, title, description, page: page && pages.has(page) ? page : null, how_to, due_date, priority,
      responsible: owner.name, employee_id: empId, status: 'pendente', sort: i,
    }, SYS);
  });
}

// Metas por empresa (prioridades do ano) informadas pela Gika.
export const COMPANY_GOALS = {
  gika: ['2 a 3 programas claros e bem definidos', 'Funil de vendas ativo e validado', 'Conteúdo semanal consistente', 'Base sólida de alunos ativos e recorrentes', 'Processos simples de venda e pós-venda'],
  gfit: ['MVP funcional validado', 'Primeiros treinadores usando a plataforma', 'Modelo de assinatura definido', 'Integração com a metodologia Gika', 'Processos simples de venda e pós-venda'],
  gamesoul: ['Foco em poucos produtos campeões', 'Margem clara por produto', 'Integração com conteúdos e app', 'Processos simples de venda e pós-venda'],
};

function seedCompanyGoals() {
  const has = db.prepare(`SELECT 1 FROM goals WHERE business = ? AND lower(title) = lower(?)`);
  for (const [business, titles] of Object.entries(COMPANY_GOALS)) {
    titles.forEach((title, i) => {
      if (!has.get(business, title)) create('goals', { business, horizon: 'ano', title, target: `Prioridade ${i + 1}`, progress: 0, status: 'aberta' }, SYS);
    });
  }
}

// Produtos da Game Soul (planilha exportada do sistema antigo em 06/12/2026): [nome, categoria, preço, estoque, situação, descrição].
export const GS_PRODUCTS = [
  ["Prancheta Tática Magnetica Profissional Kief + Caneta + Imas Campo", "Esportes", 147.0, 0, "Arquivado", "Prancheta tática magnética profissional Kief para futebol de campo, com caneta e ímãs. Ideal para treinadores organizarem jogadas e posicionamentos."],
  ["Aquabag Bulgara 15 kg Treimamento Funcional", "Funcional", 379.0, 0, "Arquivado", "Aquabag búlgara 15kg para treinamento funcional. Saco de areia/búlgaro com água que desafia estabilidade e força — ideal para treinos funcionais e de potência."],
  ["Prancheta Tática Magnetica Profissional Kief + Caneta + Imas Futsal", "Esportes", 137.0, 0, "Arquivado", "Prancheta tática magnética profissional Kief para futsal, com caneta e ímãs. Ideal para treinadores organizarem jogadas e posicionamentos em quadra."],
  ["Kit de Rolo e Bola de Massagem Vollo", "Recuperação", 49.9, 2, "Ativo", "Kit com rolo e bola de massagem Vollo. Compacto e prático para automassagem, liberação miofascial e recuperação muscular."],
  ["Tapete para Yoga e Pilates 4mm Cinza Vollo", "Yoga", 87.9, 2, "Ativo", "Tapete para yoga e pilates 4mm cinza Vollo, antiderrapante. Conforto e estabilidade para prática de yoga, pilates e alongamentos."],
  ["Kit Faixas Elásticas Poliéster Vollo Hip Band P, M e G", "Elástico Resistido", 119.9, 3, "Ativo", "Kit com 3 faixas elásticas Hip Band de poliéster Vollo nos tamanhos P, M e G. Antiderrapantes, com intensidade progressiva para glúteos, pernas e quadris."],
  ["Kit 4 Faixas Elásticas Mini Bands Vollo 4 pçs", "Elástico Resistido", 65.9, 0, "Esgotado", "Kit com 4 faixas elásticas mini bands Vollo. Leves e versáteis para treinos de resistência progressiva em glúteos, pernas e membros superiores."],
  ["Placar de Mesa Contador de Pontos Manual", "Esportes", 127.0, 0, "Arquivado", "Placar de mesa contador de pontos manual, portátil. Prático para organizar partidas e marcar placares em qualquer modalidade."],
  ["Kit 2 Bolas de Massagem Vollo", "Recuperação", 39.9, 3, "Ativo", "Kit com 2 bolas de massagem Vollo. Ideais para automassagem, liberação miofascial e alívio de pontos gatilho em áreas específicas."],
  ["Kit Acessórios de Massagem Vollo Rolo + Bastão + Bola", "Recuperação", 197.9, 2, "Ativo", "Kit completo de acessórios de massagem Vollo com rolo (foam roller), bastão e bola de massagem. Solução prática para autocuidado, automassagem e recuperação pós-treino."],
  ["Disco de Equilíbrio com Bomba Vollo", "Yoga", 147.9, 4, "Ativo", "Disco de equilíbrio com bomba Vollo. Melhora estabilidade, postura e força do core. Versátil para pilates, yoga e reabilitação."],
  ["Fita de Treino de Suspensao TRX Vollo", "Funcional", 167.9, 6, "Ativo", "Fita de treino de suspensão TRX Vollo. Trabalha todos os grupos musculares com o peso corporal. Possui prendedor de porta fixo. Suporta até 120kg."],
  ["Rolo de Liberação Miofascial Preto Vollo", "Recuperação", 109.9, 3, "Ativo", "Rolo de liberação miofascial preto Vollo. Textura firme para automassagem e recuperação muscular profunda."],
  ["Bastao de Liberação Miofascial Cinza Vollo", "Recuperação", 79.9, 3, "Ativo", "Bastão de massagem e liberação miofascial cinza Vollo. Automassagem prática para alívio de dores e tensões musculares."],
  ["Mini Massageador Corporal Elétrico Multifuncional Vollo", "Recuperação", 39.9, 2, "Ativo", "Mini massageador corporal elétrico multifuncional Vollo. Compacto e prático para alívio de tensões em qualquer lugar."],
  ["Kit Tapete e Travesseiro de Acupressão Vollo", "Recuperação", 259.9, 1, "Ativo", "Kit com tapete e travesseiro de acupressão Vollo. Estimula pontos de pressão para relaxamento, alívio de dores e bem-estar."],
  ["Bola Suíça para Pilates e Yoga Gym Ball com Bomba 55cm Vollo", "Yoga", 99.9, 2, "Ativo", "Bola suíça gym ball 55cm Vollo com bomba inclusa. Ideal para pilates, yoga e treinos de equilíbrio e core."],
  ["Kit Yoga Vollo Tapete Antiderrapante Treino + Bloco de Yoga", "Yoga", 147.9, 2, "Ativo", "Kit de yoga Vollo com tapete antiderrapante e bloco de yoga. Suporte completo para prática de yoga e alongamentos."],
  ["Bola de Futvolei Altinha Ftv Ft5 Penta Futmesa", "Esportes", 127.9, 4, "Ativo", "Bola de futvolei/altinha FTV FT5 Penta Futmesa. Resistente e com ótimo toque para futvolei e altinha."],
  ["Bola de Tênis de Mesa Ping-Pong Laranja 3 Estrelas 6 Unidades Vollo", "Esportes", 39.0, 1, "Ativo", "Kit com 6 bolas de tênis de mesa (ping-pong) laranja 3 estrelas Vollo. Alta qualidade para treinos e partidas."],
  ["Rolo de Liberação Miofascial Cinza Vollo", "Recuperação", 129.9, 3, "Ativo", "Rolo de liberação miofascial cinza Vollo, textura extra firme. Ideal para automassagem, liberação miofascial e recuperação muscular. Suporta até 100kg."],
  ["Bastão de Liberação Miofascial Preto Vollo", "Recuperação", 97.9, 2, "Ativo", "Bastão de massagem e liberação miofascial preto Vollo. Prático para automassagem em costas, pescoço e pernas. Alivia tensões e acelera a recuperação."],
  ["Roda de Abdominal Dupla Vollo", "Funcional", 79.9, 3, "Ativo", "Roda de exercício abdominal dupla Vollo. Estrutura de roda dupla para maior estabilidade. Fortalece abdômen, costas, lombar e membros superiores. Suporta até 120kg."],
  ["Escada de Agilidade 4 Metros Vollo", "Esportes", 99.9, 3, "Ativo", "Escada de agilidade 4 metros Vollo com 8 degraus. Melhora coordenação motora, velocidade e agilidade. Ideal para circuitos funcionais, futebol, vôlei e cross training."],
  ["Disco Cones Planos Esportes Antiderrapante 10 pçs", "Esportes", 97.0, 4, "Ativo", "Kit com 10 discos cones planos antiderrapantes para marcar campos e quadras. Práticos e fáceis de transportar."],
  ["Paraquedas de Esportes Resistência", "Esportes", 67.0, 1, "Ativo", "Paraquedas de resistência para treino de velocidade e explosão. Ideal para corrida, futebol e treinos funcionais."],
  ["Cronômetro Digital Profissional 200 Memórias Vollo", "Acessórios", 167.0, 2, "Ativo", "Cronômetro digital profissional com 200 memórias Vollo. Alta precisão para treinos, provas e avaliações."],
  ["Kit Treino Vollo Extensor Elástico + Roda Abdominal Cross", "Funcional", 147.9, 1, "Ativo", "Kit de treino Vollo com extensor elástico e roda abdominal cross. Fortalece o core e trabalha todo o corpo com resistência progressiva."],
  ["Kit Extensor Elástico Nível Leve, Medio, Forte Vollo", "Elástico Resistido", 169.9, 1, "Ativo", "Kit com 3 extensores elásticos Vollo nos níveis leve, médio e forte. Permite treinos de resistência progressiva para todos os grupos musculares."],
  ["Kit Acessórios Rolo de Massagem + Bastão Cinza + Bola Vollo", "Recuperação", 179.9, 2, "Ativo", "Kit completo de acessórios de massagem Vollo: rolo de massagem (foam roller), bastão de massagem e bola de massagem. Ideal para automassagem, liberação miofascial e recuperação pós-treino."],
  ["Mini Bola Overball para Pilates e Yoga 25cm Vollo", "Yoga", 31.9, 3, "Ativo", "Mini bola overball 25cm Vollo para pilates e yoga. Ajuda no fortalecimento, equilíbrio e correção postural."],
  ["Kit 3 Faixas Elásticas Mini Bands de Poliéster 3 Intensidades Vollo", "Elástico Resistido", 119.9, 2, "Ativo", "Kit com 3 faixas elásticas mini bands de poliéster, em 3 intensidades. Excelentes para glúteos, pernas e treinos de resistência."],
  ["Aquabag 20kg Treinamento Funcional 2 alças", "Funcional", 197.0, 3, "Ativo", "Saco de treinamento com peso de água até 20kg. Ideal para musculação, treinos funcionais e atividades ao ar livre. Permite ajuste fácil da carga enchendo com água; leve e compacto quando vazio. Material de alta resistência."],
  ["Cones Disco Planos Esportes Antiderrapantes 12 pçs", "Esportes", 129.9, 4, "Ativo", "Kit com 12 cones planos em formato de disco, antiderrapantes. Excelentes para marcar campos, quadras e circuitos de treino."],
  ["Kit Yoga Vollo Tapete Antiderrapante + Disco de Equilibrio Vollo", "Yoga", 249.9, 2, "Ativo", "Kit completo de yoga com tapete antiderrapante e disco de equilíbrio Vollo. Ideal para prática de yoga, pilates e treinos de equilíbrio."],
  ["Cronômetro Digital Profissional 10 Memórias Vollo", "Acessórios", 135.0, 2, "Ativo", "Cronômetro digital profissional com 10 memórias. Preciso e prático para treinos, provas e avaliações físicas."],
  ["Picky", "Raquete", 160.0, 2, "Ativo", ""],
];

function seedGsProducts() {
  const find = db.prepare('SELECT id, name FROM gs_products');
  const byName = new Map(find.all().map((p) => [normDesc(p.name), p.id]));
  for (const [name, category, price, stock, situacao, description] of GS_PRODUCTS) {
    const notes = [situacao === 'Esgotado' ? 'Esgotado no sistema antigo.' : situacao === 'Arquivado' ? 'Arquivado no sistema antigo.' : null, description || null].filter(Boolean).join('\n\n') || null;
    const values = { name, category, price, stock, status: situacao === 'Arquivado' ? 'inativo' : 'ativo', notes };
    const id = byName.get(normDesc(name));
    if (id) db.prepare('UPDATE gs_products SET category = ?, price = ?, stock = ?, status = ?, notes = COALESCE(notes, ?) WHERE id = ?').run(category, price, stock, values.status, notes, id);
    else create('gs_products', values, SYS);
  }
}


/** Processos e rotinas da Game Soul Sports (loja de equipamentos e acessórios para o movimento). */
function seedGameSoul() {
  const has = (t, name) => db.prepare(`SELECT 1 FROM ${t} WHERE business = 'gamesoul' AND name = ?`).get(name);
  const P = (name, objective, steps, frequency, indicator, owner = 'Gika') => {
    if (!has('processes', name)) create('processes', { business: 'gamesoul', name, objective, steps, owner, frequency, system_used: 'Loja online (Nuvem Shop), WhatsApp e marketplaces', indicator, status: 'ativo' }, SYS);
  };
  P('Venda e atendimento do pedido', 'Transformar contatos em pedidos pagos, com informação clara de preço, frete e prazo.',
    ['Registrar o contato ou pedido recebido', 'Identificar o produto e confirmar o estoque', 'Informar preço, características, frete e prazo', 'Enviar o link de compra ou as instruções', 'Confirmar o pagamento', 'Registrar o pedido na plataforma'],
    'diario', 'Pedidos pagos e ticket médio');
  P('Separação e envio', 'Despachar os pedidos pagos com conferência e embalagem adequadas.',
    ['Separar e conferir os produtos', 'Preparar a embalagem', 'Gerar a etiqueta de envio', 'Despachar o pedido', 'Enviar o código de rastreamento ao cliente'],
    'diario', 'Tempo entre pagamento e despacho');
  P('Pós-venda e entrega', 'Acompanhar o pedido até a entrega e resolver ocorrências.',
    ['Confirmar o despacho', 'Acompanhar o rastreamento e possíveis atrasos', 'Confirmar a entrega', 'Orientar sobre o uso do produto', 'Registrar problemas relatados', 'Solicitar feedback e avaliação'],
    'diario', 'Pedidos entregues sem ocorrência');
  P('Troca, devolução e garantia', 'Resolver trocas e devoluções dentro das condições, com logística reversa e estoque atualizado.',
    ['Receber e registrar a solicitação', 'Identificar o pedido e o status', 'Verificar as condições de troca, devolução ou garantia', 'Organizar a logística reversa', 'Conferir o produto devolvido', 'Estornar, reembolsar ou reenviar', 'Atualizar o estoque', 'Registrar o motivo'],
    'sob_demanda', 'Taxa de devolução e principais motivos');
  P('Gestão de estoque e reposição', 'Evitar ruptura e excesso de estoque.',
    ['Conferir o estoque dos produtos', 'Identificar itens abaixo do mínimo', 'Cotar com fornecedores', 'Fazer o pedido de compra', 'Receber e conferir a mercadoria', 'Atualizar estoque e custos no sistema'],
    'semanal', 'Produtos sem estoque');
  P('Marketing e divulgação Game Soul', 'Gerar vendas com conteúdo, loja online e marketplaces.',
    ['Planejar o calendário de conteúdo', 'Produzir fotos e vídeos dos produtos', 'Publicar no Instagram e atualizar a loja', 'Atualizar anúncios nos marketplaces', 'Responder mensagens e comentários', 'Medir vendas por canal'],
    'semanal', 'Vendas por canal');

  const C = (name, frequency, items) => {
    if (!has('checklists', name)) create('checklists', { business: 'gamesoul', name, frequency, items }, SYS);
  };
  C('Game Soul — Rotina diária', 'diario', ['Responder mensagens e pedidos (WhatsApp, Instagram, loja e marketplaces)', 'Conferir pagamentos confirmados', 'Separar, embalar e despachar os pedidos pagos', 'Enviar os códigos de rastreamento', 'Verificar atrasos e ocorrências de entrega']);
  C('Game Soul — Rotina semanal', 'semanal', ['Conferir o estoque e os itens abaixo do mínimo', 'Atualizar preços e anúncios', 'Publicar conteúdo dos produtos', 'Revisar trocas e devoluções em aberto', 'Revisar vendas da semana por canal']);
  // Documentos e checklists dos processos (troca e devolução, envio, logística, frete)
  const link = (name, docs, checklist) => db.prepare("UPDATE processes SET related_docs = COALESCE(related_docs, ?), checklist = COALESCE(checklist, ?) WHERE business = 'gamesoul' AND name = ?").run(docs, checklist, name);
  P('Frete', 'Calcular e informar o frete com as regras do regulamento: valores, prazos e frete grátis.',
    ['Consultar o CEP e o peso do pedido', 'Calcular o frete pela tabela ou pela plataforma', 'Aplicar a regra de frete grátis, se houver', 'Informar valor e prazo ao cliente', 'Registrar a forma de envio no pedido'],
    'diario', 'Pedidos com frete correto');
  link('Troca, devolução e garantia', 'Regras Troca Devolucao; Formulario Troca Devolucao', 'Game Soul — Troca e devolução');
  link('Separação e envio', 'Manual Embalagem Envio; Cheklist Logistica', 'Game Soul — Envio de pedido');
  link('Frete', 'Regulamento Frete', null);
  C('Game Soul — Envio de pedido', 'diario', ['Pedido e pagamento conferidos', 'Produto separado e conferido', 'Embalagem conforme o Manual de Embalagem e Envio', 'Etiqueta de envio gerada e colada', 'Pedido despachado', 'Código de rastreio enviado ao cliente']);
  C('Game Soul — Troca e devolução', 'diario', ['Formulário de troca/devolução recebido', 'Prazo e condições conferidos nas Regras de Troca e Devolução', 'Logística reversa combinada com o cliente', 'Produto devolvido conferido', 'Troca enviada ou reembolso feito', 'Cliente avisado e estoque atualizado']);
  C('Game Soul — Logística', 'diario', ['Estoque dos produtos do dia conferido', 'Coleta ou postagem agendada', 'Todos os pedidos pagos despachados', 'Rastreios com atraso verificados', 'Ocorrências registradas e cliente avisado']);
  if (!db.prepare("SELECT 1 FROM faqs WHERE business = 'gamesoul'").get()) {
    const F = (category, question, answer, source) => create('faqs', { business: 'gamesoul', category, question, answer, source }, SYS);
    F('troca', 'Qual o prazo para trocar ou devolver um produto?', 'Você pode pedir a troca ou devolução dentro do prazo previsto nas nossas Regras de Troca e Devolução, contado a partir do recebimento. O produto precisa estar sem uso e com a embalagem original. Me chama aqui que eu te envio o formulário.', 'Regras Troca Devolucao');
    F('troca', 'Como faço para pedir uma troca?', 'É simples: preencha o Formulário de Troca e Devolução que eu te envio, com o número do pedido e o motivo. Depois combinamos como o produto volta para nós e já providenciamos a troca ou o reembolso.', 'Formulario Troca Devolucao');
    F('frete', 'Quanto custa o frete?', 'O valor do frete depende do seu CEP e do peso do pedido. Me passa o seu CEP que eu calculo agora. Confira também se o seu pedido entra na regra de frete grátis.', 'Regulamento Frete');
    F('frete', 'Qual o prazo de entrega?', 'O prazo começa a contar depois da confirmação do pagamento e depende da sua região e da forma de envio. Assim que o pedido sair, eu te envio o código de rastreio.', 'Regulamento Frete');
    F('pedido', 'Como acompanho o meu pedido?', 'Assim que o pedido é despachado, enviamos o código de rastreio por aqui. Com ele você acompanha a entrega no site da transportadora ou dos Correios.', 'Cheklist Logistica');
    F('pedido', 'O produto chegou com defeito ou avariado. O que faço?', 'Sentimos muito! Me manda uma foto do produto e da embalagem e o número do pedido. Vamos resolver com troca ou reembolso, conforme as Regras de Troca e Devolução.', 'Regras Troca Devolucao');
  }
  C('Game Soul — Rotina mensal', 'mensal', ['Fechar vendas, custos (CMV), frete e taxas do mês', 'Planejar compras e reposição', 'Analisar produtos mais e menos vendidos', 'Revisar motivos de devolução', 'Planejar campanhas do próximo mês']);
}

// Checklists de atendimento comercial (venda, pós-venda e cancelamento) da Gika Treinadora e da GFIT Trainer.
export const SALES_CHECKLISTS = [
  ['gika', 'venda', 'Checklist de atendimento — Venda', [
    'Entrada do contato - Registrar nome, telefone e origem do interessado.',
    'Identificação da necessidade - Entender objetivo, disponibilidade e modalidade desejada.',
    'Apresentação do serviço - Explicar como funciona o acompanhamento e quais são os diferenciais.',
    'Apresentação dos planos - Informar valores, frequência, duração e condições.',
    'Envio da proposta - Encaminhar a proposta comercial pelo WhatsApp / Ligação.',
    'Acompanhamento - Retomar o contato se o interessado não responder.',
    'Confirmação da contratação - Confirmar o plano escolhido e as condições acordadas.',
    'Confirmação do pagamento - Verificar se o pagamento foi realizado.',
    'Cadastro do cliente - Registrar os dados e o plano contratado.',
    'Início do atendimento - Agendar a primeira sessão ou iniciar o processo de onboarding online.',
    'Resolver eventuais problemas com o pedido.',
    'Solicitar feedback sobre a experiência de compra.',
    'Registrar oportunidades de recompra.',
  ]],
  ['gika', 'pos_venda', 'Checklist de atendimento — Pós-venda', [
    'Confirmar a contratação e o pagamento.',
    'Enviar mensagem de boas-vindas.',
    'Coletar informações necessárias para o atendimento.',
    'Realizar anamnese e avaliação inicial, conforme o serviço contratado.',
    'Definir os objetivos e as metas do aluno.',
    'Organizar a agenda ou liberar o acesso à consultoria.',
    'Elaborar e apresentar o planejamento de treinamento.',
    'Confirmar que o aluno iniciou o programa.',
    'Acompanhar a evolução e as dificuldades.',
    'Registrar feedbacks e ajustes realizados.',
    'Verificar a proximidade do vencimento do plano.',
    'Apresentar a opção de renovação.',
  ]],
  ['gika', 'cancelamento', 'Checklist de atendimento — Cancelamento', [
    'Receber e registrar a solicitação de cancelamento.',
    'Identificar o motivo: financeiro, falta de tempo, insatisfação, mudança de rotina ou outro.',
    'Verificar o plano contratado e as condições de cancelamento.',
    'Conferir pagamentos, valores pendentes e eventuais reembolsos.',
    'Apresentar alternativas, quando pertinentes e de interesse do cliente.',
    'Confirmar o encerramento conforme as condições contratuais.',
    'Interromper cobranças futuras quando aplicável.',
    'Encerrar ou ajustar os agendamentos.',
    'Atualizar o status do cliente no sistema.',
    'Registrar o motivo final do cancelamento.',
  ]],
  ['gfit', 'venda', 'Checklist de atendimento — Venda', [
    'Registrar o profissional interessado.',
    'Identificar como ele conheceu o GFIT Trainer.',
    'Entender suas necessidades e dificuldades na prescrição de treinos.',
    'Apresentar as funcionalidades da plataforma.',
    'Demonstrar como funciona o cadastro e a organização dos treinos.',
    'Apresentar os planos e valores.',
    'Enviar a proposta ou o link de contratação.',
    'Confirmar a assinatura e o pagamento.',
    'Registrar o profissional como cliente ativo.',
  ]],
  ['gfit', 'pos_venda', 'Checklist de atendimento — Pós-venda', [
    'Confirmar a ativação da assinatura.',
    'Enviar as instruções de acesso.',
    'Orientar o profissional sobre o primeiro acesso (onboarding).',
    'Auxiliar no preenchimento do cadastro profissional.',
    'Orientar sobre a criação e organização dos treinos.',
    'Explicar como cadastrar e convidar alunos.',
    'Orientar sobre a disponibilização dos treinos.',
    'Confirmar que o profissional conseguiu executar as principais funções.',
    'Registrar dificuldades e solicitações de suporte.',
    'Comunicar a proximidade da renovação, quando aplicável.',
  ]],
  ['gfit', 'cancelamento', 'Checklist de atendimento — Cancelamento', [
    'Receber a solicitação de cancelamento.',
    'Registrar o motivo informado pelo profissional.',
    'Identificar se a causa é preço, dificuldade de uso, falta de necessidade, problema técnico ou outra.',
    'Verificar o plano e as condições de cancelamento.',
    'Investigar problemas técnicos relatados, se houver.',
    'Oferecer orientação ou alternativa de plano, se pertinente.',
    'Confirmar o cancelamento conforme as condições contratadas.',
    'Verificar a interrupção das cobranças futuras, quando aplicável.',
    'Informar o que acontecerá com o acesso à plataforma e os dados, conforme as políticas aplicáveis.',
    'Registrar o motivo final do cancelamento.',
  ]],
  ['gamesoul', 'venda', 'Checklist de atendimento — Venda', [
    'Registrar o contato ou pedido recebido.',
    'Identificar o produto desejado.',
    'Confirmar disponibilidade em estoque.',
    'Informar preço, características e condições comerciais.',
    'Calcular o frete e o prazo estimado de entrega.',
    'Encaminhar o link de compra ou as instruções para concluir o pedido.',
    'Confirmar o pagamento.',
    'Registrar o pedido na plataforma.',
    'Separar e conferir os produtos.',
    'Preparar a embalagem.',
    'Gerar a etiqueta de envio, conforme o processo logístico adotado.',
    'Despachar o pedido.',
    'Disponibilizar o código de rastreamento ao cliente.',
  ]],
  ['gamesoul', 'pos_venda', 'Checklist de atendimento — Pós-venda', [
    'Confirmar que o pedido foi despachado.',
    'Enviar o código de rastreamento.',
    'Verificar se ocorreu atraso ou alguma ocorrência logística.',
    'Confirmar a entrega quando possível.',
    'Registrar problemas relatados pelo cliente.',
    'Orientar sobre o uso do produto, quando necessário.',
    'Receber solicitações de troca, devolução ou garantia.',
  ]],
  ['gamesoul', 'cancelamento', 'Checklist de atendimento — Cancelamento', [
    'Receber e registrar a solicitação do cliente.',
    'Identificar o número do pedido.',
    'Verificar o status: pagamento pendente, pedido em preparação, enviado ou entregue.',
    'Confirmar se o pedido pode ser interrompido antes do envio.',
    'Verificar as condições de cancelamento ou devolução aplicáveis.',
    'Informar ao cliente os próximos passos.',
    'Solicitar o estorno ou reembolso quando devido.',
    'Acompanhar a conclusão do procedimento financeiro.',
    'Organizar a logística reversa quando necessária.',
    'Conferir o produto devolvido, quando aplicável.',
    'Atualizar o estoque conforme a condição do produto.',
    'Registrar o motivo do cancelamento.',
    'Encerrar o atendimento após a resolução.',
  ]],
];

function seedSalesChecklists() {
  for (const [business, stage, name, items] of SALES_CHECKLISTS) {
    if (!db.prepare(`SELECT 1 FROM checklists WHERE business = ? AND name = ?`).get(business, name)) {
      create('checklists', { business, name, frequency: 'atendimento', stage, items }, SYS);
    }
  }
}

// Estratégia do ecossistema (detalhes por negócio, portfólio, funil, missão) e lista de melhorias, informadas pela Gika.
export const BUSINESS_MODELS = [
  {
    business: 'gika', name: 'Gika Personal', essence: 'transformação', essence_note: 'serviço e autoridade', role: 'CEO / Professora',
    promise: 'Nós cuidamos do amor da vida de alguém. Transformar o… (texto incompleto — completar)',
    main_client: 'Empresários, atletas e pessoas em recuperação ou que… (texto incompleto — completar)',
    client: 'Empresários, atletas e pessoas que buscam saúde, recuperação e performance',
    sells: 'Personal training presencial, avaliação e acompanhamento individualizado',
    revenue: 'Mensalidades de treinamento / pacotes de sessões',
    channels: 'Instagram, indicação, networking e WhatsApp',
    monthly_target: 'R$ 10 mil por mês',
    funnel_stage: 'Serviço', funnel_text: 'Você vende transformação.\nAutoridade, método e transformação.',
  },
  {
    business: 'gika', name: 'Gika Digital', essence: 'escala', essence_note: 'escala do seu método', role: 'CEO / Professora Digital',
    promise: 'Levar o meu método até você, onde estiver, para transformar… (texto incompleto — completar)',
    main_client: 'Pessoas que querem treinar, mas não têm acesso a um… (texto incompleto — completar)',
    client: 'Pessoas que querem treinar com orientação, mas não têm acesso ao acompanhamento presencial',
    sells: 'Treinamento online, método e acompanhamento digital',
    revenue: 'Assinaturas / planos digitais',
    channels: 'Instagram, conteúdo, tráfego pago e indicação',
    monthly_target: 'R$ 20 mil por mês',
    funnel_stage: 'Escala', funnel_text: 'Você vende seu método sem depender da sua presença física.\nAutoridade, método e transformação.',
  },
  {
    business: 'gfit', name: 'GFIT', essence: 'tecnologia', essence_note: 'tecnologia e recorrência', role: 'CEO / Plataforma',
    promise: 'Transformar a forma como profissionais prescrevem, acompanham… (texto incompleto — completar)',
    main_client: 'Personal trainers e profissionais do movimento.',
    client: 'Personal trainers e profissionais do movimento',
    sells: 'Plataforma de gestão, prescrição e acompanhamento de alunos',
    revenue: 'Assinatura recorrente / planos mensais, trimestrais, semestrais e anuais',
    channels: 'Instagram, LinkedIn, indicação, parceiros e tráfego pago',
    monthly_target: 'R$ 1 mil por mês',
    funnel_stage: 'Tecnologia', funnel_text: 'Você vende estrutura e eficiência para profissionais e alunos.\nTecnologia que entrega e escala o método.',
  },
  {
    business: 'gamesoul', name: 'Game Soul', essence: 'produtos', essence_note: 'produtos e comércio', role: 'CEO / Marca de produtos',
    promise: 'Na Game Soul, acreditamos que o movimento transforma.',
    main_client: 'Consumidor final e profissionais do movimento.',
    client: 'Consumidor final e profissionais do movimento',
    sells: 'Equipamentos e acessórios para treino, mobilidade, recuperação e performance',
    revenue: 'Venda de produtos físicos',
    channels: 'Instagram, loja online, WhatsApp, marketplaces e indicação',
    monthly_target: 'R$ 1 mil por mês',
    funnel_stage: 'Produto', funnel_text: 'Você vende equipamentos e soluções para o movimento.\nProdutos que complementam a… (texto incompleto — completar)',
  },
  { business: 'grupo', name: 'Gestão do Ecossistema', essence: 'visão estratégica', essence_note: 'visão estratégica do grupo' },
];

export const MELHORIAS = [
  ['gika', 'Automatizar no cloud'],
  ['gfit', 'CRM - Automatizar'],
  ['gfit', 'Lampage'],
  ['gfit', 'Onboarding'],
  ['gfit', 'Kit para funcionário'],
  ['gfit', 'Automatização'],
  ['gfit', 'Sistema para personal'],
];

function seedStrategy() {
  const findModel = db.prepare(`SELECT id FROM business_models WHERE lower(name) = lower(?)`);
  BUSINESS_MODELS.forEach((m, i) => {
    if (!findModel.get(m.name)) create('business_models', { ...m, position: i + 1 }, SYS);
  });
  const mission = 'Transformar vidas através do movimento, unindo treinamento, tecnologia e produtos que promovam saúde, performance e qualidade de vida.';
  if (!db.prepare(`SELECT 1 FROM culture_items WHERE business = 'grupo' AND section = 'missao'`).get()) {
    create('culture_items', { business: 'grupo', section: 'missao', title: 'Missão do Ecossistema', content: mission, position: 0 }, SYS);
  }
  // Melhorias que já foram para o Roadmap da empresa não voltam para o Banco de ideias.
  const have = new Set([...db.prepare(`SELECT title FROM ideas`).all(), ...db.prepare(`SELECT title FROM product_items`).all()].map((r) => normDesc(r.title)));
  for (const [business, title] of MELHORIAS) {
    if (!have.has(normDesc(title))) create('ideas', { business, category: 'processo', title, status: 'nova' }, SYS);
  }
}

// As despesas/custos de Dez/26 são da GFIT Trainer (inclui lançamentos recorrentes já gerados a partir delas).
function moveDez26ToGfit() {
  const names = new Set(DEZ26.map(([d]) => normDesc(d)));
  const rows = db.prepare(`SELECT id, description FROM finance_entries WHERE business = 'grupo' AND kind = 'despesa' AND due_date >= '2026-12-01'`).all();
  const upd = db.prepare(`UPDATE finance_entries SET business = 'gfit' WHERE id = ?`);
  for (const r of rows) if (names.has(normDesc(r.description))) upd.run(r.id);
}

// Cultura do Grupo (propósito, visão, valores, manual e comunicação) informada pela Gika.
export const CULTURE = [
  ['proposito', 'Propósito do Grupo e Visão para 2026', `Propósito do Grupo:
Oferecer um ecossistema fitness integrado que conecta tecnologia, ciência do movimento e produtos de alta performance, fortalecendo profissionais, potencializando resultados dos alunos e tornando o acesso à saúde, bem-estar e desempenho mais democrático.

Visão para 2026:
Consolidar a base do grupo como um ecossistema referência em treinamento, reabilitação e performance, conectando profissionais, alunos e produtos em uma experiência simples, acessível e integrada, preparando a empresa para alcançar sua visão de longo prazo até 2030.`],
  ['visao', 'Visão', `Até 2030, consolidar-se como o principal ecossistema fitness integrado do Brasil, reconhecido pela excelência em soluções digitais e físicas e, sobretudo, pelo impacto humano: ajudar milhões de pessoas a conquistarem mais saúde, autonomia, longevidade e qualidade de vida.
Nosso compromisso é fortalecer profissionais, ampliar o acesso a recursos acessíveis e sustentáveis e gerar transformação positiva para a sociedade e para o meio ambiente.`],
  ['valores', 'Valores', `Performance  x  Alta Performance

Emoção / Empatia  x  Performando / Resultado
Saúde baseada em ciência  x  Educação contínua
Consistência acima de intensidade  x  Foco em resultado real
Ética e transparência  x  Relação humana e próxima`],
  ['manual', 'Manual de Cultura', `Somos: inovadores, éticos, colaborativos e orientados a resultados.

Valorizamos: pessoas, conhecimento, transparência, evolução contínua e alta performance com equilíbrio.

Como trabalhamos: com responsabilidade, proximidade, empatia e foco em gerar valor real.

Nosso princípio: tecnologia e conhecimento a serviço das pessoas e da evolução.`],
  ['comunicacao', 'Comunicação', `Como nos comunicamos:
De forma clara, leve, profissional, respeitosa e humanizada.

Princípios:
- Clareza e objetividade.
- Transparência nas informações.
- Empatia em todas as interações.
- Linguagem próxima e acessível.
- Escuta antes de responder.
- Personalização, evitando respostas frias ou genéricas.
- Nunca deixar o cliente sem retorno.

Nossa comunicação deve transmitir:
Confiança + proximidade + profissionalismo + solução.`],
];

function seedCulture() {
  const find = db.prepare(`SELECT id FROM culture_items WHERE business = 'grupo' AND lower(trim(title)) = lower(?) ORDER BY id`);
  const upd = db.prepare(`UPDATE culture_items SET section = ?, content = ?, position = ? WHERE id = ?`);
  CULTURE.forEach(([section, title, content], i) => {
    const row = find.get(title);
    if (row) upd.run(section, content, i + 1, row.id);
    else create('culture_items', { business: 'grupo', section, title, content, position: i + 1 }, SYS);
  });
}

// Despesas e custos de dezembro/2026 informados pela Gika (planilha "Despesas / Custos").
// Compara sem acentos, espaços e símbolos ("Amazon Aw`s" = "Amazon AWS", "Cap cut" = "CapCut").
const normDesc = (t) => String(t || '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
const DEZ26 = [
    // [descrição, tipo, valor, dia, categoria]
    ['Mobilus', 'despesa', 300, 15, 'fixa'],
    ['Contabilidade', 'despesa', 412, 15, 'servicos'],
    ['Grid', 'despesa', 259, 10, 'fixa'],
    ['Imposto DARF', 'despesa', 300, 20, 'impostos'],
    ['Imposto INSS', 'despesa', 356, 20, 'impostos'],
    ['Sicred', 'despesa', 172, 10, 'fixa'],
    ['Felipe', 'despesa', 120, 15, 'servicos'],
    ['Send Grid', 'custo', 109, 1, 'ferramentas'],
    ['Amazon AWS', 'custo', 100, 1, 'ferramentas'],
    ['Nuvem Shop', 'custo', 69, 17, 'ferramentas'],
    ['Hostinger', 'custo', 69, 20, 'ferramentas'],
    ['CapCut', 'custo', 39, 10, 'ferramentas'],
    ['Drive', 'custo', 30, 20, 'ferramentas'],
    ['Tráfego pago', 'custo', 0, null, 'marketing'],
    ['Cartão de crédito', 'custo', 300, null, 'outros'],
    ['GPT', 'custo', 0, null, 'ferramentas'],
];
function seedDez26() {
  const items = DEZ26;
  const norm = normDesc;
  const have = new Set(db.prepare(`SELECT description FROM finance_entries WHERE kind = 'despesa' AND substr(due_date,1,7) = '2026-12'`).all().map((r) => norm(r.description)));
  for (const [description, tipo, amount, day, category] of items) {
    if (have.has(norm(description)) || (norm(description) === 'amazonaws' && have.has('amazonaws'))) continue;
    const notes = [tipo === 'custo' ? 'Custo' : 'Despesa', day ? null : 'Data de pagamento não informada.', amount ? null : 'Valor ainda não informado.'].filter(Boolean).join(' · ');
    create('finance_entries', {
      business: 'gfit', kind: 'despesa', category, description, amount,
      due_date: `2026-12-${String(day || 28).padStart(2, '0')}`, paid: false, recurring: true, notes,
    }, SYS);
  }
}

const PLANS = [
  ['Dupla (Clube)', 'presencial', '8 aulas', 1397],
  ['Personal Dupla (Academia)', 'presencial', '8 aulas', 1297],
  ['Aula Avulsa', 'presencial', '1 aula', 100],
  ['Personal Clube (Pirabeiraba)', 'presencial', '12 aulas', 1560],
  ['Personal Clube (Pirabeiraba)', 'presencial', '8 aulas', 1050],
  ['Personal (Academia)', 'presencial', '8 aulas', 900],
  ['Personal (Academia)', 'presencial', '12 aulas', 1290],
  ['Anual + Nutricionista', 'online', '12 meses', 1290],
  ['Consultoria Online', 'online', '6 meses', 897],
  ['Consultoria Online', 'online', '3 meses', 450],
  ['Consultoria Online + Nutricionista', 'online', '6 meses', 997],
  ['Consultoria Online + Nutricionista', 'online', '3 meses', 647],
];

// Operacional de cada empresa: como a operação roda no dia a dia (rotinas, fluxo de entrega e controles).
export const OPERATIONS = {
  gika: [
    ['Como a operação funciona', `Gika Treinadora: treinamento personalizado presencial (academia, clube Pirabeiraba, dupla e aula avulsa) e consultoria online (trimestral, semestral, anual, com ou sem nutricionista).
Entrega: avaliação → programa de treino individual → aulas/acompanhamento → reavaliação a cada 8 semanas → renovação.
Ferramentas: este sistema (alunos, treinos, consultoria, financeiro), WhatsApp e agenda.`],
    ['Rotina diária', `• Abrir o Dashboard Gika: mensalidades vencidas e que vencem em 7 dias → cobrar e dar baixa.
• Conferir a agenda de aulas presenciais do dia e confirmar horários com os alunos.
• Responder os alunos da consultoria no WhatsApp (dúvidas, vídeos de execução).
• Analisar os check-ins recebidos (Consultoria Online → Check-ins).
• Registrar no cadastro do aluno qualquer ajuste, dor ou observação importante.`],
    ['Rotina semanal', `• Segunda: revisar o Kanban de treinos (vencidos, em andamento, esperando aprovação).
• Montar/entregar os treinos que estão em andamento e enviar para aprovação.
• Enviar lembrete de check-in semanal para os alunos da consultoria.
• Agendar avaliações e reavaliações pendentes.
• Sexta: conferir renovações dos próximos 15 dias e preparar a conversa de renovação.`],
    ['Rotina mensal', `• Dia 1º: conferir no Financeiro Gika as mensalidades do mês (a receber x recebido).
• Revisar alunos pausados e cancelados (motivo e possibilidade de retorno).
• Atualizar as avaliações e a evolução dos alunos que completaram ciclo.
• Fechar os indicadores do mês: alunos ativos, novos, renovações, cancelamentos, receita.`],
    ['Fluxo do aluno da consultoria online', `1. Venda confirmada → 2. Cadastro do aluno (entra sozinho na Consultoria Online) → 3. Envio do onboarding → 4. Anamnese → 5. Avaliação → 6. Planejamento → 7. Montagem do treino → 8. Entrega → 9. Check-ins semanais → 10. Ajustes → 11. Reavaliação → 12. Renovação.
Fechando a consultoria o aluno ganha o plano bônus (trimestral/semestral conforme o pacote).`],
    ['Fluxo do aluno presencial', `1. Aula experimental ou avaliação inicial → 2. Cadastro com plano (8 ou 12 aulas), valor e vencimento → 3. Programa de treino no sistema → 4. Aulas conforme a agenda → 5. Controle das aulas do pacote → 6. Reavaliação a cada 8 semanas → 7. Renovação no vencimento (dar baixa no painel).`],
    ['Controles e indicadores', `• Mensalidades: vencidas, a vencer, recebido no mês (Dashboard Gika).
• Treinos: vencidos e vencendo em 7 dias (Kanban).
• Alunos ativos por modalidade, renovação e cancelamento.
• Check-ins analisados no prazo.
• Avaliações/reavaliações em dia.`],
  ],
  gfit: [
    ['Como a operação funciona', `GFIT Trainer: plataforma (app) para treinadores, com assinatura recorrente (mensal, trimestral, semestral e anual), integrada à metodologia Gika.
Entrega: cadastro do treinador → onboarding na plataforma → uso diário → suporte → renovação da assinatura.
Custos fixos de tecnologia: servidor (AWS), e-mail (SendGrid), ferramentas e serviços — lançados no Financeiro GFIT.`],
    ['Rotina diária', `• Responder o suporte dos treinadores (WhatsApp/e-mail) no mesmo dia.
• Acompanhar novos cadastros e assinaturas (GFIT → Assinantes).
• Conferir se a plataforma está no ar e sem erros relatados.
• Registrar bugs e pedidos de melhoria em Produto e roadmap.`],
    ['Rotina semanal', `• Revisar o funil comercial (GFIT → Comercial) e retornar os leads parados.
• Priorizar as correções e melhorias da semana (roadmap).
• Conversar com 1 ou 2 treinadores usuários para colher feedback.
• Conferir assinaturas que vencem nos próximos 7 dias.`],
    ['Rotina mensal', `• Fechar MRR (receita recorrente), novos assinantes, cancelamentos (churn).
• Conferir os custos de tecnologia do mês no Financeiro GFIT.
• Planejar as entregas do próximo mês (MVP → primeiros treinadores → modelo de assinatura).`],
    ['Fluxo do assinante', `1. Lead (treinador interessado) → 2. Demonstração/teste → 3. Assinatura → 4. Onboarding (configurar conta, alunos e treinos) → 5. Acompanhamento nas primeiras 2 semanas → 6. Suporte contínuo → 7. Renovação ou cancelamento (registrar motivo).`],
    ['Controles e indicadores', `• MRR e número de assinantes ativos.
• Churn mensal e motivos de cancelamento.
• Tempo de resposta do suporte.
• Bugs abertos x resolvidos.
• Custo de tecnologia x receita.`],
  ],
  gamesoul: [
    ['Como a operação funciona', `Game Soul Sports: loja de produtos esportivos (loja online, WhatsApp e marketplaces).
Entrega: venda/atendimento → confirmação do pagamento → separação e envio → pós-venda → troca/devolução quando houver.
Foco: poucos produtos campeões, margem clara por produto e estoque controlado.`],
    ['Rotina diária', `• Responder os contatos e pedidos (WhatsApp, loja, marketplaces).
• Conferir pedidos pagos e despachar no mesmo dia ou no seguinte (Game Soul → Pedidos).
• Enviar o código de rastreamento ao cliente.
• Acompanhar entregas com atraso ou problema.
• Atualizar o estoque a cada venda e reposição.`],
    ['Rotina semanal', `• Conferir produtos esgotados ou com estoque baixo e decidir reposição.
• Revisar preços, fotos e descrições dos produtos campeões.
• Postar/atualizar os produtos nos canais (loja e redes).
• Responder avaliações e pedidos de troca pendentes.`],
    ['Rotina mensal', `• Fechar faturamento, número de pedidos e ticket médio.
• Calcular a margem por produto (preço − custo − frete − taxas).
• Arquivar produtos sem giro e planejar as compras do próximo mês.
• Conferir as despesas da loja no Financeiro Game Soul.`],
    ['Fluxo do pedido', `1. Novo (contato/pedido recebido) → 2. Pago (pagamento confirmado) → 3. Enviado (etiqueta gerada e rastreio enviado) → 4. Entregue (confirmação e pedido de avaliação).
Troca/devolução: registrar → verificar condições → logística reversa → conferir produto → estornar/reenviar → atualizar estoque.`],
    ['Controles e indicadores', `• Pedidos pagos, faturamento e ticket médio.
• Tempo entre pagamento e despacho.
• Pedidos entregues sem ocorrência.
• Trocas/devoluções e motivos.
• Estoque e margem por produto.`],
  ],
  grupo: [
    ['Como o ecossistema opera', `Gika Treinadora (serviço), GFIT Trainer (tecnologia/assinatura) e Game Soul Sports (produtos) sob uma mesma gestão.
O Escritório 360 concentra: CEO 360, financeiro por empresa, tarefas, reuniões, metas, processos e documentação.`],
    ['Rotina da gestão', `• Diária: abrir o CEO 360 (contas em atraso, tarefas, compromissos) e o Dashboard Gika.
• Semanal: reunião de planejamento (prioridades de cada empresa), revisar tarefas atrasadas e metas da semana.
• Mensal: fechar o financeiro de cada empresa e do pessoal, revisar metas do mês, indicadores e melhorias.
• Trimestral: revisar as metas por empresa e o portfólio (o que manter, ajustar ou parar).`],
  ],
};

function seedOperations() {
  const has = db.prepare(`SELECT 1 FROM business_notes WHERE business = ? AND area = 'operacional' AND lower(title) = lower(?)`);
  for (const [business, notes] of Object.entries(OPERATIONS)) {
    for (const [title, content] of notes) if (!has.get(business, title)) create('business_notes', { business, area: 'operacional', title, content }, SYS);
  }
}

// Tarefas diárias e semanais da operação de cada empresa (checklists que reiniciam sozinhos).
// Atualiza os checklists de rotina que ainda estão com os itens originais; os já editados ficam como estão.
export const OPS_ROUTINES = {
  gika: {
    diario: ['Rotina diária', ['Conferir agenda do dia', 'Responder leads e alunos pendentes', 'Registrar sessões presenciais realizadas', 'Analisar check-ins recebidos', 'Atualizar próxima ação dos leads contatados'],
      ['Abrir o Dashboard Gika: cobrar mensalidades vencidas e dar baixa nas pagas', 'Conferir a agenda do dia e confirmar as aulas presenciais', 'Registrar as sessões presenciais realizadas', 'Responder leads e alunos pendentes (WhatsApp)', 'Analisar os check-ins recebidos da consultoria', 'Atualizar a próxima ação dos leads contatados', 'Registrar no cadastro do aluno ajustes, dores e observações']],
    semanal: ['Rotina semanal', ['Revisar funil comercial e negociações paradas', 'Enviar lembretes de check-in da consultoria', 'Revisar treinos com atualização próxima', 'Agendar avaliações e reavaliações pendentes', 'Conferir tarefas atrasadas'],
      ['Revisar o Kanban de treinos (vencidos, em andamento, esperando aprovação)', 'Montar e entregar os treinos em andamento', 'Enviar lembretes de check-in da consultoria', 'Agendar avaliações e reavaliações pendentes', 'Revisar funil comercial e negociações paradas', 'Conferir renovações e planos que vencem nos próximos 15 dias', 'Conferir tarefas atrasadas']],
  },
  gfit: {
    diario: ['GFIT — Rotina diária', ['Responder suporte pendente (personais e alunos)', 'Responder novos leads', 'Conferir pagamentos e falhas de cobrança', 'Verificar erros reportados no app'],
      ['Responder suporte pendente (personais e alunos)', 'Responder novos leads', 'Acompanhar novos cadastros e assinaturas', 'Conferir pagamentos e falhas de cobrança', 'Verificar se a plataforma está no ar e os erros reportados no app', 'Registrar bugs e pedidos de melhoria no roadmap']],
    semanal: ['GFIT — Rotina semanal', ['Contatar personais em teste grátis (3º e 7º dia)', 'Revisar funil comercial', 'Contatar inadimplentes', 'Atualizar o roadmap do produto', 'Publicar posts de terça e quinta', 'Revisar indicadores: assinantes, MRR e cancelamentos'],
      ['Contatar personais em teste grátis (3º e 7º dia)', 'Revisar funil comercial e retornar leads parados', 'Contatar inadimplentes', 'Conferir assinaturas que vencem nos próximos 7 dias', 'Priorizar correções e melhorias da semana (roadmap)', 'Conversar com 1 ou 2 treinadores para colher feedback', 'Publicar posts de terça e quinta', 'Revisar indicadores: assinantes, MRR e cancelamentos']],
  },
  gamesoul: {
    diario: ['Game Soul — Rotina diária', ['Responder mensagens e pedidos (WhatsApp, Instagram, loja e marketplaces)', 'Conferir pagamentos confirmados', 'Separar, embalar e despachar os pedidos pagos', 'Enviar os códigos de rastreamento', 'Verificar atrasos e ocorrências de entrega'],
      ['Responder mensagens e pedidos (WhatsApp, Instagram, loja e marketplaces)', 'Conferir pagamentos confirmados', 'Separar, embalar e despachar os pedidos pagos', 'Enviar os códigos de rastreamento', 'Verificar atrasos e ocorrências de entrega', 'Atualizar o estoque a cada venda e reposição']],
    semanal: ['Game Soul — Rotina semanal', ['Conferir o estoque e os itens abaixo do mínimo', 'Atualizar preços e anúncios', 'Publicar conteúdo dos produtos', 'Revisar trocas e devoluções em aberto', 'Revisar vendas da semana por canal'],
      ['Conferir o estoque e decidir a reposição dos itens abaixo do mínimo', 'Atualizar preços, fotos e descrições dos produtos campeões', 'Publicar conteúdo dos produtos', 'Revisar trocas, devoluções e avaliações em aberto', 'Revisar vendas da semana por canal']],
  },
  grupo: {
    diario: ['Gestão — Rotina diária', null,
      ['Abrir o CEO 360: contas em atraso, tarefas e compromissos do dia', 'Conferir o Dashboard Gika (mensalidades e treinos vencendo)', 'Dar baixa no Financeiro nas contas pagas do dia', 'Resolver as pendências urgentes das 3 empresas']],
    mensal: ['Gestão — Rotina mensal', null,
      ['Dia 1º: conferir no Financeiro os lançamentos que viraram para o mês novo e ajustar valores', 'Fechar o financeiro do mês de cada empresa (Gika, GFIT, Game Soul) e do pessoal', 'Conferir mensalidades da Gika: recebido x a receber e inadimplentes', 'Revisar o resultado do mês no CEO 360 (receitas, despesas e resultado por empresa)', 'Revisar as metas do mês e definir as do próximo', 'Analisar os indicadores de cada empresa (alunos, assinantes, pedidos)', 'Revisar as melhorias e ideias registradas e escolher as prioridades', 'Revisar processos, checklists e documentos que precisam de ajuste', 'Baixar uma cópia de backup dos dados']],
    semanal: ['Gestão — Rotina semanal', null,
      ['Reunião de planejamento da semana (prioridades de cada empresa)', 'Revisar tarefas atrasadas de todas as empresas', 'Revisar as metas da semana', 'Conferir contas a pagar e a receber dos próximos 7 dias', 'Registrar ideias e melhorias']],
  },
};

function seedOpsRoutines() {
  for (const [business, byFreq] of Object.entries(OPS_ROUTINES)) {
    for (const [frequency, [name, original, items]] of Object.entries(byFreq)) {
      const row = db.prepare(`SELECT * FROM checklists WHERE business = ? AND frequency = ? AND name = ?`).get(business, frequency, name);
      if (!row) create('checklists', { business, name, frequency, items }, SYS);
      else if (original && row.items === JSON.stringify(original)) db.prepare(`UPDATE checklists SET items = ?, updated_at = datetime('now') WHERE id = ?`).run(JSON.stringify(items), row.id);
    }
  }
}

// Cultura de cada empresa, no mesmo padrão da cultura do Grupo (propósito, missão, visão, valores, manual, comunicação).
export const BUSINESS_CULTURE = {
  gika: [
    ['proposito', 'Propósito e Visão para 2026', `Propósito:
Cuidar da saúde, da recuperação e da performance de cada aluno com método, ciência e proximidade — porque nós cuidamos do amor da vida de alguém.

Visão para 2026:
Ter uma base sólida de alunos ativos e recorrentes no presencial e na consultoria online, com 2 a 3 programas claros, funil de vendas validado e processos simples de venda e pós-venda.`],
    ['missao', 'Missão', `Transformar a vida dos alunos por meio de treinamento personalizado, avaliação e acompanhamento individualizado — no presencial e no online — levando o método Gika a quem busca saúde, recuperação e performance.`],
    ['visao', 'Visão', `Ser referência em treinamento personalizado, reabilitação funcional e performance, reconhecida pela autoridade, pelo método e pelos resultados reais dos alunos, e escalar esse método no digital sem perder a proximidade.`],
    ['valores', 'Valores', `Cuidado com o aluno em primeiro lugar
Saúde baseada em ciência
Consistência acima de intensidade
Resultado real e mensurável
Ética, transparência e proximidade
Educação contínua`],
    ['manual', 'Manual de Cultura', `Somos: professoras e profissionais do movimento comprometidos com a transformação de cada aluno.

Valorizamos: avaliação antes de prescrever, acompanhamento de perto, pontualidade e evolução registrada.

Como trabalhamos: cada aluno tem avaliação, programa de treino individual, reavaliação a cada 8 semanas e retorno no mesmo dia.

Nosso princípio: método e ciência a serviço da vida de cada aluno.`],
    ['comunicacao', 'Comunicação', `Como nos comunicamos:
De forma acolhedora, motivadora, profissional e humanizada.

Princípios:
- Chamar o aluno pelo nome e personalizar cada mensagem.
- Explicar o porquê de cada treino e ajuste.
- Responder no mesmo dia (WhatsApp).
- Lembrar check-ins, avaliações e renovações com antecedência.
- Cobrar com respeito e clareza.
- Nunca deixar o aluno sem retorno.

Nossa comunicação deve transmitir:
Cuidado + autoridade + motivação + resultado.`],
  ],
  gfit: [
    ['proposito', 'Propósito e Visão para 2026', `Propósito:
Dar aos profissionais do movimento a tecnologia que organiza, escala e valoriza o seu trabalho, para que possam cuidar de mais alunos com mais qualidade.

Visão para 2026:
Ter o MVP validado, os primeiros treinadores usando a plataforma no dia a dia, o modelo de assinatura definido e a integração com a metodologia Gika.`],
    ['missao', 'Missão', `Transformar a forma como profissionais prescrevem, acompanham e se relacionam com seus alunos, com uma plataforma simples, acessível e integrada.`],
    ['visao', 'Visão', `Ser a plataforma de referência para personal trainers e profissionais do movimento no Brasil, reconhecida pela simplicidade, pela recorrência e pelo impacto no resultado dos alunos.`],
    ['valores', 'Valores', `Simplicidade acima de complexidade
Ouvir o usuário antes de construir
Tecnologia a serviço das pessoas
Melhoria contínua (entregas pequenas e frequentes)
Segurança e respeito aos dados (LGPD)
Transparência na relação com o assinante`],
    ['manual', 'Manual de Cultura', `Somos: um time de produto e tecnologia que entende de treinamento.

Valorizamos: feedback dos treinadores, dados de uso, qualidade antes de quantidade e suporte rápido.

Como trabalhamos: roadmap priorizado pelo valor para o usuário, testes antes de cada versão, suporte respondido no mesmo dia.

Nosso princípio: tecnologia que entrega e escala o método.`],
    ['comunicacao', 'Comunicação', `Como nos comunicamos:
De forma clara, objetiva, didática e próxima.

Princípios:
- Linguagem simples, sem termos técnicos desnecessários.
- Tutoriais e passo a passo para cada novidade.
- Avisar com antecedência sobre mudanças, cobranças e manutenções.
- Responder o suporte no mesmo dia e acompanhar até resolver.
- Registrar todo pedido de melhoria e dar retorno.

Nossa comunicação deve transmitir:
Confiança + simplicidade + suporte + evolução.`],
  ],
  gamesoul: [
    ['proposito', 'Propósito e Visão para 2026', `Propósito:
Na Game Soul, acreditamos que o movimento transforma. Levamos equipamentos e soluções de qualidade para quem treina, se recupera e busca performance.

Visão para 2026:
Ter poucos produtos campeões com margem clara, estoque controlado, integração com os conteúdos e o app do ecossistema e processos simples de venda e pós-venda.`],
    ['missao', 'Missão', `Oferecer equipamentos e acessórios para treino, mobilidade, recuperação e performance, com qualidade, preço justo, entrega confiável e orientação de uso.`],
    ['visao', 'Visão', `Ser a marca de produtos de referência do ecossistema fitness, reconhecida pela curadoria, pela qualidade e pela experiência de compra do consumidor final e dos profissionais do movimento.`],
    ['valores', 'Valores', `Qualidade e curadoria dos produtos
Honestidade em preço, prazo e condições
Agilidade na entrega
Pós-venda que resolve
Margem e estoque sob controle
O movimento transforma`],
    ['manual', 'Manual de Cultura', `Somos: uma marca de produtos para quem vive o movimento.

Valorizamos: produto conferido, embalagem caprichada, despacho rápido e cliente orientado.

Como trabalhamos: pedido pago é despachado no mesmo dia ou no seguinte, com rastreio enviado; trocas e devoluções resolvidas dentro das condições.

Nosso princípio: produtos que complementam o treino e a recuperação.`],
    ['comunicacao', 'Comunicação', `Como nos comunicamos:
De forma prática, simpática, transparente e ágil.

Princípios:
- Informar preço, frete e prazo de forma clara.
- Enviar o código de rastreamento assim que despachar.
- Avisar o cliente sobre qualquer atraso antes que ele pergunte.
- Orientar o uso do produto e pedir avaliação.
- Resolver trocas e devoluções com respeito.
- Nunca deixar o cliente sem retorno.

Nossa comunicação deve transmitir:
Confiança + agilidade + qualidade + cuidado.`],
  ],
};

function seedBusinessCulture() {
  const has = db.prepare(`SELECT 1 FROM culture_items WHERE business = ? AND section = ? LIMIT 1`);
  for (const [business, items] of Object.entries(BUSINESS_CULTURE)) {
    items.forEach(([section, title, content], i) => {
      if (!has.get(business, section)) create('culture_items', { business, section, title, content, position: i + 1 }, SYS);
    });
  }
}

// Programas sem valor recebem o preço da tabela de planos (nome sem o número final + ciclo).
function fillProgramPrices() {
  const key = (n, c) => `${String(n || '').normalize('NFD').replace(/\s*\d+\s*$/, '').replace(/[^a-zA-Z]/g, '').toLowerCase().replace(/^personal/, '')}|${String(c || '').replace(/\D/g, '')}`;
  const price = new Map(PLANS.map(([n, , c, v]) => [key(n, c), v]));
  const upd = db.prepare(`UPDATE programs SET price = ?, updated_at = datetime('now') WHERE id = ?`);
  for (const p of db.prepare('SELECT id, name, cycles FROM programs WHERE price IS NULL').all()) {
    const v = price.get(key(p.name, p.cycles));
    if (v) upd.run(v, p.id);
  }
}

// Planos e preços da Gika Treinadora (Personal e Online).
function seedPlans() {
  const plans = PLANS;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().replace(/pirabeiraba|plrabeiraba/, 'pirabeiraba').replace(/aulas?$/, 'aula');
  const have = new Set(db.prepare('SELECT name, cycles FROM programs').all().map((r) => `${norm(r.name)}|${norm(r.cycles)}`));
  for (const [name, category, cycles, price] of plans) {
    if (have.has(`${norm(name)}|${norm(cycles)}`)) continue;
    create('programs', { name, category, cycles, price, active: true, audience: category === 'online' ? 'Plano Online' : 'Plano Personal' }, SYS);
  }
}

/** Processos e checklists da GFIT Trainer (app de treino para personais e seus alunos). */
function seedGfit() {
  const has = (t, name) => db.prepare(`SELECT 1 FROM ${t} WHERE business = 'gfit' AND name = ?`).get(name);
  const P = (name, objective, steps, frequency, indicator, owner = 'Gika') => {
    if (!has('processes', name)) create('processes', { business: 'gfit', name, objective, steps, owner, frequency, system_used: 'App GFIT Trainer (painel web, Android e iOS)', indicator, status: 'ativo' }, SYS);
  };
  P('Aquisição de personais (venda do app)', 'Transformar personais interessados em assinantes da GFIT.',
    ['Captação (Instagram, LinkedIn, indicação, parceiros)', 'Qualificação (nº de alunos, modalidade, ferramenta atual)', 'Demonstração do app', 'Liberação do teste grátis', 'Acompanhamento do teste (3º e 7º dia)', 'Apresentação do plano', 'Assinatura e pagamento'],
    'diario', 'Conversão de teste grátis em assinatura');
  P('Onboarding do personal', 'Fazer o personal usar o app com o primeiro aluno o quanto antes.',
    ['Criação da conta', 'Configuração do perfil e da marca do personal', 'Cadastro ou importação dos alunos', 'Montagem do primeiro treino no app', 'Treinamento de uso (chamada ou vídeo)', 'Primeiro aluno ativo no app', 'Contato de acompanhamento após 7 dias'],
    'sob_demanda', 'Dias até o primeiro aluno ativo');
  P('Ativação do aluno no app', 'Garantir que o aluno convidado pelo personal comece a treinar pelo app.',
    ['Personal envia o convite', 'Aluno baixa o app e faz o cadastro', 'Aluno preenche anamnese e dados iniciais', 'Aluno recebe o primeiro treino', 'Primeiro treino registrado pelo aluno', 'Personal acompanha execução e feedback'],
    'sob_demanda', '% de alunos convidados que registram o 1º treino');
  P('Suporte a personais e alunos', 'Responder rápido e transformar problemas em melhorias do produto.',
    ['Recebimento (WhatsApp, e-mail ou dentro do app)', 'Triagem: dúvida, bug ou sugestão', 'Resposta ao usuário', 'Resolução ou abertura de item no roadmap', 'Retorno ao usuário com a solução', 'Registro do atendimento'],
    'diario', 'Tempo até a primeira resposta');
  P('Desenvolvimento e publicação de versões', 'Entregar novas funcionalidades com qualidade nas lojas e no painel web.',
    ['Pedido ou ideia registrada no roadmap', 'Priorização', 'Especificação', 'Desenvolvimento', 'Testes (web, Android e iOS)', 'Publicação na Google Play e App Store', 'Comunicação da novidade aos usuários'],
    'quinzenal', 'Itens publicados no mês');
  P('Correção de bugs', 'Corrigir erros por ordem de gravidade e avisar quem reportou.',
    ['Registro do bug com prints e aparelho', 'Reprodução do problema', 'Classificação da gravidade', 'Correção', 'Teste da correção', 'Publicação', 'Aviso a quem reportou'],
    'sob_demanda', 'Bugs críticos em aberto');
  P('Sucesso do cliente e renovação', 'Manter o personal usando o app e renovando a assinatura.',
    ['Acompanhar uso (alunos ativos e treinos enviados)', 'Contato de sucesso aos 30 dias', 'Coleta de feedback (nota e sugestões)', 'Lembrete de renovação', 'Renovação ou upgrade de plano'],
    'mensal', 'Churn mensal e receita recorrente (MRR)');
  P('Cobrança e inadimplência', 'Receber em dia e recuperar assinaturas em atraso.',
    ['Cobrança gerada', 'Lembrete antes do vencimento', 'Confirmação do pagamento', 'Contato no atraso (1, 3 e 7 dias)', 'Suspensão do acesso após o prazo', 'Reativação ou cancelamento'],
    'mensal', '% de assinantes inadimplentes');
  P('Cancelamento de assinatura', 'Entender o motivo, tentar reter e encerrar com respeito aos dados (LGPD).',
    ['Receber a solicitação', 'Entender o motivo', 'Oferta de retenção (ajuda, desconto ou pausa)', 'Registrar motivo e cancelar', 'Exportar ou excluir os dados do personal e dos alunos (LGPD)', 'Pesquisa de saída'],
    'sob_demanda', 'Motivos de cancelamento');
  P('Marketing de conteúdo GFIT', 'Gerar leads de personais com conteúdo constante.',
    ['Planejar o calendário da semana', 'Produzir os posts (terça e quinta)', 'Publicar', 'Responder comentários e mensagens', 'Medir resultados e leads gerados'],
    'semanal', 'Leads gerados por conteúdo');

  const C = (name, frequency, items) => {
    if (!has('checklists', name)) create('checklists', { business: 'gfit', name, frequency, items }, SYS);
  };
  C('GFIT — Rotina diária', 'diario', ['Responder suporte pendente (personais e alunos)', 'Responder novos leads', 'Conferir pagamentos e falhas de cobrança', 'Verificar erros reportados no app']);
  C('GFIT — Rotina semanal', 'semanal', ['Contatar personais em teste grátis (3º e 7º dia)', 'Revisar funil comercial', 'Contatar inadimplentes', 'Atualizar o roadmap do produto', 'Publicar posts de terça e quinta', 'Revisar indicadores: assinantes, MRR e cancelamentos']);
  C('GFIT — Rotina mensal', 'mensal', ['Fechar MRR, novos assinantes e churn do mês', 'Contato de sucesso com personais com 30 dias', 'Lembrar renovações do próximo mês', 'Revisar motivos de cancelamento', 'Planejar as versões do próximo mês']);
  C('GFIT — Checklist de publicação de versão', 'mensal', ['Testar login e cadastro', 'Testar criação e envio de treino pelo personal', 'Testar app do aluno no Android', 'Testar app do aluno no iOS', 'Escrever as notas da versão', 'Publicar na Google Play e App Store', 'Avisar os usuários sobre a novidade']);
}

function seedBase() {
  if (empty('programs')) {
    create('programs', {
      name: 'GIKA PERFORMANCE', category: 'performance',
      audience: 'Atletas que desejam melhorar o desempenho esportivo.',
      components: ['Avaliação física e funcional', 'Identificação das necessidades esportivas', 'Planejamento individualizado', 'Desenvolvimento de força', 'Potência', 'Mobilidade', 'Estabilidade', 'Resistência', 'Controle motor', 'Prevenção de lesões', 'Acompanhamento da evolução'],
      cycles: '8,12,24', reassessment_weeks: 8, active: true,
    }, SYS);
    create('programs', {
      name: 'GIKA PERSONAL', category: 'presencial',
      audience: 'Treinamento personalizado presencial.',
      components: ['Cadastro', 'Anamnese', 'Avaliação inicial', 'Planejamento individualizado', 'Organização dos treinos', 'Registro das sessões', 'Frequência', 'Evolução', 'Reavaliação'],
      cycles: '8,12,24', reassessment_weeks: 12, active: true,
    }, SYS);
    create('programs', {
      name: 'GIKA REABILITAÇÃO FUNCIONAL', category: 'reabilitacao',
      audience: 'Pessoas que necessitam recuperar capacidades funcionais e desenvolver força e controle de movimento.',
      components: ['Avaliação inicial', 'Identificação de limitações', 'Registro de sintomas e capacidades funcionais', 'Planejamento individualizado', 'Progressão de exercícios', 'Controle de carga', 'Acompanhamento', 'Reavaliação periódica'],
      cycles: '8,12,24', reassessment_weeks: 6, active: true,
    }, SYS);
  }

  if (empty('processes')) {
    const P = (name, objective, steps, frequency, indicator) =>
      create('processes', { business: 'gika', name, objective, steps, owner: 'Gika', frequency, system_used: 'Sistema Gika Treinadora', indicator, status: 'ativo' }, SYS);
    P('Processo comercial', 'Converter contatos qualificados em alunos.', ['Captação', 'Qualificação', 'Avaliação', 'Proposta', 'Fechamento', 'Onboarding'], 'diario', 'Taxa de conversão comercial');
    P('Processo de entrada do aluno', 'Garantir que todo aluno inicie com dados, anamnese e avaliação registrados.', ['Cadastro', 'Anamnese', 'Avaliação', 'Planejamento', 'Início do treinamento'], 'sob_demanda', 'Dias entre fechamento e início do treinamento');
    P('Processo de entrega', 'Entregar o programa de treinamento revisado e no prazo.', ['Planejamento', 'Montagem do treino', 'Revisão', 'Entrega', 'Acompanhamento'], 'sob_demanda', 'Treinos entregues no prazo');
    P('Processo de acompanhamento', 'Monitorar a execução e ajustar o treinamento.', ['Check-in', 'Análise', 'Feedback', 'Ajustes', 'Registro'], 'semanal', 'Check-ins realizados');
    P('Processo de reavaliação', 'Medir a evolução e atualizar o planejamento.', ['Agendamento', 'Avaliação', 'Comparação', 'Relatório', 'Novo planejamento'], 'mensal', 'Reavaliações pendentes');
    P('Processo de fidelização', 'Manter o aluno acompanhado e renovar o contrato.', ['Acompanhamento', 'Feedback', 'Identificação de necessidades', 'Renovação'], 'mensal', 'Retenção de alunos');
  }

  if (empty('checklists')) {
    create('checklists', { business: 'gika', name: 'Rotina diária', frequency: 'diario', items: ['Conferir agenda do dia', 'Responder leads e alunos pendentes', 'Registrar sessões presenciais realizadas', 'Analisar check-ins recebidos', 'Atualizar próxima ação dos leads contatados'] }, SYS);
    create('checklists', { business: 'gika', name: 'Rotina semanal', frequency: 'semanal', items: ['Revisar funil comercial e negociações paradas', 'Enviar lembretes de check-in da consultoria', 'Revisar treinos com atualização próxima', 'Agendar avaliações e reavaliações pendentes', 'Conferir tarefas atrasadas'] }, SYS);
    create('checklists', { business: 'gika', name: 'Rotina mensal', frequency: 'mensal', items: ['Gerar relatórios mensais de acompanhamento', 'Analisar indicadores comerciais e operacionais', 'Contatar alunos próximos da renovação', 'Revisar processos e documentos', 'Baixar cópia de backup dos dados'] }, SYS);
  }

  // Os modelos antigos da Comunicação foram apagados a pedido: a base agora são os e-mails do Onboarding de clientes.
  if (getSettings().templates_removed_v1 !== '1') {
    db.prepare('DELETE FROM templates').run();
    setSetting('templates_removed_v1', '1');
  }

  if (empty('exercises')) {
    const E = [
      ['Agachamento livre', 'Quadríceps / glúteos', 'forca', 'Barra, anilhas'],
      ['Levantamento terra romeno', 'Posteriores de coxa / glúteos', 'forca', 'Barra'],
      ['Afundo búlgaro', 'Quadríceps / glúteos', 'forca', 'Halteres, banco'],
      ['Hip thrust', 'Glúteos', 'forca', 'Barra, banco'],
      ['Flexão nórdica', 'Posteriores de coxa', 'forca', 'Apoio para os pés'],
      ['Copenhagen plank', 'Adutores', 'estabilidade', 'Banco'],
      ['Elevação de panturrilha unilateral', 'Panturrilha', 'forca', 'Step'],
      ['Supino reto', 'Peitoral / tríceps', 'forca', 'Barra, banco'],
      ['Remada curvada', 'Dorsais', 'forca', 'Barra'],
      ['Barra fixa', 'Dorsais / bíceps', 'forca', 'Barra fixa'],
      ['Desenvolvimento com halteres', 'Ombros', 'forca', 'Halteres'],
      ['Salto com contramovimento', 'Membros inferiores', 'potencia', 'Nenhum'],
      ['Salto em profundidade', 'Membros inferiores', 'pliometria', 'Caixa'],
      ['Arremesso de medicine ball', 'Core / membros superiores', 'potencia', 'Medicine ball'],
      ['Sprint 20 m', 'Membros inferiores', 'velocidade', 'Cones'],
      ['Mudança de direção 5-10-5', 'Membros inferiores', 'velocidade', 'Cones'],
      ['Prancha frontal', 'Core', 'estabilidade', 'Nenhum'],
      ['Pallof press', 'Core', 'estabilidade', 'Elástico / polia'],
      ['Dead bug', 'Core', 'controle_motor', 'Nenhum'],
      ['Equilíbrio unipodal com perturbação', 'Tornozelo / quadril', 'controle_motor', 'Superfície instável'],
      ['Mobilidade de tornozelo na parede', 'Tornozelo', 'mobilidade', 'Nenhum'],
      ['World greatest stretch', 'Quadril / torácica', 'mobilidade', 'Nenhum'],
      ['Rotação torácica em quatro apoios', 'Coluna torácica', 'mobilidade', 'Nenhum'],
      ['Ponte de glúteo isométrica', 'Glúteos', 'reabilitacao', 'Nenhum'],
      ['Extensão de joelho isométrica', 'Quadríceps', 'reabilitacao', 'Cadeira extensora / elástico'],
      ['Rotação externa de ombro com elástico', 'Manguito rotador', 'reabilitacao', 'Elástico'],
      ['Bicicleta ergométrica', 'Condicionamento', 'aquecimento', 'Bicicleta'],
    ];
    for (const [name, muscle_group, category, equipment] of E) create('exercises', { name, muscle_group, category, equipment }, SYS);
  }
}

import { db } from './db.js';
import { create } from './crud.js';

// Dados de referência inseridos apenas quando a tabela correspondente está vazia.
// Nenhum aluno, lead ou registro operacional fictício é criado.
const empty = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c === 0;
const SYS = { id: null, name: 'sistema' };

export function seed() {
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
      create('processes', { name, objective, steps, owner: 'Gika', frequency, system_used: 'Sistema Gika Treinadora', indicator, status: 'ativo' }, SYS);
    P('Processo comercial', 'Converter contatos qualificados em alunos.', ['Captação', 'Qualificação', 'Avaliação', 'Proposta', 'Fechamento', 'Onboarding'], 'diario', 'Taxa de conversão comercial');
    P('Processo de entrada do aluno', 'Garantir que todo aluno inicie com dados, anamnese e avaliação registrados.', ['Cadastro', 'Anamnese', 'Avaliação', 'Planejamento', 'Início do treinamento'], 'sob_demanda', 'Dias entre fechamento e início do treinamento');
    P('Processo de entrega', 'Entregar o programa de treinamento revisado e no prazo.', ['Planejamento', 'Montagem do treino', 'Revisão', 'Entrega', 'Acompanhamento'], 'sob_demanda', 'Treinos entregues no prazo');
    P('Processo de acompanhamento', 'Monitorar a execução e ajustar o treinamento.', ['Check-in', 'Análise', 'Feedback', 'Ajustes', 'Registro'], 'semanal', 'Check-ins realizados');
    P('Processo de reavaliação', 'Medir a evolução e atualizar o planejamento.', ['Agendamento', 'Avaliação', 'Comparação', 'Relatório', 'Novo planejamento'], 'mensal', 'Reavaliações pendentes');
    P('Processo de fidelização', 'Manter o aluno acompanhado e renovar o contrato.', ['Acompanhamento', 'Feedback', 'Identificação de necessidades', 'Renovação'], 'mensal', 'Retenção de alunos');
  }

  if (empty('checklists')) {
    create('checklists', { name: 'Rotina diária', frequency: 'diario', items: ['Conferir agenda do dia', 'Responder leads e alunos pendentes', 'Registrar sessões presenciais realizadas', 'Analisar check-ins recebidos', 'Atualizar próxima ação dos leads contatados'] }, SYS);
    create('checklists', { name: 'Rotina semanal', frequency: 'semanal', items: ['Revisar funil comercial e negociações paradas', 'Enviar lembretes de check-in da consultoria', 'Revisar treinos com atualização próxima', 'Agendar avaliações e reavaliações pendentes', 'Conferir tarefas atrasadas'] }, SYS);
    create('checklists', { name: 'Rotina mensal', frequency: 'mensal', items: ['Gerar relatórios mensais de acompanhamento', 'Analisar indicadores comerciais e operacionais', 'Contatar alunos próximos da renovação', 'Revisar processos e documentos', 'Baixar cópia de backup dos dados'] }, SYS);
  }

  if (empty('templates')) {
    const T = (name, category, subject, body) => create('templates', { name, category, subject, body }, SYS);
    T('Boas-vindas', 'boas_vindas', 'Bem-vindo(a) à Gika Treinadora', 'Olá, {{nome}}. Seja bem-vindo(a) ao {{programa}}.\n\nNos próximos dias você receberá as orientações iniciais, a anamnese e o agendamento da avaliação. Qualquer dúvida, responda esta mensagem.\n\nGika Treinadora');
    T('Onboarding', 'onboarding', 'Orientações iniciais — {{programa}}', 'Olá, {{nome}}.\n\nPara iniciarmos:\n1. Preencha a anamnese enviada.\n2. Confirme a data da avaliação inicial.\n3. Informe dias e horários disponíveis para treino.\n\nCom essas informações, o planejamento individual será elaborado.');
    T('Solicitação de avaliação', 'solicitacao_avaliacao', 'Agendamento de avaliação', 'Olá, {{nome}}. Precisamos agendar sua avaliação física e funcional. Tenho disponibilidade a partir de {{data}}. Qual horário fica melhor para você?');
    T('Check-in semanal', 'checkin', 'Check-in semanal', 'Olá, {{nome}}. Check-in da semana:\n1. Quantos treinos você realizou?\n2. Percepção de esforço (0 a 10)?\n3. Alguma dor, desconforto ou dificuldade?\n4. Algum ajuste necessário na rotina?');
    T('Feedback', 'feedback', 'Retorno sobre seu acompanhamento', 'Olá, {{nome}}. Analisei seus registros da semana. Seguem os pontos observados e os ajustes para o próximo período:\n\n');
    T('Reavaliação', 'reavaliacao', 'Reavaliação programada', 'Olá, {{nome}}. Sua reavaliação está prevista para {{data}}. Ela permite comparar os resultados com a avaliação anterior e atualizar o planejamento.');
    T('Renovação', 'renovacao', 'Renovação do {{programa}}', 'Olá, {{nome}}. Seu ciclo no {{programa}} termina em {{data}}. Vamos conversar sobre os resultados obtidos e o planejamento do próximo ciclo?');
    T('Encerramento do acompanhamento', 'encerramento', 'Encerramento do acompanhamento', 'Olá, {{nome}}. Registramos o encerramento do seu acompanhamento no {{programa}}. Obrigada pela confiança. Seus relatórios ficam disponíveis mediante solicitação.');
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

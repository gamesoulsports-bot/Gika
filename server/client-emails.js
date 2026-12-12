// Régua de e-mails do onboarding de clientes de cada empresa (aba "Onboarding de clientes" no Onboarding).
// Game Soul: igual ao documento "Onboarding de clientes por e-mail — Game Soul Sports" (dez/2026).
// Gika e GFIT: a mesma estrutura, adaptada para alunos e para treinadores assinantes.
import { db } from './db.js';
export { CLIENT_EMAIL_INFO } from '../shared/client-emails.js';

const GS = 'Equipe Game Soul Sports';
const GK = 'Gika — Treinadora';
const GF = 'Equipe GFIT Trainer';

export const CLIENT_EMAILS = {
  gamesoul: [
    ['Boas-vindas', 'Logo após o cadastro', 'Dar as boas-vindas e apresentar a marca', 'Bem-vindo(a) à Game Soul Sports, {{nome}}!',
      `Oi, {{nome}}!\n\nQue bom ter você com a gente. A Game Soul Sports nasceu para quem vive o esporte de corpo e alma.\n\nPor aqui você encontra lançamentos, coleções exclusivas e condições especiais para quem é da casa.\n\nConheça a loja: {{link_loja}}\n\nNos vemos em campo!\n${GS}`],
    ['Conta e login', 'Logo após o cadastro', 'Confirmar o e-mail e mostrar a área do cliente', 'Confirme seu e-mail e acesse sua conta',
      `Oi, {{nome}}!\n\nSua conta está criada. Confirme seu e-mail para garantir que você receba as atualizações dos seus pedidos:\n\nConfirmar e-mail: {{link_confirmacao}}\n\nNa sua área do cliente ({{link_conta}}), você pode:\n• Acompanhar seus pedidos e rastreios.\n• Salvar endereços para comprar mais rápido.\n• Ver seu histórico de compras.\n\nEsqueceu a senha? Use a opção "Esqueci minha senha" na tela de login.\n\n${GS}`],
    ['Pedido confirmado', 'Quando o pedido é feito', 'Confirmar o pedido e os itens', 'Recebemos seu pedido nº {{numero_pedido}}',
      `Oi, {{nome}}!\n\nSeu pedido foi recebido com sucesso. Confira o resumo:\n• Pedido: {{numero_pedido}}\n• Itens: {{itens_pedido}}\n• Total: {{valor_total}}\n• Pagamento: {{forma_pagamento}}\n\nAssim que o pagamento for aprovado, a gente te avisa e começa a separar tudo.\n\n${GS}`],
    ['Pagamento aprovado', 'Quando o pagamento é aprovado', 'Avisar que o pedido entrou em separação', 'Pagamento aprovado! Seu pedido já está em separação',
      `Oi, {{nome}}!\n\nO pagamento do pedido {{numero_pedido}} foi aprovado. Nossa equipe já está separando seus produtos com todo o cuidado.\n\nVocê recebe o código de rastreio por e-mail assim que o pedido for despachado.\n\n${GS}`],
    ['Pedido enviado', 'Quando o código de rastreio é gerado', 'Enviar o rastreio', 'Seu pedido está a caminho!',
      `Oi, {{nome}}!\n\nO pedido {{numero_pedido}} saiu para entrega.\n• Código de rastreio: {{codigo_rastreio}}\n• Acompanhe aqui: {{link_rastreio}}\n• Prazo estimado: {{prazo_entrega}}\n\nO rastreio pode levar até 24 h para começar a aparecer.\n\n${GS}`],
    ['Pedido entregue', '2 dias após a entrega', 'Pedir uma avaliação e foto do produto', 'Chegou! Conta pra gente o que achou',
      `Oi, {{nome}}!\n\nSeu pedido {{numero_pedido}} foi entregue. Esperamos que você tenha gostado!\n\nSua opinião ajuda outros atletas a escolher. Leva menos de 1 minuto:\n\nAvaliar meu pedido: {{link_avaliacao}}\n\nPostou uma foto usando o produto? Marque a gente no Instagram!\n\nAlgum problema com o pedido? Responda este e-mail que a gente resolve.\n\n${GS}`],
    ['Recompra', '30 dias após a entrega', 'Trazer o cliente de volta', '{{nome}}, um presente para o seu próximo treino',
      `Oi, {{nome}}!\n\nJá faz um mês desde a sua última compra. Separamos um cupom especial para você:\n\nCupom: {{cupom}}\n\nConfira as novidades da loja: {{link_loja}}\n\n${GS}`],
  ],
  gika: [
    ['Boas-vindas', 'Logo após fechar o plano', 'Dar as boas-vindas e explicar os próximos passos', 'Bem-vindo(a) ao time, {{nome}}! 💪',
      `Oi, {{nome}}!\n\nQue alegria ter você comigo no {{programa}}! A partir de agora a gente caminha junto rumo ao seu objetivo.\n\nOs próximos passos são simples:\n1. Preencher a sua anamnese (você recebe o link em seguida).\n2. Fazer a sua avaliação.\n3. Receber o seu programa de treino montado para você.\n\nQualquer dúvida, me chama no WhatsApp: {{link_whatsapp}}\n\nVamos com tudo!\n${GK}`],
    ['Anamnese', 'Logo após o cadastro', 'Conhecer a saúde, a rotina e o objetivo do aluno', 'Primeiro passo: sua anamnese',
      `Oi, {{nome}}!\n\nPara montar um treino seguro e do seu jeito, preciso conhecer um pouco mais de você: saúde, rotina, histórico de lesões e objetivos.\n\nPreencha por este link, leva uns 10 minutinhos:\n{{link_anamnese}}\n\nSuas respostas ficam guardadas com sigilo e só são usadas para o seu acompanhamento.\n\n${GK}`],
    ['Avaliação agendada', 'Quando a avaliação é marcada', 'Confirmar data, horário e como se preparar', 'Sua avaliação está marcada: {{data_avaliacao}}',
      `Oi, {{nome}}!\n\nSua avaliação física está confirmada:\n• Quando: {{data_avaliacao}}\n• Onde: {{local_avaliacao}}\n\nPara aproveitar melhor:\n• Vá com roupa confortável de treino e tênis.\n• Evite treinar pesado nas 24 horas antes.\n• Leve água.\n\nSe precisar remarcar, me avise pelo WhatsApp: {{link_whatsapp}}\n\n${GK}`],
    ['Programa entregue', 'Quando o treino é entregue', 'Explicar como usar o programa de treino', 'Seu programa de treino chegou! 🏋️',
      `Oi, {{nome}}!\n\nSeu programa de treino está pronto e foi montado a partir da sua anamnese e da sua avaliação.\n\nAcesse aqui: {{link_treino}}\n\nDicas para começar bem:\n• Siga a ordem dos exercícios e respeite os descansos.\n• Anote as cargas que você usar.\n• Sentiu dor (diferente de cansaço)? Pare o exercício e me avise.\n\nBons treinos!\n${GK}`],
    ['Primeira semana', '7 dias após o início', 'Saber como foi o começo e tirar dúvidas', 'Como foi a sua primeira semana, {{nome}}?',
      `Oi, {{nome}}!\n\nJá faz uma semana que você começou. Como está sendo?\n\nMe conta respondendo este e-mail ou pelo WhatsApp ({{link_whatsapp}}):\n• Conseguiu fazer os treinos da semana?\n• Algum exercício ficou difícil ou com dúvida?\n• Como está o corpo: dor, cansaço, energia?\n\nO começo é a parte mais importante. Estou aqui para ajustar o que for preciso.\n\n${GK}`],
    ['Check-in mensal', 'Último dia do mês', 'Acompanhar a evolução e ajustar o treino', 'Hora do check-in do mês 💪',
      `Oi, {{nome}}!\n\nChegou a hora do check-in do mês. Responda por este link, leva uns 2 minutinhos:\n{{link_checkin}}\n\nCom as suas respostas eu ajusto o seu treino para o próximo mês.\n\nObrigada!\n${GK}`],
    ['Renovação', '15 dias antes do fim do contrato', 'Renovar o plano e definir o próximo ciclo', '{{nome}}, vamos para o próximo ciclo?',
      `Oi, {{nome}}!\n\nSeu plano vai até {{data_fim_contrato}}. Que orgulho ver o quanto você evoluiu até aqui!\n\nPara a gente não perder o ritmo, já podemos combinar o próximo ciclo e as novas metas.\n\nMe chama no WhatsApp para renovar: {{link_whatsapp}}\n\n${GK}`],
  ],
  gfit: [
    ['Boas-vindas', 'Logo após o cadastro', 'Dar as boas-vindas e apresentar a GFIT', 'Bem-vindo(a) à GFIT Trainer, {{nome}}!',
      `Oi, {{nome}}!\n\nQue bom ter você na GFIT Trainer. Aqui você organiza seus alunos, treinos, avaliações e check-ins em um só lugar e ganha tempo para o que importa: treinar pessoas.\n\nAcesse o seu painel: {{link_painel}}\n\n${GF}`],
    ['Conta e acesso', 'Logo após o cadastro', 'Confirmar o e-mail e mostrar o painel', 'Confirme seu e-mail e acesse o painel',
      `Oi, {{nome}}!\n\nSua conta está criada. Confirme seu e-mail para receber os avisos da sua conta e dos seus alunos:\n\nConfirmar e-mail: {{link_confirmacao}}\n\nNo seu painel ({{link_painel}}) você pode:\n• Cadastrar alunos e montar treinos.\n• Enviar avaliações e check-ins.\n• Acompanhar a evolução de cada aluno.\n\nEsqueceu a senha? Use "Esqueci minha senha" na tela de login.\n\n${GF}`],
    ['Primeiros passos', '1 dia após o cadastro', 'Cadastrar o primeiro aluno e montar o primeiro treino', 'Seu primeiro aluno em 5 minutos',
      `Oi, {{nome}}!\n\nVamos colocar a GFIT para trabalhar por você? Em poucos minutos dá para:\n1. Cadastrar o seu primeiro aluno.\n2. Montar o treino dele a partir de um modelo.\n3. Enviar o acesso para ele pelo WhatsApp.\n\nVeja o passo a passo: {{link_tutorial}}\n\n${GF}`],
    ['Assinatura ativa', 'Quando o pagamento é aprovado', 'Confirmar o plano e a próxima cobrança', 'Assinatura confirmada: plano {{plano}}',
      `Oi, {{nome}}!\n\nSeu pagamento foi aprovado e a sua assinatura está ativa.\n• Plano: {{plano}}\n• Valor: {{valor}}\n• Próxima cobrança: {{proxima_cobranca}}\n\nObrigado por confiar na GFIT!\n\n${GF}`],
    ['Dicas da primeira semana', '7 dias após o cadastro', 'Mostrar recursos que fazem o treinador ficar', '3 recursos que vão economizar seu tempo',
      `Oi, {{nome}}!\n\nJá faz uma semana que você está com a gente. Separamos 3 recursos que os treinadores mais usam:\n• Check-in automático: o aluno responde sozinho e você só analisa.\n• Modelos de treino: monte uma vez e reaproveite.\n• Avaliações com histórico: a evolução do aluno em gráficos.\n\nVeja como usar: {{link_tutorial}}\n\n${GF}`],
    ['Pagamento pendente', 'Quando a cobrança não passa', 'Evitar o cancelamento da assinatura', 'Não conseguimos processar o seu pagamento',
      `Oi, {{nome}}!\n\nTentamos cobrar a sua assinatura do plano {{plano}}, mas o pagamento não foi aprovado.\n\nPara não perder o acesso, atualize a forma de pagamento aqui:\n{{link_pagamento}}\n\nSe precisar de ajuda, é só responder este e-mail.\n\n${GF}`],
    ['Avaliação e indicação', '30 dias após o cadastro', 'Pedir avaliação e trazer novos treinadores', '{{nome}}, como está sendo a GFIT?',
      `Oi, {{nome}}!\n\nJá faz um mês que você usa a GFIT Trainer. Sua opinião ajuda a gente a melhorar:\n\nAvaliar a GFIT: {{link_avaliacao}}\n\nConhece outro treinador que ia gostar? Indique com o seu cupom e os dois ganham desconto: {{cupom_indicacao}}\n\n${GF}`],
  ],
};

/** Grava a régua das empresas que ainda não têm nenhum e-mail cadastrado. */
export function seedClientEmails() {
  const ins = db.prepare('INSERT INTO client_emails (business, step, phase, trigger_when, goal, subject, body, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)');
  for (const [biz, list] of Object.entries(CLIENT_EMAILS)) {
    if (db.prepare('SELECT 1 FROM client_emails WHERE business = ?').get(biz)) continue;
    list.forEach(([phase, trigger, goal, subject, body], i) => ins.run(biz, i + 1, phase, trigger, goal, subject, body));
  }
}

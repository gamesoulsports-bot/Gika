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
    // [para quem, fase, dia, quando, objetivo, assunto, texto]
    ['treinador', 'Boas-vindas', 0, 'Imediato, logo após o cadastro', 'Dar as boas-vindas e mostrar o caminho', 'Bem-vindo(a) à GFIT Trainer, {{nome}}! 🎉',
      `Oi, {{nome}}!\n\nQue bom ter você com a gente! A GFIT Trainer foi feita para você organizar seus alunos e treinos num lugar só e ganhar tempo para o que importa: treinar pessoas.\n\nNos próximos dias vou te mandar alguns e-mails curtos para você sair usando a GFIT de verdade, sem complicação.\n\nSeu painel: {{link_painel}}\n\n${GF}`],
    ['treinador', 'Configure sua conta', 0, 'No mesmo dia', 'Configurar o perfil profissional', 'Primeiro passo: deixe seu perfil profissional pronto',
      `Oi, {{nome}}!\n\nAntes de convidar seus alunos, reserve 5 minutos para configurar o seu perfil profissional: foto, CREF, especialidades e uma apresentação curta. É isso que o aluno vê quando recebe o seu convite.\n\nConfigurar agora: {{link_painel}}\n\n${GF}`],
    ['treinador', 'Aprenda a usar a GFIT', 2, '2º dia', 'Cadastrar/convidar alunos e criar e publicar treinos', 'Seu primeiro aluno e seu primeiro treino em 10 minutos',
      `Oi, {{nome}}!\n\nHoje é dia de colocar a GFIT para trabalhar por você:\n1. Cadastre ou convide seu primeiro aluno (ele recebe o link no e-mail ou WhatsApp).\n2. Crie o treino dele com os exercícios da biblioteca.\n3. Publique: o aluno já vê o treino com os vídeos no app.\n\nPasso a passo: {{link_tutorial}}\n\n${GF}`],
    ['treinador', 'Seu 1º resultado', 3, '3º dia', 'Organizar a rotina na GFIT e acompanhar o aluno', 'Seu 1º resultado: acompanhe o treino do seu aluno',
      `Oi, {{nome}}!\n\nCom o treino publicado, você acompanha tudo pela ficha do aluno: treinos feitos, cargas registradas e feedbacks. Aproveite para organizar sua rotina na GFIT: modelos de treino prontos para reaproveitar e os alunos separados por fase.\n\nVer meus alunos: {{link_painel}}\n\n${GF}`],
    ['treinador', 'Precisa de ajuda? + presente', 5, '5º dia', 'Oferecer suporte e o presente da Game Soul', 'Precisa de ajuda? E um presente pra você 🎁',
      `Oi, {{nome}}!\n\nComo estão sendo seus primeiros dias na GFIT? Se travou em alguma coisa, é só responder este e-mail ou chamar o suporte: {{link_suporte}}\n\nE para comemorar sua chegada: 20% de desconto na sua 1ª compra na Game Soul Sports com o cupom {{cupom_gamesoul}}.\n\n${GF}`],
    ['aluno', 'Boas-vindas', 0, 'Imediato, logo após aceitar o convite', 'Dar as boas-vindas ao aluno', 'Bem-vindo(a) à GFIT, {{nome}}! 💪',
      `Oi, {{nome}}!\n\nSeu treinador, {{nome_treinador}}, te convidou para a GFIT Trainer. É aqui que você vai encontrar seus treinos, os vídeos dos exercícios e as orientações dele.\n\nNos próximos dias te mando umas dicas rápidas para você aproveitar tudo.\n\n${GF}`],
    ['aluno', 'Acesse sua conta', 0, 'No mesmo dia', 'Acessar a conta no app', 'Acesse sua conta no app GFIT',
      `Oi, {{nome}}!\n\nBaixe o app GFIT Trainer e entre com o mesmo e-mail do convite. Se esquecer a senha, é só tocar em "Esqueci minha senha" na tela de login.\n\nBaixar o app: {{link_app}}\n\n${GF}`],
    ['aluno', 'Encontre seu treino', 2, '2º dia', 'Localizar o treino e assistir aos vídeos', 'Seu treino já está te esperando',
      `Oi, {{nome}}!\n\nNa tela inicial do app, toque em "Meus treinos": lá está o treino que o {{nome_treinador}} preparou para você. Antes de cada exercício, toque nele para assistir ao vídeo de execução.\n\nAbrir o app: {{link_app}}\n\n${GF}`],
    ['aluno', 'Seu 1º resultado', 3, '3º dia', 'Consultar as orientações e registrar o treino', 'Seu 1º resultado: registre seu treino',
      `Oi, {{nome}}!\n\nLeia as orientações do seu treinador em cada exercício (carga, descanso, cadência) e, ao terminar, marque o treino como concluído e registre as cargas. Assim ele acompanha sua evolução de perto.\n\n${GF}`],
    ['aluno', 'Precisa de ajuda? + presente', 5, '5º dia', 'Oferecer suporte e o presente da Game Soul', 'Precisa de ajuda? E um presente pra você 🎁',
      `Oi, {{nome}}!\n\nSe tiver qualquer dúvida no app, fale com o suporte: {{link_suporte}}. Dúvidas sobre o treino, fale direto com o {{nome_treinador}}.\n\nE um presente de boas-vindas: 20% de desconto na sua 1ª compra na Game Soul Sports com o cupom {{cupom_gamesoul}}.\n\n${GF}`],
  ],
};

/** Grava a régua das empresas que ainda não têm nenhum e-mail cadastrado. */
export function seedClientEmails() {
  const ins = db.prepare('INSERT INTO client_emails (business, step, phase, trigger_when, goal, subject, body, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)');
  const insG = db.prepare("INSERT INTO client_emails (business, audience, step, day_offset, phase, trigger_when, goal, subject, body, active) VALUES ('gfit', ?, ?, ?, ?, ?, ?, ?, ?, 1)");
  const insGfit = ([aud, phase, day, trigger, goal, subject, body], i) => insG.run(aud, (i % 5) + 1, day, phase, trigger, goal, subject, body);
  for (const [biz, list] of Object.entries(CLIENT_EMAILS)) {
    if (db.prepare('SELECT 1 FROM client_emails WHERE business = ?').get(biz)) continue;
    list.forEach((row, i) => {
      if (row.length === 7) insGfit(row, i);
      else { const [phase, trigger, goal, subject, body] = row; ins.run(biz, i + 1, phase, trigger, goal, subject, body); }
    });
  }
}

// Régua da GFIT trocada pela automação do onboarding (folha de dez/2026). Só troca se os e-mails antigos não foram mexidos.
const OLD_GFIT_SUBJECTS = ['Bem-vindo(a) à GFIT Trainer, {{nome}}!', 'Confirme seu e-mail e acesse o painel', 'Seu primeiro aluno em 5 minutos', 'Assinatura confirmada: plano {{plano}}', '3 recursos que vão economizar seu tempo', 'Não conseguimos processar o seu pagamento', '{{nome}}, como está sendo a GFIT?'];
export function upgradeGfitEmails() {
  const rows = db.prepare("SELECT subject, created_at, updated_at FROM client_emails WHERE business = 'gfit'").all();
  const untouched = rows.every((r) => OLD_GFIT_SUBJECTS.includes(r.subject) && r.created_at === r.updated_at);
  if (rows.length && !untouched) return false;
  db.prepare("DELETE FROM client_emails WHERE business = 'gfit'").run();
  seedClientEmails();
  return true;
}

// Onboarding do app GFIT: o caminho de quem começa a usar o app (cadastro, treinador, aluno e suporte).
// Os títulos vieram da folha da dona; os textos de "como fazer" são um rascunho para ela ajustar.
import { db } from './db.js';

const STEPS = {
  cadastro: [
    ['Criar conta', 'Baixe o app GFIT Trainer (ou acesse pelo site) e toque em "Criar conta".\nInforme nome, e-mail e uma senha com pelo menos 8 caracteres.\nAceite os termos de uso e a política de privacidade.'],
    ['Confirmar e-mail', 'Abra o e-mail de confirmação enviado pela GFIT e toque em "Confirmar e-mail".\nNão chegou? Confira a caixa de spam/promoções e use "Reenviar e-mail" na tela de login.'],
    ['Fazer login', 'Abra o app, informe o e-mail e a senha cadastrados e toque em "Entrar".\nDica: marque "Manter conectado" no seu celular pessoal.'],
    ['Recuperar senha', 'Na tela de login, toque em "Esqueci minha senha".\nInforme o e-mail da conta, abra o link que chegar e crie uma senha nova.'],
    ['Completar dados do perfil', 'Em "Perfil", preencha foto, telefone, data de nascimento e cidade.\nPerfil completo ajuda o treinador (ou o aluno) a identificar você.'],
  ],
  treinador: [
    ['Conhecer o painel inicial', 'O painel mostra seus alunos ativos, treinos a vencer e as últimas atividades.\nUse o menu para navegar entre Alunos, Treinos, Biblioteca de exercícios e Perfil.'],
    ['Configurar o perfil profissional', 'Em "Perfil profissional", adicione foto, CREF, especialidades, uma apresentação curta e seus contatos.\nÉ isso que o aluno vê quando recebe o convite.'],
    ['Cadastrar e convidar alunos', 'Em "Alunos", toque em "+ Novo aluno", preencha nome, e-mail e telefone.\nEnvie o convite por e-mail ou WhatsApp: o aluno recebe o link para criar a conta dele.'],
    ['Criar e organizar treinos', 'Em "Treinos", crie um treino novo (ex.: Treino A, B, C), escolha os exercícios da biblioteca e defina séries, repetições, carga e descanso.\nOrganize por fases ou semanas e salve como modelo para reaproveitar.'],
    ['Publicar treinos e acompanhar alunos', 'Abra o aluno, vincule o treino e toque em "Publicar".\nDepois acompanhe pela ficha do aluno: treinos concluídos, cargas registradas e feedbacks.'],
  ],
  aluno: [
    ['Aceitar o convite', 'Abra o convite que o seu treinador enviou (e-mail ou WhatsApp) e toque em "Aceitar convite".'],
    ['Criar conta e acessar o app', 'Crie sua conta pelo link do convite (nome, e-mail e senha), baixe o app GFIT Trainer e entre com o mesmo e-mail.'],
    ['Encontrar o treino disponibilizado', 'Na tela inicial, toque em "Meus treinos": aparece o treino publicado pelo seu treinador, com o dia de cada um.'],
    ['Assistir aos vídeos dos exercícios', 'Dentro do treino, toque no exercício para ver o vídeo de execução e as orientações.\nAssista antes de fazer, principalmente os exercícios novos.'],
    ['Consultar orientações e acompanhar os treinos', 'Leia as observações do treinador em cada exercício (carga, cadência, descanso).\nAo terminar, marque o treino como concluído e registre as cargas: assim o treinador acompanha sua evolução.'],
  ],
  suporte: [
    ['Como entrar em contato', 'Fale com o suporte pelo WhatsApp oficial da GFIT ou pelo e-mail suporte@gfitrainer.com.br.\nAtendimento de segunda a sexta, em horário comercial.'],
    ['Como relatar um erro', 'Conte o que você estava fazendo, o que aconteceu e o que esperava que acontecesse.\nInforme o modelo do celular (ou navegador) e a versão do app.'],
    ['Como enviar evidências de um problema', 'Tire um print da tela (ou grave a tela) no momento do erro e envie junto com a descrição.\nSe tiver mensagem de erro, mande a mensagem completa.'],
    ['Onde consultar dúvidas frequentes', 'Antes de chamar o suporte, confira a seção "Dúvidas frequentes" no app/site: ela responde as perguntas mais comuns sobre conta, convites, treinos e pagamentos.'],
  ],
};

export function seedAppOnboarding() {
  if (db.prepare("SELECT 1 FROM app_onboarding WHERE business = 'gfit'").get()) return;
  const ins = db.prepare("INSERT INTO app_onboarding (business, section, step, title, guide, active) VALUES ('gfit', ?, ?, ?, ?, 1)");
  db.transaction(() => {
    for (const [section, list] of Object.entries(STEPS)) list.forEach(([title, guide], i) => ins.run(section, i + 1, title, guide));
  })();
}

const BRINDES = [
  ['Brinde de 3 meses', 'Treinador que completa 3 meses de assinatura ganha um brinde da Game Soul (ex.: adesivo e copo).\nCombine o envio pelo WhatsApp e registre a entrega.'],
  ['Brinde de 1 ano', 'Treinador que completa 1 ano de assinatura ganha o kit completo: bolsa, adesivo, copo e camiseta.'],
  ['Kit de brindes (estoque)', 'Itens do kit: bolsa, adesivo, copo e camisetas. Confira o estoque na Game Soul antes de prometer o envio.'],
];
export function seedBrindes() {
  if (db.prepare("SELECT 1 FROM app_onboarding WHERE business = 'gfit' AND section = 'brinde'").get()) return;
  const ins = db.prepare("INSERT INTO app_onboarding (business, section, step, title, guide, active) VALUES ('gfit', 'brinde', ?, ?, ?, 1)");
  BRINDES.forEach(([t, g], i) => ins.run(i + 1, t, g));
}

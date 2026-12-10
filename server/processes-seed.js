// Mapa de processos desenhado pela Gika (fotos de dezembro/2026).
// Só cria o que ainda não existe e preenche a área dos processos antigos.
import { db } from './db.js';
import { create } from './crud.js';

const SYS = { id: null, name: 'sistema' };
const FIN = 'Financeiro do Ecossistema Gika 360 + banco';

// [business, area, name, objective, input, steps, frequency, expected_result, indicator, system_used, related_docs]
const PROCESSES = [
  // ---------- Financeiro ----------
  ['grupo', 'financeiro', 'Ciclo financeiro (da receita ao resultado)', 'Garantir que todo dinheiro que entra vire um resultado conferido, por empresa.',
    'Toda receita recebida', ['Receita (venda ou recebimento)', 'Registro no Financeiro', 'Conciliação com o extrato do banco', 'Análise: fluxo de caixa, custos, margem e DRE', 'Resultado do mês por empresa'],
    'mensal', 'Resultado do mês correto e fechado por empresa', 'Faturamento, lucro, custo, margem e fluxo de caixa', FIN],
  ['grupo', 'financeiro', 'Entrada de dinheiro (da venda ao fechamento)', 'Nenhuma venda fica sem registro, nota e conciliação.',
    'Venda fechada (mensalidade Gika, assinatura GFIT ou pedido Game Soul)', ['Venda', 'Pagamento', 'Confirmação do pagamento', 'Registro financeiro', 'Emissão da nota', 'Conciliação', 'Fechamento'],
    'diario', 'Toda venda registrada, com nota e conciliada', 'Vendas registradas e conciliadas (%)', FIN],
  ['grupo', 'financeiro', 'Contas a pagar e fornecedores', 'Pagar tudo no prazo, sem juros e com comprovante guardado.',
    'Boleto, nota ou cobrança de fornecedor', ['Receber o boleto ou a nota do fornecedor', 'Lançar no Financeiro com vencimento, categoria e empresa', 'Conferir valor e aprovar', 'Pagar no vencimento', 'Dar baixa e guardar o comprovante', 'Conferir na conciliação'],
    'semanal', 'Contas pagas em dia e registradas', 'Contas pagas em dia (%) e juros pagos', FIN],
  ['grupo', 'financeiro', 'Contas a receber e cobrança', 'Receber tudo no prazo e cobrar logo que vencer.',
    'Venda a prazo, mensalidade ou assinatura', ['Lançar o valor a receber com vencimento', 'Lembrar o cliente antes do vencimento', 'Confirmar o recebimento e dar baixa', 'Cobrar no dia seguinte ao vencimento', 'Renegociar quando necessário', 'Passar para o processo de inadimplência se não pagar'],
    'diario', 'Recebimentos em dia e atrasos cobrados no dia seguinte', 'Prazo médio de recebimento e valores em atraso', FIN],
  ['grupo', 'financeiro', 'Gestão de inadimplência', 'Recuperar os valores em atraso sem perder o cliente.',
    'Conta a receber vencida há mais de 5 dias', ['Listar os atrasados (Financeiro › Em aberto)', '1º contato: lembrete amigável', '2º contato: proposta de acordo', 'Registrar o acordo no Financeiro', 'Suspender o serviço se não houver acordo', 'Registrar a baixa ou a perda'],
    'semanal', 'Atrasados contatados toda semana e acordos registrados', 'Inadimplência (%) e valor recuperado', FIN],
  ['grupo', 'financeiro', 'Conciliação bancária', 'O saldo do sistema tem que ser igual ao saldo do banco.',
    'Extrato bancário da semana', ['Baixar o extrato das contas', 'Comparar com os lançamentos do Financeiro', 'Dar baixa no que foi pago e recebido', 'Lançar o que faltou (tarifas, juros, estornos)', 'Investigar as diferenças', 'Confirmar saldo do sistema = saldo do banco'],
    'semanal', 'Sistema e banco batendo', 'Diferença entre saldo do sistema e do banco', FIN],
  ['grupo', 'financeiro', 'Emissão de notas fiscais e impostos', 'Toda venda com nota e todo imposto pago no prazo.',
    'Venda confirmada', ['Identificar as vendas do período', 'Emitir a nota de cada venda', 'Enviar a nota ao cliente', 'Guardar as notas em Documentação', 'Enviar o fechamento ao contador', 'Pagar os impostos no vencimento'],
    'mensal', 'Notas emitidas e impostos em dia', 'Vendas com nota emitida (%) e impostos pagos em dia', FIN],
  ['grupo', 'financeiro', 'Controle de custos e margem', 'Saber quanto cada empresa e cada produto realmente dá de lucro.',
    'Fechamento do mês', ['Classificar cada despesa por categoria e empresa', 'Comparar os custos com o mês anterior', 'Calcular a margem por produto ou serviço', 'Montar o DRE do mês (Financeiro › Visão do ano)', 'Cortar ou renegociar o que não se paga', 'Levar as decisões para a reunião mensal'],
    'mensal', 'Custos sob controle e margem conhecida por empresa', 'Custo total, margem e lucro', FIN],
  ['grupo', 'financeiro', 'Fluxo de caixa', 'Nunca ser pego de surpresa por falta de dinheiro.',
    'Início da semana', ['Projetar as entradas das próximas semanas', 'Projetar as saídas', 'Conferir o saldo previsto', 'Antecipar cobranças ou adiar pagamentos se faltar caixa', 'Separar a reserva'],
    'semanal', 'Saldo previsto sempre positivo', 'Saldo previsto x reserva mínima', FIN],
  // ---------- Pessoas ----------
  ['grupo', 'pessoas', 'Contratação e desenvolvimento de pessoas', 'Contratar a pessoa certa e fazer ela render desde o primeiro mês.',
    'Necessidade de alguém para uma função', ['Necessidade', 'Vaga (função, requisitos e salário)', 'Seleção', 'Contratação', 'Onboarding', 'Treinamento', 'Acompanhamento', 'Avaliação'],
    'sob_demanda', 'Pessoa contratada, treinada e avaliada', 'Tempo para contratar e avaliação após 90 dias', 'Cultura & Pessoas + Onboarding'],
  // ---------- Gestão ----------
  ['grupo', 'gestao', 'Ciclo de gestão (dos dados à decisão)', 'Decidir com base em números e conferir se a decisão funcionou.',
    'Fim do mês', ['Dados', 'Indicadores', 'Reunião', 'Análise', 'Decisão', 'Execução', 'Revisão'],
    'mensal', 'Decisões registradas e revisadas no mês seguinte', 'Decisões executadas no prazo (%)', 'CEO 360, Indicadores e Reuniões'],
  // ---------- Acessos / tecnologia ----------
  ['grupo', 'tecnologia', 'Ciclo de acessos (da criação à revogação)', 'Cada pessoa com só o acesso de que precisa, e nada fica aberto quando ela sai.',
    'Pessoa nova, ferramenta nova ou saída de alguém', ['Necessidade', 'Criação do acesso', 'Permissão (só o necessário)', 'Uso', 'Revisão periódica', 'Revogação'],
    'sob_demanda', 'Acessos guardados no Cofre e revogados na saída', 'Acessos revisados no trimestre', 'Acessos (cofre)',
    'Sistemas: e-mail, sistemas internos, CRM, financeiro, GFIT, Nuvem Shop, Melhor Envio, redes sociais, domínios, hospedagem, cloud e ferramentas de marketing'],
  // ---------- Marketing ----------
  ['grupo', 'marketing', 'Produção de conteúdo', 'Publicar com constância e medir o que gera resultado.',
    'Calendário da semana', ['Ideia', 'Planejamento', 'Roteiro', 'Produção', 'Revisão', 'Aprovação', 'Publicação', 'Análise de métricas'],
    'semanal', 'Conteúdos publicados no prazo e métricas registradas', 'Alcance, leads, custo por lead, conversão e vendas', 'Marketing do Ecossistema Gika 360 + redes sociais'],
  ['grupo', 'marketing', 'Campanhas e anúncios', 'Transformar investimento em anúncio em leads e vendas.',
    'Meta de vendas ou lançamento', ['Objetivo', 'Estratégia', 'Campanha', 'Conteúdo', 'Anúncio', 'Leads', 'Vendas', 'Análise'],
    'sob_demanda', 'Campanha com custo por lead e vendas medidos', 'Leads, custo por lead, conversão e vendas', 'Meta Ads, Google e Marketing do Ecossistema Gika 360'],
  // ---------- GFIT ----------
  ['gfit', 'gfit', 'Entrada do treinador (fluxo completo)', 'O caminho do treinador desde o primeiro contato até usar o app com alunos.',
    'Treinador interessado (lead)', ['Lead', 'Demonstração', 'Cadastro', 'Pagamento', 'Criação de conta', 'Onboard', 'Configurações', 'Treinamento do uso', 'Primeiros alunos', 'Acompanhamento'],
    'sob_demanda', 'Treinador pagante com os primeiros alunos no app', 'Dias do lead até os primeiros alunos', 'App GFIT Trainer (painel web, Android e iOS)'],
  ['gfit', 'gfit', 'Operação do treino', 'Do pedido do treino até o aluno treinar e o treino ser ajustado.',
    'Solicitação de treino', ['Solicitação do treino', 'Análise', 'Montagem', 'Revisão', 'Aprovação', 'Publicação', 'Aluno recebe', 'Acompanhamento', 'Ajuste'],
    'sob_demanda', 'Treino publicado e acompanhado', 'Tempo da solicitação à publicação', 'App GFIT Trainer (painel web, Android e iOS)'],
  ['gfit', 'gfit', 'Jornada completa do treinador', 'Visão de todas as áreas que o treinador atravessa, do marketing à renovação.',
    'Novo treinador', ['Marketing', 'Vendas', 'Cadastro do treinador', 'Onboard', 'Cadastro do aluno', 'Montagem do treino', 'Suporte', 'Tecnologia', 'Financeiro', 'Renovação'],
    'sob_demanda', 'Treinador renovando a assinatura', 'Taxa de renovação (%)', 'App GFIT Trainer (painel web, Android e iOS)'],
];

// Fluxo da foto para o processo "Documentação de processos" (só troca se ainda estiver como foi criado).
const DOC_OLD = ['Identificar o processo que ainda não está escrito', 'Registrar objetivo, etapas, responsável e indicador', 'Criar o checklist quando for rotina', 'Revisar com quem executa', 'Revisar os processos a cada trimestre'];
const DOC_NEW = ['Processo identificado', 'Documentação: objetivo, área, entrada, responsável, etapas, sistema, resultado esperado, indicador, frequência e POP', 'Treinamento de quem executa', 'Execução', 'Revisão'];

const INDICATORS = ['Financeiro: faturamento', 'Financeiro: lucro', 'Financeiro: custo', 'Financeiro: margem', 'Financeiro: fluxo de caixa',
  'Marketing: leads', 'Marketing: alcance', 'Marketing: custo por lead', 'Marketing: conversão', 'Marketing: vendas',
  'Comercial: leads', 'Comercial: propostas', 'Comercial: vendas', 'Comercial: ticket médio', 'Comercial: conversão'];

function guessArea(p) {
  const n = String(p.name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/cobran|financ|fechamento|contas|nota|custo|caixa|concilia|inadimpl/.test(n)) return 'financeiro';
  if (/marketing|conteudo|campanha|divulga/.test(n)) return 'marketing';
  if (/comercial|venda|aquisicao|integracao comercial/.test(n)) return 'comercial';
  if (/suporte|atendimento|pos-venda|troca|cancelamento/.test(n)) return 'atendimento';
  if (/acesso|versao|bug/.test(n)) return 'tecnologia';
  if (/document/.test(n)) return 'documentacao';
  if (/indicador/.test(n)) return 'indicadores';
  if (/pessoa|contrata|delegacao/.test(n)) return 'pessoas';
  if (p.business === 'grupo') return 'gestao';
  return p.business === 'pessoal' ? 'gestao' : p.business;
}

export function seedProcessMap() {
  const has = db.prepare('SELECT 1 FROM processes WHERE business = ? AND name = ?');
  for (const [business, area, name, objective, input, steps, frequency, expected_result, indicator, system_used, related_docs] of PROCESSES) {
    if (!has.get(business, name)) create('processes', { business, area, name, objective, input, steps, owner: 'Gika', frequency, expected_result, indicator, system_used, related_docs: related_docs || null, status: 'ativo' }, SYS);
  }
  const doc = db.prepare(`SELECT id, steps FROM processes WHERE business = 'grupo' AND name = 'Documentação de processos'`).get();
  if (doc && doc.steps === JSON.stringify(DOC_OLD)) {
    db.prepare(`UPDATE processes SET steps = ?, input = COALESCE(input, ?), related_docs = COALESCE(related_docs, ?) WHERE id = ?`)
      .run(JSON.stringify(DOC_NEW), 'Processo que ainda não está escrito', 'Áreas: gestão, financeiro, pessoas, marketing, comercial, Game Soul, GFIT, Gika Treinadora, tecnologia, atendimento, documentação e indicadores', doc.id);
  }
  const upd = db.prepare('UPDATE processes SET area = ? WHERE id = ?');
  for (const p of db.prepare('SELECT id, business, name FROM processes WHERE area IS NULL').all()) upd.run(guessArea(p), p.id);
  if (!db.prepare(`SELECT 1 FROM checklists WHERE business = 'grupo' AND name = ?`).get('Grupo — Indicadores do mês')) {
    create('checklists', { business: 'grupo', name: 'Grupo — Indicadores do mês', frequency: 'mensal', items: INDICATORS }, SYS);
  }
}

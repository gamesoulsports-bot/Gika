// Informações da régua de e-mails do onboarding de clientes de cada empresa (variáveis e assinatura).
export const CLIENT_EMAIL_INFO = {
  gamesoul: {
    intro: 'São 7 e-mails, do cadastro na loja até a recompra. Cada um é disparado por uma mudança no pedido ou na conta do cliente.',
    variables: ['nome', 'numero_pedido', 'itens_pedido', 'valor_total', 'forma_pagamento', 'link_conta', 'link_confirmacao', 'codigo_rastreio', 'link_rastreio', 'prazo_entrega', 'link_avaliacao', 'link_loja', 'cupom'],
    signature: 'Equipe Game Soul Sports',
  },
  gika: {
    intro: 'São 7 e-mails, do fechamento do plano até a renovação. Cada um acompanha uma etapa do aluno.',
    variables: ['nome', 'programa', 'link_anamnese', 'data_avaliacao', 'local_avaliacao', 'link_treino', 'link_checkin', 'data_fim_contrato', 'link_whatsapp'],
    signature: 'Gika — Treinadora',
  },
  gfit: {
    intro: 'Automação do onboarding: depois do cadastro, o sistema identifica o perfil (treinador ou aluno) e cada um recebe 5 e-mails — imediato, no mesmo dia, no 2º, no 3º e no 5º dia. O 5º leva o presente da Game Soul (20% na 1ª compra).',
    variables: ['nome', 'link_painel', 'link_app', 'link_tutorial', 'link_suporte', 'nome_treinador', 'cupom_gamesoul'],
    signature: 'Equipe GFIT Trainer',
  },
};


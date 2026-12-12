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
    intro: 'São 7 e-mails, do cadastro do treinador até a indicação. Cada um é disparado por uma mudança na conta ou na assinatura.',
    variables: ['nome', 'link_painel', 'link_confirmacao', 'link_tutorial', 'plano', 'valor', 'proxima_cobranca', 'link_pagamento', 'link_avaliacao', 'cupom_indicacao'],
    signature: 'Equipe GFIT Trainer',
  },
};


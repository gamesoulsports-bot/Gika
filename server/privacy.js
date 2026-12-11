// Política de privacidade (texto padrão completo, editável no painel Segurança e LGPD).
// Os dados da empresa (razão social, CNPJ, endereço, encarregado) entram sozinhos quando preenchidos no painel.
import { getSettings } from './db.js';

export const DEFAULT_POLICY_UPDATED = '11/12/2026';

const br = (iso) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : iso);

export function privacyPolicy() {
  const s = getSettings();
  const name = s.business_name || 'Gika Treinadora';
  const company = s.privacy_company?.trim();
  const doc = s.privacy_doc?.trim();
  const address = s.privacy_address?.trim();
  const dpo = s.privacy_contact?.trim();
  const version = s.privacy_policy_version || '1';
  const updated = br(s.privacy_policy_updated) || DEFAULT_POLICY_UPDATED;
  const contact = dpo || 'pelos canais oficiais de atendimento (WhatsApp ou e-mail da treinadora)';
  const controller = [
    company ? `Razão social / nome: ${company}` : null,
    doc ? `CNPJ/CPF: ${doc}` : null,
    address ? `Endereço: ${address}` : null,
    `Contato do Encarregado de Dados (DPO): ${contact}`,
  ].filter(Boolean).map((x) => `• ${x}`).join('\n');

  const text = s.privacy_policy?.trim() || `POLÍTICA DE PRIVACIDADE E TERMO DE TRATAMENTO DE DADOS PESSOAIS
${name} · GFIT Trainer · Game Soul Sports

Versão ${version} · Última atualização: ${updated}

Esta Política explica, de forma clara, quais dados pessoais coletamos, para que usamos, com quem compartilhamos, por quanto tempo guardamos, como protegemos e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD), o Marco Civil da Internet (Lei nº 12.965/2014) e o Código de Defesa do Consumidor (Lei nº 8.078/1990).

Ao contratar nossos serviços, preencher uma ficha, enviar um check-in ou usar o sistema, você declara ter lido esta Política. Para os dados de saúde, pedimos o seu consentimento específico e destacado, registrado com data, hora e a versão desta Política.


1. QUEM É O CONTROLADOR DOS SEUS DADOS
${name}, responsável também pelas marcas GFIT Trainer e Game Soul Sports (o "Grupo"), é a controladora dos seus dados pessoais, ou seja, quem decide como e para que eles são tratados.
${controller}


2. DEFINIÇÕES IMPORTANTES
• Dado pessoal: informação que identifica ou pode identificar você (nome, telefone, e-mail, CPF etc.).
• Dado pessoal sensível: dado sobre saúde, vida sexual, dado genético ou biométrico, origem racial ou étnica, convicção religiosa, opinião política ou filiação sindical (art. 5º, II, da LGPD). Em nossos serviços, tratamos principalmente dados de saúde.
• Titular: a pessoa a quem os dados se referem (você).
• Tratamento: qualquer operação com dados, como coleta, uso, armazenamento, compartilhamento e eliminação.
• Operador: empresa que trata dados em nosso nome e sob nossas instruções (por exemplo, a hospedagem do sistema).
• Encarregado (DPO): pessoa indicada para ser o canal de comunicação entre nós, você e a Autoridade Nacional de Proteção de Dados (ANPD).


3. QUAIS DADOS COLETAMOS
3.1. Dados de cadastro e contato: nome completo, data de nascimento, sexo, CPF (quando necessário para contrato ou recibo), telefone/WhatsApp, e-mail, endereço, cidade, profissão e contato de emergência.
3.2. Dados do contrato e financeiros: plano contratado, valores, datas de vencimento, histórico de pagamentos, forma de pagamento e dados para emissão de recibos ou notas. Não armazenamos números completos de cartão de crédito.
3.3. Dados de saúde e avaliação física (dados sensíveis): anamnese, histórico de doenças, lesões, cirurgias e dores, uso de medicamentos, hábitos (sono, alimentação, atividade física), avaliações físicas e posturais, testes de movimento, medidas corporais, peso, check-ins de treino (esforço, dor, energia, cargas), objetivos e observações da treinadora.
3.4. Imagens: fotos de acompanhamento e de avaliação postural e vídeos de execução de exercícios, somente quando você os enviar ou autorizar.
3.5. Comunicações: mensagens trocadas por WhatsApp, e-mail ou pelo sistema, quando relacionadas ao serviço.
3.6. Dados de uso e segurança: endereço IP, data e hora de acesso, tipo de aparelho e navegador, e registros de ações no sistema (para segurança e para cumprir o Marco Civil da Internet).
3.7. Dados de interessados (leads): nome, telefone, origem do contato e mensagens, quando você nos procura antes de contratar.
3.8. Na Game Soul Sports (loja): dados necessários para o pedido e a entrega (nome, endereço, telefone, e-mail, CPF para nota fiscal e histórico de compras).
3.9. Na GFIT Trainer (plataforma para treinadores): dados cadastrais e de assinatura do treinador. Os dados dos alunos que o treinador cadastrar na plataforma são de responsabilidade desse treinador, que atua como controlador; nesse caso o Grupo atua como operador.


4. COMO COLETAMOS
• Diretamente com você: no cadastro, no contrato, nas fichas e check-ins enviados por link, nas avaliações presenciais e nas conversas de atendimento.
• Automaticamente: registros de acesso e segurança quando você usa o sistema.
• Por terceiros, quando aplicável: indicação de um amigo, plataformas de pagamento (confirmação de pagamento) e, com a sua autorização, profissionais de saúde que acompanham você (por exemplo, laudos médicos que você nos entregar).


5. PARA QUE USAMOS E COM QUAL BASE LEGAL
Só tratamos dados quando há uma base legal prevista na LGPD:

5.1. Prestar o serviço contratado (montar, acompanhar e ajustar treinos e a consultoria, agendar aulas e avaliações, dar suporte) — base legal: execução de contrato (art. 7º, V).
5.2. Usar dados de saúde, avaliações, medidas e fotos para planejar o treino com segurança, identificar limitações e acompanhar a sua evolução — base legal: consentimento específico e destacado (art. 11, I). Você pode revogar quando quiser (veja o item 12).
5.3. Cobrança, emissão de recibos e notas, contabilidade e obrigações fiscais — base legal: cumprimento de obrigação legal ou regulatória (art. 7º, II) e execução de contrato (art. 7º, V).
5.4. Guardar registros de acesso ao sistema por 6 meses — base legal: obrigação legal (Marco Civil da Internet, art. 15).
5.5. Segurança do sistema, prevenção a fraudes e auditoria de quem acessou e alterou dados — base legal: legítimo interesse (art. 7º, IX) e garantia da segurança do titular (art. 11, II, "g").
5.6. Defender nossos direitos em processos judiciais, administrativos ou arbitrais — base legal: exercício regular de direitos (art. 7º, VI, e art. 11, II, "d").
5.7. Enviar avisos sobre o serviço (horários, vencimentos, lembretes de check-in) — base legal: execução de contrato (art. 7º, V).
5.8. Enviar novidades, promoções e conteúdos de marketing — base legal: consentimento (art. 7º, I). Você pode pedir para não receber a qualquer momento.
5.9. Usar fotos ou depoimentos em redes sociais ou materiais de divulgação — somente com autorização expressa e separada, que pode ser revogada a qualquer momento.

Não usamos seus dados para finalidades diferentes das informadas aqui sem avisar você antes e, quando necessário, pedir um novo consentimento.


6. DADOS DE SAÚDE (DADOS SENSÍVEIS) — CUIDADOS ESPECIAIS
• São usados exclusivamente para o seu treino e acompanhamento, nunca para publicidade e nunca vendidos.
• O acesso é restrito às pessoas da equipe que acompanham você e têm permissão para isso; cada consulta a esses dados fica registrada (quem abriu, quando e de qual aluno).
• As avaliações e orientações têm finalidade de treinamento físico e não substituem diagnóstico ou tratamento médico, fisioterapêutico ou nutricional.
• Se você não quiser fornecer algum dado de saúde, informe-nos. Alguns dados podem ser indispensáveis para prescrever exercícios com segurança; sem eles, podemos precisar adaptar ou recusar determinadas atividades.


7. CRIANÇAS E ADOLESCENTES
Dados de menores de 18 anos são tratados no seu melhor interesse (art. 14 da LGPD). Para menores de 12 anos, e sempre que envolver dados de saúde de menores, o cadastro, a ficha e o consentimento devem ser feitos por um dos pais ou pelo responsável legal.


8. COM QUEM COMPARTILHAMOS
Não vendemos, alugamos nem cedemos seus dados. Podemos compartilhá-los apenas quando necessário, com:
• Fornecedores que operam para nós (operadores), sob contrato e com dever de confidencialidade e segurança:
  – hospedagem do sistema e dos backups;
  – WhatsApp Business (Meta) e provedores de e-mail, para a comunicação com você;
  – plataformas de pagamento e bancos, para cobranças;
  – Google Agenda, quando usado para organizar horários;
  – ferramentas de inteligência artificial usadas internamente pela equipe (por exemplo, para organizar agenda e tarefas), somente quando ativadas, com envio do mínimo de informação necessário;
  – contabilidade, para obrigações fiscais;
  – transportadoras e serviços de entrega (pedidos da Game Soul Sports).
• Empresas do próprio Grupo (Gika Treinadora, GFIT Trainer e Game Soul Sports), apenas para prestar o serviço que você contratou ou com a sua autorização.
• Profissionais de saúde indicados por você, somente com a sua autorização.
• Autoridades públicas e Poder Judiciário, quando houver obrigação legal ou ordem judicial.


9. TRANSFERÊNCIA INTERNACIONAL
Alguns fornecedores (como serviços de mensagens, e-mail, agenda, hospedagem e inteligência artificial) podem armazenar ou processar dados em servidores fora do Brasil. Nesses casos, adotamos as salvaguardas previstas no art. 33 da LGPD, utilizando fornecedores que ofereçam nível adequado de proteção e cláusulas contratuais de proteção de dados.


10. COMO PROTEGEMOS SEUS DADOS
Adotamos medidas técnicas e administrativas para proteger seus dados contra acessos não autorizados, perda, alteração ou vazamento (art. 46 da LGPD), entre elas:
• acesso individual por usuário e senha, com permissões por função e por empresa (cada pessoa vê apenas o necessário para o seu trabalho);
• senhas armazenadas de forma irreversível (hash) e bloqueio após várias tentativas incorretas;
• conexão sempre criptografada (HTTPS) e criptografia das chaves e credenciais guardadas;
• encerramento automático de sessões sem uso e possibilidade de bloqueio imediato de acessos;
• registro de auditoria protegido contra alteração, com quem acessou, incluiu, alterou ou excluiu dados;
• backups diários, verificados e testados, com cópias externas criptografadas;
• proteção contra ataques comuns e limite de tentativas nos formulários.
Nenhum sistema é totalmente invulnerável, mas trabalhamos continuamente para reduzir riscos.


11. POR QUANTO TEMPO GUARDAMOS
Guardamos os dados somente pelo tempo necessário às finalidades desta Política e ao cumprimento de obrigações legais:
• Cadastro, contrato, avaliações e dados de saúde: enquanto durar o acompanhamento e, após o término, por até 5 anos, prazo para eventual defesa de direitos (Código de Defesa do Consumidor, art. 27, e Código Civil).
• Dados financeiros e fiscais: pelo prazo exigido pela legislação tributária (em regra, 5 anos).
• Registros de acesso ao sistema: no mínimo 6 meses (Marco Civil da Internet, art. 15).
• Registros de consentimento: enquanto o tratamento durar e pelo prazo necessário para comprovar que o consentimento foi dado.
• Interessados que não contrataram (leads): até 12 meses após o último contato.
• Fotos e vídeos de acompanhamento: até o fim do acompanhamento ou até você pedir a exclusão, o que ocorrer primeiro.
Terminados esses prazos, os dados são eliminados ou anonimizados (art. 16 da LGPD). Cópias de backup são substituídas automaticamente pela rotação dos backups.


12. SEUS DIREITOS
Pelo art. 18 da LGPD, você pode, a qualquer momento e sem custo:
I. confirmar se tratamos seus dados;
II. acessar seus dados;
III. corrigir dados incompletos, inexatos ou desatualizados;
IV. pedir a anonimização, o bloqueio ou a eliminação de dados desnecessários, excessivos ou tratados em desacordo com a LGPD;
V. pedir a portabilidade dos dados a outro fornecedor de serviço;
VI. pedir a eliminação dos dados tratados com base no seu consentimento, ressalvadas as hipóteses de guarda obrigatória por lei (art. 16);
VII. saber com quais entidades públicas e privadas compartilhamos seus dados;
VIII. ser informado sobre a possibilidade de não dar o consentimento e sobre as consequências da negativa;
IX. revogar o consentimento;
X. opor-se a tratamento feito em desacordo com a LGPD;
XI. pedir a revisão de decisões tomadas unicamente com base em tratamento automatizado (art. 20). Hoje não tomamos decisões sobre você de forma exclusivamente automatizada.

Como exercer: entre em contato ${contact}. Para sua segurança, podemos pedir informações que confirmem a sua identidade antes de atender o pedido. Respondemos em até 15 dias (art. 19, II). Se algum dado precisar ser mantido por obrigação legal, explicaremos o motivo.

Revogação do consentimento: a revogação vale a partir do pedido e não torna irregular o que foi feito antes. Revogado o consentimento para dados de saúde, deixaremos de usá-los; nesse caso, pode não ser possível continuar prescrevendo exercícios com segurança, e o serviço poderá ser adaptado ou encerrado.

Você também pode apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD), pelo site gov.br/anpd, e aos órgãos de defesa do consumidor.


13. COOKIES E TECNOLOGIAS SEMELHANTES
O sistema usa apenas um cookie essencial, que mantém você conectado com segurança enquanto usa a plataforma. Ele é necessário para o funcionamento do serviço e expira ao sair, ao encerrar a sessão por inatividade ou após algumas horas. Não usamos cookies de publicidade nem de rastreamento de terceiros no sistema.


14. INCIDENTES DE SEGURANÇA
Se ocorrer um incidente de segurança (como vazamento ou acesso indevido) que possa causar risco ou dano relevante a você, comunicaremos a ANPD e os titulares afetados no prazo previsto na regulamentação da ANPD (Resolução CD/ANPD nº 15/2024), informando o que aconteceu, quais dados foram afetados, os riscos e as medidas adotadas.


15. ENCARREGADO PELO TRATAMENTO DE DADOS (DPO)
O Encarregado é o canal para dúvidas, pedidos e reclamações sobre seus dados pessoais.
Contato: ${contact}.


16. ALTERAÇÕES DESTA POLÍTICA
Esta Política pode ser atualizada para refletir mudanças nos serviços ou na legislação. A versão e a data da última atualização aparecem no início deste documento. Mudanças relevantes serão comunicadas pelos nossos canais de atendimento e, quando a lei exigir, pediremos um novo consentimento.


17. LEGISLAÇÃO E FORO
Esta Política é regida pela legislação brasileira. Fica eleito o foro do domicílio do titular para resolver eventuais questões, conforme o Código de Defesa do Consumidor.


18. DECLARAÇÃO E CONSENTIMENTO
Ao marcar a opção de concordância nas fichas e check-ins, você declara que:
• leu e entendeu esta Política de Privacidade;
• as informações fornecidas são verdadeiras;
• autoriza, de forma livre, informada e inequívoca, o tratamento dos seus dados de saúde, avaliações, medidas e imagens de acompanhamento, exclusivamente para as finalidades descritas no item 5.2;
• sabe que pode revogar esse consentimento a qualquer momento, nos termos do item 12.
Se o titular for menor de idade, a concordância é dada pelo pai, mãe ou responsável legal.`;
  return { business: name, text, version, updated, contact: dpo || '' };
}

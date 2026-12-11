// Política de privacidade (texto padrão, editável no painel de segurança).
import { getSettings } from './db.js';

export function privacyPolicy() {
  const s = getSettings();
  const name = s.business_name || 'Gika Treinadora';
  const contact = s.privacy_contact || 'pelo WhatsApp ou e-mail da treinadora';
  const text = s.privacy_policy?.trim() || `POLÍTICA DE PRIVACIDADE — ${name}

1. Quem somos
${name} (e as marcas do grupo: GFIT Trainer e Game Soul Sports) é a controladora dos seus dados pessoais, nos termos da Lei Geral de Proteção de Dados (Lei 13.709/2018 — LGPD).

2. Quais dados coletamos
• Cadastro: nome, telefone, e-mail, data de nascimento, endereço e dados de pagamento.
• Dados de saúde e avaliação física (dados sensíveis): anamnese, histórico de lesões e doenças, medicamentos, avaliações físicas e posturais, medidas, check-ins de treino e fotos de acompanhamento.
• Dados de uso do sistema: registros de acesso para segurança.

3. Para que usamos
• Montar, acompanhar e ajustar o seu treino e a consultoria (execução do contrato).
• Dados de saúde: somente para a segurança e a qualidade do seu treino, com o seu consentimento específico.
• Cobrança, emissão de recibos e obrigações legais e fiscais.
• Comunicação sobre o serviço. Mensagens de marketing só com o seu consentimento.

4. Com quem compartilhamos
Não vendemos dados. Podemos usar fornecedores necessários ao serviço (hospedagem do sistema, meios de pagamento, WhatsApp/e-mail), que tratam os dados sob nossa orientação. Dados também podem ser informados quando exigido por lei ou autoridade.

5. Como protegemos
Acesso individual com senha e permissões por função, criptografia na transmissão (HTTPS) e de senhas e chaves, registro de auditoria de quem acessou e alterou dados, backups diários e testados, e encerramento automático de sessões sem uso.

6. Por quanto tempo guardamos
Enquanto durar o acompanhamento e, depois, pelo prazo necessário a obrigações legais (ex.: fiscais, por até 5 anos). Depois disso, os dados são excluídos ou anonimizados.

7. Seus direitos (LGPD, art. 18)
Você pode, a qualquer momento: confirmar se tratamos seus dados, acessar, corrigir, pedir a portabilidade, a anonimização ou a eliminação, saber com quem compartilhamos e revogar o consentimento. Respondemos em até 15 dias. Fale conosco ${contact}.

8. Incidentes
Se acontecer um incidente de segurança que possa causar risco ou dano relevante, avisaremos você e a Autoridade Nacional de Proteção de Dados (ANPD) no prazo legal.

Versão ${s.privacy_policy_version || '1'}.`;
  return { business: name, text, version: s.privacy_policy_version || '1', contact: s.privacy_contact || '' };
}

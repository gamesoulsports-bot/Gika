// Programas de serviço da Gika Treinadora (metodologia única, três aplicações) — conteúdo inicial, editável no sistema.
import { db } from './db.js';
import { create } from './crud.js';

const L = (...a) => a.join('\n');

const PROGRAMS = [
  {
    number: 1, priority: '1', status: 'construcao', name: 'Corpo Forte e Sem Dor',
    objective: 'Desenvolver força, autonomia, qualidade de movimento e condicionamento físico, por meio de treinamento individualizado e progressivo.',
    audience: L('Pessoas sedentárias', 'Pessoas que querem voltar a treinar', 'Pessoas que apresentam desconfortos durante movimentos', 'Pessoas que querem emagrecer com acompanhamento', 'Pessoas que querem envelhecer com mais autonomia'),
    entry: 'Adultos que desejam iniciar, retomar ou melhorar sua prática de atividade física.',
    buys: L('Avaliação inicial', 'Planejamento individual', 'Treinamento progressivo', 'Acompanhamento', 'Reavaliações', 'Orientações para continuidade'),
    is_not: 'Simplesmente duas ou três aulas por semana.',
    is_text: 'Um programa estruturado para desenvolver um corpo mais forte, funcional e capaz.',
    duration: '12 semanas',
    evaluations: L('Anamnese', 'Avaliação postural', 'Qualidade do movimento', 'Testes de força básicos', 'Histórico de lesões', 'Percepção do aluno', 'Composição corporal e perimetria conforme objetivo'),
    methodology: L('Anamnese e avaliação', 'Classificação individual', 'Planejamento', 'Treinamento progressivo', 'Acompanhamento', 'Reavaliação', 'Planejamento do próximo ciclo'),
    modalities: L('Presencial: 2, 3 ou 4 vezes por semana', 'Consultoria online: treino e acompanhamento pelo aplicativo', 'Híbrido: presencial + acompanhamento online'),
    deliveries: L('Avaliação inicial', 'Planejamento individual', 'Treinamento estruturado', 'Acompanhamento', 'Ajustes conforme necessidade', 'Relatório de evolução ao final do ciclo'),
    indicators: L('Adesão', 'Evolução de força', 'Qualidade de movimento', 'Percepção de esforço', 'Desconfortos relatados', 'Evolução do objetivo individual'),
    expected: 'Melhor capacidade para realizar atividades, treinar com segurança e desenvolver força e autonomia.',
    next_step: 'Renovação com definição de novos objetivos.',
    care: 'Não prometer ausência total de dor, cura de lesões ou resultados garantidos. O nome e a comunicação comercial devem refletir essa responsabilidade.',
  },
  {
    number: 2, priority: '2', status: 'ideia', name: 'Força e Performance',
    objective: 'Melhorar força, potência, resistência muscular e capacidade física.',
    audience: L('Pessoas que já treinam', 'Praticantes de musculação', 'Corredores', 'Pessoas que querem melhorar o desempenho', 'Alunos que desejam sair do treinamento básico'),
    buys: L('Diagnóstico de capacidades físicas', 'Planejamento de força', 'Periodização', 'Controle de evolução', 'Ajustes conforme respostas ao treinamento', 'Reavaliações periódicas'),
    is_text: 'Um programa de desenvolvimento de capacidades físicas, não apenas uma sequência de exercícios.',
    duration: '12 semanas',
    evaluations: L('Anamnese', 'Avaliação postural', 'Qualidade do movimento', 'Testes de força', 'Testes de potência', 'Histórico de lesões', 'Percepção do aluno', 'Salto, velocidade e mudança de direção quando indicados'),
    modalities: L('Presencial: 2, 3 ou 4 vezes por semana', 'Consultoria online', 'Híbrido'),
  },
  {
    number: 3, priority: '3', status: 'ideia', name: 'Performance Esportiva',
    objective: 'Desenvolver capacidades físicas relacionadas à modalidade esportiva e à prevenção de lesões.',
    audience: L('Atletas', 'Jogadores de futebol', 'Atletas de futsal', 'Esportistas amadores', 'Pessoas que estão retornando à prática esportiva'),
    buys: L('Avaliação funcional e física', 'Identificação de necessidades da modalidade', 'Planejamento de força, potência e velocidade', 'Preparação neuromuscular', 'Acompanhamento da evolução', 'Ajustes conforme rotina esportiva'),
    is_text: 'Uma oportunidade de posicionamento a partir da experiência como atleta e treinadora esportiva.',
    duration: '12 semanas',
    evaluations: L('Anamnese', 'Avaliação postural', 'Qualidade do movimento', 'Testes de força', 'Testes de potência', 'Testes de salto', 'Velocidade', 'Mudança de direção', 'Histórico de lesões', 'Percepção do aluno'),
    modalities: L('Presencial', 'Consultoria online', 'Híbrido'),
  },
];

const MODELS = [
  ['CF01', 1, 'iniciante', 'Adaptação geral'], ['CF02', 1, 'intermediario', 'Força geral'], ['CF03', 1, 'avancado', 'Força e condicionamento'],
  ['FP01', 2, 'iniciante', 'Base de força'], ['FP02', 2, 'intermediario', 'Desenvolvimento de força'], ['FP03', 2, 'avancado', 'Força e potência'],
  ['PE01', 3, 'iniciante', 'Preparação física geral'], ['PE02', 3, 'intermediario', 'Desenvolvimento esportivo'], ['PE03', 3, 'avancado', 'Capacidades específicas'],
];
const CF01_STRUCT = L('Preparação: mobilidade conforme necessidade', 'Movimento 1: padrão de agachamento', 'Movimento 2: padrão de flexão de quadril', 'Movimento 3: empurrar', 'Movimento 4: puxar', 'Movimento 5: estabilidade de tronco', 'Finalização: condicionamento conforme objetivo');
const ADJUST = 'Exercício, amplitude, séries, repetições, intervalos, intensidade, velocidade, complexidade e frequência. A prescrição continua sendo responsabilidade profissional.';

const STEPS = {
  1: ['Definir os 3 programas', 'Definir público e objetivo', 'Definir duração', 'Definir entregas', 'Definir modalidades', 'Definir avaliações'],
  2: ['Criar ficha oficial do Programa 01', 'Criar avaliação padrão', 'Criar 3 níveis', 'Criar modelos-base (CF01, CF02, CF03)', 'Criar critérios de progressão', 'Criar modelo de relatório'],
  3: ['Selecionar alguns alunos', 'Classificá-los no programa', 'Aplicar a estrutura', 'Identificar falhas', 'Medir tempo economizado', 'Ajustar o serviço'],
  4: ['Criar apresentação dos programas', 'Organizar mensagens de WhatsApp', 'Definir preços por modalidade', 'Vincular contrato', 'Vincular financeiro', 'Vincular onboarding'],
  5: ['Construir o Programa 02 a partir da estrutura validada', 'Construir o Programa 03 a partir da estrutura validada'],
};

export function seedServicePrograms() {
  if (db.prepare('SELECT COUNT(*) c FROM service_programs').get().c) return;
  const ids = {};
  for (const p of PROGRAMS) ids[p.number] = create('service_programs', p).id;
  for (const [code, n, level, model] of MODELS) {
    create('program_models', { code, service_program_id: ids[n], level, model, phase: code.endsWith('01') ? 'adaptacao' : null, structure: code === 'CF01' ? CF01_STRUCT : null, adjust: ADJUST, status: code === 'CF01' ? 'rascunho' : 'a_criar' });
  }
  for (const [stage, list] of Object.entries(STEPS)) list.forEach((text, i) => create('program_steps', { stage, text, position: i, done: false }));
}

// Liga os planos que ainda não têm programa de serviço: performance → Performance Esportiva (03);
// demais planos de acompanhamento (presencial, reabilitação, online) → Corpo Forte e Sem Dor (01).
// Cursos e aula avulsa ficam sem programa. Dá para trocar editando o plano.
export function linkPlansToServicePrograms() {
  const byNum = Object.fromEntries(db.prepare('SELECT id, number FROM service_programs').all().map((r) => [r.number, r.id]));
  if (!byNum[1]) return 0;
  const plans = db.prepare("SELECT id, name, category FROM programs WHERE service_program_id IS NULL AND COALESCE(category, '') != 'curso'").all();
  const upd = db.prepare('UPDATE programs SET service_program_id = ? WHERE id = ?');
  let n = 0;
  for (const p of plans) {
    if (/avuls/i.test(p.name || '')) continue;
    const target = p.category === 'performance' ? byNum[3] : byNum[1];
    if (target) { upd.run(target, p.id); n += 1; }
  }
  return n;
}

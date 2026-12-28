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

// ---------- Conclusão das fichas (preenche só o que ainda está vazio; o que já foi editado fica) ----------
const COMMON = {
  follow_up: 'Registro de frequência e percepção de esforço a cada sessão; check-in semanal (online) ou conversa rápida no treino (presencial); revisão do planejamento a cada 3 semanas, na troca de fase do ciclo.',
  reassessment: 'Reavaliação completa ao final das 12 semanas, com os mesmos testes da avaliação inicial. Reavaliação parcial antes disso se houver dor, lesão, longa interrupção ou mudança de objetivo.',
  price_note: 'O valor depende da modalidade e da frequência: presencial (2, 3 ou 4 vezes por semana), consultoria online ou híbrido. Defina os valores em Planos e valores e ligue cada plano a este programa.',
};
const FINISH = {
  1: {
    ...COMMON,
    limits: 'Não inclui fisioterapia, diagnóstico ou tratamento de lesões, prescrição de dieta nem acompanhamento fora dos canais combinados. Desconfortos persistentes ou dor aguda são encaminhados a um profissional de saúde.',
  },
  2: {
    ...COMMON,
    entry: 'Adultos que já treinam com regularidade (pelo menos 3 meses), sem lesão ativa, que querem sair do treino básico e evoluir força, potência ou desempenho.',
    is_not: 'Apenas uma ficha de musculação com mais carga.',
    methodology: L('Anamnese e diagnóstico de capacidades físicas', 'Classificação do nível e da capacidade prioritária', 'Planejamento de força com periodização', 'Treinamento com controle de cargas', 'Acompanhamento das respostas ao treino', 'Reavaliação dos testes', 'Planejamento do próximo ciclo'),
    deliveries: L('Diagnóstico de capacidades físicas', 'Planejamento e periodização do ciclo', 'Treinos com progressão de carga', 'Controle de evolução (cargas, repetições, percepção de esforço)', 'Ajustes conforme a resposta ao treino', 'Relatório comparando os testes no fim do ciclo'),
    indicators: L('Adesão', 'Evolução de carga nos exercícios principais', 'Testes de força e potência', 'Resistência muscular', 'Percepção de esforço e recuperação', 'Desconfortos relatados'),
    expected: 'Mais força, potência e resistência muscular, com evolução medida nos testes e progressão segura das cargas.',
    next_step: 'Renovação com novo ciclo, mudando a ênfase (força máxima, potência ou resistência) conforme os resultados.',
    limits: 'Não inclui preparação para competições específicas, tratamento de lesões nem prescrição de dieta ou suplementação. Quem tiver lesão ativa começa pelo Corpo Forte e Sem Dor.',
    care: 'Evoluir carga só com técnica estável. Não prometer ganhos específicos de força ou estética em prazo fixo.',
  },
  3: {
    ...COMMON,
    entry: 'Atletas e esportistas (profissionais ou amadores) com prática regular de uma modalidade, ou pessoas voltando ao esporte depois de liberadas por um profissional de saúde.',
    is_not: 'Treino genérico de academia com exercícios “de jogador”.',
    is_text: 'Preparação física ligada às exigências da modalidade, à rotina de jogos e treinos e à prevenção de lesões.',
    methodology: L('Anamnese esportiva e avaliação física e funcional', 'Análise das exigências da modalidade e da posição', 'Classificação do nível e das prioridades', 'Planejamento de força, potência, velocidade e preparação neuromuscular', 'Treinos ajustados ao calendário de jogos', 'Acompanhamento de carga e recuperação', 'Reavaliação e planejamento do próximo ciclo'),
    modalities: L('Presencial: 2 ou 3 vezes por semana, ajustado à rotina de treinos da equipe', 'Consultoria online: treino e acompanhamento pelo aplicativo', 'Híbrido: presencial + acompanhamento online', 'Grupos ou equipes: sob consulta'),
    deliveries: L('Avaliação física e funcional com testes da modalidade', 'Planejamento do ciclo alinhado ao calendário esportivo', 'Treinos de força, potência, velocidade e prevenção', 'Ajustes conforme jogos, viagens e carga da semana', 'Relatório de evolução dos testes no fim do ciclo'),
    indicators: L('Adesão', 'Saltos (altura)', 'Velocidade e mudança de direção', 'Força e potência', 'Percepção de esforço e recuperação', 'Desconfortos e lesões no período'),
    expected: 'Melhor preparo físico para a modalidade, com evolução nos testes de salto, velocidade e força e mais segurança na prática esportiva.',
    next_step: 'Renovação alinhada à próxima fase da temporada (pré-temporada, competição ou transição).',
    limits: 'Não inclui fisioterapia, retorno de lesão sem liberação de um profissional de saúde, treino técnico ou tático da modalidade nem prescrição de dieta.',
    care: 'Respeitar a carga de treinos e jogos da equipe. Não prometer prevenção total de lesões nem melhora de rendimento garantida.',
  },
};
const MODEL_FINISH = {
  CF02: ['desenvolvimento', L('Preparação: mobilidade e ativação conforme a avaliação', 'Movimento 1: agachamento com carga', 'Movimento 2: flexão de quadril (levantamento)', 'Movimento 3: empurrar (horizontal ou vertical)', 'Movimento 4: puxar (horizontal ou vertical)', 'Movimento 5: unilateral (avanço ou passada)', 'Estabilidade de tronco', 'Finalização: condicionamento conforme objetivo')],
  CF03: ['progressao', L('Preparação: mobilidade e ativação', 'Bloco 1: força — agachamento ou levantamento com carga progressiva', 'Bloco 2: empurrar + puxar em pares', 'Bloco 3: unilateral + estabilidade de tronco', 'Finalização: condicionamento (circuito ou intervalado) conforme objetivo')],
  FP01: ['adaptacao', L('Preparação: mobilidade e ativação', 'Técnica dos exercícios principais (agachamento, levantamento, supino ou desenvolvimento, remada ou barra)', 'Força: séries moderadas com controle de execução', 'Complementares: unilaterais e tronco', 'Registro de cargas e percepção de esforço')],
  FP02: ['desenvolvimento', L('Preparação: mobilidade, ativação e séries de aproximação', 'Bloco principal: exercício de força com progressão semanal de carga', 'Bloco secundário: exercícios auxiliares do mesmo padrão', 'Complementares: unilaterais e tronco', 'Finalização: resistência muscular conforme objetivo')],
  FP03: ['progressao', L('Preparação neuromuscular: saltos baixos e arremessos leves', 'Potência: exercício explosivo (salto, arremesso ou levantamento rápido)', 'Força: exercício principal pesado', 'Complementares: unilaterais e tronco', 'Controle de volume para recuperar bem entre as sessões')],
  PE01: ['adaptacao', L('Preparação: mobilidade, ativação e técnica de corrida', 'Preparação neuromuscular: aterrissagem, saltos baixos e equilíbrio', 'Força geral: agachamento, flexão de quadril, empurrar, puxar', 'Prevenção: posterior de coxa, adutores, tornozelo e tronco', 'Finalização: condicionamento leve conforme a fase da temporada')],
  PE02: ['desenvolvimento', L('Preparação: aquecimento dinâmico e técnica de corrida', 'Velocidade e mudança de direção (curtas, com recuperação completa)', 'Potência: saltos e arremessos', 'Força: exercício principal e unilateral', 'Prevenção: posterior de coxa, adutores, tornozelo e tronco')],
  PE03: ['progressao', L('Preparação: aquecimento dinâmico específico da modalidade', 'Velocidade, aceleração e mudança de direção específicas da posição', 'Potência e força reativa (saltos com contato rápido)', 'Força: manutenção com volume baixo nas semanas de jogo', 'Prevenção e recuperação conforme a carga da semana')],
};

export function finishServicePrograms() {
  const rows = db.prepare('SELECT * FROM service_programs').all();
  for (const p of rows) {
    const add = FINISH[p.number];
    if (!add) continue;
    const set = Object.entries(add).filter(([k]) => !String(p[k] ?? '').trim());
    if (!set.length) continue;
    db.prepare(`UPDATE service_programs SET ${set.map(([k]) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...set.map(([, v]) => v), p.id);
  }
  // Textos curtos do primeiro rascunho: troca só se continuam iguais ao original (não mexe no que foi editado).
  const swap = db.prepare("UPDATE service_programs SET is_text = ?, updated_at = datetime('now') WHERE number = ? AND is_text = ?");
  swap.run(FINISH[3].is_text, 3, 'Uma oportunidade de posicionamento a partir da experiência como atleta e treinadora esportiva.');
  const swapMod = db.prepare("UPDATE service_programs SET modalities = ?, updated_at = datetime('now') WHERE number = ? AND modalities = ?");
  swapMod.run(FINISH[3].modalities, 3, L('Presencial', 'Consultoria online', 'Híbrido'));
  swapMod.run(L('Presencial: 2, 3 ou 4 vezes por semana', 'Consultoria online: treino e acompanhamento pelo aplicativo', 'Híbrido: presencial + acompanhamento online'), 2, L('Presencial: 2, 3 ou 4 vezes por semana', 'Consultoria online', 'Híbrido'));
  const upd = db.prepare("UPDATE program_models SET structure = ?, phase = COALESCE(NULLIF(phase, ''), ?), status = CASE WHEN status IS NULL OR status = 'a_criar' THEN 'rascunho' ELSE status END, updated_at = datetime('now') WHERE code = ? AND (structure IS NULL OR TRIM(structure) = '')");
  for (const [code, [phase, structure]] of Object.entries(MODEL_FINISH)) upd.run(structure, phase, code);
}

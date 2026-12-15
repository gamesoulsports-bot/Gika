// Protocolos de avaliação da Gika, montados a partir das fichas em Word dela.
// Cada protocolo é uma lista de seções; cada pergunta tem um tipo:
//   text / textarea / number / yesno / choice (opções) / score (0–3).

export const SCORE_OPTIONS = [
  ['0', '0 · Sentiu dor ao executar'],
  ['1', '1 · Não conseguiu realizar'],
  ['2', '2 · Executou com alguma disfunção'],
  ['3', '3 · Completo, sem erros'],
];

const SCORE = (id) => ({ id, label: 'Considerações gerais do movimento', type: 'score' });
const YN = (id, label) => ({ id, label, type: 'yesno' });
const POST = (id, label) => ({ id, label, type: 'choice', options: ['Não', 'Levemente', 'Sim'], obs: true });

export const PROTOCOLS = {
  checkin: {
    title: 'Check-in do treino',
    short: 'Check-in',
    intro: 'Conte como foram os seus treinos desde o último check-in. Leva 2 minutos.',
    studentOnly: true,
    sections: [
      {
        title: 'Treinos',
        items: [
          { id: 'sessions_done', label: 'Quantos treinos você fez nesse período?', type: 'number' },
          { id: 'sessions_planned', label: 'Quantos treinos estavam planejados?', type: 'number' },
          { id: 'effort', label: 'De 0 a 10, qual foi o esforço dos treinos?', type: 'choice', options: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
          { id: 'cargas', label: 'Conseguiu aumentar as cargas ou as repetições?', type: 'choice', options: ['Sim', 'Em alguns exercícios', 'Não'] },
          { id: 'treino_dificil', label: 'Algum exercício ou treino foi difícil demais ou fácil demais? Qual?', type: 'textarea' },
          { id: 'aerobico', label: 'Fez o aeróbico combinado?', type: 'choice', options: ['Sim', 'Em parte', 'Não'] },
        ],
      },
      {
        title: 'Corpo e rotina',
        items: [
          { id: 'dor', label: 'Sentiu alguma dor ou desconforto?', type: 'choice', options: ['Não', 'Levemente', 'Sim'], obs: true },
          { id: 'sono', label: 'Como foi o seu sono?', type: 'choice', options: ['Bom', 'Regular', 'Ruim'] },
          { id: 'alimentacao', label: 'Como foi a alimentação?', type: 'choice', options: ['Boa', 'Regular', 'Ruim'] },
          { id: 'energia', label: 'Como está a sua energia e disposição?', type: 'choice', options: ['Alta', 'Normal', 'Baixa'] },
          { id: 'peso', label: 'Peso atual (opcional, em kg)', type: 'text' },
        ],
      },
      {
        title: 'Recado para a treinadora',
        items: [
          { id: 'feedback', label: 'Como você se sentiu nos treinos? O que está gostando?', type: 'textarea' },
          { id: 'difficulties', label: 'O que está difícil? (horário, motivação, local, equipamento…)', type: 'textarea' },
        ],
      },
    ],
  },
  checkin_mensal: {
    title: 'Check-in do mês',
    short: 'Check-in mensal',
    intro: 'Um resumo rápido de como foi o seu mês de treinos. Leva 2 minutos.',
    studentOnly: true,
    sections: [
      {
        title: 'Seu mês de treinos',
        items: [
          { id: 'sessions_done', label: 'Quantos treinos você fez neste mês?', type: 'number' },
          { id: 'sessions_planned', label: 'Quantos treinos estavam planejados para o mês?', type: 'number' },
          { id: 'effort', label: 'De 0 a 10, como foi o esforço médio do mês?', type: 'choice', options: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
          { id: 'evolucao', label: 'Sentiu evolução neste mês?', type: 'choice', options: ['Sim, bastante', 'Um pouco', 'Ainda não'] },
          { id: 'frequencia', label: 'Conseguiu manter a frequência de treinos?', type: 'choice', options: ['Sim', 'Em parte', 'Não'] },
        ],
      },
      {
        title: 'Corpo e rotina no mês',
        items: [
          { id: 'dor', label: 'Teve alguma dor ou desconforto no mês?', type: 'choice', options: ['Não', 'Levemente', 'Sim'], obs: true },
          { id: 'sono', label: 'Como foi o seu sono no mês?', type: 'choice', options: ['Bom', 'Regular', 'Ruim'] },
          { id: 'alimentacao', label: 'Como foi a alimentação no mês?', type: 'choice', options: ['Boa', 'Regular', 'Ruim'] },
          { id: 'energia', label: 'Como está a sua energia e disposição?', type: 'choice', options: ['Alta', 'Normal', 'Baixa'] },
          { id: 'peso', label: 'Peso atual (opcional, em kg)', type: 'text' },
        ],
      },
      {
        title: 'Próximo mês',
        items: [
          { id: 'objetivo_mes', label: 'O que você quer melhorar no próximo mês?', type: 'textarea' },
          { id: 'feedback', label: 'Como você se sentiu no mês? O que mais gostou?', type: 'textarea' },
          { id: 'difficulties', label: 'O que ficou difícil? (horário, motivação, local, equipamento…)', type: 'textarea' },
        ],
      },
    ],
  },
  anamnese: {
    title: 'Ficha de anamnese',
    short: 'Anamnese',
    intro: 'Responda cada pergunta da forma mais específica possível.',
    sections: [
      {
        title: 'Dados pessoais',
        items: [
          { id: 'nome', label: 'Nome', type: 'text', from: 'full_name' },
          { id: 'nascimento', label: 'Data de nascimento', type: 'text', from: 'birth_date' },
          { id: 'email', label: 'E-mail', type: 'text', from: 'email' },
          { id: 'profissao', label: 'Profissão', type: 'text' },
          { id: 'horas_trabalho', label: 'Trabalha quantas horas por dia?', type: 'text' },
        ],
      },
      {
        title: 'Rotina de treino',
        items: [
          { id: 'dias_musculacao', label: 'Quantos dias na semana pretende treinar musculação?', type: 'text' },
          { id: 'tempo_treino', label: 'Quanto tempo disponível para o treino da musculação? E para o aeróbico?', type: 'textarea' },
          { id: 'objetivo', label: 'Qual o seu objetivo com a consultoria?', type: 'textarea' },
        ],
      },
      {
        title: 'Saúde e lesões',
        items: [
          { id: 'lesao', label: 'Tem ou teve alguma lesão? Se sim, qual?', type: 'textarea' },
          { id: 'fator_limitante', label: 'Tem algum fator limitante (estrutural) identificado por médico em ressonância magnética ou raio-x?', type: 'textarea' },
          { id: 'cirurgia', label: 'Já fez alguma cirurgia em articulação ou algo que comprometa o movimento?', type: 'textarea' },
          { id: 'desconforto_dia', label: 'Sente desconforto ao realizar esforço no dia a dia (subir escada, sentar e levantar)?', type: 'textarea' },
          { id: 'desconforto_exercicio', label: 'Sente desconforto em algum exercício da musculação?', type: 'textarea' },
        ],
      },
      {
        title: 'Preferências',
        items: [
          { id: 'gosta', label: 'Quais exercícios você mais gosta de realizar?', type: 'textarea' },
          { id: 'nao_gosta', label: 'Quais exercícios você não gosta?', type: 'textarea' },
          { id: 'enfase', label: 'Qual grupo muscular você mais gosta de treinar e quer dar mais ênfase?', type: 'textarea' },
          { id: 'alongamento', label: 'Gosta de exercícios de alongamento?', type: 'yesno' },
          { id: 'dieta', label: 'Está fazendo dieta?', type: 'textarea' },
          { id: 'observacao', label: 'Alguma observação?', type: 'textarea' },
        ],
      },
    ],
  },

  fisica: {
    title: 'Avaliação física (movimento)',
    short: 'Avaliação física',
    sections: [
      {
        title: 'Agachamento com as mãos em cima da cabeça',
        items: [
          YN('ag_bracos', 'Vista lateral — ombro/cervical: braços ficam acima da cabeça'),
          YN('ag_cervical', 'Vista lateral — protusão cervical'),
          YN('ag_tronco', 'Vista lateral — tronco inclinou excessivamente'),
          YN('ag_coxas', 'Vista lateral — coxas alcançam o nível horizontal'),
          YN('ag_valgo', 'Vista frontal — joelho valgo'),
          YN('ag_varo', 'Vista frontal — joelho varo'),
          YN('ag_pe_pronacao', 'Vista frontal — pé: pronação'),
          YN('ag_pe_abducao', 'Vista frontal — pé: abdução'),
          YN('ag_calcanhar', 'Vista posterior — elevação dos calcanhares'),
          YN('ag_retroversao', 'Vista posterior — quadril/lombar: retroversão pélvica'),
          YN('ag_pronacao_exc', 'Vista posterior — pronação excessiva'),
          SCORE('ag_score'),
        ],
      },
      {
        title: 'Prancha',
        items: [
          { id: 'pr_tempo', label: 'Tempo', type: 'text' },
          YN('pr_abdomen', 'Ativação muscular — abdômen'),
          YN('pr_gluteo', 'Ativação muscular — glúteo'),
          YN('pr_dorsal', 'Ativação muscular — grande dorsal'),
          YN('pr_quadriceps', 'Ativação muscular — quadríceps'),
          YN('pr_romboide', 'Ativação muscular — romboide'),
          SCORE('pr_score'),
        ],
      },
      {
        title: 'Mobilidade do tornozelo',
        items: [
          { id: 'tz_dir', label: 'Direito (cm)', type: 'number' },
          { id: 'tz_esq', label: 'Esquerdo (cm)', type: 'number' },
          SCORE('tz_score'),
        ],
      },
      {
        title: 'Agachamento unipodal',
        items: [
          { id: 'un_dir', label: 'Perna direita', type: 'multi', options: ['Joelho para dentro', 'Rotação do tronco para fora', 'Rotação do tronco para dentro', 'Elevação do quadril', 'Queda do quadril'] },
          { id: 'un_esq', label: 'Perna esquerda', type: 'multi', options: ['Joelho para dentro', 'Rotação do tronco para fora', 'Rotação do tronco para dentro', 'Elevação do quadril', 'Queda do quadril'] },
          { id: 'un_regioes', label: 'Regiões a trabalhar', type: 'multi', options: ['Joelho', 'Torácica', 'Quadril'] },
          SCORE('un_score'),
        ],
      },
      {
        title: 'Mobilidade de ombro (vista posterior)',
        items: [
          { id: 'om_palma', label: 'Tamanho da palma da mão (cm)', type: 'number' },
          { id: 'om_esq_dist', label: 'Ombro esquerdo em cima — distância (cm)', type: 'number' },
          { id: 'om_esq_obs', label: 'Ombro esquerdo — considerações', type: 'text' },
          { id: 'om_dir_dist', label: 'Ombro direito em cima — distância (cm)', type: 'number' },
          { id: 'om_dir_obs', label: 'Ombro direito — considerações', type: 'text' },
          SCORE('om_score'),
        ],
      },
      {
        title: 'Observações',
        items: [
          { id: 'fotos', label: 'Fotos recebidas', type: 'multi', options: ['Frente', 'Trás', 'Lado direito', 'Lado esquerdo'] },
          { id: 'observacoes', label: 'Observações gerais', type: 'textarea' },
        ],
      },
    ],
  },

  postural: {
    title: 'Protocolo de avaliação postural',
    short: 'Avaliação postural',
    sections: [
      { title: 'Cabeça e cervical', items: [POST('anteriorizacao_cabeca', 'Anteriorização da cabeça'), POST('retificacao_cervical', 'Retificação cervical')] },
      {
        title: 'Ombro e escápula',
        items: [
          POST('alamento', 'Alamento escapular'), POST('abducao_esc', 'Abdução escapular'), POST('aducao_esc', 'Adução escapular'),
          POST('elevacao_esc', 'Elevação escapular'), POST('depressao_esc', 'Depressão escapular'), POST('deslizamento_umero', 'Deslizamento anterior do úmero'),
        ],
      },
      {
        title: 'Coluna',
        items: [
          POST('hipercifose', 'Hipercifose torácica'), POST('retificacao_toracica', 'Retificação torácica'), POST('hiperlordose', 'Hiperlordose lombar'),
          POST('retificacao_lombar', 'Retificação lombar'), POST('escoliose', 'Escoliose'),
        ],
      },
      { title: 'Pelve', items: [POST('desnivel_pelvico', 'Desnivelamento pélvico'), POST('anteversao', 'Anteversão pélvica'), POST('retroversao', 'Retroversão pélvica')] },
      { title: 'Joelho e quadril', items: [POST('valgo', 'Joelho valgo'), POST('varo', 'Joelho varo'), POST('recurvato', 'Joelho recurvato')] },
      { title: 'Pés', items: [POST('pe_pronado', 'Pé pronado'), POST('pe_supinado', 'Pé supinado')] },
      {
        title: 'Devolutiva para o aluno',
        items: [{ id: 'devolutiva', label: 'Texto da devolutiva (o que foi encontrado e como o treino vai trabalhar)', type: 'textarea', rows: 10 }],
      },
    ],
  },
};

export const PROTOCOL_KINDS = Object.entries(PROTOCOLS).filter(([, p]) => !p.studentOnly).map(([k, p]) => [k, p.short]);

/** Texto pronto de uma resposta, para a tela, o Word e o PDF. */
export function answerText(item, v, obs) {
  let t = '';
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) t = '';
  else if (item.type === 'yesno') t = v === true || v === 'sim' ? 'Sim' : v === false || v === 'nao' ? 'Não' : String(v);
  else if (item.type === 'score') t = (SCORE_OPTIONS.find(([k]) => k === String(v)) || [, String(v)])[1];
  else if (Array.isArray(v)) t = v.join(', ');
  else t = String(v);
  if (obs) t = t ? `${t} — ${obs}` : obs;
  return t;
}

// Check-in semestral: as perguntas completas do check-in + um balanço dos 6 meses.
PROTOCOLS.checkin_semestral = {
  title: 'Check-in do semestre',
  short: 'Check-in semestral',
  intro: 'Um balanço dos seus últimos 6 meses de treino. Leva uns 4 minutos.',
  studentOnly: true,
  sections: [
    ...PROTOCOLS.checkin.sections.map((sec) => ({
      ...sec,
      items: sec.items.map((it) => (it.id === 'sessions_done' ? { ...it, label: 'Em média, quantos treinos você fez por semana neste semestre?' }
        : it.id === 'sessions_planned' ? { ...it, label: 'Quantos treinos por semana estavam planejados?' } : it)),
    })),
    {
      title: 'Balanço do semestre',
      items: [
        { id: 'objetivo_atingido', label: 'Você atingiu o objetivo que tinha para estes 6 meses?', type: 'choice', options: ['Sim', 'Em parte', 'Ainda não'] },
        { id: 'satisfacao', label: 'Quão satisfeita(o) você está com o acompanhamento?', type: 'choice', options: ['Muito', 'Satisfeita(o)', 'Pouco'] },
        { id: 'proximo_objetivo', label: 'Qual é o seu objetivo para os próximos 6 meses?', type: 'textarea' },
      ],
    },
  ],
};

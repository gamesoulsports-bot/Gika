// Importação dos dados do "escritório" (painel feito no Hostinger Horizons, banco PocketBase).
// Lê as coleções pela API pública do PocketBase e grava no sistema.
// Idempotente: cada item importado é registrado em import_map e não é importado de novo.
// Senhas vão apenas para o cofre criptografado (nunca ficam em texto aberto).
import { db, audit } from '../db.js';
import { create, HttpError, today } from '../crud.js';
import { addVaultEntry } from '../vault.js';

export const DEFAULT_SOURCE = 'https://treinadoragika.online/hcgi/platform';

const COLLECTIONS = [
  'calendar_events', 'dashboard', 'tarefas', 'reunioes', 'melhorias', 'notas_observacoes', 'rotinas_gestao',
  'marketing_conteudo', 'documentacao_links', 'links_pages', 'personal_checklists', 'personal_checklist_tracking',
  'personal_calendar', 'financeiro_vendas', 'gfit_students', 'gfit_treinos', 'gfittrainer_ideas', 'gfittrainer_dev_notas',
  'gamesoul_orders', 'gamesoul_products', 'gamesoul_files',
];

const WEEKDAYS = [
  ['segunda', 'Segunda-feira'], ['terca', 'Terça-feira'], ['quarta', 'Quarta-feira'], ['quinta', 'Quinta-feira'],
  ['sexta', 'Sexta-feira'], ['sabado', 'Sábado'], ['domingo', 'Domingo'],
];

const EVENT_TYPE = { aula: 'treino', treino: 'treino', 'avaliação': 'avaliacao', avaliacao: 'avaliacao', 'reunião': 'reuniao', reuniao: 'reuniao', lembrete: 'lembrete', compromisso: 'compromisso' };

// Rótulos legíveis para as seções do painel.
const LABELS = {
  metaAnual: 'Meta anual', planejamentoAnual: 'Planejamento anual', planejamento: 'Planejamento', missionOfWeek: 'Missão da semana',
  propositoVisao2026: 'Propósito e visão 2026', metaPorEmpresa: 'Metas por empresa', priorities: 'Prioridades', focoSemana: 'Foco da semana',
  thisWeek: 'Esta semana', cultura: 'Cultura', ecossistema: 'Ecossistema', gika: 'Gika Treinadora', gfit: 'GFIT', gameSoul: 'Game Soul',
  indicadores: 'Indicadores', operacional: 'Operacional', negociosObservacoes: 'Observações por negócio', marketing: 'Marketing',
  checklistMarketing: 'Checklist de marketing', comercial: 'Comercial', financeiro: 'Financeiro', gestaoPessoas: 'Gestão de pessoas',
  bancoIdeias: 'Banco de ideias', reunioes: 'Reuniões', gmail: 'E-mail', checklist: 'Checklist semanal',
};

async function fetchCollection(base, name) {
  const items = [];
  for (let page = 1; page <= 50; page++) {
    const res = await fetch(`${base}/api/collections/${name}/records?perPage=500&page=${page}`, { signal: AbortSignal.timeout(30000) });
    if (res.status === 403 || res.status === 404) return { items, restricted: true };
    if (!res.ok) throw new HttpError(502, `Não foi possível ler "${name}" do escritório (HTTP ${res.status}).`);
    const data = await res.json();
    items.push(...(data.items || []));
    if (page >= (data.totalPages || 1)) break;
  }
  return { items, restricted: false };
}

// Remove recursivamente qualquer campo de senha.
function stripSecrets(v) {
  if (Array.isArray(v)) return v.map(stripSecrets);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (/senha|password|passwd|token|secret/i.test(k)) continue;
      o[k] = stripSecrets(x);
    }
    return o;
  }
  return v;
}

const isEmpty = (v) =>
  v === null || v === undefined || v === '' || (typeof v === 'string' && !v.trim()) ||
  (Array.isArray(v) && v.every(isEmpty)) || (typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(isEmpty));

const human = (k) => LABELS[k] || String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Converte qualquer estrutura do painel em texto legível (Markdown). */
function toMarkdown(v, level = 2) {
  if (isEmpty(v)) return '';
  if (typeof v !== 'object') return String(v).trim() + '\n';
  if (Array.isArray(v)) {
    return v
      .filter((x) => !isEmpty(x))
      .map((x) => {
        if (typeof x !== 'object') return `- ${String(x).trim()}`;
        if ('text' in x || 'title' in x || 'descricao' in x || 'item' in x || 'pauta' in x) {
          const head = x.text ?? x.title ?? x.descricao ?? x.item ?? x.pauta;
          const rest = Object.entries(x).filter(([k, val]) => !['text', 'title', 'descricao', 'item', 'pauta', 'id'].includes(k) && !isEmpty(val));
          const mark = 'done' in x ? (x.done ? '[x] ' : '[ ] ') : '';
          const extra = rest.map(([k, val]) => (k === 'done' ? '' : `${human(k)}: ${typeof val === 'object' ? JSON.stringify(val) : val}`)).filter(Boolean).join(' · ');
          return `- ${mark}${String(head || '').trim()}${extra ? ` — ${extra.replace(/\n+/g, ' ')}` : ''}`;
        }
        return `- ${Object.entries(x).filter(([, val]) => !isEmpty(val)).map(([k, val]) => `${human(k)}: ${typeof val === 'object' ? JSON.stringify(val) : val}`).join(' · ')}`;
      })
      .join('\n') + '\n';
  }
  return Object.entries(v)
    .filter(([, x]) => !isEmpty(x))
    .map(([k, x]) => `${'#'.repeat(Math.min(level, 6))} ${human(k)}\n\n${toMarkdown(x, level + 1)}`)
    .join('\n');
}

const mapped = (key) => db.prepare('SELECT entity, entity_id FROM import_map WHERE source_key = ?').get(key);
const remember = (key, entity, id) => db.prepare('INSERT OR IGNORE INTO import_map (source_key, entity, entity_id) VALUES (?, ?, ?)').run(key, entity, id);

// Empresas do painel antigo -> empresas do sistema.
const BIZ = { gika: 'gika', gikaTrainadora: 'gika', gikaTreinadora: 'gika', gikaPersonal: 'gika', gikaDigital: 'gika', gfit: 'gfit', gameSoul: 'gamesoul', gamesoul: 'gamesoul', outros: 'grupo', pessoal: 'pessoal' };
const BIZ_NAME = { gika: 'Gika Treinadora', gfit: 'GFIT Trainer', gamesoul: 'Game Soul Sports', grupo: 'Grupo', pessoal: 'Pessoal' };
function bizFromName(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('gfit')) return 'gfit';
  if (n.includes('game')) return 'gamesoul';
  if (n.includes('gika') || n.includes('treinadora')) return 'gika';
  return 'grupo';
}
/** "1.290,00" -> 1290 ; "20.000" -> 20000 ; "300" -> 300 ; "" -> null */
export function parseMoney(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let t = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (!t || !/\d/.test(t)) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const MONTHS = { JAN: '01', FEV: '02', MAR: '03', ABR: '04', MAI: '05', JUN: '06', JUL: '07', AGO: '08', SET: '09', OUT: '10', NOV: '11', DEZ: '12' };
/** "NOV/26" -> "2026-11" */
export function monthFromKey(k) {
  const m = /^([A-Z]{3})\/(\d{2,4})$/i.exec(String(k || '').trim());
  if (!m || !MONTHS[m[1].toUpperCase()]) return null;
  return `${m[2].length === 2 ? '20' + m[2] : m[2]}-${MONTHS[m[1].toUpperCase()]}`;
}
/** Usa o dia de "15/11/2026" dentro do mês de competência. */
function dayIn(month, brDate) {
  const d = /^(\d{1,2})\//.exec(String(brDate || ''));
  const day = d ? Math.min(28, Math.max(1, Number(d[1]))) : 10;
  return `${month}-${String(day).padStart(2, '0')}`;
}

function weekStart(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Cria (ou reaproveita) um checklist semanal e grava a marcação de uma semana. */
function upsertChecklist(user, key, name, items) {
  const texts = items.map((i) => String(i?.text || '').trim()).filter(Boolean);
  if (!texts.length) return null;
  const m = mapped(key);
  if (m) return { id: m.entity_id, texts: JSON.parse(db.prepare('SELECT items FROM checklists WHERE id = ?').get(m.entity_id)?.items || '[]'), created: false };
  const row = create('checklists', { name, frequency: 'semanal', items: texts }, user);
  remember(key, 'checklists', row.id);
  return { id: row.id, texts, created: true };
}

function saveRun(checklist, weekKey, items) {
  const done = [];
  for (const it of items) {
    const idx = checklist.texts.indexOf(String(it?.text || '').trim());
    if (it?.done && idx >= 0) done.push(idx);
  }
  if (!done.length) return false;
  const info = db.prepare(
    `INSERT INTO checklist_runs (checklist_id, period_key, done) VALUES (?, ?, ?)
     ON CONFLICT(checklist_id, period_key) DO NOTHING`
  ).run(checklist.id, 'S' + weekStart(weekKey), JSON.stringify(done));
  return info.changes > 0;
}

export async function importEscritorio(user, { source = DEFAULT_SOURCE } = {}) {
  if (!/^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(source)) throw new HttpError(400, 'Endereço de origem inválido.');
  const base = source.replace(/\/+$/, '');
  const health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!health?.ok) throw new HttpError(502, 'Não foi possível conectar ao escritório. Verifique se o endereço ainda está no ar.');

  const report = { agenda: 0, reunioes: 0, checklists: 0, semanas: 0, tarefas: 0, lancamentos: 0, indicadores: 0, metas: 0, ideias: 0, cultura: 0, anotacoes: 0, links: 0, processos: 0, acessos: 0, ignorados: 0, restritas: [], vazias: [] };
  const data = {};
  for (const c of COLLECTIONS) {
    const r = await fetchCollection(base, c);
    if (r.restricted) report.restritas.push(c);
    else if (!r.items.length) report.vazias.push(c);
    data[c] = r.items;
  }

  const tx = db.transaction(() => {
    // 1) Agenda
    for (const e of data.calendar_events) {
      const key = `escritorio:calendar_events:${e.id}`;
      if (mapped(key)) { report.ignorados++; continue; }
      if (!/^\d{4}-\d{2}-\d{2}/.test(e.date || '')) { report.ignorados++; continue; }
      const time = /^\d{2}:\d{2}/.test(e.time || '') ? e.time.slice(0, 5) : '08:00';
      const type = EVENT_TYPE[String(e.type || '').trim().toLowerCase()] || 'compromisso';
      const notes = [e.notes, e.product && `Produto: ${e.product}`, !e.time && 'Horário não informado no escritório.', '[Importado do escritório]'].filter(Boolean).join('\n');
      const row = create('events', { business: 'gika', title: String(e.title || e.type || 'Compromisso').trim(), type, start_at: `${e.date.slice(0, 10)}T${time}`, status: e.done ? 'concluido' : 'pendente', notes }, user);
      remember(key, 'events', row.id);
      report.agenda++;
    }

    const original = data.dashboard.find((d) => d.key === 'main')?.data || data.dashboard[0]?.data || {};
    // Senhas vão somente para o cofre criptografado; o resto do painel é lido sem elas.
    const rawDash = stripSecrets(original);
    if (rawDash.financeiro) rawDash.financeiro.senhas = original.financeiro?.senhas || [];

    const dash = rawDash;
    const pathKey = (...p) => `escritorio:${p.join(':')}`;
    const once = (key, entity, fn) => {
      if (mapped(key)) { report.ignorados++; return null; }
      const row = fn();
      if (row?.id) remember(key, entity, row.id);
      return row;
    };
    const note = (key, business, area, title, content) => {
      const text = typeof content === 'string' ? content.trim() : toMarkdown(content, 3).trim();
      if (!text) return;
      if (once(pathKey('note', key), 'business_notes', () => create('business_notes', { business, area, title: title.slice(0, 290), content: text.slice(0, 19000) }, user))) report.anotacoes++;
    };
    const addKpi = (key, data) => {
      if (once(pathKey('kpi', key), 'business_kpis', () => create('business_kpis', data, user))) report.indicadores++;
    };
    const addLink = (key, business, area, title, url) => {
      const raw = String(url || '').trim();
      if (!raw) return;
      let first = raw.split(/\s+-\s+|\s+/)[0];
      if (!/^https?:\/\//i.test(first)) first = 'https://' + first.replace(/^\/+/, '');
      if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(first)) return;
      if (once(pathKey('link', key), 'links', () => create('links', { business, area, title: String(title || first).trim().slice(0, 290) || first, url: first, notes: raw !== first ? raw : null }, user))) report.links++;
    };
    const addTask = (key, title, done, extra = {}) => {
      title = String(title || '').trim();
      if (!title) return;
      if (once(pathKey('task', key), 'tasks', () => create('tasks', { business: 'grupo', area: 'geral', priority: 'media', ...extra, title: title.slice(0, 290), status: done ? 'concluida' : 'pendente', notes: [extra.notes, '[Importado do escritório]'].filter(Boolean).join('\n') }, user))) report.tarefas++;
    };
    const addGoal = (key, business, horizon, title, extra = {}) => {
      title = String(title || '').replace(/^\s*(\d+\s*[-.)]|[-•▶️]+)\s*/u, '').replace(/[,;]\s*$/, '').trim();
      if (!title) return;
      if (once(pathKey('goal', key), 'goals', () => create('goals', { business, horizon, title: title.slice(0, 290), status: 'aberta', progress: 0, ...extra }, user))) report.metas++;
    };
    const lines = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter((x) => x && !/^[-•\d.)\s]*$/.test(x));
    const year = new Date().getFullYear();

    // 2) Reuniões
    for (const [i, r] of (dash.reunioes?.reunioes || []).entries()) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(r?.data || '')) continue;
      const past = r.data.slice(0, 10) < today();
      if (once(pathKey('reuniao', r.data, i), 'meetings', () => create('meetings', { business: 'grupo', date: r.data.slice(0, 10), title: String(r.pauta || 'Reunião').trim().slice(0, 290) || 'Reunião', status: past ? 'realizada' : 'agendada', notes: String(r.observacoes || '').trim() || null, decisions: String(r.decisoes || '').trim() || null }, user))) report.reunioes++;
    }
    note('reunioes:decisoes', 'grupo', 'estrategia', 'Decisões registradas', dash.reunioes?.decisoes);
    (dash.reunioes?.proximas || []).forEach((p, i) => addTask(`proximas:${i}:${p?.text}`, p?.text && `Próxima reunião: ${p.text}`, false, { notes: p?.note }));

    // 3) Checklists por dia da semana (rotina e marketing) + histórico semanal
    for (const [src, prefix] of [['checklist', 'Rotina'], ['checklistMarketing', 'Marketing']]) {
      const ck = dash[src];
      if (!ck) continue;
      for (const [day, label] of WEEKDAYS) {
        const items = ck[day] || [];
        const cl = upsertChecklist(user, `escritorio:${src}:${day}`, `${prefix} — ${label}`, items);
        if (!cl) continue;
        if (cl.created) report.checklists++;
        if (ck.currentWeekKey && saveRun(cl, ck.currentWeekKey, items)) report.semanas++;
        for (const [week, h] of Object.entries(ck.history || {})) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(week) && saveRun(cl, week, h?.items?.[day] || [])) report.semanas++;
        }
      }
    }
    if (dash.checklist?.monthlyTracking) note('checklist:monthly', 'grupo', 'operacional', 'Acompanhamento mensal da rotina', dash.checklist.monthlyTracking);

    // 4) Semana / foco
    (dash.thisWeek || []).forEach((it, i) => addTask(`thisWeek:${i}:${it?.text}`, it?.text, it?.done, { notes: it?.note }));
    (dash.focoSemana || []).forEach((it, i) => addTask(`focoSemana:${i}:${it?.text}`, it?.text, it?.done, { notes: 'Foco da semana' }));

    // 5) Marketing por empresa/área
    for (const [area, v] of Object.entries(dash.marketing || {})) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const business = BIZ[area] || 'grupo';
      const name = BIZ_NAME[business] && business !== 'grupo' ? BIZ_NAME[business] : human(area);
      (v.items || []).forEach((it, i) => addTask(`mkt:${area}:${i}:${it?.text}`, it?.text, it?.done, { business, area: 'marketing' }));
      const ckTexts = (v.checklist || []).filter((x) => String(x?.text || '').trim());
      if (ckTexts.length) {
        const cl = upsertChecklist(user, `escritorio:mktchecklist:${area}`, `Marketing — ${name}`, ckTexts);
        if (cl?.created) {
          db.prepare('UPDATE checklists SET business = ? WHERE id = ?').run(business, cl.id);
          report.checklists++;
        }
      }
      [...(v.links || []), ...(v.ferramentas?.links || [])].forEach((l, i) => addLink(`mkt:${area}:${i}:${l?.url}`, business, 'marketing', l?.title, l?.url));
      const parts = [
        v.observacao && `${v.observacao}`,
        v.notes && `Anotações:\n${v.notes}`,
        v.ferramentas?.notes && `Ferramentas:\n${v.ferramentas.notes}`,
        v.fluxograma?.notes && `Fluxograma:\n${v.fluxograma.notes}`,
        v.operacao?.notes && `Operação:\n${v.operacao.notes}`,
        (v.operacao?.items || []).some((x) => x?.text) && `Itens de operação:\n${toMarkdown(v.operacao.items)}`,
      ].filter((x) => x && String(x).trim());
      note(`mkt:${area}`, business, area === 'comercial' ? 'comercial' : area === 'financeiro' ? 'financeiro' : 'marketing', `Marketing — ${name}`, parts.join('\n\n'));
      // Funil de vendas (venda, pós-venda, cancelamento) vira processo com etapas.
      if (business !== 'grupo') {
        for (const [stage, sv] of Object.entries(v.vendas || {})) {
          const steps = (Array.isArray(sv?.items) ? sv.items : []).map((x) => String(x?.label || x?.text || '').trim()).filter(Boolean);
          if (!steps.length) continue;
          if (once(pathKey('processo', area, stage), 'processes', () => create('processes', { business, name: `${stage} — ${name}`, objective: String(sv.notes || '').trim() || `Etapas de ${stage.toLowerCase()} da ${name}.`, steps, owner: 'Gika', status: 'ativo' }, user))) report.processos++;
        }
      }
    }
    if (Array.isArray(dash.marketing?.links)) dash.marketing.links.forEach((l, i) => addLink(`mkt:links:${i}:${l?.url}`, 'grupo', 'marketing', l?.title, l?.url));
    note('mkt:fluxograma', 'grupo', 'marketing', 'Fluxograma de marketing', dash.marketing?.fluxogramaNotes);

    // 6) Financeiro
    const fin = dash.financeiro || {};
    const months = Object.keys(fin.byMonth || {});
    const addFin = (key, data) => {
      if (once(pathKey('fin', key), 'finance_entries', () => create('finance_entries', { category: 'outros', notes: '[Importado do escritório]', ...data }, user))) report.lancamentos++;
    };
    for (const mk of months) {
      const month = monthFromKey(mk);
      if (!month) continue;
      const m = fin.byMonth[mk] || {};
      (m.despesas || []).forEach((d, i) => {
        if (!String(d?.descricao || '').trim()) return;
        const amount = parseMoney(d.valor);
        addFin(`${mk}:despesa:${i}:${d.descricao}`, { business: 'grupo', kind: 'despesa', category: 'fixa', recurring: true, description: d.descricao.trim(), amount: amount ?? 0, due_date: dayIn(month, d.dataPagamento), paid: !!d.pago, notes: amount == null ? 'Valor não informado no escritório. [Importado do escritório]' : '[Importado do escritório]' });
      });
      (m.despesasFixasPessoais || []).forEach((d, i) => {
        if (!String(d?.descricao || '').trim()) return;
        addFin(`${mk}:pessoal:${i}:${d.descricao}`, { business: 'pessoal', kind: 'despesa', category: 'pessoal', recurring: true, description: d.descricao.trim(), amount: parseMoney(d.valor) ?? 0, due_date: dayIn(month, d.dataPagamento), paid: !!d.pago });
      });
      let receitaMes = 0;
      (m.negocios || []).forEach((n, i) => {
        const biz = bizFromName(n?.nome);
        const receita = parseMoney(n?.receita);
        const custos = parseMoney(n?.custos);
        if (receita) {
          receitaMes += receita;
          addFin(`${mk}:receita:${i}:${n.nome}`, { business: biz, kind: 'receita', category: 'vendas', description: `Faturamento ${n.nome}`, amount: receita, due_date: `${month}-28`, paid: true });
        }
        if (custos) addFin(`${mk}:custos:${i}:${n.nome}`, { business: biz, kind: 'despesa', category: 'variavel', description: `Custos ${n.nome}`, amount: custos, due_date: `${month}-28`, paid: true });
        const vendas = parseMoney(n?.vendas);
        if (vendas) addKpi(`${mk}:vendas:${n.nome}`, { business: biz, month, metric: `Vendas — ${n.nome}`, value: vendas });
      });
      const meta = parseMoney(m.metaFaturamento);
      if (meta || receitaMes) addKpi(`${mk}:faturamento`, { business: 'grupo', month, metric: 'Faturamento', value: receitaMes || null, target: meta, unit: 'R$' });
    }
    for (const [mk, c] of Object.entries(fin.controleByBiz?.pessoal || {})) {
      const month = monthFromKey(mk);
      if (!month) continue;
      const groups = [['pf', 'pessoal', 'despesa', 'pessoal', 'Despesa pessoal (PF)'], ['pj', 'grupo', 'despesa', 'impostos', 'Despesa PJ'], ['renda', 'pessoal', 'receita', 'outros', 'Renda'], ['parcelas', 'pessoal', 'despesa', 'pessoal', 'Parcela']];
      for (const [g, business, kind, category, label] of groups) {
        (c?.[g] || []).forEach((x, i) => {
          const desc = String(x?.item || x?.descricao || '').trim();
          if (!desc) return;
          const day = /^\d{1,2}$/.test(String(x?.dia || '').trim()) ? String(Math.min(28, Number(x.dia))).padStart(2, '0') : '10';
          addFin(`controle:${mk}:${g}:${x?.id || i}`, { business, kind, category, description: desc, amount: parseMoney(x?.valor) ?? 0, due_date: `${month}-${day}`, paid: false, notes: `${label} — controle pessoal. [Importado do escritório]` });
        });
      }
    }
    for (const [area, list] of Object.entries(fin.linksByArea || {})) {
      (list || []).forEach((l, i) => addLink(`fin:${area}:${i}:${l?.url}`, BIZ[area] || 'grupo', 'operacional', l?.title, l?.url));
    }
    (fin.links || []).forEach((l, i) => addLink(`fin:links:${i}:${l?.url}`, 'grupo', 'financeiro', l?.title, l?.url));
    for (const [i, sx] of (fin.senhas || []).entries()) {
      const title = String(sx?.servico || '').trim();
      const secret = String(sx?.senha || '');
      if (!title && !secret && !String(sx?.login || '').trim()) continue;
      const key = pathKey('vault', i, title);
      if (mapped(key)) continue;
      const id = addVaultEntry({ business: 'grupo', area: 'Financeiro', title: title || 'Acesso sem nome', login: String(sx?.login || '').trim() || null, url: /^https?:\/\//i.test(sx?.url || '') ? sx.url : null, secret: secret || null, notes: [sx?.observacao, sx?.url && !/^https?:\/\//i.test(sx.url) ? `Endereço: ${sx.url}` : null].filter(Boolean).join('\n') || null });
      remember(key, 'vault', id);
      report.acessos++;
    }
    note('fin:geral', 'grupo', 'financeiro', 'Resumo financeiro do escritório', [
      fin.metaFaturamento && `Meta de faturamento: R$ ${fin.metaFaturamento}`,
      fin.faturamentoAtual && `Faturamento atual: R$ ${fin.faturamentoAtual}`,
      fin.despesa && `Despesa prevista: R$ ${fin.despesa}`,
      fin.alunosAtivos && `Alunos ativos: ${fin.alunosAtivos}`,
      fin.pedidoGameSoul && `Pedido Game Soul: ${fin.pedidoGameSoul}`,
    ].filter(Boolean).join('\n'));

    // 7) Indicadores por empresa (mês atual)
    const curMonth = today().slice(0, 7);
    for (const [bk, vals] of Object.entries(dash.indicadores || {})) {
      for (const [metric, val] of Object.entries(vals || {})) {
        if (isEmpty(val)) continue;
        const n = parseMoney(val);
        addKpi(`ind:${bk}:${metric}:${curMonth}`, { business: BIZ[bk] || 'grupo', month: curMonth, metric: human(metric), value: n, notes: n == null ? String(val) : null });
      }
    }

    // 8) Metas e planejamento
    for (const [bk, txt] of Object.entries(dash.metaPorEmpresa || {})) lines(txt).forEach((l, i) => addGoal(`metaEmpresa:${bk}:${i}:${l}`, BIZ[bk] || 'grupo', 'ano', l, { due_date: `${year}-12-31` }));
    const HZ = { semana: 'semana', mes: 'mes', trimestre: 'trimestre', semestral: 'semestre', semestre: 'semestre', anual: 'ano', ano: 'ano' };
    for (const [h, list] of Object.entries(dash.planejamento || {})) (Array.isArray(list) ? list : lines(list)).forEach((l, i) => addGoal(`plan:${h}:${i}:${l}`, 'grupo', HZ[h] || 'mes', l));
    for (const [h, txt] of Object.entries(dash.planejamentoAnual || {})) (Array.isArray(txt) ? txt : lines(txt)).forEach((l, i) => addGoal(`planAnual:${h}:${i}:${l}`, 'grupo', HZ[h] || 'ano', l));
    lines(typeof dash.metaAnual === 'string' ? dash.metaAnual : '').forEach((l, i) => addGoal(`metaAnual:${i}:${l}`, 'grupo', 'ano', l, { due_date: `${year}-12-31` }));
    lines(typeof dash.missionOfWeek === 'string' ? dash.missionOfWeek : '').forEach((l, i) => addGoal(`mission:${i}:${l}`, 'grupo', 'semana', l));
    (dash.priorities || []).forEach((p, i) => addGoal(`prio:${i}:${p?.text}`, 'grupo', 'mes', p?.text, { status: p?.done ? 'concluida' : 'aberta', progress: p?.done ? 100 : 0 }));
    if (typeof dash.metaAnual === 'object') note('metaAnual', 'grupo', 'estrategia', 'Meta anual', dash.metaAnual);
    if (typeof dash.missionOfWeek === 'object') note('mission', 'grupo', 'estrategia', 'Missão da semana', dash.missionOfWeek);

    // 9) Banco de ideias
    const IDEA = { conteudo: 'conteudo', novosNegocios: 'novos_negocios', produto: 'produto' };
    for (const [cat, txt] of Object.entries(dash.bancoIdeias || {})) {
      const ls = typeof txt === 'string' ? (/^\s*[-•]/m.test(txt) ? txt.split(/\n\s*(?=[-•])/).map((x) => x.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean) : [txt.trim()].filter(Boolean)) : [];
      ls.forEach((l, i) => {
        const [first, ...rest] = l.split('\n');
        if (once(pathKey('ideia', cat, i, first.slice(0, 60)), 'ideas', () => create('ideas', { business: 'grupo', category: IDEA[cat] || 'outro', title: first.trim().slice(0, 290), description: [first.length > 290 ? first : null, rest.join('\n').trim()].filter(Boolean).join('\n') || null, status: 'nova' }, user))) report.ideias++;
      });
    }

    // 10) Cultura e gestão de pessoas
    const CULT = { missao: ['missao', 'Missão'], visao: ['visao', 'Visão'], valores: ['valores', 'Valores'], comunicacao: ['comunicacao', 'Como nos comunicamos'], manual: ['manual', 'Manual de cultura'] };
    let pos = 0;
    const addCulture = (key, section, title, content) => {
      const text = String(content || '').trim();
      if (!text) return;
      if (once(pathKey('cultura', key), 'culture_items', () => create('culture_items', { business: 'grupo', section, title: title.slice(0, 290), content: text.slice(0, 19000), position: pos++ }, user))) report.cultura++;
    };
    for (const [k, v] of Object.entries(dash.cultura || {})) {
      const [section, title] = CULT[k] || ['outro', human(k)];
      const content = [v?.observacao, (v?.items || []).length ? toMarkdown(v.items) : '', ...(v?.links || []).filter((l) => l?.url).map((l) => `${l.title || 'Link'}: ${l.url}`)].filter((x) => x && String(x).trim()).join('\n\n');
      addCulture(k, section, title, typeof v === 'string' ? v : content);
    }
    if (typeof dash.propositoVisao2026 === 'string' || (dash.propositoVisao2026 && !isEmpty(dash.propositoVisao2026))) addCulture('proposito2026', 'proposito', 'Propósito e visão 2026', typeof dash.propositoVisao2026 === 'string' ? dash.propositoVisao2026 : toMarkdown(dash.propositoVisao2026));
    const gp = dash.gestaoPessoas || {};
    addCulture('gp:informacoes', 'gestao', 'Gestão de pessoas — informações', gp.informacoes);
    addCulture('gp:notas', 'gestao', 'Critérios para a equipe', gp.notas);
    (gp.subtitulos || []).forEach((x, i) => addCulture(`gp:sub:${i}`, 'gestao', String(x?.titulo || `Tópico ${i + 1}`).trim(), x?.conteudo));

    // 11) Ecossistema, portfólio e modelo de negócio
    const eco = dash.ecossistema || {};
    note('eco:caixas', 'grupo', 'estrategia', 'Ecossistema — frentes de negócio', (eco.caixas || []).map((c) => `${c.titulo}${c.tag ? ` (${c.tag})` : ''}\n${c.desc || ''}`).join('\n\n'));
    note('eco:conexao', 'grupo', 'estrategia', 'Ecossistema — como as empresas se conectam', (eco.conexao || []).map((c) => `${c.label}: ${c.desc || ''}`).join('\n'));
    const ECO_LABEL = { canalAquisicao: 'Canal de aquisição', cliente: 'Cliente', comoGanha: 'Como ganha dinheiro', metaMensal: 'Meta mensal', oQueVende: 'O que vende', funcao: 'Função', principalCliente: 'Principal cliente', promessa: 'Promessa' };
    const kv = (o) => Object.entries(o || {}).filter(([, x]) => !isEmpty(x)).map(([k, x]) => `${ECO_LABEL[k] || human(k)}: ${typeof x === 'object' ? JSON.stringify(x) : x}`).join('\n');
    for (const [bk, v] of Object.entries(eco.negocios || {})) note(`eco:negocio:${bk}`, BIZ[bk] || 'grupo', 'comercial', `Modelo de negócio — ${human(bk)}`, kv(v));
    for (const [bk, v] of Object.entries(eco.portfolio || {})) note(`eco:portfolio:${bk}`, BIZ[bk] || 'grupo', 'estrategia', `Portfólio — ${human(bk)}`, kv(v));
    note('eco:prioridades', 'grupo', 'estrategia', 'Prioridades do ecossistema', kv(eco.prioridades));

    // 12) Painéis de cada empresa, operacional e observações
    const AREA = { comercial: 'comercial', financeiro: 'financeiro', marketing: 'marketing', produto: 'produto', produtos: 'produto', alunos: 'operacional', conteudo: 'marketing' };
    for (const [bk, src] of [['gfit', dash.gfit], ['gamesoul', dash.gameSoul], ['gika', dash.gika]]) {
      for (const [k, v] of Object.entries(src || {})) {
        note(`painel:${bk}:${k}`, bk, AREA[k] || 'geral', `${BIZ_NAME[bk]} — ${human(k)}`, typeof v === 'object' ? kv(v) : v);
      }
    }
    for (const [bk, v] of Object.entries(dash.operacional || {})) note(`operacional:${bk}`, BIZ[bk] || 'grupo', 'operacional', `Operacional — ${BIZ_NAME[BIZ[bk]] || human(bk)}`, [v?.observacao, v?.notes].filter((x) => x && String(x).trim()).join('\n\n'));
    for (const [bk, v] of Object.entries(dash.negociosObservacoes || {})) note(`obs:${bk}`, BIZ[bk] || 'grupo', 'estrategia', `Observações — ${BIZ_NAME[BIZ[bk]] || human(bk)}`, v);
    for (const [i, f] of (dash.comercial?.folders || []).entries()) {
      note(`comercial:${f?.id || i}`, bizFromName(f?.name), 'comercial', `Comercial — ${f?.name || 'Pasta'}`, [f?.notes, (f?.items || []).length ? toMarkdown(f.items) : ''].filter((x) => x && String(x).trim()).join('\n\n'));
    }
    (dash.comercial?.links || []).forEach((l, i) => addLink(`comercial:${i}:${l?.url}`, 'grupo', 'comercial', l?.title, l?.url));
    note('gmail', 'grupo', 'geral', 'E-mail', dash.gmail);

    // 13) Qualquer seção nova do painel que não foi mapeada acima
    const KNOWN = new Set(['reunioes', 'checklist', 'checklistMarketing', 'thisWeek', 'focoSemana', 'marketing', 'financeiro', 'indicadores', 'metaPorEmpresa', 'planejamento', 'planejamentoAnual', 'metaAnual', 'missionOfWeek', 'priorities', 'bancoIdeias', 'cultura', 'propositoVisao2026', 'gestaoPessoas', 'ecossistema', 'gfit', 'gameSoul', 'gika', 'operacional', 'negociosObservacoes', 'comercial', 'gmail']);
    for (const [k, v] of Object.entries(dash)) if (!KNOWN.has(k)) note(`extra:${k}`, 'grupo', 'geral', `Escritório — ${human(k)}`, v);

    // 14) Outras coleções com dados (se forem liberadas no futuro)
    for (const c of COLLECTIONS.filter((x) => !['calendar_events', 'dashboard'].includes(x) && data[x].length)) {
      const clean = stripSecrets(data[c]).map(({ collectionId, collectionName, ...r }) => r);
      note(`collection:${c}`, 'grupo', 'geral', `Escritório — ${human(c)}`, toMarkdown(clean, 2));
    }
  });
  tx();
  audit({ user, entity: 'import', action: 'import', summary: `Importação do escritório: ${report.agenda} compromissos, ${report.reunioes} reuniões, ${report.lancamentos} lançamentos, ${report.metas} metas, ${report.tarefas} tarefas, ${report.checklists} checklists, ${report.anotacoes} anotações, ${report.links} links, ${report.acessos} acessos` });
  return report;
}

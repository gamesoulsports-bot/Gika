// Página inicial (CEO 360): as empresas lado a lado, o que pede atenção, mensagens prontas e a busca geral.
// Só leitura: nada aqui grava no banco.
import { db } from './db.js';
import { today } from './crud.js';
import { canAccess, canSeeBusiness } from './auth.js';
import { BUSINESSES } from '../shared/schema.js';
import { addDays, pendencies } from './metrics.js';
import { billingBoard } from './student-billing.js';
import { migrateFocus } from './focus.js';

const COMPANIES = ['gika', 'gfit', 'gamesoul'];
const round = (v) => Math.round((Number(v) || 0) * 100) / 100;
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const join = (l) => (l.length > 3 ? `${l.slice(0, 3).join(', ')} e mais ${l.length - 3}` : l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] || '');
const isTest = (n) => /\bteste?\b/i.test(String(n || ''));

export function homeData(user) {
  const t = today();
  const month = t.slice(0, 7);
  const fin = canAccess(user, 'financeiro');
  const inGroup = ['grupo', ...COMPANIES].filter((b) => canSeeBusiness(user, b));
  const out = { today: t, month, companies: [], pending: [], messages: [], totals: null };
  if (!inGroup.length) return out;
  const marks = inGroup.map(() => '?').join(',');
  const sums = fin
    ? db.prepare(`SELECT business, SUM(CASE WHEN kind='receita' THEN amount ELSE 0 END) receitas, SUM(CASE WHEN kind='despesa' THEN amount ELSE 0 END) despesas
        FROM finance_entries WHERE substr(due_date,1,7) = ? AND business IN (${marks}) GROUP BY business`).all(month, ...inGroup)
    : [];
  const late = fin
    ? db.prepare(`SELECT business, COUNT(*) n, SUM(amount) total FROM finance_entries WHERE kind='despesa' AND (paid = 0 OR paid IS NULL) AND amount > 0 AND due_date < ? AND business IN (${marks}) GROUP BY business`).all(t, ...inGroup)
    : [];
  const lateOf = (b) => late.find((x) => x.business === b);
  if (fin) {
    const s = (k) => round(sums.reduce((a, x) => a + x[k], 0));
    out.totals = { receitas: s('receitas'), despesas: s('despesas'), resultado: round(s('receitas') - s('despesas')), vencidas: round(late.reduce((a, x) => a + x.total, 0)), vencidas_n: late.reduce((a, x) => a + x.n, 0) };
  }

  const add = (key, business, title, detail, link, action) => out.pending.push({ key, business, title, detail, link, action });
  for (const b of inGroup) {
    const l = lateOf(b);
    if (l) add(`contas:${b}:${t}`, b, plural(l.n, 'conta vencida', 'contas vencidas') + (b === 'grupo' ? ' do Grupo' : ''), brl(l.total), `/financeiro?empresa=${b}${b === 'grupo' ? '' : '&so=1'}`, 'Ver contas');
  }

  const company = (key, path, facts, notes) => {
    const x = sums.find((s) => s.business === key) || { receitas: 0, despesas: 0 };
    const l = lateOf(key);
    out.companies.push({
      key, path, facts,
      finance: fin ? { receitas: round(x.receitas), despesas: round(x.despesas), resultado: round(x.receitas - x.despesas) } : null,
      notes: [l && plural(l.n, 'conta vencida', 'contas vencidas'), ...notes].filter(Boolean),
    });
  };

  if (canSeeBusiness(user, 'gika') && canAccess(user, 'dashboard')) {
    const p = pendencies();
    const active = db.prepare("SELECT COUNT(*) c FROM students WHERE status = 'ativo'").get().c;
    const students = canAccess(user, 'alunos');
    const ren = p.renewals;
    const drafts = p.plansToUpdate.filter((x) => ['rascunho', 'revisao'].includes(x.status));
    company('gika', '/gika', [['Alunos ativos', active]], [ren.length && plural(ren.length, 'renovação próxima', 'renovações próximas'), drafts.length && plural(drafts.length, 'treino em montagem', 'treinos em montagem')]);
    if (students && ren.length) add(`renov:${ren.map((r) => r.id + r.contract_end_date).join(',')}`, 'gika', `Renovar ${join(ren.map((r) => first(r.full_name)))}`, ren.length === 1 ? `contrato até ${dm(ren[0].contract_end_date)}` : `contratos a partir de ${dm(ren[0].contract_end_date)}`, '/alunos', 'Ver alunos');
    if (canAccess(user, 'treinamentos') && drafts.length) add(`treinos:${drafts.map((d) => d.id).join(',')}`, 'gika', `Terminar ${drafts.length === 1 ? 'o treino' : 'os treinos'} de ${join(drafts.map((d) => first(d.full_name)))}`, 'em montagem', '/treinamentos', 'Abrir treinos');
    if (students) {
      const info = db.prepare('SELECT phone FROM students WHERE id = ?');
      for (const r of ren) {
        if (isTest(r.full_name)) continue;
        const past = r.contract_end_date < t;
        out.messages.push({
          key: `msg:renov:${r.id}:${r.contract_end_date}`, business: 'gika', kind: 'Renovação', name: r.full_name, student_id: r.id, phone: info.get(r.id)?.phone || null,
          text: `Oi, ${first(r.full_name)}! Tudo bem? Seu plano ${past ? 'terminou em' : 'vai até'} ${dm(r.contract_end_date)}. Vamos continuar? Me avisa que eu já deixo tudo organizado para você.`,
        });
      }
      if (fin) {
        for (const c of billingBoard(t, 3)) {
          if (!['vencido', 'vencendo'].includes(c.situation) || c.status !== 'ativo' || isTest(c.full_name)) continue;
          out.messages.push({
            key: `msg:cobr:${c.entry_id}`, business: 'gika', kind: c.days < 0 ? 'Mensalidade vencida' : 'Lembrete de mensalidade', name: c.full_name, student_id: c.student_id, phone: c.phone || null,
            text: `Oi, ${first(c.full_name)}! Passando para lembrar da mensalidade de ${brl(c.amount)}, ${c.days < 0 ? `que venceu em ${dm(c.due_date)}` : c.days === 0 ? 'que vence hoje' : `que vence em ${dm(c.due_date)}`}. Qualquer dúvida, me chama. Obrigada!`,
          });
        }
      }
    }
  }

  if (canSeeBusiness(user, 'gfit') && canAccess(user, 'gfit')) {
    const n = (s) => db.prepare('SELECT COUNT(*) c FROM gfit_customers WHERE status = ?').get(s).c;
    const trial = n('trial');
    const paying = n('ativo');
    const overdue = n('inadimplente');
    company('gfit', '/gfit', [['Assinantes', paying], ['Em teste', trial]], [overdue && plural(overdue, 'assinante em atraso', 'assinantes em atraso')]);
    if (trial && canAccess(user, 'gfit_clientes')) add(`trial:${trial}`, 'gfit', 'Falar com os personais em teste', plural(trial, 'pessoa', 'pessoas'), '/gfit-assinantes', 'Ver lista');
  }

  if (canSeeBusiness(user, 'gamesoul') && canAccess(user, 'gamesoul')) {
    const orders = db.prepare("SELECT COUNT(*) c FROM gs_orders WHERE substr(date,1,7) = ? AND status NOT IN ('cancelado','devolvido')").get(month).c;
    const ship = db.prepare("SELECT customer FROM gs_orders WHERE status IN ('novo','pago') ORDER BY date").all();
    const low = db.prepare("SELECT id, name, stock FROM gs_products WHERE status = 'ativo' AND COALESCE(stock,0) <= COALESCE(min_stock,0) ORDER BY stock").all();
    company('gamesoul', '/gamesoul', [['Pedidos no mês', orders], ['A enviar', ship.length]], [low.length && plural(low.length, 'produto no estoque mínimo', 'produtos no estoque mínimo')]);
    if (ship.length && canAccess(user, 'gs_pedidos')) add(`enviar:${ship.length}:${t}`, 'gamesoul', `Enviar ${plural(ship.length, 'pedido', 'pedidos')}`, join(ship.map((x) => first(x.customer))), '/gamesoul-pedidos', 'Ver pedidos');
    if (low.length && canAccess(user, 'gs_produtos')) add(`estoque:${low.map((x) => `${x.id}-${x.stock}`).join(',')}`, 'gamesoul', `Repor ${plural(low.length, 'produto', 'produtos')}`, 'estoque mínimo', '/gamesoul-produtos', 'Ver estoque');
  }

  migrateFocus();
  const hidden = new Set(db.prepare('SELECT key FROM hidden_pending WHERE user_id = ?').all(user.id).map((x) => x.key));
  out.pending = out.pending.map((x) => ({ ...x, key: x.key.slice(0, 400) })).filter((x) => !hidden.has(x.key));
  out.messages = out.messages.filter((x) => !hidden.has(x.key));
  return out;
}

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Busca geral: alunos, pedidos, produtos, contas, assinantes e documentos, conforme as permissões de quem busca. */
export function searchAll(user, q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (norm(q).trim().length < 2) return [];
  const hit = (...v) => { const s = norm(v.filter(Boolean).join(' ')); return words.every((w) => s.includes(w)); };
  const out = [];
  const take = (kind, rows, map) => rows.slice(0, 6).forEach((r) => out.push({ kind, ...map(r) }));
  const biz = (b) => canSeeBusiness(user, b);
  const label = (b) => BUSINESSES.find((x) => x[0] === b)?.[1] || b;
  if (biz('gika') && canAccess(user, 'alunos')) take('Aluno', db.prepare("SELECT id, full_name, partner_name, status FROM students WHERE status <> 'arquivado' ORDER BY full_name").all().filter((r) => hit(r.full_name, r.partner_name)), (r) => ({ title: r.full_name, detail: r.status, link: `/alunos/${r.id}` }));
  if (biz('gamesoul') && canAccess(user, 'gs_pedidos')) take('Pedido', db.prepare('SELECT o.id, o.customer, o.date, o.total, o.tracking, p.name product FROM gs_orders o LEFT JOIN gs_products p ON p.id = o.product_id ORDER BY o.date DESC').all().filter((r) => hit(r.customer, r.product, r.tracking)), (r) => ({ title: r.customer, detail: `${dm(r.date)} · ${brl(r.total)} · ${r.product || ''}`, link: '/gamesoul-pedidos' }));
  if (biz('gamesoul') && canAccess(user, 'gs_produtos')) take('Produto', db.prepare('SELECT id, name, sku, stock FROM gs_products ORDER BY name').all().filter((r) => hit(r.name, r.sku)), (r) => ({ title: r.name, detail: `estoque ${r.stock ?? 0}`, link: '/gamesoul-produtos' }));
  if (canAccess(user, 'financeiro')) take('Conta', db.prepare('SELECT id, business, description, amount, due_date, paid FROM finance_entries ORDER BY due_date DESC').all().filter((r) => biz(r.business) && hit(r.description)), (r) => ({ title: r.description, detail: `${label(r.business)} · ${dm(r.due_date)}/${r.due_date.slice(0, 4)} · ${brl(r.amount)}${r.paid ? ' · pago' : ''}`, link: `/financeiro?empresa=${r.business}` }));
  if (biz('gfit') && canAccess(user, 'gfit_clientes')) take('Personal GFIT', db.prepare('SELECT id, name, email FROM gfit_customers ORDER BY name').all().filter((r) => hit(r.name, r.email)), (r) => ({ title: r.name, detail: r.email || '', link: '/gfit-assinantes' }));
  if (user.role === 'admin' && canAccess(user, 'documentos')) take('Documento', db.prepare('SELECT id, title FROM documents ORDER BY id DESC').all().filter((r) => hit(r.title)), (r) => ({ title: r.title, detail: '', link: '/documentos' }));
  return out;
}

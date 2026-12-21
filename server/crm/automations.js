// CRM Grupo G3 — automações e notificações (cada empresa liga/desliga e ajusta os prazos).
// Regra de ouro: automação cria TAREFA e AVISO para a equipe. Mensagem para o cliente só sai em dois casos
// permitidos pela Meta: (1) boas-vindas dentro da janela de 24 h aberta pelo próprio cliente;
// (2) modelo APROVADO pela Meta, para contatos com consentimento registrado.
import { db, audit } from '../db.js';
import { HttpError } from '../errors.js';
import { notify } from '../notifications.js';
import { AUTOMATIONS, CRM_BUSINESSES } from '../../shared/crm.js';
import { assertBiz, crmEvents, createTask, localNow, localToday } from './service.js';
import { sendAutoText, sendTemplateAuto, botActive } from './whatsapp.js';

const parseJson = (s, def) => { try { return s ? JSON.parse(s) : def; } catch { return def; } };
const SYSTEM = { id: null, name: 'Automação do CRM', businesses: null };
const DEF = Object.fromEntries(AUTOMATIONS.map((a) => [a.kind, a]));

export function getAutomation(business, kind) {
  const r = db.prepare('SELECT * FROM crm_automations WHERE business = ? AND kind = ?').get(business, kind);
  const defaults = Object.fromEntries((DEF[kind]?.params || []).map((p) => [p.name, p.def]));
  return { business, kind, enabled: !!r?.enabled, params: { ...defaults, ...parseJson(r?.params, {}) }, last_run_at: r?.last_run_at || null };
}
export function listAutomations(user, business) {
  assertBiz(user, business);
  return {
    items: AUTOMATIONS.map((a) => ({ ...a, ...getAutomation(business, a.kind) })),
    log: db.prepare('SELECT * FROM crm_automation_log WHERE business = ? ORDER BY id DESC LIMIT 60').all(business),
  };
}
export function saveAutomation(user, business, kind, body) {
  assertBiz(user, business);
  const def = DEF[kind];
  if (!def) throw new HttpError(404, 'Automação não encontrada.');
  const cur = getAutomation(business, kind);
  const params = { ...cur.params };
  for (const p of def.params) {
    if (body.params?.[p.name] === undefined) continue;
    const v = body.params[p.name];
    if (p.type === 'textarea' || p.type === 'template') params[p.name] = String(v || '').slice(0, p.type === 'template' ? 200 : 1000);
    else {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 1 || n > 365) throw new HttpError(400, `${p.label}: informe um número entre 1 e 365.`);
      params[p.name] = Math.round(n);
    }
  }
  const enabled = body.enabled === undefined ? cur.enabled : !!body.enabled;
  if (enabled && kind === 'boas_vindas' && !String(params.text || '').trim()) throw new HttpError(400, 'Escreva o texto da mensagem de boas-vindas antes de ligar.');
  if (params.template && !db.prepare("SELECT 1 FROM crm_wa_templates WHERE business = ? AND name = ? AND status = 'APPROVED'").get(business, params.template)) {
    throw new HttpError(400, 'O modelo escolhido não está aprovado pela Meta (sincronize os modelos em WhatsApp).');
  }
  db.prepare(`INSERT INTO crm_automations (business, kind, enabled, params) VALUES (?, ?, ?, ?)
    ON CONFLICT(business, kind) DO UPDATE SET enabled = excluded.enabled, params = excluded.params`).run(business, kind, enabled ? 1 : 0, JSON.stringify(params));
  audit({ user, entity: 'crm_automations', action: 'update', summary: `Automação "${def.label}" (${business}) ${enabled ? 'ligada' : 'desligada'}` });
  return listAutomations(user, business);
}
const logRun = (business, kind, summary) => db.prepare('INSERT INTO crm_automation_log (business, kind, summary) VALUES (?, ?, ?)').run(business, kind, summary);

/** Quem recebe os avisos de uma empresa: administradores e gestores com acesso a ela. */
export function managersOf(business) {
  return db.prepare(`SELECT id, role, businesses, crm_profile FROM users WHERE active = 1 AND (role = 'admin' OR crm_profile = 'gestor')`).all()
    .filter((u) => u.role === 'admin' || !parseJson(u.businesses, null)?.length || parseJson(u.businesses, []).includes(business)).map((u) => u.id);
}

// ---------- Lead novo (cadastro manual ou WhatsApp) ----------
crmEvents.on('lead', (ev) => {
  try {
    if (!CRM_BUSINESSES.includes(ev.business)) return;
    if (getAutomation(ev.business, 'novo_lead').enabled) {
      const c = db.prepare('SELECT full_name FROM crm_contacts WHERE id = ?').get(ev.contact_id);
      const owner = db.prepare('SELECT owner_id FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(ev.contact_id, ev.business)?.owner_id;
      const ids = [...new Set([...managersOf(ev.business), ...(owner ? [owner] : [])])].filter((id) => id !== ev.user?.id);
      notify({ userIds: ids, kind: 'crm', title: `Novo lead (${ev.business === 'gika' ? 'Gika' : ev.business === 'gfit' ? 'GFIT' : 'Game Soul'}): ${c?.full_name || ''}`, body: ev.via === 'whatsapp' ? 'Chegou pelo WhatsApp.' : 'Cadastrado no CRM.', link: ev.conversation_id ? `/g3-whatsapp?c=${ev.conversation_id}` : `/g3-contatos?id=${ev.contact_id}`, dedupe: `crm-lead-${ev.business}-${ev.contact_id}` });
    }
    const welcome = getAutomation(ev.business, 'boas_vindas');
    // Com o robô de atendimento ligado no número, ele já cumprimenta o cliente: a boas-vindas não é enviada em dobro.
    if (ev.via === 'whatsapp' && ev.conversation_id && welcome.enabled && String(welcome.params.text || '').trim() && !botActive(ev.business)) {
      const first = db.prepare('SELECT full_name FROM crm_contacts WHERE id = ?').get(ev.contact_id)?.full_name?.split(' ')[0] || '';
      sendAutoText(ev.business, ev.conversation_id, welcome.params.text.replaceAll('{{nome}}', first)).then((ok) => logRun(ev.business, 'boas_vindas', ok ? 'Boas-vindas enviada a um lead novo' : 'Boas-vindas não enviada (falha no envio)'));
    }
  } catch (e) { console.error('Automação de lead novo', e); }
});

// ---------- Regras periódicas ----------
function task(business, kind, title, row, dedupe, priority = 'media') {
  const body = {
    business, title: title.slice(0, 200), owner_id: row.owner_id || null, due_at: localToday(), priority, contact_id: row.contact_id || null, deal_id: row.deal_id || null,
    notes: `Criada automaticamente pela automação "${DEF[kind].label}".`,
  };
  try {
    return createTask(SYSTEM, body, { origin: `automacao:${kind}`, dedupe });
  } catch {
    // Responsável desativado: a tarefa fica sem responsável (os gestores recebem o aviso).
    try { return createTask(SYSTEM, { ...body, owner_id: null }, { origin: `automacao:${kind}`, dedupe }); } catch { return null; }
  }
}

async function runRules(business) {
  const out = {};
  const A = (k) => getAutomation(business, k);
  let a = A('primeiro_atendimento');
  if (a.enabled) {
    const rows = db.prepare(`SELECT l.contact_id, l.owner_id, c.full_name FROM crm_contact_links l JOIN crm_contacts c ON c.id = l.contact_id
      WHERE l.business = ? AND l.status = 'lead' AND l.created_at <= datetime('now', ?)
      AND NOT EXISTS (SELECT 1 FROM crm_activities x WHERE x.contact_id = l.contact_id AND x.business = l.business AND x.user_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM crm_wa_conversations v WHERE v.contact_id = l.contact_id AND v.business = l.business AND v.last_outbound_at IS NOT NULL)`).all(business, `-${a.params.hours} hours`);
    out.primeiro_atendimento = rows.filter((r) => task(business, 'primeiro_atendimento', `Fazer o primeiro atendimento: ${r.full_name}`, r, `pa-${business}-${r.contact_id}`, 'alta')).length;
  }
  a = A('followup_proposta');
  if (a.enabled) {
    const rows = db.prepare(`SELECT d.id deal_id, d.contact_id, d.owner_id, d.title, d.stage_changed_at FROM crm_deals d JOIN crm_stages s ON s.id = d.stage_id
      WHERE d.business = ? AND d.status = 'aberta' AND s.kind = 'proposta' AND d.stage_changed_at <= datetime('now', ?)`).all(business, `-${a.params.days} days`);
    out.followup_proposta = rows.filter((r) => task(business, 'followup_proposta', `Follow-up da proposta: ${r.title}`, r, `fp-${r.deal_id}-${r.stage_changed_at}`)).length;
  }
  a = A('sem_resposta');
  if (a.enabled) {
    const rows = db.prepare(`SELECT v.id, v.contact_id, v.assignee_id owner_id, v.last_outbound_at, COALESCE(c.full_name, v.wa_id) name FROM crm_wa_conversations v LEFT JOIN crm_contacts c ON c.id = v.contact_id
      WHERE v.business = ? AND v.status <> 'resolvida' AND v.last_outbound_at IS NOT NULL AND (v.last_inbound_at IS NULL OR v.last_outbound_at > v.last_inbound_at)
      AND v.last_outbound_at <= datetime('now', ?) AND v.contact_id IS NOT NULL`).all(business, `-${a.params.days} days`);
    out.sem_resposta = rows.filter((r) => task(business, 'sem_resposta', `Cliente sem resposta há ${a.params.days} dia(s): ${r.name}`, r, `sr-${r.id}-${r.last_outbound_at}`)).length;
  }
  a = A('oportunidade_parada');
  if (a.enabled) {
    const rows = db.prepare(`SELECT d.id deal_id, d.contact_id, d.owner_id, d.title, d.stage_changed_at FROM crm_deals d JOIN crm_stages s ON s.id = d.stage_id
      WHERE d.business = ? AND d.status = 'aberta' AND s.kind = 'aberta' AND d.stage_changed_at <= datetime('now', ?)`).all(business, `-${a.params.days} days`);
    out.oportunidade_parada = rows.filter((r) => task(business, 'oportunidade_parada', `Oportunidade parada: ${r.title}`, r, `op-${r.deal_id}-${r.stage_changed_at}`)).length;
  }
  const withTemplate = async (kind, rows, title, key) => {
    const cfg = A(kind);
    let n = 0;
    let sent = 0;
    for (const r of rows) {
      if (!task(business, kind, title(r), r, key(r))) continue;
      n++;
      if (cfg.params.template) {
        const res = await sendTemplateAuto(business, r.contact_id, cfg.params.template);
        if (res.sent) sent++;
      }
    }
    return n || sent ? `${n} tarefa(s)${cfg.params.template ? `, ${sent} modelo(s) enviado(s)` : ''}` : 0;
  };
  a = A('pos_venda');
  if (a.enabled) {
    const rows = db.prepare(`SELECT d.id deal_id, d.contact_id, d.owner_id, d.title FROM crm_deals d WHERE d.business = ? AND d.status = 'ganha' AND d.won_at <= datetime('now', ?) AND d.won_at >= datetime('now', ?)`)
      .all(business, `-${a.params.days} days`, `-${a.params.days + 30} days`);
    out.pos_venda = await withTemplate('pos_venda', rows, (r) => `Pós-venda: ${r.title}`, (r) => `pv-${r.deal_id}`);
  }
  a = A('reativacao');
  if (a.enabled) {
    const rows = db.prepare(`SELECT l.contact_id, l.owner_id, c.full_name, l.last_interaction_at FROM crm_contact_links l JOIN crm_contacts c ON c.id = l.contact_id
      WHERE l.business = ? AND l.status IN ('cliente','inativo') AND c.anonymized_at IS NULL AND COALESCE(l.last_interaction_at, l.created_at) <= datetime('now', ?)`).all(business, `-${a.params.days} days`);
    out.reativacao = await withTemplate('reativacao', rows, (r) => `Reativar cliente: ${r.full_name}`, (r) => `ra-${business}-${r.contact_id}-${String(r.last_interaction_at || '').slice(0, 10)}`);
  }
  a = A('renovacao');
  if (a.enabled) {
    const today = localToday();
    const limit = new Date(`${today}T12:00:00Z`);
    limit.setUTCDate(limit.getUTCDate() + a.params.days);
    const rows = db.prepare(`SELECT d.id deal_id, d.contact_id, d.owner_id, d.title, d.renewal_date FROM crm_deals d WHERE d.business = ? AND d.status = 'ganha' AND d.renewal_date BETWEEN ? AND ?`)
      .all(business, today, limit.toISOString().slice(0, 10));
    out.renovacao = await withTemplate('renovacao', rows, (r) => `Renovação em ${r.renewal_date.split('-').reverse().join('/')}: ${r.title}`, (r) => `rn-${r.deal_id}-${r.renewal_date}`);
  }
  for (const [k, v] of Object.entries(out)) {
    if (v) logRun(business, k, typeof v === 'number' ? `${v} tarefa(s) criada(s)` : v);
    db.prepare(`UPDATE crm_automations SET last_run_at = datetime('now') WHERE business = ? AND kind = ?`).run(business, k);
  }
  return out;
}

/** Avisos de tarefas: vencendo nas próximas 24 h e atrasadas (um aviso por tarefa por dia). */
export function taskNotifications() {
  const now = localNow();
  const in24 = new Date(Date.now() + 24 * 3600e3).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', 'T').slice(0, 16);
  const today = localToday();
  let n = 0;
  for (const t of db.prepare("SELECT * FROM crm_tasks WHERE status <> 'concluida' AND due_at IS NOT NULL").all()) {
    const due = t.due_at.length === 10 ? `${t.due_at}T23:59` : t.due_at;
    const ids = t.owner_id ? [t.owner_id] : managersOf(t.business);
    if (due < now) n += notify({ userIds: ids, kind: 'crm', title: `Tarefa atrasada: ${t.title}`, body: `Prazo: ${t.due_at.replace('T', ' ').split(' ')[0].split('-').reverse().join('/')}`, link: '/g3-tarefas?status=atrasada', dedupe: `crm-late-${t.id}-${today}` });
    else if (due <= in24) n += notify({ userIds: ids, kind: 'crm', title: `Tarefa vence em breve: ${t.title}`, body: `Prazo: ${t.due_at.replace('T', ' ')}`, link: '/g3-tarefas', dedupe: `crm-soon-${t.id}` });
  }
  return n;
}

let running = false;
export async function crmTick() {
  if (running) return;
  running = true;
  try {
    for (const b of CRM_BUSINESSES) await runRules(b);
    taskNotifications();
  } finally {
    running = false;
  }
}
export async function runNow(user, business) {
  assertBiz(user, business);
  const r = await runRules(business);
  audit({ user, entity: 'crm_automations', action: 'run', summary: `Automações do CRM (${business}) executadas manualmente` });
  return r;
}
export function startCrmScheduler() {
  const run = () => crmTick().catch((e) => console.error('Automações do CRM', e));
  setTimeout(run, 30_000).unref();
  setInterval(run, 5 * 60_000).unref();
}

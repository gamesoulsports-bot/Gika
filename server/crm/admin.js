// CRM Grupo G3 — LGPD (portabilidade e anonimização), importação dos dados que já existem no sistema
// e histórico de atividades da equipe.
import { db, audit } from '../db.js';
import { HttpError } from '../errors.js';
import { CRM_BUSINESSES } from '../../shared/crm.js';
import { assertContact, scopeOf, normalizeWa, prettyPhone, getContact } from './service.js';
import { deleteMediaFiles } from './whatsapp.js';

const inList = (arr) => `(${arr.map(() => '?').join(',')})`;

// ---------- LGPD ----------
/** Portabilidade: todos os dados do titular nas empresas que o usuário pode ver. */
export function exportContact(user, id) {
  const c = getContact(user, id);
  const allowed = scopeOf(user);
  const messages = db.prepare(`SELECT v.business, m.direction, m.type, m.body, m.template_name, m.status, m.at FROM crm_wa_messages m JOIN crm_wa_conversations v ON v.id = m.conversation_id
    WHERE v.contact_id = ? AND v.business IN ${inList(allowed)} ORDER BY m.id`).all(c.id, ...allowed);
  audit({ user, entity: 'crm_contacts', entityId: c.id, action: 'export', summary: 'Exportação dos dados do titular (LGPD — portabilidade)' });
  return {
    gerado_em: new Date().toISOString(),
    titular: { nome: c.full_name, telefone: c.phone, whatsapp: c.whatsapp, email: c.email, documento: c.document, cidade: c.city, nascimento: c.birth_date,
      consentimento_whatsapp: !!c.consent_whatsapp, consentimento_em: c.consent_whatsapp_at, origem_consentimento: c.consent_source },
    relacionamentos: c.links.map((l) => ({ empresa: l.business, situacao: l.status, origem: l.source, entrada: l.entry_date, observacoes: l.notes, etiquetas: l.tags })),
    oportunidades: c.deals.map((d) => ({ empresa: d.business, titulo: d.title, etapa: d.stage_name, valor: d.value, situacao: d.status, criada_em: d.created_at })),
    historico: c.activities.map((a) => ({ empresa: a.business, tipo: a.type, registro: a.summary, em: a.at })),
    solicitacoes: c.tickets.map((t) => ({ empresa: t.business, tipo: t.type, assunto: t.subject, situacao: t.status, descricao: t.description })),
    mensagens_whatsapp: messages,
  };
}

/**
 * Eliminação (anonimização) a pedido do titular: apaga os dados pessoais e o conteúdo das conversas em
 * TODAS as empresas, mantendo só números agregados (vendas, valores) para os indicadores.
 */
export function anonymizeContact(user, id, reason) {
  if (user.role !== 'admin') throw new HttpError(403, 'Somente o administrador pode anonimizar dados.');
  const c = assertContact(user, id);
  if (c.anonymized_at) throw new HttpError(400, 'Este contato já foi anonimizado.');
  const why = String(reason || '').trim().slice(0, 300) || 'Pedido do titular (LGPD)';
  db.transaction(() => {
    const files = db.prepare('SELECT m.media_file FROM crm_wa_messages m JOIN crm_wa_conversations v ON v.id = m.conversation_id WHERE v.contact_id = ? AND m.media_file IS NOT NULL').all(c.id).map((r) => r.media_file);
    db.prepare(`UPDATE crm_contacts SET full_name = ?, phone = NULL, whatsapp = NULL, email = NULL, document = NULL, city = NULL, birth_date = NULL,
      consent_whatsapp = 0, consent_email = 0, consent_source = NULL, anonymized_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(`Contato anonimizado #${c.id}`, c.id);
    db.prepare(`UPDATE crm_contact_links SET notes = NULL, tags = '[]', extra = '{}', next_activity = NULL WHERE contact_id = ?`).run(c.id);
    db.prepare(`UPDATE crm_deals SET notes = NULL, extra = '{}' WHERE contact_id = ?`).run(c.id);
    db.prepare(`UPDATE crm_tickets SET description = NULL WHERE contact_id = ?`).run(c.id);
    db.prepare(`UPDATE crm_activities SET summary = '[registro removido — LGPD]' WHERE contact_id = ? AND type NOT IN ('etapa')`).run(c.id);
    db.prepare(`UPDATE crm_wa_messages SET body = NULL, media_id = NULL, media_file = NULL, media_name = NULL WHERE conversation_id IN (SELECT id FROM crm_wa_conversations WHERE contact_id = ?)`).run(c.id);
    db.prepare(`UPDATE crm_wa_conversations SET wa_id = 'anon-' || id, profile_name = NULL, last_preview = NULL, tags = '[]' WHERE contact_id = ?`).run(c.id);
    // Os detalhes antes/depois da auditoria podem conter dados pessoais: são apagados (o registro do que foi feito fica).
    db.prepare(`UPDATE audit_log SET before_json = NULL, after_json = NULL WHERE entity LIKE 'crm_%' AND entity_id = ?`).run(c.id);
    deleteMediaFiles(files);
  })();
  db.prepare("INSERT INTO crm_activities (business, contact_id, type, summary, user_id, user_name) SELECT business, contact_id, 'sistema', ?, ?, ? FROM crm_contact_links WHERE contact_id = ?")
    .run(`Dados pessoais anonimizados (${why})`, user.id, user.name, c.id);
  audit({ user, entity: 'crm_contacts', entityId: c.id, action: 'anonymize', summary: `Contato #${c.id} anonimizado (LGPD): ${why}` });
  return { ok: true };
}

// ---------- Histórico da equipe ----------
export function memberHistory(user, memberId) {
  const allowed = scopeOf(user);
  const id = Number(memberId);
  return {
    activities: allowed.length ? db.prepare(`SELECT a.business, a.type, a.summary, a.at, c.full_name contact_name FROM crm_activities a LEFT JOIN crm_contacts c ON c.id = a.contact_id
      WHERE a.user_id = ? AND a.business IN ${inList(allowed)} ORDER BY a.id DESC LIMIT 200`).all(id, ...allowed) : [],
    audit: user.role === 'admin' ? db.prepare(`SELECT at, entity, action, summary FROM audit_log WHERE user_id = ? AND (entity LIKE 'crm_%' OR entity = 'users') ORDER BY id DESC LIMIT 200`).all(id) : [],
  };
}

// ---------- Importação dos dados já existentes no sistema ----------
const mapped = (key) => db.prepare('SELECT entity_id FROM import_map WHERE source_key = ?').get(key)?.entity_id;
const remember = (key, entity, id) => db.prepare('INSERT OR REPLACE INTO import_map (source_key, entity, entity_id) VALUES (?, ?, ?)').run(key, entity, id);
const tableExists = (t) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(t);
const SRC = { instagram: 'instagram', whatsapp: 'whatsapp', indicacao: 'indicacao', site: 'site', outros: 'outros' };

function stageAt(business, idx, kind) {
  const list = db.prepare('SELECT * FROM crm_stages WHERE business = ? AND active = 1 ORDER BY position').all(business);
  return (kind ? list.find((s) => s.kind === kind) : null) || list[idx] || list[0];
}

function contactFor(key, { name, phone, email }) {
  const existingId = mapped(key);
  if (existingId && db.prepare('SELECT 1 FROM crm_contacts WHERE id = ?').get(existingId)) return { id: existingId, created: false };
  const wa = normalizeWa(phone);
  const mail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? String(email).toLowerCase() : null;
  let c = wa ? db.prepare('SELECT id FROM crm_contacts WHERE whatsapp = ?').get(wa) : null;
  if (!c && mail) c = db.prepare('SELECT id FROM crm_contacts WHERE email = ?').get(mail);
  if (!c) c = { id: Number(db.prepare('INSERT INTO crm_contacts (full_name, phone, whatsapp, email) VALUES (?, ?, ?, ?)').run(String(name || 'Sem nome').slice(0, 160), phone || (wa ? prettyPhone(wa) : null), wa, mail).lastInsertRowid) };
  remember(key, 'crm_contacts', c.id);
  return { id: c.id, created: true };
}
function ensureLink(contactId, business, data) {
  const ex = db.prepare('SELECT id FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(contactId, business);
  if (ex) return ex.id;
  return db.prepare(`INSERT INTO crm_contact_links (contact_id, business, status, source, entry_date, notes, next_activity, next_activity_date, extra) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(contactId, business, data.status, data.source || 'importacao', data.entry_date || new Date().toISOString().slice(0, 10), data.notes || null, data.next_activity || null, data.next_activity_date || null, JSON.stringify(data.extra || {})).lastInsertRowid;
}
function addDeal(key, business, contactId, { title, stage, value = 0, lost_reason = null, product = null, extra = {}, renewal_date = null, created_at = null, source = null }) {
  if (mapped(key)) return 0;
  const status = stage.kind === 'ganho' || stage.kind === 'pos_venda' ? 'ganha' : stage.kind === 'perdido' ? 'perdida' : 'aberta';
  const when = created_at || new Date().toISOString().slice(0, 19).replace('T', ' ');
  const id = db.prepare(`INSERT INTO crm_deals (business, contact_id, title, stage_id, status, value, product, source, lost_reason, extra, renewal_date, won_at, lost_at, proposal_at, stage_changed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(business, contactId, title.slice(0, 160), stage.id, status, Number(value) || 0, product, source, status === 'perdida' ? lost_reason || 'Importado sem motivo registrado' : null,
    JSON.stringify(extra), renewal_date, status === 'ganha' ? when : null, status === 'perdida' ? when : null, stage.kind === 'proposta' ? when : null, when, when).lastInsertRowid;
  remember(key, 'crm_deals', Number(id));
  return 1;
}

const SOURCES_TO_IMPORT = [
  { key: 'leads', label: 'Leads do CRM e Comercial (Gika e demais empresas)', table: 'leads' },
  { key: 'students', label: 'Alunos da Gika (como clientes)', table: 'students' },
  { key: 'gfit_leads', label: 'Funil comercial GFIT', table: 'gfit_leads' },
  { key: 'gfit_customers', label: 'Assinantes GFIT', table: 'gfit_customers' },
  { key: 'gs_orders', label: 'Pedidos Game Soul (clientes e pedidos)', table: 'gs_orders' },
];

export function importPreview() {
  return SOURCES_TO_IMPORT.map((s) => {
    if (!tableExists(s.table)) return { ...s, total: 0, pending: 0 };
    const where = s.key === 'leads' ? `WHERE business IN ${inList(CRM_BUSINESSES)}` : '';
    const rows = db.prepare(`SELECT id FROM ${s.table} ${where}`).all(...(s.key === 'leads' ? CRM_BUSINESSES : []));
    const prefix = s.key === 'gs_orders' ? 'crm:gs_order:' : `crm:${s.key}:`;
    return { ...s, total: rows.length, pending: rows.filter((r) => !mapped(`${prefix}${r.id}`) && !mapped(`crm:${s.key}:deal:${r.id}`)).length };
  });
}

/** Copia os registros reais já existentes para o CRM. Pode rodar de novo: o que já foi importado não duplica. */
export function runImport(user, sources) {
  if (user.role !== 'admin') throw new HttpError(403, 'Somente o administrador pode importar dados.');
  const want = new Set(Array.isArray(sources) && sources.length ? sources : SOURCES_TO_IMPORT.map((s) => s.key));
  const out = {};
  db.transaction(() => {
    if (want.has('leads') && tableExists('leads')) {
      const idx = { novo: 0, primeiro_contato: 1, qualificacao: 2, avaliacao_agendada: 2, proposta_enviada: 3, negociacao: 5 };
      let n = 0;
      for (const l of db.prepare(`SELECT * FROM leads WHERE business IN ${inList(CRM_BUSINESSES)}`).all(...CRM_BUSINESSES)) {
        const c = contactFor(`crm:leads:${l.id}`, { name: l.name, phone: l.phone, email: l.email });
        const status = l.stage === 'fechado' ? 'cliente' : l.stage === 'perdido' ? 'perdido' : l.stage === 'novo' ? 'lead' : 'em_atendimento';
        ensureLink(c.id, l.business, { status, source: SRC[l.source] || 'outros', entry_date: l.entry_date, notes: [l.goal && `Objetivo: ${l.goal}`, l.notes].filter(Boolean).join('\n') || null, next_activity: l.next_action, next_activity_date: l.next_contact_date,
          extra: l.business === 'gika' && l.modality_interest ? { modalidade: l.modality_interest === 'reabilitacao' ? 'avaliacao' : l.modality_interest } : {} });
        const stage = l.stage === 'fechado' ? stageAt(l.business, 0, 'ganho') : l.stage === 'perdido' ? stageAt(l.business, 0, 'perdido') : stageAt(l.business, idx[l.stage] ?? 0);
        n += addDeal(`crm:leads:deal:${l.id}`, l.business, c.id, { title: `${l.name} — importado do CRM`, stage, lost_reason: l.lost_reason, source: SRC[l.source] || 'outros', created_at: l.created_at });
        if (tableExists('lead_interactions') && !mapped(`crm:leads:int:${l.id}`)) {
          for (const i of db.prepare('SELECT * FROM lead_interactions WHERE lead_id = ? ORDER BY date').all(l.id)) {
            db.prepare("INSERT INTO crm_activities (business, contact_id, type, summary, user_name, at) VALUES (?, ?, ?, ?, 'Importação', ?)").run(l.business, c.id, i.channel === 'whatsapp' ? 'whatsapp' : i.channel === 'email' ? 'email' : i.channel === 'telefone' ? 'ligacao' : 'nota', i.summary, `${i.date} 12:00:00`);
          }
          remember(`crm:leads:int:${l.id}`, 'crm_activities', l.id);
        }
      }
      out.leads = n;
    }
    if (want.has('students') && tableExists('students')) {
      let n = 0;
      for (const s of db.prepare('SELECT * FROM students').all()) {
        if (mapped(`crm:students:${s.id}`)) continue;
        const c = contactFor(`crm:students:${s.id}`, { name: s.full_name, phone: s.phone, email: s.email });
        const linkId = db.prepare('SELECT id FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(c.id, 'gika');
        const status = s.status === 'ativo' || s.status === 'pausado' ? 'cliente' : 'inativo';
        if (linkId) db.prepare("UPDATE crm_contact_links SET status = ? WHERE id = ? AND status IN ('lead','em_atendimento','perdido')").run(status, linkId.id);
        else ensureLink(c.id, 'gika', { status, source: 'importacao', entry_date: s.start_date, extra: { modalidade: s.category === 'online' ? 'online' : s.category === 'performance' ? 'performance' : 'presencial' } });
        n++;
      }
      out.students = n;
    }
    if (want.has('gfit_leads') && tableExists('gfit_leads')) {
      const idx = { novo: 0, qualificado: 2, demonstracao: 3, teste: 4, proposta: 5 };
      let n = 0;
      for (const l of db.prepare('SELECT * FROM gfit_leads').all()) {
        const c = contactFor(`crm:gfit_leads:${l.id}`, { name: l.name, phone: l.phone, email: l.email });
        ensureLink(c.id, 'gfit', { status: l.stage === 'fechado' ? 'cliente' : l.stage === 'perdido' ? 'perdido' : l.stage === 'novo' ? 'lead' : 'em_atendimento', source: SRC[l.source] || 'outros',
          notes: [l.company && `Empresa/estúdio: ${l.company}`, l.notes].filter(Boolean).join('\n') || null, next_activity_date: l.next_contact, extra: { situacao_app: l.stage === 'teste' ? 'teste' : 'interessado' } });
        const stage = l.stage === 'fechado' ? stageAt('gfit', 0, 'ganho') : l.stage === 'perdido' ? stageAt('gfit', 0, 'perdido') : stageAt('gfit', idx[l.stage] ?? 0);
        n += addDeal(`crm:gfit_leads:deal:${l.id}`, 'gfit', c.id, { title: `${l.company || l.name} — GFIT`, stage, source: SRC[l.source] || 'outros', created_at: l.created_at });
      }
      out.gfit_leads = n;
    }
    if (want.has('gfit_customers') && tableExists('gfit_customers')) {
      let n = 0;
      for (const g of db.prepare('SELECT * FROM gfit_customers').all()) {
        if (mapped(`crm:gfit_customers:deal:${g.id}`)) continue;
        const c = contactFor(`crm:gfit_customers:${g.id}`, { name: g.name, phone: g.phone, email: g.email });
        const status = g.status === 'cancelado' ? 'inativo' : g.status === 'trial' ? 'em_atendimento' : 'cliente';
        const app = { ativo: 'pagante', inadimplente: 'pagante', trial: 'teste', cancelado: 'cancelado' }[g.status];
        const ex = db.prepare('SELECT id FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(c.id, 'gfit');
        if (ex) db.prepare("UPDATE crm_contact_links SET status = ?, extra = json_set(extra, '$.situacao_app', ?, '$.perfil', 'personal') WHERE id = ?").run(status, app, ex.id);
        else ensureLink(c.id, 'gfit', { status, source: SRC[g.source] || 'importacao', entry_date: g.start_date, notes: g.notes, extra: { perfil: 'personal', situacao_app: app } });
        if (g.status !== 'trial') {
          const plan = { mensal: 'Assinatura mensal', trimestral: 'Assinatura trimestral', anual: 'Assinatura anual' }[g.plan] || 'Assinatura mensal';
          addDeal(`crm:gfit_customers:deal:${g.id}`, 'gfit', c.id, { title: `${plan} — ${g.name}`, product: plan, value: g.amount, renewal_date: g.renewal_date, stage: g.status === 'cancelado' ? stageAt('gfit', 0, 'perdido') : stageAt('gfit', 0, 'ganho'), lost_reason: g.cancel_reason || 'Assinatura cancelada', extra: { plano: g.plan === 'semestral' ? 'mensal' : g.plan }, created_at: g.created_at });
        } else remember(`crm:gfit_customers:deal:${g.id}`, 'crm_deals', 0);
        n++;
      }
      out.gfit_customers = n;
    }
    if (want.has('gs_orders') && tableExists('gs_orders')) {
      let n = 0;
      const channel = { nuvemshop: 'loja', mercadolivre: 'mercadolivre', shopee: 'shopee', instagram: 'instagram', whatsapp: 'whatsapp', presencial: 'presencial' };
      for (const o of db.prepare('SELECT o.*, p.name product_name FROM gs_orders o LEFT JOIN gs_products p ON p.id = o.product_id').all()) {
        if (mapped(`crm:gs_order:${o.id}`)) continue;
        const keyName = normalizeWa(o.phone) || String(o.customer || '').trim().toLowerCase();
        const c = contactFor(`crm:gs_customer:${keyName}`, { name: o.customer, phone: o.phone });
        const paid = ['pago', 'enviado', 'entregue'].includes(o.status);
        ensureLink(c.id, 'gamesoul', { status: paid ? 'cliente' : 'lead', source: o.channel === 'whatsapp' ? 'whatsapp' : o.channel === 'instagram' ? 'instagram' : ['mercadolivre', 'shopee'].includes(o.channel) ? 'marketplace' : 'site', entry_date: o.date });
        if (paid) db.prepare("UPDATE crm_contact_links SET status = 'cliente' WHERE contact_id = ? AND business = 'gamesoul'").run(c.id);
        const stage = paid ? stageAt('gamesoul', 0, 'ganho') : ['cancelado', 'devolvido'].includes(o.status) ? stageAt('gamesoul', 0, 'perdido') : stageAt('gamesoul', 4);
        addDeal(`crm:gs_order:${o.id}`, 'gamesoul', c.id, { title: `Pedido ${o.product_name || ''} — ${o.customer}`.replace('  ', ' '), product: 'Pedido de produto', value: o.total, stage, lost_reason: o.status === 'devolvido' ? 'Pedido devolvido' : 'Pedido cancelado',
          extra: { canal: channel[o.channel], rastreio: o.tracking || undefined, pagamento: paid ? 'pago' : o.status === 'novo' ? 'aguardando' : undefined }, created_at: `${o.date} 12:00:00` });
        n++;
      }
      out.gs_orders = n;
    }
  })();
  audit({ user, entity: 'crm_import', action: 'import', summary: `Importação para o CRM: ${Object.entries(out).map(([k, v]) => `${k}=${v}`).join(', ')}` });
  return { imported: out, preview: importPreview() };
}

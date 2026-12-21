// API do CRM Grupo G3 (/api/crm). Cada rota exige a permissão do módulo e a ação certa;
// cada consulta fica restrita às empresas que o usuário pode ver.
import express from 'express';
import multer from 'multer';
import { requireModule, requireRole, canAccess } from '../auth.js';
import { HttpError } from '../errors.js';
import { audit } from '../db.js';
import { CRM_MODULE_KEYS, CRM_PROFILES } from '../../shared/crm.js';
import { toCsv, toXlsx } from '../spreadsheet.js';
import * as S from '../crm/service.js';
import * as W from '../crm/whatsapp.js';
import * as A from '../crm/automations.js';
import { buildReport, reportSheets } from '../crm/reports.js';
import { exportContact, anonymizeContact, memberHistory, importPreview, runImport } from '../crm/admin.js';
import { listAccounts as listUsers } from '../accounts.js';

const r = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 16 * 1024 * 1024 } });
const mod = (m, a) => requireModule(m, a);
const anyCrm = (req, res, next) => (CRM_MODULE_KEYS.some((m) => canAccess(req.user, m)) ? next() : res.status(403).json({ error: 'Você não tem acesso ao CRM.' }));
const id = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Identificador inválido.');
  return n;
};
const webhookUrl = (req) => `${req.protocol}://${req.get('host')}/api/crm/whatsapp/webhook`;

r.use(anyCrm);

// ---------- Base: empresas, etapas, equipe ----------
r.get('/meta', (req, res) => {
  const companies = S.companies(req.user);
  res.json({
    companies,
    stages: Object.fromEntries(companies.map((c) => [c.key, S.listStages(req.user, c.key)])),
    team: Object.fromEntries(companies.map((c) => [c.key, S.teamFor(req.user, c.key)])),
    whatsapp: Object.fromEntries(W.listAccounts(req.user).map((a) => [a.business, { status: a.status, display_phone: a.display_phone, verified_name: a.verified_name }])),
    unread: W.unreadByBusiness(req.user),
    profiles: CRM_PROFILES.map(([k, l, d]) => ({ key: k, label: l, desc: d })),
  });
});
r.put('/companies/:key', mod('crm_config', 'administrar'), (req, res) => res.json(S.updateCompany(req.user, req.params.key, req.body || {})));
r.get('/search', (req, res) => res.json(S.search(req.user, req.query.q)));
r.get('/dashboard', mod('crm_painel', 'ver'), (req, res) => res.json(S.dashboard(req.user, req.query)));

// ---------- Contatos ----------
r.get('/contacts', mod('crm_contatos', 'ver'), (req, res) => res.json(S.listContacts(req.user, req.query)));
r.post('/contacts', mod('crm_contatos', 'cadastrar'), (req, res) => {
  const out = S.createContact(req.user, req.body || {});
  res.status(201).json({ ...S.getContact(req.user, out.id), merged: out.merged });
});
r.get('/contacts/:id', mod('crm_contatos', 'ver'), (req, res) => res.json(S.getContact(req.user, id(req))));
r.put('/contacts/:id', mod('crm_contatos', 'editar'), (req, res) => res.json(S.updateContact(req.user, id(req), req.body || {})));
r.put('/contacts/:id/links/:business', mod('crm_contatos', 'editar'), (req, res) => res.json(S.saveLink(req.user, id(req), req.params.business, req.body || {})));
r.delete('/contacts/:id/links/:business', mod('crm_contatos', 'excluir'), (req, res) => {
  S.removeLink(req.user, id(req), req.params.business);
  res.status(204).end();
});
r.post('/contacts/:id/activities', mod('crm_contatos', 'cadastrar'), (req, res) => res.status(201).json(S.addActivity(req.user, id(req), req.body || {})));
r.get('/contacts/:id/export', mod('crm_contatos', 'administrar'), (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="titular-${id(req)}.json"`);
  res.json(exportContact(req.user, id(req)));
});
r.post('/contacts/:id/anonymize', requireRole('admin'), (req, res) => res.json(anonymizeContact(req.user, id(req), req.body?.reason)));

// ---------- Solicitações / reclamações / suporte ----------
r.get('/tickets', mod('crm_contatos', 'ver'), (req, res) => res.json(S.listTickets(req.user, req.query)));
r.post('/tickets', mod('crm_contatos', 'cadastrar'), (req, res) => res.status(201).json(S.saveTicket(req.user, null, req.body || {})));
r.put('/tickets/:id', mod('crm_contatos', 'editar'), (req, res) => res.json(S.saveTicket(req.user, id(req), req.body || {})));

// ---------- Funil ----------
r.get('/stages/:business', mod('crm_funil', 'ver'), (req, res) => res.json(S.listStages(req.user, req.params.business, { all: req.query.all === '1' })));
r.put('/stages/:business', mod('crm_config', 'editar'), (req, res) => res.json(S.saveStages(req.user, req.params.business, req.body?.stages)));
r.get('/deals', mod('crm_funil', 'ver'), (req, res) => res.json(S.listDeals(req.user, req.query)));
r.post('/deals', mod('crm_funil', 'cadastrar'), (req, res) => res.status(201).json(S.createDeal(req.user, req.body || {})));
r.get('/deals/:id', mod('crm_funil', 'ver'), (req, res) => res.json(S.dealDetail(req.user, id(req))));
r.put('/deals/:id', mod('crm_funil', 'editar'), (req, res) => res.json(S.updateDeal(req.user, id(req), req.body || {})));
r.delete('/deals/:id', mod('crm_funil', 'excluir'), (req, res) => {
  S.deleteDeal(req.user, id(req));
  res.status(204).end();
});

// ---------- Tarefas ----------
r.get('/tasks', mod('crm_tarefas', 'ver'), (req, res) => res.json(S.listTasks(req.user, req.query)));
r.post('/tasks', mod('crm_tarefas', 'cadastrar'), (req, res) => res.status(201).json(S.createTask(req.user, req.body || {})));
r.put('/tasks/:id', mod('crm_tarefas', 'editar'), (req, res) => res.json(S.updateTask(req.user, id(req), req.body || {})));
r.delete('/tasks/:id', mod('crm_tarefas', 'excluir'), (req, res) => {
  S.deleteTask(req.user, id(req));
  res.status(204).end();
});

// ---------- WhatsApp: central de atendimento ----------
r.get('/whatsapp/conversations', mod('crm_whatsapp', 'ver'), (req, res) => res.json(W.listConversations(req.user, req.query)));
r.post('/whatsapp/conversations', mod('crm_whatsapp', 'cadastrar'), (req, res) => res.status(201).json(W.startConversation(req.user, req.body || {})));
r.get('/whatsapp/conversations/:id', mod('crm_whatsapp', 'ver'), (req, res) => res.json(W.conversationDetail(req.user, id(req))));
r.put('/whatsapp/conversations/:id', mod('crm_whatsapp', 'editar'), (req, res) => res.json(W.updateConversation(req.user, id(req), req.body || {})));
r.post('/whatsapp/conversations/:id/send', mod('crm_whatsapp', 'cadastrar'), upload.single('file'), async (req, res) => {
  const b = req.body || {};
  let template = b.template;
  if (typeof template === 'string') { try { template = JSON.parse(template); } catch { template = null; } }
  res.json(await W.sendMessage(req.user, id(req), { text: b.text, template, file: req.file || null }));
});
r.get('/whatsapp/media/:id', mod('crm_whatsapp', 'ver'), async (req, res) => {
  const m = await W.getMedia(req.user, id(req));
  res.setHeader('Content-Type', m.mime || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${/^(image|video|audio)\//.test(m.mime || '') ? 'inline' : 'attachment'}; filename="${encodeURIComponent(m.name || 'arquivo')}"`);
  res.sendFile(m.file);
});
r.get('/whatsapp/quick-replies/:business', mod('crm_whatsapp', 'ver'), (req, res) => res.json(W.listQuickReplies(req.user, req.params.business)));
r.get('/whatsapp/templates/:business', mod('crm_whatsapp', 'ver'), (req, res) => res.json(W.listTemplates(req.user, req.params.business)));

// ---------- WhatsApp: configuração dos números (tokens só pelo administrador) ----------
r.get('/whatsapp/accounts', mod('crm_config', 'ver'), (req, res) => res.json(W.listAccounts(req.user, { admin: req.user.role === 'admin', webhookUrl: webhookUrl(req) })));
const pub = (req, row) => W.publicAccount(row, { admin: true, webhookUrl: webhookUrl(req) });
r.put('/whatsapp/accounts/:business', requireRole('admin'), (req, res) => res.json(pub(req, W.saveAccount(req.user, req.params.business, req.body || {}))));
r.post('/whatsapp/accounts/:business/validate', requireRole('admin'), async (req, res) => res.json(pub(req, await W.validateAccount(req.user, req.params.business))));
r.post('/whatsapp/accounts/:business/subscribe', requireRole('admin'), async (req, res) => res.json(pub(req, await W.subscribeWebhooks(req.user, req.params.business))));
r.post('/whatsapp/accounts/:business/disconnect', requireRole('admin'), (req, res) => res.json(pub(req, W.disconnect(req.user, req.params.business, { wipe: !!req.body?.wipe }))));
r.post('/whatsapp/accounts/gika/import-legacy', requireRole('admin'), (req, res) => res.json(pub(req, W.importLegacy(req.user))));
r.get('/whatsapp/bot/:business', mod('crm_config', 'ver'), (req, res) => res.json(W.getBot(req.user, req.params.business)));
r.put('/whatsapp/bot/:business', requireRole('admin'), (req, res) => res.json(W.saveBot(req.user, req.params.business, req.body || {})));
r.post('/whatsapp/templates/:business/sync', mod('crm_config', 'editar'), async (req, res) => res.json(await W.syncTemplates(req.user, req.params.business)));
r.post('/whatsapp/quick-replies/:business', mod('crm_config', 'editar'), (req, res) => res.status(201).json(W.saveQuickReply(req.user, req.params.business, req.body || {})));
r.put('/whatsapp/quick-replies/:business/:id', mod('crm_config', 'editar'), (req, res) => res.json(W.saveQuickReply(req.user, req.params.business, req.body || {}, id(req))));
r.delete('/whatsapp/quick-replies/:business/:id', mod('crm_config', 'editar'), (req, res) => res.json(W.deleteQuickReply(req.user, req.params.business, id(req))));

// ---------- Automações ----------
r.get('/automations/:business', mod('crm_config', 'ver'), (req, res) => res.json(A.listAutomations(req.user, req.params.business)));
r.put('/automations/:business/:kind', mod('crm_config', 'editar'), (req, res) => res.json(A.saveAutomation(req.user, req.params.business, req.params.kind, req.body || {})));
r.post('/automations/:business/run', mod('crm_config', 'administrar'), async (req, res) => res.json(await A.runNow(req.user, req.params.business)));

// ---------- Relatórios ----------
r.get('/reports', mod('crm_relatorios', 'ver'), (req, res) => res.json(buildReport(req.user, req.query)));
r.get('/reports/export', mod('crm_relatorios', 'administrar'), async (req, res) => {
  const rep = buildReport(req.user, req.query);
  const sheets = reportSheets(rep);
  audit({ user: req.user, entity: 'crm_reports', action: 'export', summary: `Relatório do CRM exportado (${rep.from} a ${rep.to})` });
  const name = `relatorio-crm-${rep.from}-a-${rep.to}`;
  if (req.query.format === 'csv') {
    const sec = sheets.find((s) => s.name === req.query.section) || sheets[0];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
    return res.send(toCsv(sec));
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
  res.send(await toXlsx(sheets));
});

// ---------- Equipe e permissões ----------
r.get('/team', mod('crm_config', 'ver'), (req, res) => {
  const allowed = S.scopeOf(req.user);
  const rows = listUsers().filter((u) => u.role !== 'aluno').filter((u) => req.user.role === 'admin' || !u.businesses || u.businesses.some((b) => allowed.includes(b)));
  res.json(rows.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, job_title: u.job_title, role: u.role, crm_profile: u.crm_profile, businesses: u.businesses,
    active: u.active, invite_pending: u.invite_pending, is_owner: u.is_owner, last_login_at: u.last_login_at, crm_grants: Object.fromEntries(Object.entries(u.grants || {}).filter(([k]) => k.startsWith('crm_'))) })));
});
r.get('/team/:id/history', mod('crm_config', 'ver'), (req, res) => res.json(memberHistory(req.user, id(req))));

// ---------- Importação dos dados existentes ----------
r.get('/import', requireRole('admin'), (req, res) => res.json(importPreview()));
r.post('/import', requireRole('admin'), (req, res) => res.json(runImport(req.user, req.body?.sources)));

export default r;

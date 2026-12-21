// Testes do CRM Grupo G3: estrutura, isolamento entre empresas, funil, tarefas, WhatsApp (webhook assinado
// e envio pela Cloud API com um "fetch" de teste — nenhuma chamada real à Meta é feita), automações,
// relatórios, LGPD e importação.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.RATE_LIMIT = 'off';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gika-crm-test-'));
const D = await import('../server/db.js');
const { openDb, closeDb } = D;
const db = { prepare: (...a) => D.db.prepare(...a) };
const { seed } = await import('../server/seed.js');
const { createApp } = await import('../server/index.js');
const wa = await import('../server/crm/whatsapp.js');

let server;
let base;
before(async () => {
  openDb();
  seed();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => {
  server.close();
  closeDb();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
});

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie, ...headers }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json, headers: res.headers, text };
  };
}
const admin = client();
const sales = client();

// "fetch" de teste para a Graph API: registra as chamadas e responde como a Meta responderia.
const calls = [];
let outN = 0;
let metaReply = null;
wa._setFetch(async (url, opts = {}) => {
  calls.push({ url: String(url), opts });
  const r = metaReply?.(String(url), opts);
  if (r) return r;
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (/\/\d+\?fields=display_phone_number/.test(url)) return json(200, { display_phone_number: '+55 11 90000-0000', verified_name: 'GFIT Trainer', quality_rating: 'GREEN', id: '1112223334' });
  if (/\/phone_numbers/.test(url)) return json(200, { data: [{ id: '1112223334' }] });
  if (/\/messages$/.test(url)) return json(200, { messages: [{ id: `wamid.OUT${++outN}` }] });
  if (/message_templates/.test(url)) return json(200, { data: [{ name: 'retomada', language: 'pt_BR', status: 'APPROVED', category: 'MARKETING', components: [{ type: 'BODY', text: 'Olá {{1}}, podemos retomar?' }] }, { name: 'promo', language: 'pt_BR', status: 'PENDING', components: [] }] });
  if (/subscribed_apps/.test(url)) return json(200, { success: true });
  return json(404, { error: { message: 'não esperado', code: 100 } });
});

const sign = (secret, raw) => 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
async function webhook(payload, secret) {
  const raw = JSON.stringify(payload);
  const res = await fetch(base + '/crm/whatsapp/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sign(secret, raw) }, body: raw });
  return res.status;
}
const inboundPayload = (phoneId, from, text, id, name = 'Carla Personal') => ({
  object: 'whatsapp_business_account',
  entry: [{ id: 'WABA', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phoneId }, contacts: [{ wa_id: from, profile: { name } }], messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } }] } }] }],
});

test('estrutura: três empresas, funis padrão e WhatsApp não configurado (sem dados fictícios)', async () => {
  assert.equal((await admin('POST', '/auth/setup', { name: 'Admin G3', email: 'adm@example.com', password: 'senha1234' })).status, 201);
  const m = (await admin('GET', '/crm/meta')).body;
  assert.deepEqual(m.companies.map((c) => c.key), ['gika', 'gfit', 'gamesoul']);
  for (const b of ['gika', 'gfit', 'gamesoul']) {
    assert.equal(m.stages[b].length, 9);
    assert.equal(m.whatsapp[b].status, 'nao_configurado');
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_contacts').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_deals').get().n, 0);
  // Dois conectores por padrão: número 1 da Gika; número 2 da Game Soul, também usado pela GFIT.
  const acc = (await admin('GET', '/crm/whatsapp/accounts')).body;
  assert.equal(acc.find((x) => x.business === 'gfit').shares_with, 'gamesoul');
  assert.deepEqual(acc.find((x) => x.business === 'gamesoul').shared_by, ['gfit']);
  assert.equal(acc.find((x) => x.business === 'gika').shares_with, null);
});

let mariaId;
test('contato único no grupo: mesma pessoa em duas empresas não duplica o cadastro', async () => {
  const a = await admin('POST', '/crm/contacts', { business: 'gika', full_name: 'Maria Souza', whatsapp: '(11) 98888-7777', email: 'maria@example.com', source: 'instagram' });
  assert.equal(a.status, 201);
  mariaId = a.body.id;
  assert.equal(a.body.whatsapp, '5511988887777');
  const b = await admin('POST', '/crm/contacts', { business: 'gfit', full_name: 'Maria S.', whatsapp: '11988887777', source: 'indicacao' });
  assert.equal(b.status, 201);
  assert.equal(b.body.id, mariaId);
  assert.equal(b.body.merged, true);
  assert.equal(b.body.links.length, 2);
  assert.equal((await admin('POST', '/crm/contacts', { business: 'gika', full_name: 'Outra', email: 'MARIA@example.com' })).status, 409);
  assert.equal((await admin('POST', '/crm/contacts', { business: 'gika', full_name: 'X', whatsapp: '123' })).status, 400);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_contacts').get().n, 1);
});

let salesUser;
test('equipe: perfil Comercial só da GFIT não vê nem altera dados da Gika', async () => {
  const r = await admin('POST', '/admin/users', { name: 'Vendedor GFIT', email: 'vend@example.com', crm_profile: 'comercial', businesses: ['gfit'], mode: 'senha', password: 'senha1234' });
  assert.equal(r.status, 201);
  salesUser = r.body.user;
  assert.equal(salesUser.crm_profile, 'comercial');
  assert.deepEqual(salesUser.grants.crm_funil, ['ver', 'cadastrar', 'editar']);
  assert.equal(salesUser.grants.crm_config, undefined);
  await sales('POST', '/auth/login', { email: 'vend@example.com', password: 'senha1234' });
  const meta = (await sales('GET', '/crm/meta')).body;
  assert.deepEqual(meta.companies.map((c) => c.key), ['gfit']);
  const list = (await sales('GET', '/crm/contacts?business=todas')).body;
  assert.ok(list.every((c) => c.business === 'gfit'));
  const detail = (await sales('GET', `/crm/contacts/${mariaId}`)).body;
  assert.deepEqual(detail.links.map((l) => l.business), ['gfit'], 'só o relacionamento com a GFIT aparece');
  assert.equal(detail.other_companies, 1);
  assert.equal((await sales('POST', '/crm/contacts', { business: 'gika', full_name: 'Teste' })).status, 403);
  assert.equal((await sales('GET', '/crm/dashboard?business=gika')).body.businesses.length, 0);
  assert.equal((await sales('DELETE', `/crm/contacts/${mariaId}/links/gfit`)).status, 403, 'comercial não exclui');
  assert.equal((await sales('PUT', '/crm/whatsapp/accounts/gfit', { token: 'x' })).status, 403, 'tokens só pelo administrador');
  assert.equal((await sales('GET', '/crm/automations/gfit')).status, 403);
  // Contato só da Gika: invisível para ele.
  const g = await admin('POST', '/crm/contacts', { business: 'gika', full_name: 'Só Gika', phone: '(11) 3333-4444' });
  assert.equal((await sales('GET', `/crm/contacts/${g.body.id}`)).status, 404);
});

let dealId;
test('funil: etapas, proposta, perda exige motivo, ganho vira cliente e entra no painel', async () => {
  const stages = (await admin('GET', '/crm/meta')).body.stages.gfit;
  const d = await sales('POST', '/crm/deals', { business: 'gfit', contact_id: mariaId, product: 'Assinatura anual', value: '1.188,00', next_contact_date: '2026-12-20', extra: { plano: 'anual', alunos: 25, invalido: 'x' } });
  assert.equal(d.status, 201);
  dealId = d.body.id;
  assert.equal(d.body.value, 1188);
  assert.deepEqual(d.body.extra, { plano: 'anual', alunos: 25 });
  const offer = stages.find((s) => s.kind === 'proposta');
  const p = (await sales('PUT', `/crm/deals/${dealId}`, { stage_id: offer.id })).body;
  assert.ok(p.proposal_at);
  const lost = stages.find((s) => s.kind === 'perdido');
  assert.equal((await sales('PUT', `/crm/deals/${dealId}`, { stage_id: lost.id })).status, 400);
  assert.equal((await sales('PUT', `/crm/deals/${dealId}`, { stage_id: lost.id, lost_reason: 'Preço' })).body.status, 'perdida');
  const won = stages.find((s) => s.kind === 'ganho');
  const w = (await sales('PUT', `/crm/deals/${dealId}`, { stage_id: won.id })).body;
  assert.equal(w.status, 'ganha');
  assert.equal(w.lost_reason, null);
  assert.ok(w.activities.some((a) => a.type === 'etapa' && a.summary.includes('Fechado — ganho')));
  const c = (await admin('GET', `/crm/contacts/${mariaId}`)).body;
  assert.equal(c.links.find((l) => l.business === 'gfit').status, 'cliente');
  assert.equal(c.links.find((l) => l.business === 'gika').status, 'lead', 'a Gika não é afetada');
  const dash = (await admin('GET', '/crm/dashboard')).body;
  assert.equal(dash.per.gfit.sales, 1);
  assert.equal(dash.per.gfit.revenue, 1188);
  assert.equal(dash.per.gika.sales, 0, 'indicadores não se misturam');
  assert.equal(dash.per.gfit.proposals, 1);
  assert.equal((await sales('DELETE', `/crm/deals/${dealId}`)).status, 403);
});

test('etapas personalizadas por empresa', async () => {
  const cur = (await admin('GET', '/crm/stages/gamesoul?all=1')).body;
  const renamed = cur.map((s) => (s.kind === 'pos_venda' ? { ...s, name: 'Pós-venda e recompra' } : s));
  renamed.splice(1, 0, { name: 'Carrinho abandonado', kind: 'aberta' });
  const saved = (await admin('PUT', '/crm/stages/gamesoul', { stages: renamed })).body;
  assert.equal(saved.length, 10);
  assert.equal(saved[1].name, 'Carrinho abandonado');
  assert.equal((await admin('PUT', '/crm/stages/gamesoul', { stages: saved.filter((s) => s.kind !== 'ganho') })).status, 400);
  assert.equal((await admin('GET', '/crm/stages/gika')).body.length, 9, 'as outras empresas continuam com o padrão');
});

test('tarefas: atrasada calculada, conclusão registrada no histórico', async () => {
  const t = await sales('POST', '/crm/tasks', { business: 'gfit', title: 'Ligar para Maria', due_at: '2026-01-10T09:00', priority: 'alta', contact_id: mariaId });
  assert.equal(t.status, 201);
  assert.equal(t.body.state, 'atrasada');
  assert.equal(t.body.owner_id, salesUser.id, 'sem responsável, fica com quem criou');
  const late = (await sales('GET', '/crm/tasks?status=atrasada&business=gfit')).body;
  assert.ok(late.some((x) => x.id === t.body.id));
  assert.equal((await sales('POST', '/crm/tasks', { business: 'gika', title: 'x' })).status, 403);
  const done = (await sales('PUT', `/crm/tasks/${t.body.id}`, { status: 'concluida' })).body;
  assert.equal(done.state, 'concluida');
  const c = (await admin('GET', `/crm/contacts/${mariaId}`)).body;
  assert.ok(c.activities.some((a) => a.summary === 'Tarefa concluída: Ligar para Maria'));
});

const SECRET = 'segredo-do-app-gfit';
test('WhatsApp: configuração protegida, validação real na Meta e status conectado', async () => {
  assert.equal((await admin('PUT', '/crm/whatsapp/accounts/gfit', { phone_number_id: '1112223334' })).status, 400, 'GFIT usa o número da Game Soul');
  assert.equal((await admin('PUT', '/crm/whatsapp/accounts/gfit', { shares_with: '' })).body.shares_with, null, 'separa a GFIT para ter número próprio');
  const s = (await admin('PUT', '/crm/whatsapp/accounts/gfit', { phone_number_id: '1112223334', waba_id: '9998887776', token: 'EAAG-token-de-teste', app_secret: SECRET })).body;
  assert.equal(s.status, 'pendente_validacao');
  assert.equal(s.has_token, true);
  assert.equal(JSON.stringify(s).includes('EAAG'), false, 'o token nunca volta para a tela');
  const raw = db.prepare('SELECT token_enc FROM crm_wa_accounts WHERE business = ?').get('gfit').token_enc;
  assert.ok(raw.startsWith('v1:') && !raw.includes('EAAG'), 'token criptografado no banco');
  assert.equal((await admin('PUT', '/crm/whatsapp/accounts/gika', { phone_number_id: '1112223334' })).status, 400, 'um número por empresa');
  metaReply = (url) => (/\?fields=display/.test(url) ? new Response(JSON.stringify({ error: { code: 190, message: 'bad token' } }), { status: 401 }) : null);
  const bad = await admin('POST', '/crm/whatsapp/accounts/gfit/validate');
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /Token inválido/);
  assert.equal((await admin('GET', '/crm/whatsapp/accounts')).body.find((a) => a.business === 'gfit').status, 'erro');
  metaReply = null;
  const ok = (await admin('POST', '/crm/whatsapp/accounts/gfit/validate')).body;
  assert.equal(ok.status, 'conectado');
  assert.equal(ok.verified_name, 'GFIT Trainer');
  assert.ok(calls.some((c) => c.opts.headers?.Authorization === 'Bearer EAAG-token-de-teste'));
  assert.equal((await admin('POST', '/crm/whatsapp/accounts/gfit/subscribe')).body.webhook_subscribed_at !== null, true);
  const vt = ok.verify_token;
  const v = await fetch(`${base}/crm/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${vt}&hub.challenge=12345`);
  assert.equal(await v.text(), '12345');
  assert.equal((await fetch(`${base}/crm/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=1`)).status, 403);
});

let convId;
test('WhatsApp: webhook assinado cria lead, conversa e histórico; assinatura falsa é recusada', async () => {
  assert.equal(await webhook(inboundPayload('1112223334', '5521977776666', 'Oi, quero conhecer o app', 'wamid.IN1'), 'segredo-falso'), 401);
  assert.equal(await webhook(inboundPayload('1112223334', '5521977776666', 'Oi, quero conhecer o app', 'wamid.IN1'), SECRET), 200);
  assert.equal(await webhook(inboundPayload('1112223334', '5521977776666', 'Oi, quero conhecer o app', 'wamid.IN1'), SECRET), 200, 'reenvio da Meta não duplica');
  const convs = (await sales('GET', '/crm/whatsapp/conversations?business=gfit')).body;
  assert.equal(convs.length, 1);
  convId = convs[0].id;
  assert.equal(convs[0].unread, 1);
  assert.equal(convs[0].window_open, true);
  assert.equal(convs[0].contact_name, 'Carla Personal');
  const c = db.prepare('SELECT * FROM crm_contacts WHERE whatsapp = ?').get('5521977776666');
  const link = db.prepare('SELECT * FROM crm_contact_links WHERE contact_id = ? AND business = ?').get(c.id, 'gfit');
  assert.equal(link.status, 'lead');
  assert.equal(link.source, 'whatsapp');
  // Número de outra empresa (não configurado) não entra.
  assert.equal(await webhook(inboundPayload('5550000000', '5521911112222', 'oi', 'wamid.IN2'), SECRET), 200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_wa_messages').get().n, 1);
  // A Gika (outra empresa) não enxerga a conversa da GFIT.
  assert.equal((await admin('GET', '/crm/whatsapp/conversations?business=gika')).body.length, 0);
});

test('WhatsApp: envio pela Cloud API, status entregue/lido, janela de 24 h e modelos aprovados', async () => {
  const sent = await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { text: 'Olá Carla! Posso te mostrar o GFIT agora?' });
  assert.equal(sent.status, 200);
  const out = sent.body.messages.at(-1);
  assert.equal(out.direction, 'out');
  assert.equal(out.status, 'enviado');
  const call = calls.findLast((c) => c.url.endsWith('/1112223334/messages'));
  const body = JSON.parse(call.opts.body);
  assert.equal(body.to, '5521977776666');
  assert.equal(body.text.body, 'Olá Carla! Posso te mostrar o GFIT agora?');
  const wamid = db.prepare("SELECT wa_message_id FROM crm_wa_messages WHERE direction = 'out' ORDER BY id DESC").get().wa_message_id;
  const st = (status) => ({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '1112223334' }, statuses: [{ id: wamid, status }] } }] }] });
  await webhook(st('read'), SECRET);
  await webhook(st('delivered'), SECRET);
  assert.equal(db.prepare('SELECT status FROM crm_wa_messages WHERE wa_message_id = ?').get(wamid).status, 'lido', 'lido não volta para entregue');
  // Fora da janela de 24 h: texto livre é bloqueado; modelo só se aprovado.
  db.prepare("UPDATE crm_wa_conversations SET last_inbound_at = datetime('now', '-2 days') WHERE id = ?").run(convId);
  const blocked = await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { text: 'oi?' });
  assert.equal(blocked.status, 400);
  assert.match(blocked.body.error, /24 horas/);
  const tpl = (await admin('POST', '/crm/whatsapp/templates/gfit/sync')).body;
  assert.equal(tpl.length, 2);
  assert.equal((await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { template: { name: 'promo', language: 'pt_BR' } })).status, 400);
  assert.equal((await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { template: { name: 'retomada', language: 'pt_BR', params: [] } })).status, 400, 'variável obrigatória');
  const t = await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { template: { name: 'retomada', language: 'pt_BR', params: ['Carla'] } });
  assert.equal(t.status, 200);
  assert.equal(t.body.messages.at(-1).body, 'Olá Carla, podemos retomar?');
  // Falha da Meta fica registrada no histórico com o motivo.
  metaReply = (url) => (url.endsWith('/messages') ? new Response(JSON.stringify({ error: { code: 131026, message: 'x' } }), { status: 400 }) : null);
  assert.equal((await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { template: { name: 'retomada', language: 'pt_BR', params: ['Carla'] } })).status, 400);
  metaReply = null;
  const last = db.prepare("SELECT * FROM crm_wa_messages WHERE direction = 'out' ORDER BY id DESC").get();
  assert.equal(last.status, 'erro');
  assert.match(last.error, /não tem WhatsApp/);
});

test('WhatsApp: pedido de descadastro revoga consentimento; número desconectado não recebe nada', async () => {
  const c = db.prepare('SELECT id FROM crm_contacts WHERE whatsapp = ?').get('5521977776666');
  await admin('PUT', `/crm/contacts/${c.id}`, { consent_whatsapp: true, consent_source: 'Formulário do site', business: 'gfit' });
  assert.equal(db.prepare('SELECT consent_whatsapp FROM crm_contacts WHERE id = ?').get(c.id).consent_whatsapp, 1);
  await webhook(inboundPayload('1112223334', '5521977776666', 'SAIR', 'wamid.IN3'), SECRET);
  assert.equal(db.prepare('SELECT consent_whatsapp FROM crm_contacts WHERE id = ?').get(c.id).consent_whatsapp, 0);
  await admin('POST', '/crm/whatsapp/accounts/gfit/disconnect', {});
  const n = db.prepare('SELECT COUNT(*) n FROM crm_wa_messages').get().n;
  await webhook(inboundPayload('1112223334', '5521977776666', 'alô', 'wamid.IN4'), SECRET);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_wa_messages').get().n, n);
  assert.equal((await sales('POST', `/crm/whatsapp/conversations/${convId}/send`, { text: 'oi' })).status, 400);
  assert.equal((await admin('GET', '/crm/meta')).body.whatsapp.gfit.status, 'desconectado');
});

test('automações: desligadas por padrão; ligadas criam tarefa uma única vez; respostas rápidas', async () => {
  const before = db.prepare('SELECT COUNT(*) n FROM crm_tasks').get().n;
  await admin('POST', '/crm/automations/gfit/run');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM crm_tasks').get().n, before, 'nada roda desligado');
  const r = await admin('PUT', '/crm/automations/gfit/primeiro_atendimento', { enabled: true, params: { hours: 1 } });
  assert.equal(r.status, 200);
  assert.equal((await admin('PUT', '/crm/automations/gfit/boas_vindas', { enabled: true })).status, 400, 'boas-vindas exige texto');
  assert.equal((await admin('PUT', '/crm/automations/gfit/pos_venda', { params: { template: 'promo' } })).status, 400, 'modelo precisa estar aprovado');
  db.prepare("UPDATE crm_contact_links SET created_at = datetime('now', '-3 hours') WHERE business = 'gfit'").run();
  const lead = await admin('POST', '/crm/contacts', { business: 'gfit', full_name: 'Lead Sem Atendimento', email: 'semat@example.com' });
  db.prepare("UPDATE crm_contact_links SET created_at = datetime('now', '-3 hours') WHERE contact_id = ?").run(lead.body.id);
  db.prepare("DELETE FROM crm_activities WHERE contact_id = ?").run(lead.body.id);
  await admin('POST', '/crm/automations/gfit/run');
  await admin('POST', '/crm/automations/gfit/run');
  const tasks = db.prepare("SELECT * FROM crm_tasks WHERE origin = 'automacao:primeiro_atendimento' AND contact_id = ?").all(lead.body.id);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].business, 'gfit');
  const qr = await admin('POST', '/crm/whatsapp/quick-replies/gfit', { shortcut: '/preco', body: 'Nossos planos começam em...' });
  assert.equal(qr.body[0].shortcut, 'preco');
  assert.equal((await sales('GET', '/crm/whatsapp/quick-replies/gfit')).body.length, 1);
  assert.equal((await sales('GET', '/crm/whatsapp/quick-replies/gika')).status, 403);
});

test('relatórios por empresa e exportação em Excel', async () => {
  const rep = (await admin('GET', '/crm/reports')).body;
  const gfit = rep.summary.find((s) => s.business === 'gfit');
  assert.equal(gfit.sales, 1);
  assert.equal(gfit.revenue, 1188);
  assert.ok(gfit.avg_response_min !== null);
  assert.ok(rep.sources.some((s) => s.business === 'gfit' && s.source === 'whatsapp'));
  // Lead criado pelo webhook usa a data de São Paulo (não a data UTC do servidor).
  const { localToday } = await import('../server/crm/service.js');
  assert.equal(db.prepare("SELECT entry_date FROM crm_contact_links WHERE business = 'gfit' AND source = 'whatsapp'").get().entry_date, localToday());
  const x = await fetch(base + '/crm/reports/export?format=xlsx', { headers: { cookie: '' } });
  assert.equal(x.status, 401);
  const r = await admin('GET', '/crm/reports/export?format=csv');
  assert.equal(r.status, 200);
  assert.match(r.text, /Empresa;Leads/);
  assert.equal((await sales('GET', '/crm/reports/export')).status, 403, 'exportação exige administrar relatórios');
});

test('LGPD: portabilidade e anonimização apagam dados pessoais e conversas', async () => {
  const c = db.prepare('SELECT id FROM crm_contacts WHERE whatsapp = ?').get('5521977776666');
  const ex = (await admin('GET', `/crm/contacts/${c.id}/export`)).body;
  assert.equal(ex.titular.whatsapp, '5521977776666');
  assert.ok(ex.mensagens_whatsapp.length >= 2);
  assert.equal((await sales('POST', `/crm/contacts/${c.id}/anonymize`)).status, 403);
  assert.equal((await admin('POST', `/crm/contacts/${c.id}/anonymize`, { reason: 'Pedido por e-mail' })).status, 200);
  const after = db.prepare('SELECT * FROM crm_contacts WHERE id = ?').get(c.id);
  assert.equal(after.whatsapp, null);
  assert.match(after.full_name, /anonimizado/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM crm_wa_messages m JOIN crm_wa_conversations v ON v.id = m.conversation_id WHERE v.contact_id = ? AND m.body IS NOT NULL").get(c.id).n, 0);
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE action = 'anonymize'").get());
});

test('importação dos dados existentes (leads e assinantes) sem duplicar', async () => {
  await admin('POST', '/data/leads', { business: 'gika', name: 'Lead Antigo', phone: '(31) 98765-4321', source: 'site', stage: 'proposta_enviada' });
  await admin('POST', '/data/gfit_customers', { name: 'Studio Fit', email: 'studio@example.com', plan: 'mensal', amount: 99, status: 'ativo' });
  const pre = (await admin('GET', '/crm/import')).body;
  assert.equal(pre.find((p) => p.key === 'leads').pending, 1);
  const r1 = (await admin('POST', '/crm/import', {})).body;
  assert.equal(r1.imported.leads, 1);
  assert.equal(r1.imported.gfit_customers, 1);
  await admin('POST', '/crm/import', {});
  assert.equal(db.prepare("SELECT COUNT(*) n FROM crm_contacts WHERE full_name = 'Lead Antigo'").get().n, 1);
  const d = db.prepare("SELECT d.*, s.kind FROM crm_deals d JOIN crm_stages s ON s.id = d.stage_id JOIN crm_contacts c ON c.id = d.contact_id WHERE c.full_name = 'Lead Antigo'").get();
  assert.equal(d.kind, 'proposta');
  const g = db.prepare("SELECT * FROM crm_deals WHERE title LIKE '%Studio Fit%'").get();
  assert.equal(g.status, 'ganha');
  assert.equal(g.value, 99);
  assert.equal((await sales('POST', '/crm/import', {})).status, 403);
});

test('WhatsApp: número compartilhado (Game Soul + GFIT) — roteamento, transferência e envio pelo número da dona', async () => {
  // A GFIT volta a usar o número da Game Soul (antes, apaga as credenciais do número próprio).
  assert.equal((await admin('PUT', '/crm/whatsapp/accounts/gfit', { shares_with: 'gamesoul' })).status, 400, 'com número próprio configurado não compartilha');
  await admin('POST', '/crm/whatsapp/accounts/gfit/disconnect', { wipe: true });
  assert.equal((await admin('PUT', '/crm/whatsapp/accounts/gfit', { shares_with: 'gamesoul' })).body.shares_with, 'gamesoul');
  assert.equal((await admin('PUT', '/crm/whatsapp/accounts/gamesoul', { shares_with: 'gfit' })).status, 400, 'a dona não pode compartilhar o número de outra');
  await admin('PUT', '/crm/whatsapp/accounts/gamesoul', { phone_number_id: '7770001112', token: 'EAAG-gs', app_secret: SECRET });
  // Validar pela GFIT valida o número da Game Soul.
  assert.equal((await admin('POST', '/crm/whatsapp/accounts/gfit/validate')).body.status, 'conectado');
  const acc = (await admin('GET', '/crm/whatsapp/accounts')).body;
  assert.equal(acc.find((x) => x.business === 'gfit').status, 'conectado');
  assert.equal(acc.find((x) => x.business === 'gfit').phone_number_id, '7770001112');

  // Cliente novo no número 2 entra na Game Soul (dona do número).
  assert.equal(await webhook(inboundPayload('7770001112', '5511955554444', 'Quero testar o app de treino', 'wamid.SH1', 'Rafa Personal'), SECRET), 200);
  const conv = db.prepare("SELECT * FROM crm_wa_conversations WHERE wa_id = '5511955554444'").get();
  assert.equal(conv.business, 'gamesoul');
  const detail = (await admin('GET', `/crm/whatsapp/conversations/${conv.id}`)).body;
  assert.deepEqual(detail.move_to, ['gfit']);
  // Quem atende transfere para a GFIT: conversa, mensagens e lead vão junto; o lead automático sai da Game Soul.
  const moved = (await admin('PUT', `/crm/whatsapp/conversations/${conv.id}`, { business: 'gfit' })).body;
  assert.equal(moved.business, 'gfit');
  assert.equal(db.prepare('SELECT business FROM crm_wa_messages WHERE conversation_id = ?').get(conv.id).business, 'gfit');
  assert.ok(db.prepare("SELECT 1 FROM crm_contact_links WHERE contact_id = ? AND business = 'gfit'").get(conv.contact_id));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM crm_contact_links WHERE contact_id = ? AND business = 'gamesoul'").get(conv.contact_id).n, 0);
  assert.equal((await admin('PUT', `/crm/whatsapp/conversations/${conv.id}`, { business: 'gika' })).status, 400, 'Gika usa outro número');
  // As próximas mensagens desse cliente já caem na GFIT.
  await webhook(inboundPayload('7770001112', '5511955554444', 'Qual o valor do plano?', 'wamid.SH2', 'Rafa Personal'), SECRET);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM crm_wa_messages WHERE conversation_id = ? AND direction = 'in'").get(conv.id).n, 2);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM crm_wa_conversations WHERE wa_id = '5511955554444'").get().n, 1);
  // A resposta da GFIT sai pelo número 2 (Phone Number ID da Game Soul).
  calls.length = 0;
  assert.equal((await admin('POST', `/crm/whatsapp/conversations/${conv.id}/send`, { text: 'O plano mensal é R$ 49.' })).status, 200);
  assert.ok(calls.some((c) => c.url.includes('/7770001112/messages')));
  // Cliente que já é da GFIT e escreve pela primeira vez no número 2 vai direto para a GFIT.
  const gfitOnly = db.prepare("SELECT c.whatsapp FROM crm_contacts c JOIN crm_contact_links l ON l.contact_id = c.id WHERE l.business = 'gfit' AND c.whatsapp IS NOT NULL AND c.whatsapp <> '5511955554444' AND NOT EXISTS (SELECT 1 FROM crm_contact_links x WHERE x.contact_id = c.id AND x.business = 'gamesoul') LIMIT 1").get();
  if (gfitOnly) {
    db.prepare('DELETE FROM crm_wa_conversations WHERE wa_id = ?').run(gfitOnly.whatsapp);
    await webhook(inboundPayload('7770001112', gfitOnly.whatsapp, 'oi de novo', 'wamid.SH3'), SECRET);
    assert.equal(db.prepare('SELECT business FROM crm_wa_conversations WHERE wa_id = ?').get(gfitOnly.whatsapp).business, 'gfit');
  }
});

test('WhatsApp: robô de primeiro atendimento — menu, escolha encaminha para a empresa certa, atendente assume', async () => {
  const sent = () => calls.filter((c) => c.url.includes('/7770001112/messages')).map((c) => JSON.parse(c.opts.body).text?.body || '');
  const bot = (await admin('GET', '/crm/whatsapp/bot/gfit')).body;
  assert.equal(bot.business, 'gamesoul', 'GFIT e Game Soul usam o mesmo robô (mesmo número)');
  assert.equal(bot.enabled, false, 'desligado por padrão');
  assert.equal((await sales('PUT', '/crm/whatsapp/bot/gamesoul', { ...bot, enabled: true })).status, 403);
  assert.equal((await admin('PUT', '/crm/whatsapp/bot/gamesoul', { ...bot, enabled: true, greeting: '' })).status, 400);
  assert.equal((await admin('PUT', '/crm/whatsapp/bot/gamesoul', { ...bot, enabled: true })).body.enabled, true);

  calls.length = 0;
  await webhook(inboundPayload('7770001112', '5511933332222', 'Boa tarde', 'wamid.BOT1', 'Lucas Treinador'), SECRET);
  await wa._botIdle();
  assert.match(sent()[0], /^Olá, Lucas!/);
  assert.match(sent()[0], /3 - App GFIT Trainer/);
  const conv = db.prepare("SELECT * FROM crm_wa_conversations WHERE wa_id = '5511933332222'").get();
  assert.equal(conv.business, 'gamesoul');
  assert.equal(conv.bot_state, 'menu');
  // Resposta inválida: repete o menu; a escolha "3" leva a conversa (e o lead) para a GFIT.
  await webhook(inboundPayload('7770001112', '5511933332222', 'quanto custa?', 'wamid.BOT2'), SECRET);
  await wa._botIdle();
  assert.match(sent().at(-1), /^Não entendi/);
  await webhook(inboundPayload('7770001112', '5511933332222', '3', 'wamid.BOT3'), SECRET);
  await wa._botIdle();
  const after = db.prepare('SELECT * FROM crm_wa_conversations WHERE id = ?').get(conv.id);
  assert.equal(after.business, 'gfit');
  assert.equal(after.bot_state, null);
  assert.ok(JSON.parse(after.tags).includes('demonstração'));
  assert.match(sent().at(-1), /app GFIT Trainer/);
  assert.ok(db.prepare("SELECT 1 FROM crm_activities WHERE contact_id = ? AND business = 'gfit' AND summary LIKE 'Robô de atendimento%'").get(after.contact_id));
  // Depois da escolha, o robô fica quieto: a conversa é da equipe.
  const n = sent().length;
  await webhook(inboundPayload('7770001112', '5511933332222', 'ok, aguardo', 'wamid.BOT4'), SECRET);
  await wa._botIdle();
  assert.equal(sent().length, n);
  // Duas respostas inválidas seguidas: o robô avisa que um atendente vai responder e para.
  await webhook(inboundPayload('7770001112', '5511922221111', 'oi', 'wamid.BOT5', 'Ana'), SECRET);
  await webhook(inboundPayload('7770001112', '5511922221111', 'hm', 'wamid.BOT6'), SECRET);
  await webhook(inboundPayload('7770001112', '5511922221111', 'não sei', 'wamid.BOT7'), SECRET);
  await wa._botIdle();
  assert.match(sent().at(-1), /Um atendente vai te responder/);
  assert.equal(db.prepare("SELECT bot_state FROM crm_wa_conversations WHERE wa_id = '5511922221111'").get().bot_state, null);
  // Atendente respondendo durante o menu desliga o robô naquela conversa.
  await webhook(inboundPayload('7770001112', '5511911110000', 'olá', 'wamid.BOT8', 'Bia'), SECRET);
  await wa._botIdle();
  const c3 = db.prepare("SELECT id FROM crm_wa_conversations WHERE wa_id = '5511911110000'").get();
  await admin('POST', `/crm/whatsapp/conversations/${c3.id}/send`, { text: 'Oi Bia, aqui é a Gi!' });
  assert.equal(db.prepare('SELECT bot_state FROM crm_wa_conversations WHERE id = ?').get(c3.id).bot_state, null);
  await admin('PUT', '/crm/whatsapp/bot/gamesoul', { ...bot, enabled: false });
});

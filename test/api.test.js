import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.RATE_LIMIT = 'off';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gika-test-'));
const { openDb, closeDb } = await import('../server/db.js');
const { seed } = await import('../server/seed.js');
const { createApp } = await import('../server/index.js');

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

// Cliente simples com cookie de sessão.
function client() {
  let cookie = '';
  const fn = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json };
  };
  fn.cookie = () => cookie;
  return fn;
}

const admin = client();

test('primeiro acesso cria administrador e bloqueia novo setup', async () => {
  assert.equal((await admin('GET', '/auth/status')).body.needsSetup, true);
  assert.equal((await admin('POST', '/auth/setup', { name: 'Gika', email: 'adm@example.com', password: 'curta' })).status, 400);
  assert.equal((await admin('POST', '/auth/setup', { name: 'Gika', email: 'adm@example.com', password: 'senha1234' })).status, 201);
  assert.equal((await client()('POST', '/auth/setup', { name: 'X', email: 'x@example.com', password: 'senha1234' })).status, 403);
});

test('rotas exigem autenticação e cabeçalho anti-CSRF', async () => {
  assert.equal((await client()('GET', '/data/students')).status, 401);
  const res = await fetch(base + '/data/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 403);
});

test('validação de campos retorna erros por campo', async () => {
  const r = await admin('POST', '/data/students', { full_name: '', email: 'invalido', category: 'x', start_date: '2026-02-31' });
  assert.equal(r.status, 400);
  assert.ok(r.body.fields.full_name && r.body.fields.email && r.body.fields.category && r.body.fields.start_date);
});

let studentId;
test('lead convertido em aluno aproveita os dados e cria consultoria', async () => {
  const lead = (await admin('POST', '/data/leads', { name: 'Lead Teste', email: 'lead@example.com', source: 'site', modality_interest: 'online', goal: 'Força' })).body;
  await admin('POST', '/data/lead_interactions', { lead_id: lead.id, summary: 'Conversa inicial' });
  const s = await admin('POST', `/leads/${lead.id}/convert`, { program_id: 1 });
  assert.equal(s.status, 201);
  studentId = s.body.id;
  assert.equal(s.body.email, 'lead@example.com');
  assert.equal(s.body.goal, 'Força');
  assert.equal(s.body.category, 'online');
  const l = (await admin('GET', `/data/leads/${lead.id}`)).body;
  assert.equal(l.stage, 'fechado');
  assert.equal(l.student_id, studentId);
  assert.equal((await admin('GET', `/data/consulting?student_id=${studentId}`)).body.length, 1);
  assert.equal((await admin('GET', `/data/communications?student_id=${studentId}`)).body.length, 1);
  assert.equal((await admin('POST', `/leads/${lead.id}/convert`, {})).status, 400);
});

test('indicadores contam conversão e renovação', async () => {
  await admin('PUT', `/data/students/${studentId}`, { contract_end_date: '2026-12-31' });
  assert.equal((await admin('POST', `/students/${studentId}/renew`, { contract_end_date: '2026-01-01' })).status, 400);
  assert.equal((await admin('POST', `/students/${studentId}/renew`, { contract_end_date: '2027-03-31' })).status, 200);
  const today = new Date().toISOString().slice(0, 10);
  const ind = (await admin('GET', `/indicators?from=${today.slice(0, 8)}01&to=${today.slice(0, 8)}31`)).body;
  assert.equal(ind.current.conversions, 1);
  assert.equal(ind.current.renewals, 1);
  const dash = (await admin('GET', '/dashboard?period=anual')).body;
  assert.equal(dash.kpis.active_students, 1);
  assert.equal(dash.kpis.online, 1);
});

test('profissional acessa apenas módulos autorizados', async () => {
  await admin('POST', '/admin/users', { name: 'Prof', email: 'prof@example.com', password: 'senha1234', role: 'profissional', permissions: ['alunos'] });
  const prof = client();
  assert.equal((await prof('POST', '/auth/login', { email: 'prof@example.com', password: 'senha1234' })).status, 200);
  assert.equal((await prof('GET', '/data/students')).status, 200);
  assert.equal((await prof('GET', '/data/leads')).status, 403);
  assert.equal((await prof('GET', '/admin/users')).status, 403);
  assert.equal((await prof('GET', '/dashboard')).status, 403);
});

test('alunos não têm acesso ao sistema', async () => {
  const r = await admin('POST', '/admin/users', { name: 'Aluno', email: 'aluno@example.com', password: 'senha1234', role: 'aluno', student_id: studentId });
  assert.equal(r.status, 400);
  // Mesmo um usuário de aluno antigo, vindo do banco, não consegue entrar.
  const { db } = await import('../server/db.js');
  const bcrypt = (await import('bcryptjs')).default;
  db.prepare(`INSERT INTO users (name, email, password_hash, role, permissions, student_id) VALUES ('Antigo', 'antigo@example.com', ?, 'aluno', '[]', ?)`).run(bcrypt.hashSync('senha1234', 4), studentId);
  const aluno = client();
  assert.equal((await aluno('POST', '/auth/login', { email: 'antigo@example.com', password: 'senha1234' })).status, 403);
  assert.equal((await aluno('GET', '/me/profile')).status, 401);
});

test('login bloqueia após tentativas repetidas', async () => {
  const c = client();
  for (let i = 0; i < 5; i++) assert.equal((await c('POST', '/auth/login', { email: 'nobody@example.com', password: 'x' })).status, 401);
  assert.equal((await c('POST', '/auth/login', { email: 'nobody@example.com', password: 'x' })).status, 429);
});

test('histórico registra alterações e backup pode ser restaurado', async () => {
  const hist = (await admin('GET', `/students/${studentId}/history`)).body;
  assert.ok(hist.some((h) => h.summary.includes('Renovação')));
  const b = await admin('POST', '/admin/backups');
  assert.equal(b.status, 201);
  await admin('POST', '/data/leads', { name: 'Depois do backup', source: 'outros' });
  assert.equal((await admin('POST', `/admin/backups/${b.body.name}/restore`)).status, 200);
  const leads = (await admin('GET', '/data/leads?q=Depois')).body;
  assert.equal(leads.length, 0);
});

test('anonimização remove dados pessoais (LGPD)', async () => {
  assert.equal((await admin('POST', `/students/${studentId}/anonymize`, { confirm: 'nao' })).status, 400);
  assert.equal((await admin('POST', `/students/${studentId}/anonymize`, { confirm: 'ANONIMIZAR' })).status, 200);
  const s = (await admin('GET', `/data/students/${studentId}`)).body;
  assert.match(s.full_name, /anonimizado/);
  assert.equal(s.email, null);
  assert.equal(s.status, 'arquivado');
});

test('financeiro consolida por empresa e gera recorrentes', async () => {
  const add = (b) => admin('POST', '/data/finance_entries', b);
  assert.equal((await add({ business: 'gika', kind: 'receita', description: 'Mensalidades', amount: 5000, due_date: '2026-01-10', paid: true, recurring: false })).status, 201);
  assert.equal((await add({ business: 'gfit', kind: 'despesa', description: 'Servidor', amount: 300, due_date: '2026-01-15', recurring: true })).status, 201);
  assert.equal((await add({ business: 'xyz', kind: 'despesa', description: 'X', amount: 1, due_date: '2026-01-15' })).status, 400);
  const f = (await admin('GET', '/office/finance?month=2026-01')).body;
  assert.equal(f.totals.receitas, 5000);
  assert.equal(f.totals.despesas, 300);
  assert.equal(f.byBusiness.find((b) => b.business === 'gfit').resultado, -300);
  // Grupo / Ecossistema consolidado: soma grupo + empresas, sem o Pessoal.
  await add({ business: 'grupo', kind: 'despesa', description: 'Contador', amount: 200, due_date: '2026-01-20', recurring: false });
  await add({ business: 'pessoal', kind: 'despesa', description: 'Aluguel', amount: 1000, due_date: '2026-01-05', recurring: false });
  const c = (await admin('GET', '/office/finance?month=2026-01&business=grupo&consolidado=1')).body;
  assert.equal(c.consolidado, true);
  assert.equal(c.totals.receitas, 5000);
  assert.equal(c.totals.despesas, 500);
  assert.equal(c.pagar.total, 500);
  assert.equal(c.byBusiness.find((b) => b.business === 'gfit').pagar, 300);
  assert.ok(!c.byBusiness.some((b) => b.business === 'pessoal'));
  assert.equal((await admin('GET', '/office/finance?month=2026-01&business=grupo')).body.totals.despesas, 200);
  const y = (await admin('GET', '/office/finance/year?year=2026&business=grupo&consolidado=1')).body;
  assert.equal(y.despesas[0], 500);
  assert.equal(y.receitas[0], 5000);
  assert.equal((await admin('POST', '/office/finance/recurring', { month: '2026-02' })).body.created, 1);
  assert.equal((await admin('POST', '/office/finance/recurring', { month: '2026-02' })).body.created, 0);
  const ov = (await admin('GET', '/office/overview')).body;
  assert.ok(ov.finance && ov.tasks && Array.isArray(ov.kpis));
  // CEO 360 por empresa: só os dados da empresa escolhida.
  const g = (await admin('GET', '/office/overview?business=gfit')).body;
  assert.equal(g.business, 'gfit');
  assert.deepEqual(g.finance.byBusiness.map((b) => b.business), ['gfit']);
  assert.ok(g.tasks.next.every((x) => x.business === 'gfit') && g.tasks.overdue.every((x) => x.business === 'gfit'));
  assert.equal(g.gika, undefined);
  assert.equal(g.gamesoul, undefined);
  assert.ok(g.gfit);
});

test('cofre guarda senha criptografada e registra visualização', async () => {
  const created = await admin('POST', '/vault', { business: 'gfit', title: 'Painel GFIT', login: 'adm', secret: 'Segredo#123' });
  assert.equal(created.status, 201);
  assert.equal(created.body.has_secret, true);
  assert.equal(created.body.secret_enc, undefined);
  const { db } = await import('../server/db.js');
  const raw = db.prepare('SELECT secret_enc FROM vault WHERE id = ?').get(created.body.id).secret_enc;
  assert.ok(!raw.includes('Segredo'));
  assert.equal((await admin('POST', `/vault/${created.body.id}/reveal`)).body.secret, 'Segredo#123');
  assert.ok(db.prepare(`SELECT 1 FROM audit_log WHERE entity = 'vault' AND action = 'reveal'`).get());
  // profissional sem a permissão "acessos" não lê o cofre
  await admin('POST', '/admin/users', { name: 'Pro2', email: 'pro2@example.com', role: 'profissional', password: 'senha1234', permissions: ['financeiro'] });
  const pro = client();
  await pro('POST', '/auth/login', { email: 'pro2@example.com', password: 'senha1234' });
  assert.equal((await pro('GET', '/vault')).status, 403);
  assert.equal((await pro('GET', '/office/finance?month=2026-01')).status, 200);
  assert.equal((await pro('GET', '/office/overview')).status, 403);
});

test('pedido da Game Soul baixa e devolve estoque', async () => {
  const p = (await admin('POST', '/data/gs_products', { name: 'Faixa elástica', price: 50, cost: 20, stock: 10, min_stock: 2 })).body;
  const o = await admin('POST', '/data/gs_orders', { customer: 'Ana', channel: 'instagram', product_id: p.id, quantity: 3, total: 150 });
  assert.equal(o.status, 201);
  const stock = async () => (await admin('GET', `/data/gs_products/${p.id}`)).body.stock;
  assert.equal(await stock(), 7);
  await admin('PUT', `/data/gs_orders/${o.body.id}`, { quantity: 5 });
  assert.equal(await stock(), 5);
  await admin('PUT', `/data/gs_orders/${o.body.id}`, { status: 'cancelado' });
  assert.equal(await stock(), 10);
  await admin('PUT', `/data/gs_orders/${o.body.id}`, { status: 'pago' });
  assert.equal(await stock(), 5);
  await admin('DELETE', `/data/gs_orders/${o.body.id}`);
  assert.equal(await stock(), 10);
  const d = (await admin('GET', '/office/gamesoul')).body;
  assert.equal(typeof d.kpis.revenue, 'number');
});

test('lead da GFIT vira assinante e entra na receita recorrente', async () => {
  const l = (await admin('POST', '/data/gfit_leads', { name: 'Studio Move', stage: 'demonstracao' })).body;
  const c = await admin('POST', `/office/gfit/leads/${l.id}/convert`, { status: 'ativo', amount: 89.9 });
  assert.equal(c.status, 201);
  assert.equal((await admin('POST', `/office/gfit/leads/${l.id}/convert`, {})).status, 400);
  assert.equal((await admin('GET', `/data/gfit_leads/${l.id}`)).body.stage, 'fechado');
  const d = (await admin('GET', '/office/gfit')).body;
  assert.equal(d.kpis.active, 1);
  assert.equal(d.kpis.mrr, 89.9);
  await admin('PUT', `/data/gfit_customers/${c.body.id}`, { status: 'cancelado' });
  assert.ok((await admin('GET', `/data/gfit_customers/${c.body.id}`)).body.canceled_at);
});

test('planilhas: exporta, valida e importa dados colados', async () => {
  const res = await fetch(base + '/data/finance_entries/export?format=csv', { headers: { cookie: (await admin('GET', '/auth/me')) && '' } });
  assert.equal(res.status, 401);
  // dados colados do Excel (separados por tabulação), com rótulos e formato brasileiro
  const ok = 'Empresa\tTipo\tDescrição\tValor (R$)\tVencimento / competência\tPago / recebido\n' +
    'GFIT Trainer\tDespesa\tHospedagem\t1.234,56\t05/03/2026\tSim\n' +
    'Game Soul Sports\tReceita\tVenda feira\t300\t2026-03-10\tNão\n';
  const check = await admin('POST', '/data/finance_entries/import', { text: ok });
  assert.equal(check.status, 200);
  assert.equal(check.body.errors.length, 0);
  assert.equal(check.body.committed, false);
  assert.equal((await admin('GET', '/data/finance_entries?q=Hospedagem')).body.length, 0);
  const done = await admin('POST', '/data/finance_entries/import', { text: ok, commit: true });
  assert.equal(done.body.created, 2);
  const row = (await admin('GET', '/data/finance_entries?q=Hospedagem')).body[0];
  assert.equal(row.amount, 1234.56);
  assert.equal(row.due_date, '2026-03-05');
  assert.equal(row.paid, true);
  // linha com erro: nada é gravado
  const bad = 'Empresa\tTipo\tDescrição\tValor (R$)\tVencimento / competência\nGFIT Trainer\tDespesa\tA\t10\t01/04/2026\nEmpresa X\tDespesa\tB\t10\t01/04/2026\n';
  const r = await admin('POST', '/data/finance_entries/import', { text: bad, commit: true });
  assert.equal(r.body.committed, false);
  assert.equal(r.body.errors[0].line, 3);
  assert.equal((await admin('GET', '/data/finance_entries?q=A&from=2026-04-01&to=2026-04-30')).body.length, 0);
  // atualização por ID
  const upd = await admin('POST', '/data/finance_entries/import', { text: `ID;Valor (R$)\n${row.id};99,90`, commit: true });
  assert.equal(upd.body.updated, 1);
  assert.equal((await admin('GET', `/data/finance_entries/${row.id}`)).body.amount, 99.9);
  assert.equal((await admin('GET', `/data/finance_entries/${row.id}`)).body.description, 'Hospedagem');
});

test('Google Agenda: importa .ics, recorrência, cancelados e remoções', async () => {
  const { applyFeed, toLocal } = await import('../server/calendar.js');
  const { db } = await import('../server/db.js');
  const d = new Date(Date.now() + 3 * 86400000);
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  const ics = (extra = '') => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:test\r\nBEGIN:VEVENT\r\nUID:a1\r\nDTSTART:${ymd}T130000Z\r\nDTEND:${ymd}T140000Z\r\nSUMMARY:Reunião Google\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:r1\r\nDTSTART:${ymd}T110000Z\r\nDTEND:${ymd}T120000Z\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\nSUMMARY:Semanal\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:c1\r\nDTSTART:${ymd}T150000Z\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\n${extra}END:VCALENDAR\r\n`;
  const id = db.prepare(`INSERT INTO calendar_feeds (name, url, business) VALUES ('Teste', 'https://calendar.google.com/x.ics', 'gika')`).run().lastInsertRowid;
  const feed = db.prepare('SELECT * FROM calendar_feeds WHERE id = ?').get(id);
  const r1 = applyFeed(feed, ics());
  assert.equal(r1.total, 4);
  assert.equal(r1.created, 4);
  const ev = db.prepare(`SELECT * FROM events WHERE feed_id = ? AND external_uid = 'a1'`).get(id);
  assert.equal(ev.start_at, toLocal(new Date(`${d.toISOString().slice(0, 10)}T13:00:00Z`)));
  assert.equal(ev.start_at.slice(11, 16), '10:00'); // 13h UTC = 10h em Brasília
  assert.equal(ev.business, 'gika');
  // Re-sincronizar não duplica; evento removido no Google sai do sistema.
  const noA1 = ics().replace(/BEGIN:VEVENT\r\nUID:a1[\s\S]*?END:VEVENT\r\n/, '');
  const r2 = applyFeed(feed, noA1);
  assert.equal(r2.created, 0);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM events WHERE feed_id = ?').get(id).c, 3);
  // Evento externo não pode ser editado no sistema.
  const sem = db.prepare(`SELECT id FROM events WHERE feed_id = ? LIMIT 1`).get(id);
  assert.equal((await admin('PUT', `/data/events/${sem.id}`, { title: 'x' })).status, 400);
  assert.equal((await admin('DELETE', `/data/events/${sem.id}`)).status, 400);
  // Desconectar remove os eventos.
  assert.equal((await admin('DELETE', `/calendar/feeds/${id}`)).status, 204);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM events WHERE feed_id = ?').get(id).c, 0);
});

test('Google Agenda: link .ics privado e validação do endereço', async () => {
  const created = await admin('POST', '/data/events', { title: 'Avaliação Ana', type: 'avaliacao', start_at: '2030-01-10T09:00', business: 'gika' });
  assert.equal(created.status, 201);
  const { body } = await admin('POST', '/calendar/token');
  assert.match(body.feedUrl, /\/api\/calendar\/feed\/[\w-]+\.ics$/);
  const res = await fetch(base + body.feedUrl.split('/api')[1]);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/calendar/);
  const text = await res.text();
  assert.match(text, /BEGIN:VCALENDAR/);
  assert.match(text, /Avaliação Ana/);
  assert.equal((await fetch(base + '/calendar/feed/tokeninvalidotokeninvalidotokeninvalido.ics')).status, 404);
  // Renovar o link invalida o anterior.
  await admin('POST', '/calendar/token');
  assert.equal((await fetch(base + body.feedUrl.split('/api')[1])).status, 404);
  // Só aceita endereços de provedores de agenda.
  const bad = await admin('POST', '/calendar/feeds', { name: 'X', url: 'http://127.0.0.1/x.ics', business: 'grupo' });
  assert.equal(bad.status, 400);
  const bad2 = await admin('POST', '/calendar/feeds', { name: 'X', url: 'https://evil.example.com/x.ics', business: 'grupo' });
  assert.equal(bad2.status, 400);
});

test('Agentes de IA: consulta dados, cria tarefa e guarda a conversa', async () => {
  const agents = await import('../server/agents.js');
  const calls = [];
  agents.setClientFactory(() => ({
    beta: {
      messages: {
        create: async (params) => {
          calls.push(JSON.parse(JSON.stringify(params)));
          if (calls.length === 1) return { stop_reason: 'tool_use', content: [
            { type: 'text', text: 'Vou consultar.' },
            { type: 'tool_use', id: 't1', name: 'resumir_registros', input: { cadastro: 'finance_entries', agrupar_por: 'kind', somar: 'amount' } },
            { type: 'tool_use', id: 't2', name: 'criar_tarefa', input: { titulo: 'Revisar caixa', empresa: 'gika', prazo: '2030-01-05' } },
            { type: 'tool_use', id: 't3', name: 'listar_registros', input: { cadastro: 'students' } },
          ] };
          return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Resumo: **caixa ok**.' }] };
        },
      },
    },
  }));
  // Sem chave configurada, o agente avisa.
  const st = await admin('GET', '/agentes');
  assert.equal(st.status, 200);
  assert.ok(st.body.agents.some((a) => a.key === 'financeiro'));
  if (!process.env.ANTHROPIC_API_KEY) {
    const res = await fetch(base + '/agentes/financeiro/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text: 'Oi' }) });
    assert.match(await res.text(), /event: error[\s\S]*não foi configurada/);
  }
  assert.equal((await admin('PUT', '/agentes/key', { key: 'abc' })).status, 400);
  assert.equal((await admin('PUT', '/agentes/key', { key: 'sk-ant-api03-' + 'x'.repeat(40) })).status, 200);
  assert.equal((await admin('GET', '/agentes')).body.status.configured, true);

  const res = await fetch(base + '/agentes/financeiro/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text: 'Como está o caixa?' }) });
  const body = await res.text();
  assert.match(body, /event: step/);
  assert.match(body, /event: done[\s\S]*caixa ok/);
  const done = JSON.parse(body.match(/event: done\ndata: (.*)/)[1]);
  assert.equal(done.created.length, 1);
  // O segundo pedido à IA leva os resultados das ferramentas; cadastro fora do agente é recusado.
  const results = calls[1].messages.at(-1).content;
  assert.equal(results.length, 3);
  assert.match(results[0].content, /registros_considerados/);
  assert.equal(results[2].is_error, true);
  assert.equal(calls[0].model, 'claude-sonnet-5-5');
  assert.ok(calls[0].system.includes('Agente Financeiro'));
  // Conversa salva e visível só para o dono.
  const chat = await admin('GET', `/agentes/chats/${done.chatId}`);
  assert.equal(chat.body.messages.length, 2);
  assert.equal(chat.body.messages[0].text, 'Como está o caixa?');
  assert.deepEqual(chat.body.messages[1].tools.sort(), ['criar_tarefa', 'listar_registros', 'resumir_registros']);
  const tasks = await admin('GET', '/data/tasks?q=Revisar caixa');
  assert.ok(tasks.body.some((t) => t.title === 'Revisar caixa'));
  assert.equal((await admin('DELETE', `/agentes/chats/${done.chatId}`)).status, 204);
  await admin('PUT', '/agentes/key', { key: '' });
});

test('Secretária Pessoal: agenda compromisso e salva anotação', async () => {
  const agents = await import('../server/agents.js');
  let n = 0;
  agents.setClientFactory(() => ({ beta: { messages: { create: async () => (++n === 1
    ? { stop_reason: 'tool_use', content: [
      { type: 'tool_use', id: 'a', name: 'agendar_compromisso', input: { titulo: 'Ligar para o contador', inicio: '2030-02-01T10:00', empresa: 'pessoal' } },
      { type: 'tool_use', id: 'b', name: 'criar_anotacao', input: { titulo: 'Levar documentos', empresa: 'pessoal' } },
      { type: 'tool_use', id: 'c', name: 'criar_registro', input: { cadastro: 'ideas', dados: { title: 'Parceria GS x GFIT', business: 'gamesoul' } } },
      { type: 'tool_use', id: 'd', name: 'listar_registros', input: { cadastro: 'anamneses' } },
    ] }
    : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Pronto, agendado.' }] }) } } }));
  await admin('PUT', '/agentes/key', { key: 'sk-ant-api03-' + 'y'.repeat(40) });
  assert.ok((await admin('GET', '/agentes')).body.agents.some((a) => a.key === 'secretaria'));
  const res = await fetch(base + '/agentes/secretaria/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text: 'Me lembre de ligar para o contador dia 1/2 às 10h' }) });
  const done = JSON.parse((await res.text()).match(/event: done\ndata: (.*)/)[1]);
  assert.equal(done.created.length, 3);
  assert.ok((await admin('GET', '/data/ideas')).body.some((i) => i.title === 'Parceria GS x GFIT'));
  const ev = (await admin('GET', '/data/events?q=contador')).body.find((e) => e.title === 'Ligar para o contador');
  assert.equal(ev.start_at, '2030-02-01T10:00');
  assert.equal(ev.type, 'compromisso');
  await admin('PUT', '/agentes/key', { key: '' });
});

test('Sol: memória, rotina que se repete, conexões e saudação', async () => {
  const agents = await import('../server/agents.js');
  let n = 0;
  let sys2 = '';
  agents.setClientFactory(() => ({ beta: { messages: { create: async (params) => {
    n++;
    if (n === 1) return { stop_reason: 'tool_use', content: [
      { type: 'tool_use', id: 'm1', name: 'lembrar_sobre_ela', input: { fato: 'Treina às 6h de segunda a sexta' } },
      { type: 'tool_use', id: 'm2', name: 'criar_tarefa', input: { titulo: 'Beber 2 litros de água', empresa: 'pessoal', prazo: '2030-03-04', repetir: 'dias_uteis' } },
      { type: 'tool_use', id: 'm3', name: 'ver_conexoes', input: {} },
    ] };
    if (n === 2) return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Combinado, vou lembrar!' }] };
    sys2 = params.system;
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Oi de novo.' }] };
  } } } }));
  await admin('PUT', '/agentes/key', { key: 'sk-ant-api03-' + 'z'.repeat(40) });
  const sol = (await admin('GET', '/agentes')).body.agents.find((a) => a.key === 'secretaria');
  assert.equal(sol.short, 'Assistente');
  const ask = (text) => fetch(base + '/agentes/secretaria/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text }) }).then((r) => r.text());
  const body = await ask('Lembra que eu treino às 6h e cria a rotina de beber água');
  const done = JSON.parse(body.match(/event: done\ndata: (.*)/)[1]);
  assert.equal(done.created.length, 2);
  const mem = (await admin('GET', '/agentes/memoria')).body;
  assert.equal(mem.length, 1);
  assert.equal(mem[0].text, 'Treina às 6h de segunda a sexta');
  // A memória entra no contexto da próxima conversa.
  await ask('Oi Sol');
  assert.ok(sys2.includes('Treina às 6h de segunda a sexta'));
  assert.ok(sys2.includes('Você é a Sol'));
  // Tarefa da rotina: ao concluir, nasce a próxima (dias úteis: quarta 04/03/2030 -> quinta 05/03).
  const t = (await admin('GET', '/data/tasks?q=Beber')).body.find((x) => x.title === 'Beber 2 litros de água');
  assert.equal(t.repeat, 'dias_uteis');
  assert.equal((await admin('PUT', `/data/tasks/${t.id}`, { ...t, status: 'concluida' })).status, 200);
  const all = (await admin('GET', '/data/tasks?q=Beber')).body.filter((x) => x.title === 'Beber 2 litros de água');
  const nova = all.find((x) => x.status === 'pendente');
  assert.equal(nova.due_date, '2030-03-05');
  assert.equal(nova.repeat, 'dias_uteis');
  // Saudação e memória: cada um vê e apaga só a sua.
  const g = (await admin('GET', '/agentes/saudacao')).body;
  assert.equal(typeof g.events, 'number');
  assert.equal(g.memories, 1);
  assert.equal((await admin('DELETE', `/agentes/memoria/${mem[0].id}`)).status, 204);
  assert.equal((await admin('GET', '/agentes/memoria')).body.length, 0);
  await admin('PUT', '/agentes/key', { key: '' });
});

test('Sol: afazeres da semana guardados pelo chat e pela tela, com o que ficou passando para a semana seguinte', async () => {
  const agents = await import('../server/agents.js');
  const { db } = await import('../server/db.js');
  let n = 0;
  let toolResult = null;
  agents.setClientFactory(() => ({ beta: { messages: { create: async (params) => {
    n++;
    if (n === 1) return { stop_reason: 'tool_use', content: [
      { type: 'tool_use', id: 'w1', name: 'anotar_afazeres', input: { itens: ['Ir ao banco', 'Comprar whey'], dia: 'qua' } },
      { type: 'tool_use', id: 'w2', name: 'ver_afazeres', input: {} },
    ] };
    toolResult = params.messages.at(-1).content;
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Pode deixar, tá na sua lista!' }] };
  } } } }));
  await admin('PUT', '/agentes/key', { key: 'sk-ant-api03-' + 'w'.repeat(40) });
  const body = await fetch(base + '/agentes/secretaria/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text: 'Guarda pra mim: ir ao banco e comprar whey na quarta' }) }).then((r) => r.text());
  const done = JSON.parse(body.match(/event: done\ndata: (.*)/)[1]);
  assert.equal(done.weekly, true);
  assert.equal(done.created.length, 2);
  assert.match(toolResult[1].content, /Comprar whey/);
  let list = (await admin('GET', '/agentes/afazeres')).body;
  assert.equal(list.items.length, 2);
  assert.ok(list.items.every((i) => i.day === 'qua' && !i.done));
  // Pela tela: adicionar, marcar e apagar.
  list = (await admin('POST', '/agentes/afazeres', { text: 'Ligar pra mãe' })).body;
  const ligar = list.items.find((i) => i.text === 'Ligar pra mãe');
  list = (await admin('PATCH', `/agentes/afazeres/${ligar.id}`, { done: true })).body;
  assert.equal(list.items.find((i) => i.id === ligar.id).done, true);
  assert.equal((await admin('POST', '/agentes/afazeres', { text: '  ' })).status, 400);
  // O que não foi feito na semana passada continua aparecendo, marcado.
  db.prepare("INSERT INTO weekly_todos (user_id, week, text) VALUES ((SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1), '2020-01-06', 'Renovar CNH')").run();
  db.prepare("INSERT INTO weekly_todos (user_id, week, text, done) VALUES ((SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1), '2020-01-06', 'Antigo feito', 1)").run();
  list = (await admin('GET', '/agentes/afazeres')).body;
  assert.equal(list.items.find((i) => i.text === 'Renovar CNH').carried, true);
  assert.ok(!list.items.some((i) => i.text === 'Antigo feito'));
  const banco = list.items.find((i) => i.text === 'Ir ao banco');
  assert.equal((await admin('DELETE', `/agentes/afazeres/${banco.id}`)).status, 204);
  assert.equal((await admin('DELETE', `/agentes/afazeres/${banco.id}`)).status, 404);
  assert.equal((await admin('GET', '/agentes/saudacao')).body.weekly, 2);
  await admin('PUT', '/agentes/key', { key: '' });
  // Grupos (urgente / semana / sem prazo / contas) com valor e situação.
  const conta = (await admin('POST', '/agentes/afazeres', { text: 'Fies', priority: 'contas', amount: '1.290,50', note: 'Vencida 10/12' })).body.items.find((i) => i.text === 'Fies');
  assert.equal(conta.priority, 'contas');
  assert.equal(conta.amount, 1290.5);
  assert.equal(conta.note, 'Vencida 10/12');
  const vago = (await admin('POST', '/agentes/afazeres', { text: 'Grupo inválido', priority: 'xyz' })).body.items.find((i) => i.text === 'Grupo inválido');
  assert.equal(vago.priority, 'semana');
  const urg = (await admin('PATCH', `/agentes/afazeres/${vago.id}`, { priority: 'urgente' })).body.items.find((i) => i.id === vago.id);
  assert.equal(urg.priority, 'urgente');
  await admin('DELETE', `/agentes/afazeres/${conta.id}`);
  await admin('DELETE', `/agentes/afazeres/${vago.id}`);
  // A lista da proprietária entra uma vez só.
  const { seedOwnerWeekly } = await import('../server/weekly.js');
  const before = db.prepare('SELECT COUNT(*) n FROM weekly_todos').get().n;
  seedOwnerWeekly();
  const after = db.prepare('SELECT COUNT(*) n FROM weekly_todos').get().n;
  assert.equal(after - before, 28);
  seedOwnerWeekly();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM weekly_todos').get().n, after);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM weekly_todos WHERE priority = 'contas'").get().n, 8);
  db.prepare("DELETE FROM weekly_todos WHERE id > ?").run(db.prepare('SELECT MAX(id) m FROM weekly_todos').get().m - 28);
});

test('Onboarding GFIT: régua de treinador e aluno, brindes e automação por e-mail', async () => {
  const emails = (await admin('GET', '/data/client_emails?business=gfit')).body;
  assert.equal(emails.filter((e) => e.audience === 'treinador').length, 5);
  assert.equal(emails.filter((e) => e.audience === 'aluno').length, 5);
  assert.deepEqual(emails.filter((e) => e.audience === 'treinador').sort((a, b) => a.step - b.step).map((e) => e.day_offset), [0, 0, 2, 3, 5]);
  const steps = (await admin('GET', '/data/app_onboarding?business=gfit')).body;
  assert.equal(steps.filter((s) => s.section === 'brinde').length, 3);
  assert.equal(steps.filter((s) => s.section !== 'brinde').length, 19);
  const { fillVars } = await import('../server/automations.js');
  assert.equal(fillVars('Oi, {{nome}}! {{cupom_gamesoul}} {{outro}}', { nome: 'Ana', cupom_gamesoul: 'GFIT20' }), 'Oi, Ana! GFIT20 {{outro}}');
  assert.equal((await admin('PUT', '/automacoes/onboarding_gfit', { options: { link_painel: 'painel' } })).status, 400);
  assert.equal((await admin('PUT', '/automacoes/onboarding_gfit', { options: { link_painel: 'https://app.gfit.com', cupom_gamesoul: 'GFIT20' } })).status, 200);
  // Sem e-mail conectado, nada sai e a automação avisa.
  await admin('POST', '/data/gfit_customers', { name: 'Treinador Novo', email: 'novo@example.com', status: 'trial' });
  const run = await admin('POST', '/automacoes/onboarding_gfit/executar');
  assert.equal(run.status, 200);
  assert.match(run.body.summary, /E-mail não conectado: 1 treinador/);
});

test('Check-in: aluno usa o mesmo link várias vezes e cada envio vira check-in', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluna Checkin', status: 'ativo', category: 'presencial' })).body;
  const link = await admin('POST', '/protocol-links', { student_id: st.id, kind: 'checkin' });
  assert.equal(link.status, 201);
  const token = link.body.path.split('/ficha/')[1];
  const info = await fetch(base + `/public/ficha/${token}`).then((r) => r.json());
  assert.equal(info.kind, 'checkin');
  assert.ok(info.training);
  const post = (body) => fetch(base + `/public/ficha/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ answers: body, consent: true }) });
  const r1 = await post({ sessions_done: '3', sessions_planned: '4', effort: '8', sono: 'Ruim', feedback: 'Gostei', difficulties: 'Horário' });
  assert.equal(r1.status, 201);
  const c = (await admin('GET', `/data/checkins?student_id=${st.id}`)).body[0];
  assert.equal(c.sessions_done, 3);
  assert.equal(c.effort, 8);
  assert.equal(c.status, 'pendente');
  assert.ok(c.feedback.includes('Gostei') && c.feedback.includes('sono'));
  // mesmo link: segundo envio logo em seguida é bloqueado (evita duplicar), mas o link continua aberto
  assert.equal((await post({ feedback: 'de novo' })).status, 409);
  const again = await fetch(base + `/public/ficha/${token}`).then((r) => r.json());
  assert.equal(again.done, undefined);
});

test('Secretária: apaga quando pedido, só cadastros permitidos, e dá para desfazer', async () => {
  const agents = await import('../server/agents.js');
  const t = (await admin('POST', '/data/tasks', { title: 'Tarefa para apagar', business: 'pessoal', status: 'pendente' })).body;
  let n = 0;
  agents.setClientFactory(() => ({ beta: { messages: { create: async (req) => {
    n++;
    if (n === 1) {
      const tool = req.tools.find((x) => x.name === 'excluir_registro');
      assert.ok(tool, 'ferramenta de excluir existe');
      assert.ok(tool.input_schema.properties.cadastro.enum.includes('tasks'));
      assert.ok(!tool.input_schema.properties.cadastro.enum.includes('students'), 'alunos não podem ser apagados');
      return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'x', name: 'excluir_registro', input: { cadastro: 'tasks', ids: [t.id] } }] };
    }
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Apaguei.' }] };
  } } } }));
  await admin('PUT', '/agentes/key', { key: 'sk-ant-api03-' + 'z'.repeat(40) });
  const res = await fetch(base + '/agentes/secretaria/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text: 'Apague a tarefa para apagar' }) });
  const done = JSON.parse((await res.text()).match(/event: done\ndata: (.*)/)[1]);
  assert.equal(done.deleted.length, 1);
  assert.equal(done.deleted[0].title, 'Tarefa para apagar');
  assert.equal((await admin('GET', `/data/tasks/${t.id}`)).status, 404);
  const back = await admin('POST', `/agentes/lixeira/${done.deleted[0].trash_id}/desfazer`);
  assert.equal(back.status, 200);
  assert.equal((await admin('GET', `/data/tasks/${t.id}`)).body.title, 'Tarefa para apagar');
  assert.equal((await admin('POST', `/agentes/lixeira/${done.deleted[0].trash_id}/desfazer`)).status, 409);
  await admin('PUT', '/agentes/key', { key: '' });
});

test('WhatsApp e e-mail: configuração, envio, webhook e caixa de mensagens', async () => {
  const msg = await import('../server/messaging.js');
  const crypto = await import('node:crypto');
  const sent = [];
  msg._setTestDoubles({
    fetch: async (url, opts) => { sent.push({ url, body: JSON.parse(opts.body), auth: opts.headers.Authorization }); return { ok: true, json: async () => ({ messages: [{ id: 'wamid.OUT1' }] }) }; },
    transport: () => ({ sendMail: async (m) => { sent.push({ mail: m }); return { messageId: '<x@y>' }; } }),
  });
  // Sem configuração: erro claro.
  assert.equal((await admin('POST', '/mensagens/send', { channel: 'whatsapp', to: '11999998888', text: 'Oi' })).status, 400);
  // Configura (token não volta para a tela).
  const cfg = await admin('PUT', '/mensagens/config', { whatsapp: { token: 'EAAGtoken', phoneId: '1234567890', appSecret: 'segredo' }, email: { host: 'smtp.example.com', port: 465, user: 'contato@example.com', pass: 'senha', fromName: 'Gika' } });
  assert.equal(cfg.status, 200);
  assert.equal(cfg.body.whatsapp.connected, true);
  assert.equal(JSON.stringify(cfg.body).includes('EAAGtoken'), false);
  // Salvar de novo sem token mantém o token.
  await admin('PUT', '/mensagens/config', { whatsapp: { phoneId: '1234567890' } });
  const status = (await admin('GET', '/mensagens/status')).body;
  assert.equal(status.whatsapp.connected, true);
  assert.ok(status.whatsapp.verifyToken.length > 10);

  const wa = await admin('POST', '/mensagens/send', { channel: 'whatsapp', to: '(11) 99999-8888', text: 'Olá!' });
  assert.equal(wa.status, 200);
  assert.equal(sent[0].url, 'https://graph.facebook.com/v21.0/1234567890/messages');
  assert.equal(sent[0].body.to, '5511999998888');
  assert.equal(sent[0].auth, 'Bearer EAAGtoken');
  const em = await admin('POST', '/mensagens/send', { channel: 'email', to: 'cliente@example.com', subject: 'Teste', text: 'Corpo' });
  assert.equal(em.status, 200);
  assert.deepEqual(sent[1].mail.from, { name: 'Gika', address: 'contato@example.com' });

  // Webhook: verificação e mensagem recebida com assinatura válida.
  const v = await fetch(`${base}/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${status.whatsapp.verifyToken}&hub.challenge=abc`);
  assert.equal(await v.text(), 'abc');
  assert.equal((await fetch(`${base}/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=abc`)).status, 403);
  const payload = JSON.stringify({ entry: [{ changes: [{ value: { contacts: [{ wa_id: '5511999998888', profile: { name: 'Maria' } }], messages: [{ id: 'wamid.IN1', from: '5511999998888', type: 'text', text: { body: 'Quero saber os planos' } }], statuses: [{ id: 'wamid.OUT1', status: 'read' }] } }] }] });
  const sig = 'sha256=' + crypto.createHmac('sha256', 'segredo').update(payload).digest('hex');
  assert.equal((await fetch(`${base}/whatsapp/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=00' }, body: payload })).status, 401);
  assert.equal((await fetch(`${base}/whatsapp/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sig }, body: payload })).status, 200);
  const inbox = (await admin('GET', '/mensagens/inbox')).body;
  const inMsg = inbox.find((m) => m.direction === 'in');
  assert.equal(inMsg.body, 'Quero saber os planos');
  assert.equal(inMsg.contact_name, 'Maria');
  // Número desconhecido vira lead novo no CRM, com a conversa ligada a ele.
  const autoLead = (await admin('GET', '/data/leads?q=Maria')).body.find((l) => l.source === 'whatsapp' && l.name === 'Maria');
  assert.ok(autoLead, 'lead criado pelo WhatsApp');
  assert.equal(autoLead.stage, 'novo');
  assert.equal(autoLead.phone, '(11) 99999-8888');
  assert.equal(inMsg.lead_id, autoLead.id);
  const conv = (await admin('GET', `/mensagens/lead/${autoLead.id}`)).body;
  assert.ok(conv.messages.some((m) => m.body === 'Quero saber os planos'));
  assert.equal(conv.window_open, true);
  assert.equal(inbox.find((m) => m.external_id === 'wamid.OUT1').status, 'lido');
  await admin('POST', '/mensagens/read', { channel: 'whatsapp', contact: '5511999998888' });
  assert.equal((await admin('GET', '/mensagens/status')).body.unread, 0);
  await admin('PUT', '/mensagens/config', { whatsapp: { disconnect: true }, email: { disconnect: true } });
  assert.equal((await admin('GET', '/mensagens/status')).body.whatsapp.connected, false);
});

test('Agente prepara mensagem para revisão (não envia sozinho)', async () => {
  const agents = await import('../server/agents.js');
  let n = 0;
  agents.setClientFactory(() => ({ beta: { messages: { create: async () => (++n === 1
    ? { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'm', name: 'preparar_mensagem', input: { canal: 'whatsapp', para: '11988887777', nome: 'Ana', texto: 'Oi Ana!' } }] }
    : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Mensagem pronta.' }] }) } } }));
  await admin('PUT', '/agentes/key', { key: 'sk-ant-api03-' + 'z'.repeat(40) });
  const before = (await admin('GET', '/mensagens/inbox')).body.length;
  const res = await fetch(base + '/agentes/comercial/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ text: 'Mande um oi para a Ana' }) });
  const done = JSON.parse((await res.text()).match(/event: done\ndata: (.*)/)[1]);
  assert.equal(done.drafts[0].to, '11988887777');
  assert.equal((await admin('GET', '/mensagens/inbox')).body.length, before);
  const chat = await admin('GET', `/agentes/chats/${done.chatId}`);
  assert.equal(chat.body.messages[1].drafts[0].text, 'Oi Ana!');
  await admin('PUT', '/agentes/key', { key: '' });
});

test('Dados de dezembro/2026 e planos foram carregados (sem duplicar)', async () => {
  const { seed } = await import('../server/seed.js');
  seed();
  const fin = (await admin('GET', '/data/finance_entries?from=2026-12-01&to=2026-12-31&limit=100')).body.filter((r) => r.business === 'gfit' && r.kind === 'despesa' && r.notes && /Custo|Despesa/.test(r.notes));
  const total = fin.reduce((s, r) => s + r.amount, 0);
  assert.equal(fin.length, 16);
  assert.equal(total, 2635);
  const plans = (await admin('GET', '/data/programs?limit=100')).body;
  assert.equal(plans.filter((p) => p.price != null).length, 12);
  assert.equal(plans.find((p) => p.name === 'Consultoria Online + Nutricionista' && p.cycles === '6 meses').price, 997);
  const cult = (await admin('GET', '/data/culture_items?business=grupo&limit=100')).body;
  assert.equal(cult.length, 6);
  assert.ok(cult.find((c) => c.section === 'visao').content.includes('Até 2030'));
  assert.ok(cult.find((c) => c.section === 'missao').content.includes('Transformar vidas'));
  const models = (await admin('GET', '/data/business_models?limit=100')).body;
  assert.equal(models.length, 5);
  assert.equal((await admin('GET', '/data/business_models?business=gika')).body.length, 2);
  // Melhorias das empresas foram para o Roadmap de cada uma.
  const mel = (await admin('GET', '/data/product_items?type=melhoria&limit=100')).body;
  assert.equal(mel.filter((m) => m.business === 'gfit' && /Banco de ideias/.test(m.description || '')).length, 6);
  assert.equal((await admin('GET', '/data/ideas?business=gfit&limit=100')).body.length, 0);
  seed();
  assert.equal((await admin('GET', '/data/ideas?business=gfit&limit=100')).body.length, 0);
  assert.equal((await admin('GET', '/data/product_items?type=melhoria&limit=100')).body.filter((m) => m.business === 'gfit' && /Banco de ideias/.test(m.description || '')).length, 6);
  const runs = (await admin('GET', '/checklist-runs')).body.filter((l) => l.frequency === 'atendimento' && l.business === 'gika');
  assert.deepEqual(runs.map((l) => [l.stage, l.items.length]), [['venda', 13], ['pos_venda', 12], ['cancelamento', 10]]);
  const gf = (await admin('GET', '/checklist-runs')).body.filter((l) => l.frequency === 'atendimento' && l.business === 'gfit');
  assert.deepEqual(gf.map((l) => [l.stage, l.items.length]), [['venda', 9], ['pos_venda', 10], ['cancelamento', 10]]);
  const gs = (await admin('GET', '/checklist-runs')).body.filter((l) => l.business === 'gamesoul');
  assert.deepEqual(gs.filter((l) => l.frequency === 'atendimento').map((l) => [l.stage, l.items.length]), [['venda', 13], ['pos_venda', 7], ['cancelamento', 13]]);
  assert.equal(gs.filter((l) => l.frequency !== 'atendimento').length, 6);
  assert.equal((await admin('GET', '/data/processes?business=gamesoul&limit=100')).body.length, 7);
  assert.equal((await admin('GET', '/data/faqs?business=gamesoul')).body.length, 6);
  const { GS_PRODUCTS } = await import('../server/seed.js');
  const prods = (await admin('GET', '/data/gs_products?limit=200')).body.filter((x) => GS_PRODUCTS.some((g) => g[0] === x.name));
  assert.equal(prods.length, 37);
  assert.equal(prods.filter((x) => x.status === 'inativo').length, 4);
  assert.equal(prods.find((x) => x.name === 'Fita de Treino de Suspensao TRX Vollo').price, 167.9);
  const goals = (await admin('GET', '/data/goals?horizon=ano&limit=100')).body.filter((g) => g.due_date !== '2027-12-31');
  assert.equal(goals.filter((g) => g.business === 'gika').length, 5);
  assert.equal(goals.filter((g) => g.business === 'gfit').length, 5);
  assert.equal(goals.filter((g) => g.business === 'gamesoul').length, 4);
  for (const b of ['gika', 'gfit', 'gamesoul']) {
    const ops = (await admin('GET', `/data/business_notes?business=${b}&area=operacional&limit=100`)).body;
    assert.ok(ops.length >= 6, b);
  }
  for (const b of ['gika', 'gfit', 'gamesoul']) {
    const cul = (await admin('GET', `/data/culture_items?business=${b}&limit=100`)).body;
    assert.deepEqual([...new Set(cul.map((c) => c.section))].sort(), ['comunicacao', 'manual', 'missao', 'proposito', 'valores', 'visao']);
  }
  const runsAll = (await admin('GET', '/checklist-runs')).body;
  for (const b of ['gika', 'gfit', 'gamesoul', 'grupo']) {
    assert.ok(runsAll.some((l) => l.business === b && l.frequency === 'diario'), b + ' diário');
    assert.ok(runsAll.some((l) => l.business === b && l.frequency === 'semanal'), b + ' semanal');
  }
  assert.ok(runsAll.some((l) => l.business === 'grupo' && l.frequency === 'mensal' && l.name === 'Gestão — Rotina mensal'));
  assert.ok(runsAll.find((l) => l.business === 'gika' && l.name === 'Rotina diária').items[0].startsWith('Abrir o Dashboard Gika'));
  // Treino vencido aparece no painel da Gika.
  const st = (await admin('POST', '/data/students', { full_name: 'Aluno Treino Vencido', status: 'ativo', category: 'presencial' })).body;
  const tp = await admin('POST', '/data/training_plans', { student_id: st.id, name: 'Padrão', status: 'entregue', review_date: '2026-01-10' });
  const dk = (await admin('GET', '/dashboard')).body;

  assert.ok(dk.kpis.plans_expired >= 1);
  const pv = dk.pendencies.plansToUpdate.find((x) => x.student_id === st.id);
  assert.equal(pv.expired, true);
  assert.ok(pv.days_overdue > 0);
  // Kanban: status "vencido" também conta como vencido.
  const tp2 = (await admin('POST', '/data/training_plans', { student_id: st.id, name: 'Kanban', status: 'vencido' })).body;
  const dk2 = (await admin('GET', '/dashboard')).body;
  assert.equal(dk2.pendencies.plansToUpdate.find((x) => x.id === tp2.id).expired, true);
  assert.equal((await admin('PUT', `/data/training_plans/${tp2.id}`, { status: 'rascunho' })).status, 200);
  const venda = runs[0];
  assert.equal((await admin('PUT', `/checklist-runs/${venda.id}`, { period_key: venda.period_key, done: [0, 1] })).status, 200);
  assert.deepEqual((await admin('GET', '/checklist-runs')).body.find((l) => l.id === venda.id).done, [0, 1]);
});

test('Integração alunos ↔ consultoria online (só alunos da consultoria)', async () => {
  const on = (await admin('POST', '/data/students', { full_name: 'Aluna Online Sync', status: 'ativo', category: 'online', contract_end_date: '2027-03-01' })).body;
  const pres = (await admin('POST', '/data/students', { full_name: 'Aluno Presencial Sync', status: 'ativo', category: 'presencial' })).body;
  const cons = async (sid) => (await admin('GET', `/data/consulting?student_id=${sid}`)).body;
  assert.equal((await cons(on.id)).length, 1);
  assert.equal((await cons(on.id))[0].status, 'ativo');
  assert.equal((await cons(on.id))[0].end_date, '2027-03-01');
  assert.equal((await cons(pres.id)).length, 0);
  const board = (await admin('GET', '/consulting-board')).body;
  const names = (board.board || board).map((c) => c.full_name);
  assert.ok(names.includes('Aluna Online Sync'));
  assert.ok(!names.includes('Aluno Presencial Sync'));
  // Cancelou → encerra; voltou → reabre o mesmo; virou presencial → encerra.
  await admin('PUT', `/data/students/${on.id}`, { status: 'cancelado' });
  assert.equal((await cons(on.id))[0].status, 'encerrado');
  await admin('PUT', `/data/students/${on.id}`, { status: 'ativo' });
  assert.equal((await cons(on.id)).length, 1);
  assert.equal((await cons(on.id))[0].status, 'ativo');
  await admin('PUT', `/data/students/${on.id}`, { category: 'presencial' });
  assert.equal((await cons(on.id))[0].status, 'encerrado');
  // Presencial que passa para consultoria online entra automaticamente.
  await admin('PUT', `/data/students/${pres.id}`, { category: 'online' });
  assert.equal((await cons(pres.id))[0].status, 'ativo');
});

test('Financeiro: virada automática do mês leva os recorrentes', async () => {
  const { autoRollFinance, copyRecurring, currentMonthBr } = await import('../server/finance-roll.js');
  const { db, setSetting } = await import('../server/db.js');
  assert.equal(currentMonthBr(new Date('2027-01-01T02:00:00Z')), '2026-12'); // ainda 31/12 em Brasília
  await admin('POST', '/data/finance_entries', { business: 'gfit', kind: 'despesa', description: 'Aluguel teste virada', amount: 500, due_date: '2031-03-31' });
  await admin('POST', '/data/finance_entries', { business: 'gfit', kind: 'despesa', description: 'Compra avulsa virada', amount: 80, due_date: '2031-03-10', recurring: false });
  setSetting('fin_roll_baseline', '2031-03');
  autoRollFinance(new Date('2031-04-02T12:00:00Z'));
  const apr = db.prepare(`SELECT * FROM finance_entries WHERE description LIKE '%virada' AND substr(due_date,1,7) = '2031-04'`).all();
  assert.equal(apr.length, 1);
  assert.equal(apr[0].due_date, '2031-04-30');
  assert.equal(apr[0].paid, 0);
  // Ajuste em abril vale para maio; apagado não volta na mesma virada.
  db.prepare(`UPDATE finance_entries SET amount = 550 WHERE id = ?`).run(apr[0].id);
  autoRollFinance(new Date('2031-05-01T12:00:00Z'));
  autoRollFinance(new Date('2031-05-01T13:00:00Z'));
  const may = db.prepare(`SELECT * FROM finance_entries WHERE description = 'Aluguel teste virada' AND substr(due_date,1,7) = '2031-05'`).all();
  assert.equal(may.length, 1);
  assert.equal(may[0].amount, 550);
  db.prepare(`DELETE FROM finance_entries WHERE id = ?`).run(may[0].id);
  autoRollFinance(new Date('2031-05-20T12:00:00Z'));
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM finance_entries WHERE description = 'Aluguel teste virada' AND substr(due_date,1,7) = '2031-05'`).get().n, 0);
  assert.equal(copyRecurring('2031-05'), 1); // botão manual ainda traz de volta
});

test('Mensalidades dos alunos integradas ao Financeiro da Gika + baixa no painel', async () => {
  const { db } = await import('../server/db.js');
  const { addMonths } = await import('../server/student-billing.js');
  const fin = (sid) => db.prepare('SELECT * FROM finance_entries WHERE student_id = ? ORDER BY due_date').all(sid);
  const d = new Date(); d.setDate(d.getDate() + 3);
  const due = d.toISOString().slice(0, 10);
  const st = (await admin('POST', '/data/students', { full_name: 'Aluno Mensalidade', status: 'ativo', category: 'online', billing_period: 'trimestral', monthly_fee: 349, payment_due_date: due, payment_status: 'pendente' })).body;
  let e = fin(st.id);
  assert.equal(e.length, 1);
  assert.equal(e[0].business, 'gika');
  assert.equal(e[0].kind, 'receita');
  assert.equal(e[0].amount, 349);
  assert.equal(e[0].due_date, due);
  assert.equal(e[0].paid, 0);
  assert.equal(e[0].recurring, 0);
  // Painel avisa (vence em 3 dias).
  let dk = (await admin('GET', '/dashboard')).body;
  const b = dk.pendencies.billing.find((x) => x.student_id === st.id);
  assert.equal(b.situation, 'vencendo');
  assert.ok(dk.kpis.payments_due_soon >= 1);
  // Mudou o valor no cadastro → o a receber acompanha.
  await admin('PUT', `/data/students/${st.id}`, { monthly_fee: 399 });
  assert.equal(fin(st.id)[0].amount, 399);
  // Baixa no painel: recebido no Financeiro e próxima cobrança trimestral criada.
  const r = await admin('POST', `/students/${st.id}/payment`, {});
  assert.equal(r.status, 200);
  assert.equal(r.body.payment_status, 'pago');
  e = fin(st.id);
  assert.equal(e.length, 2);
  assert.equal(e[0].paid, 1);
  assert.equal(e[1].paid, 0);
  assert.equal(e[1].due_date, addMonths(due, 3));
  // Baixa pelo Financeiro também atualiza o cadastro do aluno.
  await admin('PUT', `/data/finance_entries/${e[1].id}`, { paid: true, paid_date: due });
  const s2 = (await admin('GET', `/data/students/${st.id}`)).body;
  assert.equal(s2.payment_due_date, addMonths(due, 3));
  assert.equal(s2.payment_status, 'pago');
  e = fin(st.id);
  assert.equal(e.length, 3);
  assert.equal(e[2].due_date, addMonths(due, 6));
  // Marcar "Pago" no cadastro dá baixa na cobrança aberta desse vencimento.
  await admin('PUT', `/data/students/${st.id}`, { payment_status: 'pendente', payment_due_date: addMonths(due, 6) });
  assert.equal(fin(st.id).filter((x) => !x.paid).length, 1);
  await admin('PUT', `/data/students/${st.id}`, { payment_status: 'pago' });
  e = fin(st.id);
  assert.equal(e.filter((x) => x.paid).length, 3);
  assert.equal(e.find((x) => !x.paid).due_date, addMonths(due, 9));
  // Cancelado: a cobrança em aberto sai do Financeiro (as recebidas ficam).
  await admin('PUT', `/data/students/${st.id}`, { status: 'cancelado' });
  e = fin(st.id);
  assert.equal(e.length, 3);
  assert.ok(e.every((x) => x.paid));
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
});

test('Planilha de alunos: conversão das colunas', async () => {
  const { mapRow } = await import('../server/importers/alunos.js');
  const r = mapRow({ Aluno: 'MARIA  SILVA', Plano: 'Trimestral', Produto: 'Consultoria Online', 'Situação': 'Cancelado', 'Status pagamento': 'Não Pago', Vencimento: '15/12/2026', Mensalidade: 'R$ 1.349,00', Recorrente: 'Não', 'Início': '', Telefone: '47 9999-0000', 'E-mail': 'maria@example.com' });
  assert.deepEqual(
    [r.full_name, r.category, r.status, r.billing_period, r.monthly_fee, r.payment_status, r.payment_due_date, r.recurring_billing, r.start_date, r.email],
    ['Maria Silva', 'online', 'cancelado', 'trimestral', 1349, 'pendente', '2026-12-15', false, null, 'maria@example.com']
  );
});

test('Planejamento 2027: itens, metas do ano e rotina trimestral', async () => {
  const grupo = (await admin('GET', '/data/plan_items?business=grupo&year=2027&limit=200')).body;
  assert.equal(grupo.filter((r) => r.section === 'objetivos').length, 7);
  assert.equal(grupo.filter((r) => r.section === 'trimestre' && r.position).length, 28);
  const gika = (await admin('GET', '/data/plan_items?business=gika&year=2027&limit=200')).body;
  assert.ok(gika.some((r) => r.section === 'prioridades'));
  const goals = (await admin('GET', '/data/goals?business=gamesoul&limit=100')).body;
  assert.ok(goals.filter((g) => g.due_date === '2027-12-31').length >= 7);
  const item = grupo.find((r) => r.section === 'objetivos');
  const upd = (await admin('PUT', `/data/plan_items/${item.id}`, { status: 'concluido' })).body;
  assert.equal(upd.status, 'concluido');
  const { periodKey } = await import('../server/routes/ops.js');
  assert.equal(periodKey('trimestral', '2027-05-10'), 'T2027-2');
  const lists = (await admin('GET', '/data/checklists?business=grupo&limit=100')).body;
  assert.ok(lists.some((l) => l.frequency === 'trimestral'));
});

test('Processos de gestão do Grupo G3', async () => {
  const rows = (await admin('GET', '/data/processes?business=grupo&limit=100')).body;
  assert.ok(rows.length >= 10);
  assert.ok(rows.some((r) => r.frequency === 'trimestral'));
});

test('Mapa de processos das fotos: áreas, entrada e resultado esperado', async () => {
  const grupo = (await admin('GET', '/data/processes?business=grupo&limit=200')).body;
  const conc = grupo.find((r) => r.name === 'Conciliação bancária');
  assert.equal(conc.area, 'financeiro');
  assert.ok(conc.input && conc.expected_result);
  assert.ok(grupo.some((r) => r.name === 'Contratação e desenvolvimento de pessoas' && r.steps.length === 8));
  assert.deepEqual(grupo.find((r) => r.name === 'Documentação de processos').steps.slice(-3), ['Treinamento de quem executa', 'Execução', 'Revisão']);
  const gfit = (await admin('GET', '/data/processes?business=gfit&limit=200')).body;
  assert.ok(gfit.some((r) => r.name === 'Operação do treino'));
  const all = (await admin('GET', '/data/processes?limit=500')).body;
  assert.ok(all.every((r) => r.area), 'todo processo ganhou uma área');
  const lists = (await admin('GET', '/data/checklists?business=grupo&limit=100')).body;
  assert.ok(lists.some((l) => l.name === 'Grupo — Indicadores do mês' && l.items.length === 15));
});

test('Escritório virtual: agentes por setor com as filas de trabalho', async () => {
  const r = await admin('GET', '/escritorio-virtual');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.agents.map((a) => a.key), ['comercial', 'relacionamento', 'financeiro', 'avaliacoes', 'treinos', 'consultoria', 'agenda', 'ceo', 'marketing', 'financeiro_grupo', 'gfit', 'gamesoul']);
  for (const a of r.body.agents) assert.ok(Array.isArray(a.items) && a.name && a.link);
  assert.ok(Array.isArray(r.body.feed));
});

test('Financeiro: resumo com a pagar/a receber e visão do ano', async () => {
  const m = (await admin('GET', '/office/finance?month=2027-03')).body;
  assert.ok(m.previous && m.receber && m.pagar && Array.isArray(m.byIncome));
  const y = (await admin('GET', '/office/finance/year?year=2027')).body;
  assert.equal(y.receitas.length, 12);
  assert.equal(y.resultado[0], Math.round((y.receitas[0] - y.despesas[0]) * 100) / 100);
});

test('Documentos: separados por empresa e abertos dentro do sistema', async () => {
  const form = new FormData();
  form.append('title', 'Manual GFIT');
  form.append('category', 'outros');
  form.append('business', 'gfit');
  form.append('file', new Blob(['%PDF-1.4 teste'], { type: 'application/pdf' }), 'manual.pdf');
  const res = await fetch(base + '/documents', { method: 'POST', headers: { 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: form });
  const up = { status: res.status, body: await res.json() };
  assert.equal(up.status, 201);
  const view = await fetch(base + `/documents/${up.body.id}/file?inline=1`, { headers: { cookie: admin.cookie() } });
  assert.equal(view.status, 200);
  assert.match(view.headers.get('content-disposition'), /^inline/);
  assert.equal(up.body.business, 'gfit');
  const gfit = (await admin('GET', '/documents?business=gfit')).body;
  assert.ok(gfit.some((d) => d.id === up.body.id));
  assert.ok(!(await admin('GET', '/documents?business=gamesoul')).body.some((d) => d.id === up.body.id));
  // "Somente administrador": fica só na Documentação do Escritório 360, não nos Processos da empresa.
  const f2 = new FormData();
  f2.append('title', 'Contrato social GFIT');
  f2.append('category', 'outros');
  f2.append('business', 'gfit');
  f2.append('visibility', 'admin');
  f2.append('file', new Blob(['%PDF-1.4 x'], { type: 'application/pdf' }), 'cs.pdf');
  const r2 = await fetch(base + '/documents', { method: 'POST', headers: { 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: f2 });
  const priv = await r2.json();
  assert.equal(r2.status, 201);
  assert.ok((await admin('GET', '/documents?business=gfit')).body.some((d) => d.id === priv.id));
  const proc = (await admin('GET', '/documents?business=gfit&sem_aluno=1&sem_admin=1')).body;
  assert.ok(proc.some((d) => d.id === up.body.id));
  assert.ok(!proc.some((d) => d.id === priv.id));
});

test('Protocolos: aluno preenche a anamnese pelo link (sem login, uma vez) e exporta em Word/PDF', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluna Link', category: 'presencial', status: 'ativo' })).body;
  const link = await admin('POST', '/protocol-links', { student_id: st.id, kind: 'anamnese' });
  assert.equal(link.status, 201);
  const token = link.body.path.split('/ficha/')[1];
  const anon = client();
  assert.equal((await admin('POST', '/protocol-links', { student_id: st.id, kind: 'postural' })).status, 400);
  assert.equal((await anon('GET', '/public/ficha/tokeninvalidotokeninvalido')).status, 404);
  const info = await anon('GET', `/public/ficha/${token}`);
  assert.equal(info.status, 200);
  assert.equal(info.body.first_name, 'Aluna');
  // Sem o aceite dos dados de saúde, nada é salvo.
  assert.equal((await anon('POST', `/public/ficha/${token}`, { answers: { profissao: 'Professora' } })).status, 400);
  const sent = await anon('POST', `/public/ficha/${token}`, { answers: { profissao: 'Professora', objetivo: 'Força', campo_inventado: 'x' }, consent: true });
  assert.equal(sent.status, 201);
  assert.equal((await anon('POST', `/public/ficha/${token}`, { answers: { profissao: 'de novo' }, consent: true })).status, 409);
  const rows = (await admin('GET', `/data/protocols?student_id=${st.id}`)).body;
  const list = rows.items || rows;
  assert.equal(list.length, 1);
  assert.equal(list[0].answers.profissao, 'Professora');
  assert.equal(list[0].answers.campo_inventado, undefined);
  // O aceite fica registrado (dados de saúde + prestação do serviço) com a evidência.
  const consents = (await admin('GET', `/data/privacy_consents?student_id=${st.id}`)).body;
  assert.deepEqual(consents.map((c) => c.purpose).sort(), ['dados_saude', 'prestacao_servico']);
  assert.ok(consents[0].evidence.includes('IP'));
  assert.equal((await anon('GET', `/data/protocols?student_id=${st.id}`)).status, 401);
  const docx = await fetch(base + `/reports/protocol/${list[0].id}/docx`, { headers: { cookie: admin.cookie() } });
  assert.equal(docx.status, 200);
  assert.match(docx.headers.get('content-type'), /wordprocessingml/);
  const pdf = await fetch(base + `/reports/protocol/${list[0].id}/pdf`, { headers: { cookie: admin.cookie() } });
  assert.equal(pdf.status, 200);
});

test('Segurança: sessões, bloqueio imediato, tentativas de login e auditoria imutável', async () => {
  const { db, verifyAuditChain, setSetting } = await import('../server/db.js');
  await admin('POST', '/admin/users', { name: 'Seg', email: 'seg@example.com', password: 'senha1234', role: 'profissional', permissions: ['financeiro'] });
  const u = (await admin('GET', '/admin/users')).body.find((x) => x.email === 'seg@example.com');
  const s = client();
  assert.equal((await s('POST', '/auth/login', { email: 'seg@example.com', password: 'senha1234' })).status, 200);
  assert.equal((await s('GET', '/auth/me')).status, 200);
  // Sessão aparece no painel e pode ser encerrada pelo administrador.
  const sess = (await admin('GET', '/security/sessions')).body.find((x) => x.user_id === u.id);
  assert.ok(sess);
  assert.equal((await admin('POST', `/security/sessions/${sess.id}/revoke`)).status, 200);
  assert.equal((await s('GET', '/auth/me')).status, 401);
  // Bloqueio corta o acesso na hora.
  const s2 = client();
  await s2('POST', '/auth/login', { email: 'seg@example.com', password: 'senha1234' });
  assert.equal((await s2('GET', '/auth/me')).status, 200);
  assert.equal((await admin('PUT', `/admin/users/${u.id}`, { active: false })).status, 200);
  assert.equal((await s2('GET', '/auth/me')).status, 401);
  assert.equal((await client()('POST', '/auth/login', { email: 'seg@example.com', password: 'senha1234' })).status !== 200, true);
  await admin('PUT', `/admin/users/${u.id}`, { active: true });
  // Senha errada fica registrada.
  await client()('POST', '/auth/login', { email: 'seg@example.com', password: 'errada000' });
  const ev = (await admin('GET', '/security/events?only=falhas')).body;
  assert.ok(ev.some((e) => e.type === 'login_fail' && e.email === 'seg@example.com'));
  // Funcionário não acessa o painel de segurança.
  const s3 = client();
  await s3('POST', '/auth/login', { email: 'seg@example.com', password: 'senha1234' });
  assert.equal((await s3('GET', '/security/overview')).status, 403);
  // Encerramento por inatividade (quando ligado; o padrão é desligado).
  setSetting('session_idle_minutes', '30');
  db.prepare(`UPDATE user_sessions SET last_seen_at = datetime('now', '-2 hours') WHERE user_id = ? AND revoked_at IS NULL`).run(u.id);
  const idle = await s3('GET', '/auth/me');
  assert.equal(idle.status, 401);
  assert.match(idle.body.error, /inatividade/);
  // Auditoria: encadeada, sem apagar nem alterar.
  assert.equal(verifyAuditChain().ok, true);
  assert.equal((await admin('GET', '/security/audit/verify')).body.ok, true);
  assert.throws(() => db.prepare('DELETE FROM audit_log').run());
  assert.throws(() => db.prepare(`UPDATE audit_log SET summary = 'adulterado' WHERE id = (SELECT MAX(id) FROM audit_log)`).run());
  assert.throws(() => db.prepare('DELETE FROM security_events').run());
  const ov = (await admin('GET', '/security/overview')).body;
  assert.ok(typeof ov.score === 'number' && Array.isArray(ov.checks));
  setSetting('session_idle_minutes', '0');
});

test('Segurança: funcionário restrito a uma empresa não vê dados das outras', async () => {
  await admin('POST', '/admin/users', { name: 'Só GFIT', email: 'sogfit@example.com', password: 'senha1234', role: 'profissional', permissions: ['financeiro'], businesses: ['gfit'] });
  const g = (await admin('POST', '/data/finance_entries', { business: 'gfit', kind: 'receita', description: 'Assinatura X', amount: 50, date: '2027-01-05', category: 'outros' })).body;
  const k = (await admin('POST', '/data/finance_entries', { business: 'gika', kind: 'receita', description: 'Mensalidade Y', amount: 90, date: '2027-01-05', category: 'outros' })).body;
  const r = client();
  await r('POST', '/auth/login', { email: 'sogfit@example.com', password: 'senha1234' });
  const list = (await r('GET', '/data/finance_entries')).body;
  const rows = list.rows || list;
  assert.ok(rows.some((x) => x.id === g.id));
  assert.ok(!rows.some((x) => x.id === k.id));
  assert.equal((await r('GET', `/data/finance_entries/${k.id}`)).status, 404);
  assert.equal((await r('PUT', `/data/finance_entries/${k.id}`, { amount: 1 })).status, 404);
  assert.equal((await r('POST', '/data/finance_entries', { business: 'gika', kind: 'receita', description: 'Z', amount: 1, date: '2027-01-05', category: 'outros' })).status, 403);
  assert.equal((await r('GET', '/office/finance?business=gika&month=2027-01')).status, 403);
  assert.equal((await r('GET', '/office/finance?business=gfit&month=2027-01')).status, 200);
});

test('Segurança: backup com verificação, restauração testada e cópia criptografada', async () => {
  const { decryptBackup } = await import('../server/db.js');
  const mk = await admin('POST', '/security/backups', {});
  assert.equal(mk.status, 201);
  const list = (await admin('GET', '/security/backups')).body;
  const b = list[0];
  assert.ok(b.sha256 && b.test_ok === 1);
  assert.equal((await admin('POST', `/security/backups/${b.id}/test`)).body.ok, true);
  assert.equal((await admin('POST', `/security/backups/${b.id}/download`, { passphrase: 'curta' })).status, 400);
  const res = await fetch(base + `/security/backups/${b.id}/download`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika', cookie: admin.cookie() }, body: JSON.stringify({ passphrase: 'frase-secreta-longa' }) });
  assert.equal(res.status, 200);
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(buf.subarray(0, 7).toString(), 'GIKABK1');
  assert.equal(decryptBackup(buf, 'frase-secreta-longa').subarray(0, 15).toString(), 'SQLite format 3');
  assert.throws(() => decryptBackup(buf, 'frase-errada-xxxx'));
});

test('LGPD: solicitação do titular com prazo, política pública e incidentes', async () => {
  const pol = await client()('GET', '/public/privacy');
  assert.equal(pol.status, 200);
  assert.match(pol.body.text, /LGPD|Lei Geral/);
  assert.equal(pol.body.version, '2');
  for (const t of ['BASE LEGAL', 'art. 11, I', 'TRANSFERÊNCIA INTERNACIONAL', 'Marco Civil', 'CRIANÇAS E ADOLESCENTES', 'ENCARREGADO', 'COOKIES']) assert.ok(pol.body.text.includes(t), t);
  await admin('PUT', '/security/settings', { privacy_company: 'Empresa Teste LTDA', privacy_doc: '00.000.000/0001-00' });
  const pol2 = (await client()('GET', '/public/privacy')).body;
  assert.ok(pol2.text.includes('Empresa Teste LTDA') && pol2.text.includes('00.000.000/0001-00'));
  assert.equal(pol2.version, '2');
  const req = (await admin('POST', '/data/data_requests', { subject_name: 'Fulano', kind: 'acesso', received_date: '2027-02-01', status: 'aberta' })).body;
  assert.equal(req.due_date, '2027-02-16');
  const inc = await admin('POST', '/data/security_incidents', { title: 'Notebook perdido', detected_at: '2027-02-02T10:00', kind: 'perda', severity: 'alta', status: 'aberto' });
  assert.equal(inc.status, 201);
  assert.equal((await admin('GET', '/security/overview')).body.checks.find((c) => c.key === 'incidents')?.ok, false);
});

test('Publicação: headers de segurança, limite de requisições, armadilha anti-robô e webhook assinado', async () => {
  const res = await fetch(base + '/health');
  const h = (n) => res.headers.get(n) || '';
  assert.match(h('content-security-policy'), /default-src 'self'/);
  assert.match(h('content-security-policy'), /object-src 'none'/);
  assert.match(h('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(h('strict-transport-security'), /max-age=63072000/);
  assert.equal(h('x-content-type-options'), 'nosniff');
  assert.match(h('permissions-policy'), /camera=\(\)/);
  assert.equal(h('cache-control'), 'no-store');
  assert.equal(h('x-powered-by'), '');
  assert.match(h('x-robots-tag'), /noindex/);
  // Webhook sem assinatura é recusado.
  const wh = await fetch(base + '/whatsapp/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entry: [] }) });
  assert.equal(wh.status, 401);
  // Corpo grande demais em rota pública.
  const big = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(200_000) }) });
  assert.equal(big.status, 413);
  // Limite de requisições: o formulário público para de aceitar após 8 envios.
  process.env.RATE_LIMIT = 'on';
  try {
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await client()('POST', '/public/ficha/token-inexistente', { answers: {}, consent: true })).status);
    assert.ok(codes.slice(0, 8).every((c) => c === 404));
    assert.equal(codes[9], 429);
  } finally {
    process.env.RATE_LIMIT = 'off';
  }
  // Armadilha: robô que preenche o campo invisível recebe "ok" mas nada é gravado.
  const st = (await admin('POST', '/data/students', { full_name: 'Aluna Robo', category: 'presencial', status: 'ativo' })).body;
  const link = (await admin('POST', '/protocol-links', { student_id: st.id, kind: 'anamnese' })).body;
  const token = link.path.split('/ficha/')[1];
  const bot = await client()('POST', `/public/ficha/${token}`, { answers: { nome: 'x' }, consent: true, website: 'http://spam' });
  assert.equal(bot.status, 201);
  const prot = (await admin('GET', `/data/protocols?student_id=${st.id}`)).body;
  assert.equal((prot.rows || prot).length, 0);
});

test('Automações: check-in mensal pelo WhatsApp, aviso de resposta, lembretes, resumo da manhã e agendador', async () => {
  const msg = await import('../server/messaging.js');
  const auto = await import('../server/automations.js');
  const sent = [];
  msg._setTestDoubles({
    fetch: async (url, opts) => { sent.push({ wa: JSON.parse(opts.body) }); return { ok: true, json: async () => ({ messages: [{ id: 'wamid.AUTO' }] }) }; },
    transport: () => ({ sendMail: async (m) => { sent.push({ mail: m }); return { messageId: '<a@b>' }; } }),
  });
  await admin('PUT', '/mensagens/config', { whatsapp: { token: 'EAAGtoken', phoneId: '1234567890', appSecret: 'segredo' }, email: { host: 'smtp.example.com', port: 465, user: 'contato@example.com', pass: 'senha' } });

  // Só administradores.
  const list = await admin('GET', '/automacoes');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.items.map((i) => i.key), ['resumo_manha', 'lembretes', 'checkin_mensal', 'checkin_semestral', 'relatorio_semanal', 'onboarding_gfit']);
  assert.equal(list.body.channels.whatsapp, true);

  // Configuração validada.
  assert.equal((await admin('PUT', '/automacoes/resumo_manha', { time: '25:00' })).status, 400);
  assert.equal((await admin('PUT', '/automacoes/checkin_mensal', { options: { template: 'Modelo Inválido!' } })).status, 400);
  const cfg = await admin('PUT', '/automacoes/checkin_mensal', { time: '10:30', options: { day: '5', template: 'checkin_mensal', campo_inventado: 'x' } });
  assert.equal(cfg.status, 200);
  assert.equal(cfg.body.time, '10:30');
  assert.equal(cfg.body.options.day, '5');
  assert.equal(cfg.body.options.campo_inventado, undefined);

  // Check-in mensal: aluno ativo da consultoria com telefone recebe o modelo do WhatsApp com o link.
  const st = (await admin('POST', '/data/students', { full_name: 'Bruna Automação', phone: '11988887777', category: 'presencial', status: 'ativo' })).body;
  await admin('POST', '/data/consulting', { student_id: st.id, status: 'ativo' });
  const run = await admin('POST', '/automacoes/checkin_mensal/executar');
  assert.equal(run.status, 200);
  const wa = sent.find((s) => s.wa?.to === '5511988887777');
  assert.ok(wa, 'mandou pelo WhatsApp');
  assert.equal(wa.wa.type, 'template');
  assert.equal(wa.wa.template.name, 'checkin_mensal');
  const [nome, url] = wa.wa.template.components[0].parameters.map((p) => p.text);
  assert.equal(nome, 'Bruna');
  assert.match(url, /\/ficha\/[A-Za-z0-9_-]{20,}$/);
  let ov = (await admin('GET', '/automacoes')).body;
  const item = ov.checkin.rows.find((r) => r.student_id === st.id);
  assert.equal(item.status, 'enviado');
  assert.equal(item.channel, 'whatsapp');

  // O aluno responde pelo link: aviso ✅ no sino e item marcado como respondido.
  const token = url.split('/ficha/')[1];
  const resp = await fetch(base + `/public/ficha/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ answers: { sessions_done: '4', feedback: 'Tudo certo' }, consent: true }) });
  assert.equal(resp.status, 201);
  const notes = (await admin('GET', '/avisos')).body;
  assert.ok(notes.unread > 0);
  assert.ok(notes.items.some((n) => n.title.includes('Bruna respondeu o check-in')));
  ov = (await admin('GET', '/automacoes')).body;
  assert.equal(ov.checkin.rows.find((r) => r.student_id === st.id).status, 'respondido');
  assert.equal((await admin('POST', '/avisos/lidas')).status, 200);
  assert.equal((await admin('GET', '/avisos')).body.unread, 0);

  // Sem WhatsApp nem e-mail: fica na lista "Para enviar" com o botão pronto (wa.me).
  const { db } = await import('../server/db.js');
  db.prepare("DELETE FROM settings WHERE key = 'msg_config'").run();
  assert.equal((await admin('GET', '/mensagens/status')).body.whatsapp.connected, false);
  {
    const st2 = (await admin('POST', '/data/students', { full_name: 'Carla Manual', phone: '11977776666', category: 'presencial', status: 'ativo' })).body;
    await admin('POST', '/data/consulting', { student_id: st2.id, status: 'ativo' });
    await admin('POST', '/automacoes/checkin_mensal/executar');
    ov = (await admin('GET', '/automacoes')).body;
    const manual = ov.checkin.rows.find((r) => r.student_id === st2.id);
    assert.equal(manual.status, 'manual');
    assert.match(manual.wa, /^https:\/\/wa\.me\/5511977776666\?text=/);
    assert.equal((await admin('POST', `/automacoes/itens/${manual.id}/enviado`)).status, 200);
  }

  // Lembretes: compromisso na próxima hora e conta que vence hoje; não repete na segunda rodada.
  const { toLocal } = await import('../server/calendar.js');
  const soon = toLocal(new Date(Date.now() + 30 * 60000));
  await admin('POST', '/data/events', { title: 'Reunião automação', type: 'compromisso', start_at: soon, status: 'pendente' });
  await admin('POST', '/data/finance_entries', { business: 'pessoal', kind: 'despesa', description: 'Conta automação', category: 'outros', amount: 99, due_date: soon.slice(0, 10), paid: false });
  await admin('POST', '/automacoes/lembretes/executar');
  let n = (await admin('GET', '/avisos')).body.items;
  assert.ok(n.some((x) => x.title.includes('Reunião automação')));
  const before = n.length;
  await admin('POST', '/automacoes/lembretes/executar');
  assert.equal((await admin('GET', '/avisos')).body.items.length, before);

  // Resumo da manhã sem IA: monta o resumo com os dados e guarda no histórico da Secretária.
  const r = await admin('POST', '/automacoes/resumo_manha/executar');
  assert.equal(r.status, 200);
  assert.match(r.body.detail, /Bom dia/);
  n = (await admin('GET', '/avisos')).body.items;
  assert.ok(n.some((x) => x.kind === 'resumo'));
  const chats = (await admin('GET', '/agentes')).body.chats;
  assert.ok(chats.some((c) => c.agent === 'secretaria' && String(c.title).startsWith('Resumo da manhã')));

  // Agendador: roda só no horário e uma vez por período.
  const c = auto.getConfig('resumo_manha');
  assert.equal(auto.duePeriod('resumo_manha', { ...c, time: '07:00', last_period: null }, '2027-01-04T06:59'), null);
  assert.equal(auto.duePeriod('resumo_manha', { ...c, time: '07:00', last_period: null }, '2027-01-04T07:00'), '2027-01-04');
  assert.equal(auto.duePeriod('resumo_manha', { ...c, time: '07:00', last_period: '2027-01-04' }, '2027-01-04T07:30'), null);
  assert.equal(auto.duePeriod('resumo_manha', { ...c, time: '07:00', last_period: null }, '2027-01-04T15:00'), null);
  const ck = auto.getConfig('checkin_mensal');
  assert.equal(auto.duePeriod('checkin_mensal', { ...ck, time: '09:00', options: { ...ck.options, day: 'ultimo' }, last_period: null }, '2027-02-28T09:05'), '2027-02');
  assert.equal(auto.duePeriod('checkin_mensal', { ...ck, time: '09:00', options: { ...ck.options, day: 'ultimo' }, last_period: null }, '2027-02-27T09:05'), null);
  assert.equal(auto.duePeriod('checkin_mensal', { ...ck, enabled: false, time: '09:00', last_period: null }, '2027-02-28T09:05'), null);

  // Relatório da semana: sexta às 18h por padrão, uma vez por semana; também pela aba Semana.
  const rs = auto.getConfig('relatorio_semanal');
  assert.equal(rs.options.day, 'sex');
  assert.equal(auto.duePeriod('relatorio_semanal', { ...rs, last_period: null }, '2027-01-08T18:05'), '2027-01-04');
  assert.equal(auto.duePeriod('relatorio_semanal', { ...rs, last_period: '2027-01-04' }, '2027-01-08T19:00'), null);
  assert.equal(auto.duePeriod('relatorio_semanal', { ...rs, last_period: null }, '2027-01-07T18:05'), null);
  assert.equal(auto.duePeriod('relatorio_semanal', { ...rs, options: { ...rs.options, day: 'dom' }, last_period: null }, '2027-01-10T18:05'), '2027-01-04');
  assert.equal((await admin('PUT', '/automacoes/relatorio_semanal', { options: { day: 'xyz' } })).body.options?.day ?? auto.getConfig('relatorio_semanal').options.day, 'sex');
  await admin('POST', '/agentes/afazeres', { text: 'Pagar Fies', priority: 'contas', amount: 400 });
  const fies = (await admin('GET', '/agentes/afazeres')).body.items.find((i) => i.text === 'Pagar Fies');
  await admin('PATCH', `/agentes/afazeres/${fies.id}`, { done: true });
  const rep = await admin('GET', '/agentes/afazeres/relatorio');
  assert.equal(rep.status, 200);
  assert.match(rep.body.text, /Relatório da semana/);
  assert.match(rep.body.text, /Pagar Fies \(R\$ 400,00\)/);
  const rr = await admin('POST', '/automacoes/relatorio_semanal/executar');
  assert.equal(rr.status, 200);
  assert.match(rr.body.detail, /Feito/);
  n = (await admin('GET', '/avisos')).body.items;
  assert.ok(n.some((x) => x.title.startsWith('📊 Relatório da semana')));
  await admin('DELETE', `/agentes/afazeres/${fies.id}`);

  // Funcionário não mexe nas automações.
  const pro = client();
  await admin('POST', '/admin/users', { name: 'Func Auto', email: 'func.auto@example.com', password: 'senha-forte-123', role: 'profissional', grants: { agentes: ['ver'] } });
  await pro('POST', '/auth/login', { email: 'func.auto@example.com', password: 'senha-forte-123' });
  assert.equal((await pro('GET', '/automacoes')).status, 403);
  assert.equal((await pro('GET', '/avisos')).status, 200);
});

test('Checklist de documentos do aluno: automático pelo sistema e marcado à mão', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluna Checklist', status: 'ativo', category: 'presencial' })).body;
  let ck = (await admin('GET', `/aluno-checklist/${st.id}`)).body;
  assert.equal(ck.total, 5);
  assert.equal(ck.done, 0);
  // Ficha de anamnese no sistema marca sozinha.
  await admin('POST', '/data/protocols', { student_id: st.id, kind: 'anamnese', date: '2026-12-10', answers: {} });
  ck = (await admin('GET', `/aluno-checklist/${st.id}`)).body;
  const an = ck.items.find((i) => i.key === 'anamnese');
  assert.equal(an.done, true);
  assert.equal(an.source, 'sistema');
  // Fotos feitas fora do sistema: marcado à mão (e desmarcado).
  ck = (await admin('PUT', `/aluno-checklist/${st.id}/fotos`, { done: true })).body;
  assert.equal(ck.items.find((i) => i.key === 'fotos').source, 'manual');
  assert.equal(ck.done, 2);
  ck = (await admin('PUT', `/aluno-checklist/${st.id}/fotos`, { done: false })).body;
  assert.equal((await admin('PUT', `/aluno-checklist/${st.id}/contrato`, { done: true })).status, 400);
  assert.equal(ck.done, 1);
  assert.equal((await admin('PUT', `/aluno-checklist/${st.id}/xyz`, { done: true })).status, 400);
  // Visão geral com todos os alunos ativos.
  const all = (await admin('GET', '/aluno-checklist')).body;
  assert.ok(all.students.some((s) => s.id === st.id && s.done === 1));
  assert.equal(all.items.length, 5);
  // Sem login, nada.
  assert.equal((await client()('GET', '/aluno-checklist')).status, 401);
});

test('Resumo da evolução do aluno: dados do período e PDF para entregar', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluna Evolução', status: 'ativo', category: 'presencial', start_date: '2026-06-01' })).body;
  await admin('POST', '/data/assessments', { student_id: st.id, date: '2026-06-02', type: 'inicial', status: 'realizada', metrics: [{ name: 'Salto vertical', value: 30, unit: 'cm' }] });
  await admin('POST', '/data/assessments', { student_id: st.id, date: '2026-11-20', type: 'reavaliacao', status: 'realizada', metrics: [{ name: 'Salto vertical', value: 36, unit: 'cm' }] });
  await admin('POST', '/data/protocols', { student_id: st.id, kind: 'fisica', date: '2026-06-02', answers: { ag_score: '1', pr_score: '2' } });
  await admin('POST', '/data/protocols', { student_id: st.id, kind: 'fisica', date: '2026-11-20', answers: { ag_score: '3', pr_score: '2' } });
  await admin('POST', '/data/progress', { student_id: st.id, date: '2026-07-01', kind: 'carga', metric: 'Agachamento', value: 40, unit: 'kg' });
  await admin('POST', '/data/progress', { student_id: st.id, date: '2026-10-01', kind: 'carga', metric: 'Agachamento', value: 60, unit: 'kg' });
  const r = await admin('GET', `/reports/evolution/${st.id}/resumo?from=2026-06-01&to=2026-12-01`);
  assert.equal(r.status, 200);
  assert.equal(r.body.assessments, 2);
  assert.equal(r.body.fisica, 2);
  assert.equal(r.body.scoresImproved, 1);
  assert.equal(r.body.indicators, 1);
  assert.equal(r.body.measures, 1);
  const pdf = await fetch(`${base}/reports/evolution/${st.id}?from=2026-06-01&to=2026-12-01&msg=Parab%C3%A9ns&next=Treinar%204x`, { headers: { cookie: admin.cookie() } });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.ok((await pdf.arrayBuffer()).byteLength > 2000);
  const fullLen = (await (await fetch(`${base}/reports/evolution/${st.id}?from=2026-06-01&to=2026-12-01&msg=Parab%C3%A9ns&next=Treinar%204x`, { headers: { cookie: admin.cookie() } })).arrayBuffer()).byteLength;
  const part = await fetch(`${base}/reports/evolution/${st.id}?from=2026-06-01&to=2026-12-01&secoes=testes&indicadores=nada`, { headers: { cookie: admin.cookie() } });
  assert.equal(part.status, 200);
  assert.ok((await part.arrayBuffer()).byteLength < fullLen, 'PDF só com os testes é menor');
  // Escolher fichas e avaliações: tirar a primeira ficha física.
  const fl = r.body.fisList;
  assert.equal(fl.length, 2);
  const r2 = await admin('GET', `/reports/evolution/${st.id}/resumo?from=2026-06-01&to=2026-12-01&fichas=${fl[1].id}&avaliacoes=${r.body.assessList.map((a) => a.id).join(',')}`);
  assert.equal(r2.body.fisica, 1);
  assert.equal(r2.body.compare, 2);
  const full = await fetch(`${base}/reports/evolution/${st.id}?from=2026-06-01&to=2026-12-01&fichas=${fl[1].id}&obsPostura=Ombros%20melhores&conclusao=Evoluiu%20bem`, { headers: { cookie: admin.cookie() } });
  assert.equal(full.status, 200);
  assert.equal((await admin('GET', `/reports/evolution/${st.id}/resumo?from=2026-12-01&to=2026-06-01`)).status, 400);
  assert.equal((await client()('GET', `/reports/evolution/${st.id}/resumo`)).status, 401);
});

test('Envio para vários alunos: validações e canal desconectado', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluno Envio', status: 'cancelado', phone: '11999990000', email: 'a@b.com', category: 'presencial', start_date: '2026-01-01' })).body;
  assert.ok(st.id, JSON.stringify(st));
  assert.equal((await admin('POST', '/mensagens/bulk', { student_ids: [], channels: ['email'], text: 'oi' })).status, 400);
  assert.equal((await admin('POST', '/mensagens/bulk', { student_ids: [st.id], channels: [], text: 'oi' })).status, 400);
  assert.equal((await admin('POST', '/mensagens/bulk', { student_ids: [st.id], channels: ['whatsapp'], text: '' })).status, 400);
  const r = await admin('POST', '/mensagens/bulk', { student_ids: [st.id], channels: ['whatsapp'], text: 'Oi {{nome}}' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /não está conectado/);
  const list = await admin('GET', '/data/students?status=cancelado');
  assert.ok(list.body.some((x) => x.id === st.id));
});

test('Treinos: exercícios e observações ficam separados do Planejamento estratégico', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluno Treino Obs', category: 'presencial', status: 'ativo' })).body;
  const plan = (await admin('POST', '/data/training_plans', { student_id: st.id, name: 'Treino Obs', status: 'rascunho' })).body;
  const ex = (await admin('POST', '/data/exercises', { name: 'Exercício Obs', category: 'forca' })).body;
  const item = await admin('POST', '/data/plan_exercises', { plan_id: plan.id, exercise_id: ex.id, week: 1, day_label: 'Treino A', sets: '3', reps: '10' });
  assert.equal(item.status, 201);
  const items = (await admin('GET', `/data/plan_exercises?plan_id=${plan.id}`)).body;
  assert.equal(items.length, 1);
  assert.equal(items[0].exercise_id_label, 'Exercício Obs');
  const log = await admin('POST', '/data/training_logs', { plan_id: plan.id, date: '2026-12-15', notes: 'Fez o treino A completo.' });
  assert.equal(log.status, 201);
  assert.equal((await admin('GET', `/data/training_logs?plan_id=${plan.id}`)).body.length, 1);
  assert.equal((await admin('POST', '/data/training_logs', { plan_id: plan.id, date: '2026-12-15' })).status, 400);
  const strategy = (await admin('GET', '/data/plan_items?limit=500')).body;
  assert.ok(strategy.every((r) => r.title), 'o planejamento não recebe exercícios de treino');
  const lst = (await admin('GET', '/data/training_plans?student_category=presencial')).body;
  assert.ok(lst.some((p) => p.id === plan.id));
});

test('Check-in semanal/mensal: gera os links e avisa quando o e-mail não está conectado', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Aluna Check Envio', status: 'ativo', email: 'aluna@example.com', phone: '11988887777', category: 'online' })).body;
  assert.equal((await admin('POST', '/protocol-links/checkin-envio', { student_ids: [] })).status, 400);
  const r = await admin('POST', '/protocol-links/checkin-envio', { student_ids: [st.id], frequency: 'mensal' });
  assert.equal(r.status, 200);
  assert.equal(r.body.links.length, 1);
  assert.match(r.body.links[0].url, /\/ficha\//);
  assert.match(r.body.links[0].subject, /do mês/);
  assert.equal(r.body.links[0].sent, false);
  const w = await admin('POST', '/protocol-links/checkin-envio', { student_ids: [st.id], frequency: 'semanal' });
  assert.match(w.body.links[0].text, /da semana/);
  const sm = await admin('POST', '/protocol-links/checkin-envio', { student_ids: [st.id], frequency: 'semestral' });
  assert.match(sm.body.links[0].subject, /do semestre/);
  const mes = new Date().toISOString().slice(0, 7);
  const h = (await admin('GET', `/protocol-links/checkin-historico?mes=${mes}`)).body;
  const mine = h.rows.filter((r) => r.student_id === st.id);
  assert.deepEqual(mine.map((r) => r.kind).sort(), ['checkin', 'checkin_mensal', 'checkin_semestral']);
  assert.ok(mine.every((r) => r.status === 'link_gerado'));
  assert.equal((await admin('POST', `/protocol-links/checkin-historico/${sm.body.links[0].send_id}/enviado`, { channel: 'whatsapp' })).body.ok, true);
  // o aluno responde o check-in mensal pelo link: aparece como respondido no histórico
  const token = r.body.links[0].url.split('/ficha/')[1];
  const pub = await fetch(`${base}/public/ficha/${token}`).then((x) => x.json());
  assert.equal(pub.title, 'Check-in do mês');
  const ans = await fetch(`${base}/public/ficha/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ consent: true, answers: { sessions_done: '10', evolucao: 'Um pouco', sono: 'Bom' } }) });
  assert.equal(ans.status, 201);
  const h2 = (await admin('GET', `/protocol-links/checkin-historico?mes=${mes}`)).body.rows.filter((x) => x.student_id === st.id);
  assert.ok(h2.find((x) => x.kind === 'checkin_mensal').answered_at);
  assert.ok(!h2.find((x) => x.kind === 'checkin').answered_at);
});

test('Alunos em dupla: links da anamnese e do check-in também para a pessoa da dupla', async () => {
  const st = (await admin('POST', '/data/students', { full_name: 'Carlos Dupla', status: 'ativo', category: 'presencial', partner_name: 'Ana Dupla', partner_email: 'ana@example.com', partner_phone: '11977776666' })).body;
  const solo = (await admin('POST', '/data/students', { full_name: 'Sem Dupla', status: 'ativo', category: 'presencial' })).body;
  assert.equal((await admin('POST', '/protocol-links', { student_id: solo.id, kind: 'anamnese', partner: true })).status, 400);
  const link = (await admin('POST', '/protocol-links', { student_id: st.id, kind: 'anamnese', partner: true })).body;
  const own = (await admin('POST', '/protocol-links', { student_id: st.id, kind: 'anamnese' })).body;
  const tk = link.path.split('/ficha/')[1];
  const info = await fetch(`${base}/public/ficha/${tk}`).then((x) => x.json());
  assert.equal(info.first_name, 'Ana');
  assert.equal(info.prefill.nome, 'Ana Dupla');
  // o link do titular continua valendo (são links separados)
  assert.equal((await fetch(`${base}/public/ficha/${own.path.split('/ficha/')[1]}`)).status, 200);
  const sent = await fetch(`${base}/public/ficha/${tk}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ consent: true, answers: { nome: 'Ana Dupla', objetivo: 'Força' } }) });
  assert.equal(sent.status, 201);
  const prot = (await admin('GET', `/data/protocols?student_id=${st.id}`)).body;
  assert.match(prot[0].notes, /dupla \(Ana Dupla\)/);
  // check-in em lote com a pessoa da dupla
  const r = (await admin('POST', '/protocol-links/checkin-envio', { student_ids: [String(st.id), `${st.id}:p`], frequency: 'mensal' })).body;
  assert.deepEqual(r.links.map((l) => [l.name, l.partner, l.email]), [['Carlos Dupla', false, ''], ['Ana Dupla', true, 'ana@example.com']]);
  const ptk = r.links[1].url.split('/ficha/')[1];
  const ans = await fetch(`${base}/public/ficha/${ptk}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gika' }, body: JSON.stringify({ consent: true, answers: { sessions_done: '8' } }) });
  assert.equal(ans.status, 201);
  const ck = (await admin('GET', `/data/checkins?student_id=${st.id}`)).body;
  assert.match(ck[0].feedback, /Respondido pela dupla: Ana Dupla/);
  const h = (await admin('GET', `/protocol-links/checkin-historico?mes=${new Date().toISOString().slice(0, 7)}`)).body.rows.filter((x) => x.student_id === st.id);
  assert.ok(h.find((x) => x.partner === 1 && x.full_name === 'Ana Dupla').answered_at);
  assert.ok(!h.find((x) => x.partner === 0).answered_at);
  // Segundo cadastro: cada pessoa tem os próprios registros dentro do mesmo aluno.
  assert.equal(prot[0].person, 'dupla');
  assert.equal(ck[0].person, 'dupla');
  assert.equal((await admin('GET', `/data/protocols?student_id=${st.id}&person=dupla`)).body.length, 1);
  assert.equal((await admin('GET', `/data/protocols?student_id=${st.id}&person=titular`)).body.length, 0);
  await admin('POST', '/data/assessments', { student_id: st.id, person: 'titular', date: '2026-11-01', type: 'inicial', status: 'realizada' });
  assert.equal((await admin('GET', `/data/assessments?student_id=${st.id}&person=dupla`)).body.length, 0);
  const ckT = (await admin('GET', `/aluno-checklist/${st.id}`)).body;
  const ckD = (await admin('GET', `/aluno-checklist/${st.id}?pessoa=dupla`)).body;
  assert.equal(ckT.items.find((i) => i.key === 'anamnese').done, false);
  assert.equal(ckD.items.find((i) => i.key === 'anamnese').done, true);
  assert.equal(ckD.items.find((i) => i.key === 'fisica').done, false);
  assert.equal(ckD.items.find((i) => i.key === 'lgpd').done, true);
  assert.equal((await admin('PUT', `/aluno-checklist/${st.id}/fotos?pessoa=dupla`, { done: true })).status, 200);
  assert.equal((await admin('GET', `/aluno-checklist/${st.id}`)).body.items.find((i) => i.key === 'fotos').done, false);
  const all = (await admin('GET', '/aluno-checklist')).body.students.filter((x) => x.id === st.id);
  assert.deepEqual(all.map((x) => [x.full_name, !!x.dupla]), [['Carlos Dupla', false], ['Ana Dupla', true]]);
  const evD = (await admin('GET', `/reports/evolution/${st.id}/resumo?pessoa=dupla&from=2026-01-01`)).body;
  assert.equal(evD.checkins, 1);
  assert.equal((await admin('GET', `/reports/evolution/${st.id}/resumo?from=2026-01-01`)).body.checkins, 0);
});

test('Financeiro: ticket médio do mês e do ano e % de entradas e saídas', async () => {
  const e = (kind, amount, due_date, business = 'gfit') => admin('POST', '/data/finance_entries', { business, kind, description: `${kind} ${amount}`, amount, due_date, category: kind === 'receita' ? 'outros' : 'outros' });
  await e('receita', 100, '2031-03-05');
  await e('receita', 300, '2031-03-10');
  await e('despesa', 100, '2031-03-12');
  await e('receita', 200, '2031-01-10');
  await e('receita', 1000, '2031-03-05', 'gika');
  const d = (await admin('GET', '/office/finance?month=2031-03&business=gfit')).body;
  assert.equal(d.ticket.mes, 200);
  assert.equal(d.ticket.vendas_mes, 2);
  assert.equal(d.ticket.ano, 200);
  assert.equal(d.ticket.vendas_ano, 3);
  const T = d.totals;
  assert.equal(d.ticket.pct.entrada, Math.round((T.receitas / (T.receitas + T.despesas)) * 1000) / 10);
  assert.equal(Math.round((d.ticket.pct.entrada + d.ticket.pct.saida) * 10) / 10, 100);
  assert.equal(d.ticket.pct.comprometido, Math.round((T.despesas / T.receitas) * 1000) / 10);
  const g = (await admin('GET', '/office/finance?month=2031-03&business=grupo&consolidado=1')).body;
  assert.equal(g.ticket.vendas_mes, 3);
  assert.equal(Math.round(g.ticket.mes * 100) / 100, 466.67);
  assert.equal(g.byBusiness.find((b) => b.business === 'gika').ticket.mes, 1000);
});

test('Assinaturas pagas: trazidas das despesas e Paguei dá baixa na despesa do mês', async () => {
  await admin('POST', '/data/finance_entries', { business: 'gamesoul', kind: 'despesa', description: 'Ferramenta Teste X', category: 'ferramentas', amount: 59, due_date: '2032-05-20', recurring: true });
  const sync = await admin('POST', '/office/subscriptions/sync', { business: 'gamesoul' });
  assert.equal(sync.status, 200);
  assert.ok(sync.body.created >= 1);
  const again = await admin('POST', '/office/subscriptions/sync', { business: 'gamesoul' });
  assert.equal(again.body.created, 0);
  const subs = (await admin('GET', '/data/subscriptions?business=gamesoul')).body;
  const s = (subs.rows || subs).find((x) => x.name === 'Ferramenta Teste X');
  assert.equal(s.amount, 59);
  assert.equal(s.next_charge, '2032-05-20');
  const pay = await admin('POST', `/office/subscriptions/${s.id}/pay`);
  assert.equal(pay.status, 200);
  assert.equal(pay.body.used_existing, true);
  const ents = (await admin('GET', '/data/finance_entries?business=gamesoul&limit=5000')).body;
  const mine = (ents.rows || ents).filter((x) => x.description === 'Ferramenta Teste X');
  assert.equal(mine.length, 1);
  assert.ok(mine[0].paid);
  const s2 = (await admin('GET', `/data/subscriptions/${s.id}`)).body;
  assert.equal(s2.next_charge, '2032-06-20');
});

test('Game Soul: troca e devolução mexe no pedido, no estoque e no Financeiro', async () => {
  const p = (await admin('POST', '/data/gs_products', { name: 'Bola teste troca', price: 100, cost: 40, stock: 10 })).body;
  const stock = async () => (await admin('GET', `/data/gs_products/${p.id}`)).body.stock;
  const o = (await admin('POST', '/data/gs_orders', { customer: 'Cliente Troca', channel: 'nuvemshop', product_id: p.id, quantity: 2, total: 200, status: 'entregue' })).body;
  assert.equal(await stock(), 8);
  // Devolução com reembolso
  const r = (await admin('POST', '/data/gs_returns', { order_id: o.id, customer: 'Cliente Troca', kind: 'devolucao', reason: 'defeito', quantity: 2, resolution: 'reembolso', refund_amount: 200 })).body;
  assert.equal((await admin('GET', `/data/gs_orders/${o.id}`)).body.status, 'em_troca');
  await admin('PUT', `/data/gs_returns/${r.id}`, { status: 'recebida', product_ok: true });
  assert.equal(await stock(), 10);
  await admin('PUT', `/data/gs_returns/${r.id}`, { status: 'resolvida' });
  assert.equal((await admin('GET', `/data/gs_orders/${o.id}`)).body.status, 'devolvido');
  assert.equal(await stock(), 10);
  const fin = (await admin('GET', '/data/finance_entries?business=gamesoul&limit=500')).body.filter((f) => f.description === 'Reembolso — devolução de Cliente Troca');
  assert.equal(fin.length, 1);
  assert.equal(fin[0].amount, 200);
  // Salvar de novo não duplica o reembolso
  await admin('PUT', `/data/gs_returns/${r.id}`, { notes: 'ok' });
  assert.equal((await admin('GET', '/data/finance_entries?business=gamesoul&limit=500')).body.filter((f) => f.description === 'Reembolso — devolução de Cliente Troca').length, 1);
  // Troca com produto novo: volta 1 bom e sai 1 novo
  const o2 = (await admin('POST', '/data/gs_orders', { customer: 'Cliente Troca 2', channel: 'nuvemshop', product_id: p.id, quantity: 1, total: 100, status: 'entregue' })).body;
  assert.equal(await stock(), 9);
  const r2 = (await admin('POST', '/data/gs_returns', { order_id: o2.id, customer: 'Cliente Troca 2', kind: 'troca', reason: 'tamanho', quantity: 1, resolution: 'novo_produto' })).body;
  await admin('PUT', `/data/gs_returns/${r2.id}`, { status: 'resolvida', product_ok: true });
  assert.equal(await stock(), 9);
  assert.equal((await admin('GET', `/data/gs_orders/${o2.id}`)).body.status, 'entregue');
  const pdf = await admin('GET', `/gs-returns/${r.id}/pdf`);
  assert.equal(pdf.status, 200);
  assert.equal((await admin('GET', `/gs-orders/${o2.id}/pdf`)).status, 200);
});

test('início: só leitura, com as três empresas; busca geral exige login', async () => {
  const count = () => db0.prepare('SELECT (SELECT COUNT(*) FROM students) + (SELECT COUNT(*) FROM finance_entries) + (SELECT COUNT(*) FROM gs_orders) n').get().n;
  const { db: db0 } = await import('../server/db.js');
  const before = count();
  const r = await admin('GET', '/office/inicio');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.companies.map((c) => c.key), ['gika', 'gfit', 'gamesoul']);
  assert.ok(Number.isFinite(r.body.totals.resultado));
  assert.equal(count(), before);
  assert.equal((await client()('GET', '/office/inicio')).status, 401);
  assert.equal((await client()('GET', '/office/busca?q=ana')).status, 401);
  assert.ok(Array.isArray((await admin('GET', '/office/busca?q=an')).body));
});

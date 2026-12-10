// Funcionários reais: permissões por ação aplicadas no servidor, convite, bloqueio e remoção de acesso.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gika-team-'));
const dbm = await import('../server/db.js');
const { openDb, closeDb } = dbm;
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

function client() {
  let cookie = '';
  return async (method, url, body) => {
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
}
const admin = client();
const tokenOf = (link) => link.split('/convite/')[1];

test('administradora inicial', async () => {
  assert.equal((await admin('POST', '/auth/setup', { name: 'Gika', email: 'adm@example.com', password: 'senha1234' })).status, 201);
});

test('Adicionar Funcionário cria o cadastro do funcionário e o usuário com permissões por ação', async () => {
  const r = await admin('POST', '/admin/users', {
    name: 'Ana Leitura', email: 'ana@example.com', phone: '(11) 99999-0000', job_title: 'Assistente', sector: 'financeiro',
    access_level: 'leitura', grants: { financeiro: ['ver'], alunos: ['ver'] }, mode: 'senha', password: 'senha1234', employee: { business: 'grupo' },
  });
  assert.equal(r.status, 201);
  assert.ok(r.body.user.employee_id, 'vinculou ao funcionário');
  const emp = (await admin('GET', `/data/employees/${r.body.user.employee_id}`)).body;
  assert.equal(emp.job_title, 'Assistente');
  assert.equal(emp.sector, 'financeiro');
  assert.deepEqual(r.body.user.grants.financeiro, ['ver']);
});

test('somente leitura: vê, mas não cadastra, não edita, não exclui e não exporta', async () => {
  const ana = client();
  assert.equal((await ana('POST', '/auth/login', { email: 'ana@example.com', password: 'senha1234' })).status, 200);
  assert.equal((await ana('GET', '/data/finance_entries')).status, 200);
  assert.equal((await ana('POST', '/data/finance_entries', { business: 'grupo', kind: 'despesa', description: 'X', amount: 10, due_date: '2026-12-10', category: 'outros' })).status, 403);
  const entry = (await admin('POST', '/data/finance_entries', { business: 'grupo', kind: 'despesa', description: 'Luz', amount: 10, due_date: '2026-12-10', category: 'outros' })).body;
  assert.ok(entry.id);
  assert.equal((await ana('PUT', `/data/finance_entries/${entry.id}`, { amount: 99 })).status, 403);
  assert.equal((await ana('DELETE', `/data/finance_entries/${entry.id}`)).status, 403);
  assert.equal((await ana('GET', '/data/finance_entries/export')).status, 403);
  assert.equal((await ana('GET', '/data/leads')).status, 403, 'módulo não liberado');
  assert.equal((await ana('GET', '/admin/users')).status, 403, 'painel administrativo é só da administradora');
});

test('colaborador cadastra e edita, mas não exclui; mudar permissões vale na hora (sessão encerrada)', async () => {
  const u = (await admin('POST', '/admin/users', { name: 'Bia', email: 'bia@example.com', access_level: 'colaborador', grants: { tarefas: ['ver', 'cadastrar', 'editar'] }, mode: 'senha', password: 'senha1234' })).body.user;
  const bia = client();
  await bia('POST', '/auth/login', { email: 'bia@example.com', password: 'senha1234' });
  const t = await bia('POST', '/data/tasks', { title: 'Ligar para fornecedor' });
  assert.equal(t.status, 201);
  assert.equal((await bia('PUT', `/data/tasks/${t.body.id}`, { status: 'concluida' })).status, 200);
  assert.equal((await bia('DELETE', `/data/tasks/${t.body.id}`)).status, 403);
  // Agora ganha "excluir": a sessão antiga é encerrada e o novo login já traz a permissão.
  await admin('PUT', `/admin/users/${u.id}`, { grants: { tarefas: ['ver', 'cadastrar', 'editar', 'excluir'] } });
  assert.equal((await bia('GET', '/data/tasks')).status, 401);
  await bia('POST', '/auth/login', { email: 'bia@example.com', password: 'senha1234' });
  assert.equal((await bia('DELETE', `/data/tasks/${t.body.id}`)).status, 204);
});

test('não dá para conceder acesso ao painel/configurações nem inventar módulos', async () => {
  const u = (await admin('POST', '/admin/users', { name: 'Caio', email: 'caio@example.com', access_level: 'personalizado', grants: { configuracoes: ['administrar'], usuarios: ['ver'], inexistente: ['ver'], crm: ['excluir'] }, mode: 'senha', password: 'senha1234' })).body.user;
  assert.deepEqual(Object.keys(u.grants), ['crm']);
  assert.ok(u.grants.crm.includes('ver'), 'quem exclui também visualiza');
  const caio = client();
  await caio('POST', '/auth/login', { email: 'caio@example.com', password: 'senha1234' });
  assert.equal((await caio('GET', '/admin/users')).status, 403);
  assert.equal((await caio('PUT', '/admin/settings', { business_name: 'x' })).status, 403);
});

test('convite: sem senha até aceitar; link vale uma vez; depois entra normalmente', async () => {
  const r = await admin('POST', '/admin/users', { name: 'Duda', email: 'duda@example.com', access_level: 'leitura', grants: { agenda: ['ver'] }, mode: 'convite' });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.invite_pending, true);
  assert.equal(r.body.invite.emailed, false, 'sem e-mail conectado o link é mostrado para copiar');
  const duda = client();
  const login = await duda('POST', '/auth/login', { email: 'duda@example.com', password: 'qualquer123' });
  assert.equal(login.status, 401);
  assert.match(login.body.error, /convite/);
  const token = tokenOf(r.body.invite.link);
  assert.equal((await duda('GET', `/auth/link/${token}`)).body.email, 'duda@example.com');
  assert.equal((await duda('POST', `/auth/link/${token}`, { password: 'curta' })).status, 400);
  assert.equal((await duda('POST', `/auth/link/${token}`, { password: 'minhasenha1' })).status, 200);
  assert.equal((await duda('GET', '/data/events')).status, 200, 'já entra logada');
  assert.equal((await client()('POST', `/auth/link/${token}`, { password: 'outrasenha1' })).status, 400, 'link não pode ser reutilizado');
  assert.equal((await client()('POST', '/auth/login', { email: 'duda@example.com', password: 'minhasenha1' })).status, 200);
  // Só o hash do código fica no banco.
  assert.equal(dbm.db.prepare('SELECT COUNT(*) n FROM user_tokens WHERE token_hash = ?').get(token).n, 0);
});

test('novo link de senha substitui o anterior', async () => {
  const u = (await admin('GET', '/admin/users')).body.find((x) => x.email === 'duda@example.com');
  const a = (await admin('POST', `/admin/users/${u.id}/link`, {})).body;
  const b = (await admin('POST', `/admin/users/${u.id}/link`, {})).body;
  assert.equal(a.kind, 'senha');
  assert.equal((await client()('GET', `/auth/link/${tokenOf(a.link)}`)).status, 400);
  assert.equal((await client()('GET', `/auth/link/${tokenOf(b.link)}`)).status, 200);
});

test('bloquear derruba a sessão na hora; reativar devolve o acesso; remover apaga o usuário', async () => {
  const u = (await admin('GET', '/admin/users')).body.find((x) => x.email === 'ana@example.com');
  const ana = client();
  await ana('POST', '/auth/login', { email: 'ana@example.com', password: 'senha1234' });
  assert.equal((await ana('GET', '/data/finance_entries')).status, 200);
  await admin('PUT', `/admin/users/${u.id}`, { active: false });
  assert.equal((await ana('GET', '/data/finance_entries')).status, 401);
  const blocked = await ana('POST', '/auth/login', { email: 'ana@example.com', password: 'senha1234' });
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.error, /bloqueado/);
  await admin('PUT', `/admin/users/${u.id}`, { active: true });
  assert.equal((await ana('POST', '/auth/login', { email: 'ana@example.com', password: 'senha1234' })).status, 200);
  assert.equal((await admin('DELETE', `/admin/users/${u.id}`)).status, 204);
  assert.equal((await ana('GET', '/data/finance_entries')).status, 401);
  // O cadastro do funcionário continua no Onboarding.
  assert.equal((await admin('GET', `/data/employees/${u.employee_id}`)).status, 200);
});

test('a administradora não se bloqueia e o sistema nunca fica sem administrador', async () => {
  const me = (await admin('GET', '/auth/me')).body;
  assert.equal((await admin('PUT', `/admin/users/${me.id}`, { active: false })).status, 400);
  assert.equal((await admin('PUT', `/admin/users/${me.id}`, { access_level: 'leitura' })).status, 400);
  assert.equal((await admin('DELETE', `/admin/users/${me.id}`)).status, 400);
});

test('proprietária: a conta principal só ela altera; outro administrador não bloqueia, rebaixa nem remove', async () => {
  const me = (await admin('GET', '/auth/me')).body;
  assert.equal(me.is_owner, true, 'o primeiro administrador é a proprietária');
  const r = await admin('POST', '/admin/users', { name: 'Outro Adm', email: 'adm2@example.com', access_level: 'admin', role: 'admin', mode: 'senha', password: 'senha1234' });
  assert.equal(r.status, 201);
  const adm2 = client();
  assert.equal((await adm2('POST', '/auth/login', { email: 'adm2@example.com', password: 'senha1234' })).status, 200);
  assert.equal((await adm2('PUT', `/admin/users/${me.id}`, { active: false })).status, 403);
  assert.equal((await adm2('PUT', `/admin/users/${me.id}`, { name: 'Trocado' })).status, 403);
  assert.equal((await adm2('POST', `/admin/users/${me.id}/link`, {})).status, 403);
  assert.equal((await adm2('DELETE', `/admin/users/${me.id}`)).status, 403);
  assert.equal((await adm2('POST', `/admin/users/${r.body.user.id}/owner`)).status, 403, 'só a proprietária transfere');
  assert.equal((await admin('PUT', `/admin/users/${me.id}`, { access_level: 'gestor', role: 'profissional' })).status, 400, 'ela mesma não se rebaixa');
  const list = (await admin('GET', '/admin/users')).body;
  assert.equal(list[0].id, me.id, 'aparece em primeiro na lista');
  // transferência
  assert.equal((await admin('POST', `/admin/users/${r.body.user.id}/owner`)).status, 200);
  assert.equal((await admin('GET', '/auth/me')).body.is_owner, false);
  assert.equal((await adm2('GET', '/auth/me')).body.is_owner, true);
  assert.equal((await adm2('POST', `/admin/users/${me.id}/owner`)).status, 200, 'devolve a propriedade');
  assert.equal((await admin('GET', '/auth/me')).body.is_owner, true);
  await admin('DELETE', `/admin/users/${r.body.user.id}`);
});

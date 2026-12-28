// Importação única dos cadastros da plataforma GFIT (personais e alunos), enviados em planilha.
// O arquivo com os dados fica só no servidor (server/data/import-gfit.json, fora do Git).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, getSettings, setSetting, audit } from '../db.js';
import { create } from '../crud.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'import-gfit.json');
const SYS = { id: null, name: 'sistema' };
const norm = (v) => String(v || '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

export function importGfitFile() {
  if (process.env.NODE_TEST_CONTEXT || !fs.existsSync(FILE)) return null;
  const { source, personais, alunos } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const key = `import_gfit:${source}`;
  if (getSettings()[key]) return null;
  const report = { personais: 0, alunos: 0 };
  db.transaction(() => {
    const ids = {};
    for (const p of personais) {
      const have = db.prepare('SELECT id, name, cpf FROM gfit_customers').all().find((c) => (!p.test && p.cpf && c.cpf === p.cpf) || norm(c.name) === norm(p.name));
      if (have) { ids[norm(p.name)] = have.id; continue; }
      const notes = [p.accounts > 1 ? `${p.accounts} contas na plataforma com o mesmo CPF.` : null, p.crefs?.length > 1 ? `CREFs informados: ${p.crefs.join(', ')}.` : null, p.test ? 'Cadastro de teste na plataforma.' : null, 'Importado da lista de personal trainers da plataforma.'].filter(Boolean).join('\n');
      const row = create('gfit_customers', { name: p.name, phone: p.phone, cpf: p.cpf, cref: p.cref, plan: 'mensal', status: p.test ? 'teste' : 'trial', start_date: p.start_date, students_count: p.students_count, notes }, SYS);
      ids[norm(p.name)] = row.id;
      report.personais++;
    }
    for (const a of alunos) {
      const have = db.prepare('SELECT id, name, email FROM gfit_students').all().find((s) => (a.email && s.email?.toLowerCase() === a.email.toLowerCase()) || norm(s.name) === norm(a.name));
      if (have) continue;
      create('gfit_students', { name: a.name, email: a.email, phone: a.phone, cpf: a.cpf, customer_id: a.personal ? ids[norm(a.personal)] || null : null, status: a.test ? 'teste' : 'ativo', notes: a.test ? 'Cadastro de teste na plataforma.' : null }, SYS);
      report.alunos++;
    }
    setSetting(key, new Date().toISOString());
    audit({ user: SYS, entity: 'import', action: 'import', summary: `Cadastros GFIT (${source}): ${report.personais} personais, ${report.alunos} alunos` });
  })();
  return report;
}

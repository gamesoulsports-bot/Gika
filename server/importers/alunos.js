// Importação única da planilha de alunos enviada pela Gika (exportação do sistema antigo).
// O arquivo com os dados fica só no servidor (server/data/import-alunos.json, fora do Git).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, getSettings, setSetting, audit } from '../db.js';
import { create, update } from '../crud.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'import-alunos.json');
const SYS = { id: null, name: 'sistema' };

const date = (v) => {
  const m = String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const money = (v) => {
  const n = Number(String(v || '').replace(/[^\d,-]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};
// "ANA  GANRIELE" -> "Ana Ganriele"; "Douglas/JAque" -> "Douglas/Jaque"
const name = (v) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s/(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ E /g, ' e ');
const norm = (v) => String(v || '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
const PERIOD = { mensal: 'mensal', bimestral: 'bimestral', trimestral: 'trimestral', semestral: 'semestral', anual: 'anual' };
const STATUS = { ativo: 'ativo', pausado: 'pausado', cancelado: 'cancelado', inativo: 'inativo' };

export function mapRow(r) {
  const online = /online/i.test(r['Produto'] || '');
  const emailRaw = String(r['E-mail'] || '').trim();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : null;
  const notes = [emailRaw && !email ? emailRaw.replace(/^pausa\s*:\s*(\S+)\s*/i, 'Pausa: $1, ') : null, r['Objetivo'] ? null : null].filter(Boolean).join('\n');
  return {
    full_name: name(r['Aluno']),
    category: online ? 'online' : 'presencial',
    follow_type: online ? 'online' : 'presencial',
    status: STATUS[norm(r['Situação'])] || 'ativo',
    billing_period: PERIOD[norm(r['Plano'])] || null,
    monthly_fee: money(r['Mensalidade']),
    payment_status: /^pago$/i.test(String(r['Status pagamento'] || '').trim()) ? 'pago' : 'pendente',
    payment_due_date: date(r['Vencimento']),
    recurring_billing: /^sim$/i.test(String(r['Recorrente'] || '').trim()),
    start_date: date(r['Início']),
    phone: String(r['Telefone'] || '').trim() || null,
    email,
    goal: String(r['Objetivo'] || '').trim() || null,
    technical_notes: notes || null,
  };
}

/** Importa uma vez; alunos já cadastrados (mesmo nome) têm os dados de cobrança atualizados. */
export function importStudentsFile() {
  if (process.env.NODE_TEST_CONTEXT || !fs.existsSync(FILE)) return null; // não roda nos testes automáticos
  const { source, rows } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const key = `import_alunos:${source}`;
  if (getSettings()[key]) return null;
  const report = { criados: 0, atualizados: 0 };
  db.transaction(() => {
    for (const r of rows) {
      const data = mapRow(r);
      if (!data.full_name) continue;
      const existing = db.prepare('SELECT id, full_name FROM students').all().find((s) => norm(s.full_name) === norm(data.full_name));
      const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== ''));
      if (existing) {
        const { full_name, category, ...rest } = clean;
        update('students', existing.id, rest, SYS);
        report.atualizados++;
      } else {
        create('students', { lgpd_consent: false, ...clean, start_date: data.start_date }, SYS);
        report.criados++;
      }
    }
    setSetting(key, new Date().toISOString());
    audit({ user: SYS, entity: 'import', action: 'import', summary: `Planilha de alunos (${source}): ${report.criados} criados, ${report.atualizados} atualizados` });
  })();
  return report;
}

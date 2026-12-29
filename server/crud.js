import express from 'express';
import { ENTITIES } from '../shared/schema.js';
import { db, audit } from './db.js';
import { requireModule, canSeeBusiness } from './auth.js';
import multer from 'multer';
import * as ss from './spreadsheet.js';

const importUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

import { HttpError } from './errors.js';
import { ensureCharges, markChargePaid, openDueDate } from './student-billing.js';
export { HttpError };

// Data de hoje no horário de Brasília (UTC-3): depois das 21h não vira o dia seguinte.
export const today = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Valida e normaliza os dados de entrada conforme o schema. */
export function validate(entityName, body, { partial = false, includeSystem = false } = {}) {
  const ent = ENTITIES[entityName];
  const data = {};
  const errors = {};
  for (const f of ent.fields) {
    if (f.system && !includeSystem) continue;
    const present = Object.prototype.hasOwnProperty.call(body, f.name);
    if (partial && !present) continue;
    let v = body[f.name];
    // remove caracteres de controle invisíveis (mantém quebra de linha e tabulação)
    if (typeof v === 'string') v = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (v === '' || v === undefined) v = null;

    if (v === null && !present && !partial && f.default !== undefined) {
      v = f.default === 'today' ? today() : f.default;
    }
    if (v === null) {
      if (f.required) errors[f.name] = `${f.label} é obrigatório.`;
      data[f.name] = f.type === 'bool' ? 0 : null;
      continue;
    }
    switch (f.type) {
      case 'text':
      case 'textarea':
      case 'phone':
        v = String(v);
        if (v.length > (f.type === 'textarea' ? 20000 : 300)) errors[f.name] = `${f.label} é muito longo.`;
        if (f.type === 'phone' && !/^[\d\s()+-]{8,20}$/.test(v)) errors[f.name] = 'Telefone inválido.';
        break;
      case 'email':
        v = String(v).toLowerCase();
        if (!EMAIL_RE.test(v)) errors[f.name] = 'E-mail inválido.';
        break;
      case 'url':
        if (!/^https?:\/\/\S+$/i.test(v)) errors[f.name] = 'Informe um link começando com http:// ou https://';
        break;
      case 'date':
        if (!isValidDate(String(v))) errors[f.name] = `${f.label}: data inválida.`;
        break;
      case 'datetime':
        if (!DATETIME_RE.test(String(v))) errors[f.name] = `${f.label}: data/hora inválida.`;
        break;
      case 'number': {
        const n = Number(String(v).replace(',', '.'));
        if (!Number.isFinite(n)) errors[f.name] = `${f.label} deve ser um número.`;
        else if (f.min !== undefined && n < f.min) errors[f.name] = `${f.label} deve ser no mínimo ${f.min}.`;
        else if (f.max !== undefined && n > f.max) errors[f.name] = `${f.label} deve ser no máximo ${f.max}.`;
        v = n;
        break;
      }
      case 'select':
        if (!f.options.some((o) => o[0] === v)) errors[f.name] = `${f.label}: opção inválida.`;
        break;
      case 'bool':
        v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
        break;
      case 'ref': {
        const id = Number(v);
        if (!Number.isInteger(id) || !db.prepare(`SELECT 1 FROM ${f.ref} WHERE id = ?`).get(id)) errors[f.name] = `${f.label}: registro não encontrado.`;
        v = id;
        break;
      }
      case 'json': {
        let arr = v;
        if (typeof arr === 'string') arr = arr.split('\n');
        if (!Array.isArray(arr)) errors[f.name] = `${f.label}: formato inválido.`;
        else v = JSON.stringify(arr.map((x) => String(x).trim()).filter(Boolean));
        if (f.required && Array.isArray(arr) && !arr.filter((x) => String(x).trim()).length) errors[f.name] = `${f.label} é obrigatório.`;
        break;
      }
      case 'object': {
        if (typeof v === 'string') { try { v = JSON.parse(v); } catch { errors[f.name] = `${f.label}: formato inválido.`; break; } }
        if (!v || typeof v !== 'object' || Array.isArray(v)) { errors[f.name] = `${f.label}: formato inválido.`; break; }
        v = JSON.stringify(v);
        if (v.length > 100000) errors[f.name] = `${f.label} é muito longo.`;
        break;
      }
      case 'metrics': {
        if (!Array.isArray(v)) {
          errors[f.name] = 'Medições: formato inválido.';
          break;
        }
        const clean = [];
        for (const m of v) {
          const name = String(m?.name || '').trim();
          if (!name) continue;
          const value = m.value === '' || m.value === null || m.value === undefined ? null : Number(String(m.value).replace(',', '.'));
          if (value !== null && !Number.isFinite(value)) {
            errors[f.name] = `Medição "${name}" com valor inválido.`;
            continue;
          }
          clean.push({ name, value, unit: String(m.unit || '').trim(), side: String(m.side || '').trim() });
        }
        v = JSON.stringify(clean);
        break;
      }
      default:
        break;
    }
    data[f.name] = v;
  }
  return { data, errors };
}

export function deserialize(entityName, row) {
  if (!row) return row;
  const ent = ENTITIES[entityName];
  const out = { ...row };
  for (const f of ent.fields) {
    if (f.type === 'bool') out[f.name] = !!row[f.name];
    if ((f.type === 'json' || f.type === 'metrics') && typeof row[f.name] === 'string') {
      try {
        out[f.name] = JSON.parse(row[f.name]);
      } catch {
        out[f.name] = [];
      }
    }
    if ((f.type === 'json' || f.type === 'metrics') && row[f.name] == null) out[f.name] = [];
    if (f.type === 'object') {
      try { out[f.name] = row[f.name] ? JSON.parse(row[f.name]) : {}; } catch { out[f.name] = {}; }
    }
  }
  return out;
}

/** SELECT com rótulos dos registros relacionados (ex.: student_id_label). */
export function selectSql(entityName) {
  const ent = ENTITIES[entityName];
  const extra = ent.fields
    .filter((f) => f.type === 'ref')
    .map((f) => {
      const title = ENTITIES[f.ref]?.title || 'id';
      // Registro do segundo cadastro (dupla): o rótulo mostra o nome da dupla.
      if (f.ref === 'students' && ent.fields.some((x) => x.name === 'person')) {
        return `(SELECT CASE WHEN t.person = 'dupla' AND r.partner_name IS NOT NULL AND r.partner_name != '' THEN r.partner_name ELSE r.full_name END FROM students r WHERE r.id = t."${f.name}") AS "${f.name}_label"`;
      }
      return `(SELECT r."${title}" FROM ${f.ref} r WHERE r.id = t."${f.name}") AS "${f.name}_label"`;
    });
  return `SELECT t.*${extra.length ? ', ' + extra.join(', ') : ''} FROM ${entityName} t`;
}

export function getOne(entityName, id) {
  return deserialize(entityName, db.prepare(`${selectSql(entityName)} WHERE t.id = ?`).get(id));
}

export function list(entityName, query = {}) {
  const ent = ENTITIES[entityName];
  const where = [];
  const params = [];
  for (const f of ent.fields) {
    const v = query[f.name];
    if (v === undefined || v === '') continue;
    if (f.type === 'ref' || f.type === 'number') {
      where.push(`t."${f.name}" = ?`);
      params.push(Number(v));
    } else if (f.type === 'select' || f.type === 'text') {
      const values = String(v).split(',');
      where.push(`t."${f.name}" IN (${values.map(() => '?').join(',')})`);
      params.push(...values);
    } else if (f.type === 'bool') {
      where.push(`t."${f.name}" = ?`);
      params.push(v === 'true' || v === '1' ? 1 : 0);
    }
  }
  // Filtra pela classificação do aluno (ex.: só treinos de alunos presenciais/personal).
  if (query.student_category && ent.fields.some((f) => f.name === 'student_id')) {
    where.push('t.student_id IN (SELECT id FROM students WHERE category = ?)');
    params.push(String(query.student_category));
  }
  if (query.person && ent.fields.some((f) => f.name === 'person')) {
    if (query.person === 'dupla') where.push("t.person = 'dupla'");
    else where.push("(t.person IS NULL OR t.person != 'dupla')");
  }
  if (query.exclude_status) {
    where.push(`t.status <> ?`);
    params.push(query.exclude_status);
  }
  if (query.q) {
    const textFields = ent.fields.filter((f) => ['text', 'textarea', 'email', 'phone'].includes(f.type));
    if (textFields.length) {
      where.push('(' + textFields.map((f) => `t."${f.name}" LIKE ?`).join(' OR ') + ')');
      for (let i = 0; i < textFields.length; i++) params.push(`%${query.q}%`);
    }
  }
  const dateField = ent.fields.find((f) => f.type === 'date' || f.type === 'datetime');
  if (dateField && query.from) {
    where.push(`t."${dateField.name}" >= ?`);
    params.push(query.from);
  }
  if (dateField && query.to) {
    where.push(`t."${dateField.name}" <= ?`);
    params.push(query.to + (dateField.type === 'datetime' ? 'T23:59' : ''));
  }
  const limit = Math.max(1, Math.min(Math.trunc(Number(query.limit)) || 1000, 5000));
  const sql = `${selectSql(entityName)} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${ent.order || 't.id DESC'} LIMIT ${limit}`;
  return db.prepare(sql).all(...params).map((r) => deserialize(entityName, r));
}

function studentIdOf(entityName, row) {
  if (!row) return null;
  if (entityName === 'students') return row.id;
  if (row.student_id) return row.student_id;
  if (['plan_exercises', 'training_logs'].includes(entityName) && row.plan_id) return db.prepare('SELECT student_id FROM training_plans WHERE id = ?').get(row.plan_id)?.student_id ?? null;
  return null;
}

// Regras automáticas por entidade, executadas antes de gravar.
const hooks = {
  // Treino marcado como entregue: registra a data de entrega (sai das pendências de treino).
  training_plans(data, before) {
    if (before && data.status === 'entregue' && before.status !== 'entregue' && !data.delivered_at) data.delivered_at = today();
  },
  // LGPD: o titular deve receber resposta em até 15 dias (art. 19, II).
  data_requests(data, before) {
    if (!before && !data.due_date && /^\d{4}-\d{2}-\d{2}$/.test(data.received_date || '')) {
      const d = new Date(data.received_date + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + 15);
      data.due_date = d.toISOString().slice(0, 10);
    }
  },
  leads(data, before) {
    const stage = data.stage ?? before?.stage;
    if (data.stage && data.stage !== before?.stage) {
      data.stage_changed_at = new Date().toISOString().slice(0, 19);
      const order = ['novo', 'primeiro_contato', 'qualificacao', 'avaliacao_agendada', 'proposta_enviada', 'negociacao', 'fechado'];
      const idx = order.indexOf(stage);
      if (idx >= 2 && !before?.qualified_at) data.qualified_at = today();
      if (idx >= 4 && !before?.proposal_sent_at) data.proposal_sent_at = today();
      if (stage === 'fechado' && !before?.closed_at) data.closed_at = today();
      if (stage !== 'fechado' && before?.closed_at) data.closed_at = null;
    }
  },
  gfit_customers(data, before) {
    if (data.status && data.status !== before?.status) data.canceled_at = data.status === 'cancelado' ? before?.canceled_at || today() : null;
  },
  students(data, before) {
    if (data.status && data.status !== before?.status) {
      if (['inativo', 'arquivado', 'cancelado'].includes(data.status)) data.inactive_since = before?.inactive_since || today();
      else data.inactive_since = null;
    }
  },
};

// Regras executadas depois de gravar (ex.: baixa de estoque dos pedidos).
const stockEffect = (o) => (o && !['cancelado', 'devolvido'].includes(o.status) ? Number(o.quantity) || 0 : 0);
const SYNC_USER = { id: null, name: 'Sistema (integração consultoria)', role: 'admin' };
const CLOSED_STUDENT = ['cancelado', 'inativo', 'arquivado'];

/**
 * Integração Alunos ↔ Consultoria online: todo aluno com classificação "Consultoria online"
 * tem um acompanhamento ativo; presenciais (e alunos cancelados/inativos) ficam de fora.
 */
export function syncConsultingFor(st) {
  if (!st) return;
  const active = db.prepare(`SELECT * FROM consulting WHERE student_id = ? AND status = 'ativo' ORDER BY id DESC`).get(st.id);
  const wants = st.category === 'online' && !CLOSED_STUDENT.includes(st.status);
  if (!wants) {
    if (active) updateRow('consulting', active.id, { status: 'encerrado' }, SYNC_USER, { summary: st.category !== 'online' ? 'Consultoria encerrada: aluno não é mais da consultoria online' : 'Consultoria encerrada: aluno ' + st.status });
    return;
  }
  if (active) {
    const patch = {};
    if (st.contract_end_date && st.contract_end_date !== active.end_date) patch.end_date = st.contract_end_date;
    if (st.program_id && st.program_id !== active.program_id) patch.program_id = st.program_id;
    if (Object.keys(patch).length) updateRow('consulting', active.id, patch, SYNC_USER, { summary: 'Consultoria atualizada pelo cadastro do aluno' });
    return;
  }
  const last = db.prepare(`SELECT * FROM consulting WHERE student_id = ? ORDER BY id DESC`).get(st.id);
  if (last) {
    updateRow('consulting', last.id, { status: 'ativo', ...(st.contract_end_date ? { end_date: st.contract_end_date } : {}) }, SYNC_USER, { summary: 'Consultoria reaberta pelo cadastro do aluno' });
    return;
  }
  createRow('consulting', {
    student_id: st.id, program_id: st.program_id, start_date: st.start_date || today(), end_date: st.contract_end_date,
    goal: st.goal, step: 2, status: 'ativo',
  }, SYNC_USER);
}
export function syncAllConsulting() {
  return db.transaction(() => {
    const rows = db.prepare(`SELECT * FROM students`).all();
    for (const st of rows) syncConsultingFor(st);
    return db.prepare(`SELECT COUNT(*) n FROM consulting WHERE status = 'ativo'`).get().n;
  })();
}

/**
 * Baixa do pagamento do aluno: marca a cobrança em aberto como recebida no Financeiro e
 * o cadastro passa a "Pago" nesse vencimento; a próxima cobrança é criada pelo período do plano.
 */
export function registerStudentPayment(studentId, user, paidDate = today()) {
  return db.transaction(() => {
    const st = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    if (!st) throw new HttpError(404, 'Aluno não encontrado.');
    const due = openDueDate(st);
    if (!due) throw new HttpError(400, 'Este aluno não tem cobrança em aberto (confira status, valor e vencimento no cadastro).');
    markChargePaid(st, due, paidDate);
    updateRow('students', st.id, { payment_due_date: due, payment_status: 'pago' }, user, { summary: `Pagamento recebido (vencimento ${due.split('-').reverse().join('/')})` });
    return getOne('students', st.id);
  })();
}

// Próxima data de uma tarefa que se repete.
export function nextRepeatDate(from, repeat) {
  const d = new Date(`${from}T12:00:00Z`);
  if (repeat === 'diaria') d.setUTCDate(d.getUTCDate() + 1);
  else if (repeat === 'dias_uteis') { do d.setUTCDate(d.getUTCDate() + 1); while ([0, 6].includes(d.getUTCDay())); }
  else if (repeat === 'semanal') d.setUTCDate(d.getUTCDate() + 7);
  else if (repeat === 'mensal') d.setUTCMonth(d.getUTCMonth() + 1);
  else return null;
  return d.toISOString().slice(0, 10);
}

const afterHooks = {
  // Tarefa que se repete: ao concluir, a próxima já fica criada como pendente.
  tasks(before, after) {
    if (!before || !after || before.status === 'concluida' || after.status !== 'concluida' || !after.repeat || after.repeat === 'nao') return;
    const base = after.due_date && after.due_date > today() ? after.due_date : today();
    const next = nextRepeatDate(base, after.repeat);
    if (!next) return;
    const exists = db.prepare("SELECT 1 FROM tasks WHERE title = ? AND business IS ? AND due_date = ? AND status = 'pendente'").get(after.title, after.business, next);
    if (exists) return;
    const cols = ['business', 'area', 'title', 'priority', 'repeat', 'student_id', 'responsible', 'process_id', 'notes'].filter((c) => c in after);
    db.prepare(`INSERT INTO tasks (${cols.join(', ')}, due_date, status) VALUES (${cols.map(() => '?').join(', ')}, ?, 'pendente')`).run(...cols.map((c) => after[c]), next);
  },
  // Pedido do titular: prazo de resposta de 15 dias (LGPD art. 19, II) se não informado.
  data_requests(before, after) {
    if (after && ['concluida', 'negada'].includes(after.status) && !after.closed_date) db.prepare("UPDATE data_requests SET closed_date = date('now','localtime') WHERE id = ?").run(after.id);
  },
  // Funcionário excluído: some das tarefas/trilhas e o usuário dele perde o vínculo (o acesso é tratado no Painel administrativo).
  employees(before, after) {
    if (before && !after) {
      db.prepare('UPDATE onboarding_tasks SET employee_id = NULL WHERE employee_id = ?').run(before.id);
      db.prepare('UPDATE onboarding_tracks SET employee_id = NULL WHERE employee_id = ?').run(before.id);
      db.prepare('UPDATE users SET employee_id = NULL WHERE employee_id = ?').run(before.id);
    }
  },
  // Excluir uma trilha de onboarding apaga as tarefas dela.
  onboarding_tracks(before, after) {
    if (before && !after) db.prepare('DELETE FROM onboarding_tasks WHERE track_id = ?').run(before.id);
  },
  students(before, after) {
    syncConsultingFor(after);
    // Marcou "Pago" no cadastro: a cobrança desse vencimento vira recebida no Financeiro.
    if (before && before.payment_status !== 'pago' && after.payment_status === 'pago' && after.payment_due_date) markChargePaid(after, after.payment_due_date, today());
    ensureCharges(after);
  },
  finance_entries(before, after) {
    // Deu baixa no Financeiro numa mensalidade de aluno: o cadastro do aluno acompanha.
    if (!after?.student_id || !after.paid || before?.paid) return;
    const st = db.prepare('SELECT * FROM students WHERE id = ?').get(after.student_id);
    if (!st || openDueDate(st) !== after.due_date) return;
    updateRow('students', st.id, { payment_due_date: after.due_date, payment_status: 'pago' }, { id: null, name: 'Sistema (integração financeiro)' }, { summary: 'Pagamento recebido (baixa no Financeiro)' });
  },
  gs_returns(before, after) {
    if (!after) return;
    const order = db.prepare('SELECT * FROM gs_orders WHERE id = ?').get(after.order_id);
    if (!order) return;
    const move = db.prepare("UPDATE gs_products SET stock = COALESCE(stock, 0) + ?, updated_at = datetime('now') WHERE id = ?");
    const setOrder = (st) => db.prepare("UPDATE gs_orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(st, order.id);
    const qty = Number(after.quantity) || 0;
    const done = ['recebida', 'resolvida'].includes(after.status);
    const sys = {};
    // Produto voltou bom: entra de novo no estoque (uma vez só; desfaz se desmarcar).
    if (done && after.product_ok && !after.stock_in) { move.run(qty, order.product_id); sys.stock_in = qty; }
    if ((!done || !after.product_ok) && after.stock_in) { move.run(-after.stock_in, order.product_id); sys.stock_in = null; }
    // Troca resolvida com produto novo: o novo sai do estoque.
    const sendNew = after.status === 'resolvida' && after.kind !== 'devolucao' && after.resolution === 'novo_produto';
    if (sendNew && !after.stock_out) { move.run(-qty, order.product_id); sys.stock_out = qty; }
    if (!sendNew && after.stock_out) { move.run(after.stock_out, order.product_id); sys.stock_out = null; }
    // Reembolso resolvido: saída no Financeiro da Game Soul.
    if (after.status === 'resolvida' && after.resolution === 'reembolso' && Number(after.refund_amount) > 0 && !after.finance_id) {
      const t = today();
      const fe = createRow('finance_entries', { business: 'gamesoul', kind: 'despesa', category: 'vendas', description: `Reembolso — devolução de ${after.customer}`, amount: Number(after.refund_amount), due_date: t, paid: 1, paid_date: t, notes: `Troca/devolução #${after.id} do pedido de ${order.date}` }, { id: null, name: 'Sistema (troca e devolução)' });
      sys.finance_id = fe.id;
    }
    if (Object.keys(sys).length) db.prepare(`UPDATE gs_returns SET ${Object.keys(sys).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(sys), after.id);
    // Situação do pedido acompanha (sem mexer de novo no estoque do pedido).
    const st = after.status === 'resolvida' ? (after.kind === 'devolucao' ? 'devolvido' : 'entregue') : after.status === 'recusada' ? 'entregue' : 'em_troca';
    if (order.status !== st && !['cancelado'].includes(order.status)) setOrder(st);
  },
  gs_orders(before, after) {
    const move = db.prepare('UPDATE gs_products SET stock = COALESCE(stock, 0) + ?, updated_at = datetime(\'now\') WHERE id = ?');
    if (before?.product_id) move.run(stockEffect(before), before.product_id);
    if (after?.product_id) move.run(-stockEffect(after), after.product_id);
  },
};

export function create(entityName, body, user, opts) {
  return db.transaction(() => createRow(entityName, body, user, opts))();
}

function createRow(entityName, body, user, { includeSystem = false } = {}) {
  const { data, errors } = validate(entityName, body, { includeSystem });
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  hooks[entityName]?.(data, null);
  const cols = Object.keys(data);
  const info = db
    .prepare(`INSERT INTO ${entityName} (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
    .run(...cols.map((c) => data[c]));
  const row = getOne(entityName, info.lastInsertRowid);
  afterHooks[entityName]?.(null, row);
  audit({ user, entity: entityName, entityId: row.id, studentId: studentIdOf(entityName, row), action: 'create', summary: `${ENTITIES[entityName].label} criado(a)`, after: row });
  return row;
}

export function update(entityName, id, body, user, opts) {
  return db.transaction(() => updateRow(entityName, id, body, user, opts))();
}

const EXTERNAL_MSG = 'Este compromisso vem do Google Agenda (ou outra agenda conectada). Altere no Google: a sincronização atualiza aqui.';

function updateRow(entityName, id, body, user, { includeSystem = false, summary } = {}) {
  const before = db.prepare(`SELECT * FROM ${entityName} WHERE id = ?`).get(id);
  if (!before) throw new HttpError(404, 'Registro não encontrado.');
  if (entityName === 'events' && before.feed_id) throw new HttpError(400, EXTERNAL_MSG);
  const { data, errors } = validate(entityName, body, { partial: true, includeSystem });
  if (Object.keys(errors).length) throw new HttpError(400, 'Verifique os campos destacados.', errors);
  hooks[entityName]?.(data, before);
  const cols = Object.keys(data);
  if (cols.length) {
    db.prepare(`UPDATE ${entityName} SET ${cols.map((c) => `"${c}" = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...cols.map((c) => data[c]), id);
  }
  const after = getOne(entityName, id);
  afterHooks[entityName]?.(before, after);
  const changed = cols.filter((c) => String(before[c] ?? '') !== String(data[c] ?? ''));
  if (changed.length) {
    const labels = changed.map((c) => ENTITIES[entityName].fields.find((f) => f.name === c)?.label || c);
    audit({
      user,
      entity: entityName,
      entityId: id,
      studentId: studentIdOf(entityName, after),
      action: 'update',
      summary: summary || `${ENTITIES[entityName].label} alterado(a): ${labels.join(', ')}`,
      before: Object.fromEntries(changed.map((c) => [c, before[c]])),
      after: { ...(ENTITIES[entityName].parent ? { [ENTITIES[entityName].parent]: before[ENTITIES[entityName].parent] } : {}), ...Object.fromEntries(changed.map((c) => [c, data[c]])) },
    });
  }
  return after;
}

export function remove(entityName, id, user) {
  const before = getOne(entityName, id);
  if (!before) throw new HttpError(404, 'Registro não encontrado.');
  if (entityName === 'events' && before.feed_id) throw new HttpError(400, EXTERNAL_MSG);
  db.transaction(() => {
    db.prepare(`DELETE FROM ${entityName} WHERE id = ?`).run(id);
    afterHooks[entityName]?.(before, null);
  })();
  audit({ user, entity: entityName, entityId: id, studentId: studentIdOf(entityName, before), action: 'delete', summary: `${ENTITIES[entityName].label} excluído(a)`, before });
}

/** Rotas REST genéricas: /api/data/:entity */
// Cadastros com dados sensíveis (saúde, avaliações físicas e fotos): consultas e exportações ficam registradas.
export const SENSITIVE = new Set(['anamneses', 'assessments', 'protocols', 'checkins', 'progress', 'photos']);

export function crudRouter() {
  const r = express.Router();
  // Cada requisição exige a ação certa no módulo: GET visualizar, POST cadastrar, PUT editar, DELETE excluir.
  const entityGuard = (req, res, next) => {
    const ent = ENTITIES[req.params.entity];
    if (!ent) return next(new HttpError(404, 'Recurso não encontrado.'));
    return requireModule(ent.module)(req, res, next);
  };
  // Exportar a planilha inteira de um módulo exige "administrar".
  const exportGuard = (req, res, next) => {
    const ent = ENTITIES[req.params.entity];
    if (!ent) return next(new HttpError(404, 'Recurso não encontrado.'));
    return requireModule(ent.module, 'administrar')(req, res, next);
  };
  const idParam = (req) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'Identificador inválido.');
    return id;
  };
  // Planilhas: exportar, baixar modelo e importar (arquivo ou dados colados).
  const sendSheet = async (res, name, sheet, format) => {
    const stamp = today();
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${name}-${stamp}.csv"`);
      return res.send(ss.toCsv(sheet));
    }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}-${stamp}.xlsx"`);
    res.send(await ss.toXlsx([{ name: ENTITIES[name]?.plural || name, ...sheet }]));
  };
  // Empresas: quem tem acesso só a algumas empresas não vê, não cria nem altera registros das outras (vale no servidor).
  const hasBiz = (name) => ENTITIES[name]?.fields.some((f) => f.name === 'business');
  const scopeQuery = (req) => {
    const q = { ...req.query };
    const allowed = req.user.businesses;
    if (!allowed || !hasBiz(req.params.entity)) return q;
    const asked = q.business ? String(q.business).split(',') : allowed;
    const ok = asked.filter((b) => allowed.includes(b));
    q.business = ok.length ? ok.join(',') : '__nenhuma__';
    return q;
  };
  const checkRowBiz = (req, row) => {
    if (row && hasBiz(req.params.entity) && !canSeeBusiness(req.user, row.business)) throw new HttpError(404, 'Registro não encontrado.');
  };
  const checkBodyBiz = (req, body) => {
    if (!req.user.businesses || !hasBiz(req.params.entity)) return;
    const def = ENTITIES[req.params.entity].fields.find((f) => f.name === 'business')?.default;
    const b = body.business ?? def;
    if (!canSeeBusiness(req.user, b)) throw new HttpError(403, 'Você não tem acesso a essa empresa.');
  };
  // Dados de saúde e avaliações: cada consulta fica registrada (quem viu, de qual aluno), no máximo 1x a cada 30 min.
  const seen = new Map();
  const logSensitive = (req, studentId) => {
    if (!SENSITIVE.has(req.params.entity) || !studentId) return;
    const key = `${req.user.id}|${req.params.entity}|${studentId}`;
    const now = Date.now();
    if (seen.get(key) > now - 30 * 60000) return;
    seen.set(key, now);
    audit({ user: req.user, entity: req.params.entity, studentId: Number(studentId), action: 'view', summary: `Consulta a dados sensíveis: ${ENTITIES[req.params.entity].plural}` });
  };
  r.get('/:entity/export', exportGuard, async (req, res) => {
    const { format, ...query } = scopeQuery(req);
    if (SENSITIVE.has(req.params.entity)) audit({ user: req.user, entity: req.params.entity, action: 'export', summary: `Exportação de dados sensíveis: ${ENTITIES[req.params.entity].plural}` });
    await sendSheet(res, req.params.entity, ss.exportRows(req.params.entity, query), format);
  });
  r.get('/:entity/template', entityGuard, async (req, res) => {
    await sendSheet(res, req.params.entity, ss.templateRows(req.params.entity), req.query.format);
  });
  r.post('/:entity/import', entityGuard, importUpload.single('file'), async (req, res) => {
    if (req.user.businesses && hasBiz(req.params.entity)) throw new HttpError(403, 'Importação liberada só para quem tem acesso a todas as empresas.');
    const commit = req.body?.commit === true || req.body?.commit === 'true';
    let fixed = req.body?.fixed || {};
    if (typeof fixed === 'string') {
      try { fixed = JSON.parse(fixed); } catch { fixed = {}; }
    }
    const table = req.file
      ? await ss.readTable({ buffer: req.file.buffer, filename: req.file.originalname })
      : await ss.readTable({ text: req.body?.text ?? '' });
    if (table.length > 5001) throw new HttpError(400, 'Limite de 5.000 linhas por importação.');
    res.json(ss.importTable(req.params.entity, table, req.user, { commit, fixed }));
  });
  r.get('/:entity', entityGuard, (req, res) => {
    const rows = list(req.params.entity, scopeQuery(req));
    if (SENSITIVE.has(req.params.entity)) {
      const ids = req.query.student_id ? [req.query.student_id] : [...new Set(rows.map((x) => x.student_id).filter(Boolean))].slice(0, 50);
      for (const sid of ids) logSensitive(req, sid);
    }
    res.json(rows);
  });
  r.get('/:entity/:id', entityGuard, (req, res) => {
    const row = getOne(req.params.entity, idParam(req));
    if (!row) throw new HttpError(404, 'Registro não encontrado.');
    checkRowBiz(req, row);
    logSensitive(req, row.student_id);
    res.json(row);
  });
  r.post('/:entity', entityGuard, (req, res) => {
    checkBodyBiz(req, req.body || {});
    res.status(201).json(create(req.params.entity, req.body || {}, req.user));
  });
  r.put('/:entity/:id', entityGuard, (req, res) => {
    checkRowBiz(req, getOne(req.params.entity, idParam(req)));
    if (req.body && 'business' in req.body) checkBodyBiz(req, req.body);
    res.json(update(req.params.entity, idParam(req), req.body || {}, req.user));
  });
  r.delete('/:entity/:id', entityGuard, (req, res) => {
    checkRowBiz(req, getOne(req.params.entity, idParam(req)));
    remove(req.params.entity, idParam(req), req.user);
    res.status(204).end();
  });
  return r;
}

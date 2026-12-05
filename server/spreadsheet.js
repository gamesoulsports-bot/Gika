// Exportação e importação de planilhas (Excel .xlsx, CSV e dados colados do Excel/Google Planilhas).
// A importação valida tudo antes de gravar: se alguma linha tiver erro, nada é gravado.
import ExcelJS from 'exceljs';
import { ENTITIES } from '../shared/schema.js';
import { db, audit } from './db.js';
import { HttpError, list, create, update } from './crud.js';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const exportable = (ent) => ent.fields.filter((f) => !f.system);
const pad = (n) => String(n).padStart(2, '0');

// ---------- Valor do banco -> célula ----------
function toCell(f, row) {
  const v = row[f.name];
  if (v === null || v === undefined || v === '') return '';
  switch (f.type) {
    case 'select': return f.options.find((o) => o[0] === v)?.[1] ?? v;
    case 'bool': return v ? 'Sim' : 'Não';
    case 'ref': return row[`${f.name}_label`] ?? v;
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v;
    case 'datetime': return String(v).replace(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}).*$/, '$3/$2/$1 $4');
    case 'json': return Array.isArray(v) ? v.join('; ') : v;
    case 'metrics': return Array.isArray(v) ? v.map((m) => `${m.name}=${m.value ?? ''}${m.unit ? ' ' + m.unit : ''}`).join('; ') : v;
    default: return v;
  }
}

export function exportRows(entityName, query) {
  const ent = ENTITIES[entityName];
  const fields = exportable(ent);
  const rows = list(entityName, { ...query, limit: 5000 });
  return { headers: ['ID', ...fields.map((f) => f.label)], rows: rows.map((r) => [r.id, ...fields.map((f) => toCell(f, r))]) };
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
// CSV com ";" e BOM: abre direto no Excel em português.
export const toCsv = ({ headers, rows }) => '﻿' + [headers, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');

export async function toXlsx(sheets) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Ecossistema Gika 360';
  for (const { name, headers, rows } of sheets) {
    const ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    ws.addRow(headers);
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    for (const r of rows) ws.addRow(r);
    ws.columns.forEach((c, i) => {
      const max = Math.max(String(headers[i] ?? '').length, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length));
      c.width = Math.min(60, Math.max(8, max + 2));
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function templateRows(entityName) {
  const ent = ENTITIES[entityName];
  const fields = exportable(ent);
  const hint = (f) => {
    if (f.type === 'select') return `Opções: ${f.options.map((o) => o[1]).join(' | ')}`;
    if (f.type === 'date') return 'Data: dd/mm/aaaa';
    if (f.type === 'datetime') return 'Data e hora: dd/mm/aaaa hh:mm';
    if (f.type === 'bool') return 'Sim ou Não';
    if (f.type === 'number') return 'Número (ex.: 1.234,56)';
    if (f.type === 'ref') return `Nome do(a) ${ENTITIES[f.ref].label.toLowerCase()} já cadastrado(a)`;
    if (f.type === 'json') return 'Itens separados por ;';
    return f.required ? 'Obrigatório' : '';
  };
  return {
    headers: ['ID', ...fields.map((f) => f.label + (f.required ? ' *' : ''))],
    rows: [['Deixe vazio para criar; preencha para atualizar', ...fields.map(hint)]],
  };
}

// ---------- Leitura de arquivos/textos ----------
function parseDelimited(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = first.includes('\t') ? '\t' : (first.split(';').length >= first.split(',').length ? ';' : ',');
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

const cellValue = (v) => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result);
    if ('text' in v) return v.text;
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('hyperlink' in v) return v.hyperlink;
    return '';
  }
  return v;
};

export async function readTable({ buffer, filename, text }) {
  if (text != null) return parseDelimited(text);
  if (/\.xlsx$/i.test(filename || '')) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buffer);
    } catch {
      throw new HttpError(400, 'Não foi possível ler o arquivo Excel. Salve como .xlsx e tente novamente.');
    }
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (r) => {
      const vals = [];
      for (let i = 1; i <= ws.columnCount; i++) vals.push(cellValue(r.getCell(i).value));
      rows.push(vals);
    });
    return rows.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  }
  if (/\.(csv|txt|tsv)$/i.test(filename || '')) return parseDelimited(buffer.toString('utf8'));
  throw new HttpError(400, 'Formato não suportado. Use .xlsx, .csv ou cole os dados da planilha.');
}

// ---------- Célula -> valor do banco ----------
function parseDate(v, withTime) {
  if (v instanceof Date) {
    const d = v.toISOString();
    return withTime ? d.slice(0, 16) : d.slice(0, 10);
  }
  const s = String(v).trim();
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(s)) {
    // Data serial do Excel
    const d = new Date(Math.round((Number(s) - 25569) * 86400000)).toISOString();
    return withTime ? d.slice(0, 16) : d.slice(0, 10);
  }
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    const date = `${y}-${pad(m[2])}-${pad(m[1])}`;
    return withTime ? `${date}T${pad(m[4] ?? '08')}:${m[5] ?? '00'}` : date;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s);
  if (m) return withTime ? `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? '08'}:${m[5] ?? '00'}` : `${m[1]}-${m[2]}-${m[3]}`;
  return s;
}

export function parseNumber(v) {
  if (typeof v === 'number') return v;
  let t = String(v).replace(/[^\d.,-]/g, '');
  if (!t) return String(v);
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return t;
}

function fromCell(f, raw, errors) {
  if (raw instanceof Date) return parseDate(raw, f.type === 'datetime');
  const s = String(raw ?? '').trim();
  if (s === '') return null;
  switch (f.type) {
    case 'select': {
      const o = f.options.find((x) => norm(x[0]) === norm(s) || norm(x[1]) === norm(s));
      if (!o) errors[f.name] = `"${s}" não é uma opção válida (${f.options.map((x) => x[1]).join(', ')}).`;
      return o ? o[0] : s;
    }
    case 'bool': return ['sim', 's', 'x', 'true', '1', 'yes', 'pago', 'ok'].includes(norm(s));
    case 'date': return parseDate(raw, false);
    case 'datetime': return parseDate(raw, true);
    case 'number': return parseNumber(raw);
    case 'json': return s.split(/\s*[;\n]\s*/).filter(Boolean);
    case 'metrics':
      return s.split(/\s*;\s*/).filter(Boolean).map((p) => {
        const [name, rest = ''] = p.split('=');
        const [value, ...unit] = rest.trim().split(/\s+/);
        return { name: name.trim(), value: value ? parseNumber(value) : null, unit: unit.join(' ') };
      });
    case 'ref': {
      if (/^\d+$/.test(s) && db.prepare(`SELECT 1 FROM ${f.ref} WHERE id = ?`).get(Number(s))) return Number(s);
      const title = ENTITIES[f.ref].title;
      const found = db.prepare(`SELECT id FROM ${f.ref} WHERE lower(trim("${title}")) = lower(?)`).all(s);
      if (found.length === 1) return found[0].id;
      errors[f.name] = found.length ? `Mais de um registro chamado "${s}".` : `"${s}" não encontrado em ${ENTITIES[f.ref].plural}.`;
      return null;
    }
    default: return s;
  }
}

/** Valida (e, se commit=true, grava) as linhas. Primeira linha = cabeçalho. */
export function importTable(entityName, table, user, { commit = false, fixed = {} } = {}) {
  const ent = ENTITIES[entityName];
  if (!table.length) throw new HttpError(400, 'A planilha está vazia.');
  const fields = exportable(ent);
  const header = table[0].map((h) => norm(h));
  const idCol = header.findIndex((h) => h === 'id' || h === 'codigo interno');
  const map = [];
  header.forEach((h, i) => {
    const f = fields.find((x) => norm(x.label) === h || norm(x.name) === h);
    if (f) map.push([i, f]);
  });
  if (!map.length) throw new HttpError(400, 'Nenhuma coluna reconhecida. Use os nomes das colunas do modelo (baixe o modelo).');
  const ignored = table[0].filter((h, i) => i !== idCol && String(h).trim() && !map.some(([j]) => j === i));
  // Linha de instruções do modelo é ignorada.
  let body = table.slice(1);
  if (body[0] && String(body[0][idCol] ?? '').startsWith('Deixe vazio')) body = body.slice(1);

  const result = { total: body.length, created: 0, updated: 0, errors: [], ignoredColumns: ignored };
  const run = () => {
    body.forEach((cells, idx) => {
      const line = idx + 2;
      const errors = {};
      const values = { ...fixed };
      for (const [i, f] of map) {
        if (f.name in fixed) continue;
        const v = fromCell(f, cells[i], errors);
        if (v !== null || !f.required) values[f.name] = v;
      }
      const idRaw = idCol >= 0 ? String(cells[idCol] ?? '').trim() : '';
      const id = /^\d+$/.test(idRaw) ? Number(idRaw) : null;
      const exists = id && db.prepare(`SELECT 1 FROM ${entityName} WHERE id = ?`).get(id);
      if (id && !exists) errors.id = `ID ${id} não existe (deixe vazio para criar um novo registro).`;
      if (Object.keys(errors).length) {
        result.errors.push({ line, messages: Object.entries(errors).map(([k, m]) => `${ent.fields.find((f) => f.name === k)?.label || k}: ${m}`) });
        return;
      }
      try {
        // Campos vazios em atualização não apagam o que já existe.
        if (exists) {
          const patch = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== ''));
          update(entityName, id, patch, user, { summary: `${ent.label} atualizado(a) por planilha` });
          result.updated++;
        } else {
          create(entityName, values, user);
          result.created++;
        }
      } catch (e) {
        const det = e.details ? Object.entries(e.details).map(([k, m]) => `${ent.fields.find((f) => f.name === k)?.label || k}: ${m}`) : [e.message];
        result.errors.push({ line, messages: det });
      }
    });
    if (result.errors.length || !commit) throw Object.assign(new Error('rollback'), { rollback: true });
  };
  try {
    db.transaction(run)();
  } catch (e) {
    if (!e.rollback) throw e;
  }
  result.committed = commit && !result.errors.length;
  if (result.committed) audit({ user, entity: entityName, action: 'import', summary: `Planilha importada em ${ent.plural}: ${result.created} criado(s), ${result.updated} atualizado(s)` });
  return result;
}

import { useState } from 'react';
import { ENTITIES } from '@shared/schema.js';
import { api, qs } from '../api.js';
import { Modal, Tabs, invalidateRefs, useToast } from './ui.jsx';
import { can, useAuth } from '../auth.js';

/** Botões de exportar e importar planilha para qualquer cadastro. */
export function SheetTools({ entity, query = {}, fixed = {}, onImported, canImport = true, canExport = true }) {
  const { user } = useAuth() || {};
  const mod = ENTITIES[entity]?.module;
  canExport = canExport && can(user, mod, 'administrar');
  canImport = canImport && can(user, mod, 'cadastrar');
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const clean = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v != null));
  const href = (format) => `/api/data/${entity}/export?${qs({ ...clean, format })}`;
  return (
    <>
      {canExport && <div className="dropdown">
        <button className="btn" onClick={() => setMenu((m) => !m)} onBlur={() => setTimeout(() => setMenu(false), 200)}>Exportar ▾</button>
        {menu && (
          <div className="dropdown-menu">
            <a href={href('xlsx')}>Excel (.xlsx)</a>
            <a href={href('csv')}>CSV</a>
          </div>
        )}
      </div>}
      {canImport && <button className="btn" onClick={() => setOpen(true)}>Importar / colar</button>}
      {open && <ImportModal entity={entity} fixed={fixed} onClose={() => setOpen(false)} onDone={() => { setOpen(false); invalidateRefs(entity); onImported?.(); }} />}
    </>
  );
}

function ImportModal({ entity, fixed, onClose, onDone }) {
  const ent = ENTITIES[entity];
  const toast = useToast();
  const [tab, setTab] = useState('colar');
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const ready = tab === 'arquivo' ? !!file : text.trim().length > 0;

  async function send(commit) {
    setBusy(true);
    try {
      let r;
      if (tab === 'arquivo') {
        const form = new FormData();
        form.append('file', file);
        form.append('commit', String(commit));
        form.append('fixed', JSON.stringify(fixed));
        r = await api(`/data/${entity}/import`, { method: 'POST', form });
      } else {
        r = await api(`/data/${entity}/import`, { method: 'POST', body: { text, commit, fixed } });
      }
      setResult(r);
      if (r.committed) {
        toast(`Importação concluída: ${r.created} novo(s), ${r.updated} atualizado(s).`);
        onDone();
      }
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  const reset = (fn) => (...a) => { setResult(null); fn(...a); };
  const ok = result && !result.errors.length;
  return (
    <Modal title={`Importar ${ent.plural.toLowerCase()}`} onClose={onClose} wide
      footer={<>
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn" disabled={!ready || busy} onClick={() => send(false)}>{busy ? 'Verificando…' : '1. Verificar'}</button>
        <button className="btn primary" disabled={!ok || busy} onClick={() => send(true)}>2. Importar {ok ? `(${result.total})` : ''}</button>
      </>}>
      <div className="stack">
        <div className="small muted">
          A primeira linha deve ter os nomes das colunas (iguais aos do sistema). Datas em dd/mm/aaaa, valores como 1.234,56, opções pelo nome (ex.: “Ativo”).
          Linhas com <strong>ID</strong> preenchido atualizam o registro existente; sem ID, criam um novo. Se houver qualquer erro, nada é gravado.
          {' '}<a href={`/api/data/${entity}/template?format=xlsx`}>Baixar modelo em Excel</a> · <a href={`/api/data/${entity}/template?format=csv`}>modelo CSV</a>
        </div>
        <Tabs tabs={[['colar', 'Colar da planilha'], ['arquivo', 'Enviar arquivo']]} value={tab} onChange={reset(setTab)} />
        {tab === 'colar' ? (
          <textarea rows={10} style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }} placeholder={'Selecione as células no Excel ou Google Planilhas (com a linha de títulos), copie (Ctrl+C) e cole aqui (Ctrl+V).'} value={text} onChange={(e) => reset(setText)(e.target.value)} />
        ) : (
          <input type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={(e) => reset(setFile)(e.target.files?.[0] || null)} />
        )}
        {result && (
          <div className={`card ${ok ? '' : 'error-box'}`} style={{ padding: 12 }}>
            {ok ? (
              <div><strong>Tudo certo.</strong> {result.total} linha(s) prontas para importar{result.created || result.updated ? `: ${result.created} novo(s), ${result.updated} atualização(ões)` : ''}. Clique em “2. Importar”.</div>
            ) : (
              <>
                <strong>{result.errors.length} linha(s) com problema — corrija na planilha e verifique de novo:</strong>
                <ul className="small" style={{ margin: '6px 0 0', paddingLeft: 18, maxHeight: 220, overflow: 'auto' }}>
                  {result.errors.slice(0, 100).map((e) => <li key={e.line}>Linha {e.line}: {e.messages.join(' · ')}</li>)}
                </ul>
              </>
            )}
            {result.ignoredColumns?.length > 0 && <div className="small muted" style={{ marginTop: 6 }}>Colunas ignoradas (não existem no sistema): {result.ignoredColumns.join(', ')}</div>}
          </div>
        )}
      </div>
    </Modal>
  );
}

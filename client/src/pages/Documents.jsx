import { useEffect, useState } from 'react';
import { BUSINESSES, DOC_CATEGORIES, optionLabel } from '@shared/schema.js';
import { api, qs, br } from '../api.js';
import { EntityTable, Loading, Modal, PageHead, RefSelect, Tabs, TrashIcon, useLoad, useToast } from '../components/ui.jsx';
import { BizTag, BusinessTabs, useBusiness } from '../components/office.jsx';
import { useAuth } from '../auth.js';

const VIS = [['equipe', 'Equipe (administrador e profissionais)'], ['admin', 'Somente administrador'], ['aluno', 'Equipe + o próprio aluno']];
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

function UploadModal({ studentId, business, initial, onClose, onDone }) {
  const toast = useToast();
  const { user } = useAuth();
  const [f, setF] = useState(initial || { title: '', business: business || (studentId ? 'gika' : 'grupo'), category: 'outros', visibility: 'equipe', student_id: studentId || null, notes: '' });
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      if (initial) {
        await api(`/documents/${initial.id}`, { method: 'PUT', body: f });
      } else {
        const form = new FormData();
        Object.entries(f).forEach(([k, v]) => v != null && form.append(k, v));
        if (file) form.append('file', file);
        await api('/documents', { method: 'POST', form });
      }
      toast('Documento salvo.');
      onDone();
    } catch (e) {
      setErrors(e.fields || {});
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={initial ? 'Editar documento' : 'Anexar documento'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save} disabled={busy || (!initial && !file)}>{busy ? 'Enviando…' : 'Salvar'}</button></>}>
      <div className="form-grid">
        {!initial && <label className="field full">Arquivo * (PDF, imagem, Office, texto ou vídeo MP4 — até 25 MB)<input type="file" onChange={(e) => { setFile(e.target.files[0]); if (!f.title) setF({ ...f, title: e.target.files[0]?.name.replace(/\.[^.]+$/, '') || '' }); }} /></label>}
        <label className={`field ${errors.title ? 'has-error' : ''}`}>Título *<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />{errors.title && <span className="field-error">{errors.title}</span>}</label>
        <label className="field">Empresa
          <select value={f.business || 'grupo'} onChange={(e) => setF({ ...f, business: e.target.value })}>{BUSINESSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="field">Categoria
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{DOC_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="field">Aluno vinculado<RefSelect entity="students" value={f.student_id} onChange={(v) => setF({ ...f, student_id: v })} placeholder="Documento interno (sem aluno)" disabled={!!studentId} /></label>
        <label className={`field ${errors.visibility ? 'has-error' : ''}`}>Quem pode acessar
          <select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
            {VIS.filter(([k]) => k !== 'admin' || user.role === 'admin').map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {errors.visibility && <span className="field-error">{errors.visibility}</span>}
          <span className="small muted">{f.visibility === 'admin' ? 'Fica só no Escritório 360 → Documentação e Links, visível apenas para você. Não aparece nos Processos das empresas.' : f.visibility === 'aluno' ? 'A equipe e o aluno vinculado podem ver.' : 'Aparece para a equipe, inclusive na aba Documentos dos Processos da empresa.'}</span>
        </label>
        <label className="field full">Observações<textarea value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      </div>
    </Modal>
  );
}

const VIEWABLE = /^(application\/pdf|image\/(png|jpe?g|webp)|text\/(plain|csv)|video\/(mp4|quicktime))$/;
const isDocx = (d) => /wordprocessingml\.document$/.test(d.mime || '') || /\.docx$/i.test(d.original_name || '');
export const canView = (d) => VIEWABLE.test(d.mime || '') || isDocx(d);

// Estilo da página do Word dentro do visualizador.
const DOC_CSS = `body{font-family:Calibri,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111;max-width:820px;margin:0 auto;padding:40px 48px;background:#fff}
h1,h2,h3{line-height:1.25;margin:1.2em 0 .5em}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #ccc;padding:6px 8px;vertical-align:top}
img{max-width:100%;height:auto}p{margin:.5em 0}a{color:#7a5d00}`;

/** Abre o documento dentro do sistema (PDF, imagem, texto ou vídeo). */
export function Viewer({ doc, onClose }) {
  const src = `/api/documents/${doc.id}/file?inline=1`;
  const m = doc.mime || '';
  const docx = isDocx(doc);
  const [text, setText] = useState(null);
  const [html, setHtml] = useState(null);
  useEffect(() => {
    if (docx) {
      fetch(`/api/documents/${doc.id}/preview`, { credentials: 'same-origin' })
        .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setHtml(j.html || '<p><em>Documento vazio.</em></p>'); })
        .catch((e) => setHtml({ error: e.message || 'Não foi possível abrir o arquivo.' }));
    }
    if (m.startsWith('text/')) fetch(src, { credentials: 'same-origin' }).then((r) => r.text()).then(setText).catch(() => setText('Não foi possível abrir o arquivo.'));
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="viewer-backdrop" onClick={onClose}>
      <div className="viewer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={doc.title}>
        <div className="viewer-head">
          <div style={{ minWidth: 0 }}>
            <strong>{doc.title}</strong>
            <div className="small muted">{doc.original_name} · {size(doc.size)}</div>
          </div>
          <div className="row" style={{ flexShrink: 0 }}>
            {!docx && <a className="btn sm" href={src} target="_blank" rel="noreferrer">Abrir em nova aba</a>}
            <a className="btn sm" href={`/api/documents/${doc.id}/file`}>Baixar</a>
            <button className="btn sm primary" onClick={onClose} aria-label="Fechar">✕ Fechar</button>
          </div>
        </div>
        <div className="viewer-body">
          {m === 'application/pdf' && <iframe title={doc.title} src={src} />}
          {m.startsWith('image/') && <img src={src} alt={doc.title} />}
          {m.startsWith('video/') && <video src={src} controls />}
          {m.startsWith('text/') && <pre className="viewer-text">{text ?? 'Carregando…'}</pre>}
          {docx && (html == null ? <div className="viewer-text">Abrindo o documento…</div>
            : html.error ? <div className="viewer-text">{html.error}</div>
            : <iframe title={doc.title} sandbox="" srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>${DOC_CSS}</style></head><body>${html}</body></html>`} />)}
        </div>
      </div>
    </div>
  );
}

const ICON = (m = '') => (m === 'application/pdf' ? '📕' : m.startsWith('image/') ? '🖼️' : m.startsWith('video/') ? '🎬' : /sheet|excel|csv/.test(m) ? '📊' : /word|text/.test(m) ? '📝' : /presentation|powerpoint/.test(m) ? '📽️' : '📄');

export function DocumentsPanel({ studentId, business, noStudents }) {
  const [viewing, setViewing] = useState(null);
  const toast = useToast();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [modal, setModal] = useState(null);
  const state = useLoad(() => api(`/documents${qs({ student_id: studentId, category, q, business: studentId ? undefined : business, sem_aluno: noStudents ? '1' : undefined, sem_admin: noStudents ? '1' : undefined })}`), [studentId, category, q, business, noStudents]);
  async function del(d) {
    if (!window.confirm(`Excluir o documento "${d.title}"? O arquivo será removido definitivamente.`)) return;
    try {
      await api(`/documents/${d.id}`, { method: 'DELETE' });
      state.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div className="card flush">
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <div className="row filters">
          <input className="search" type="search" placeholder="Buscar documento…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Categoria: todas</option>
            {DOC_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <button className="btn primary" onClick={() => setModal({})}>+ Anexar documento</button>
      </div>
      <Loading state={state}>
        {(rows) => rows.length === 0 ? <div className="empty">Nenhum documento.</div> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Título</th>{!studentId && !business && <th>Empresa</th>}<th>Categoria</th>{!studentId && !noStudents && <th>Aluno</th>}<th>Acesso</th><th>Arquivo</th><th>Enviado</th><th /></tr></thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <button className="doc-title" onClick={() => (canView(d) ? setViewing(d) : (window.location.href = `/api/documents/${d.id}/file`))} title={canView(d) ? 'Abrir no sistema' : 'Este tipo de arquivo não abre no navegador: será baixado'}>
                        <span className="doc-icon">{ICON(d.mime)}</span><strong>{d.title}</strong>
                      </button>
                      {d.notes && <div className="muted small">{d.notes}</div>}
                    </td>
                    {!studentId && !business && <td><BizTag value={d.business} /></td>}
                    <td>{optionLabel(DOC_CATEGORIES, d.category)}</td>
                    {!studentId && !noStudents && <td>{d.student_id_label || <span className="muted">Interno</span>}</td>}
                    <td><span className="badge">{d.visibility === 'admin' ? 'Administrador' : d.visibility === 'aluno' ? 'Equipe + aluno' : 'Equipe'}</span></td>
                    <td className="small">{d.original_name}<div className="muted">{size(d.size)}</div></td>
                    <td className="small">{br(d.created_at)}<div className="muted">{d.uploaded_by_name}</div></td>
                    <td className="actions">
                      <div className="row-actions icon-actions">
                        {canView(d)
                          ? <button className="btn sm icon-btn" onClick={() => setViewing(d)} title="Abrir" aria-label="Abrir">👁</button>
                          : <span className="icon-btn-gap" />}
                        <a className="btn sm icon-btn" href={`/api/documents/${d.id}/file`} title="Baixar" aria-label="Baixar">⬇</a>
                        <button className="btn sm icon-btn" onClick={() => setModal(d)} title="Editar" aria-label="Editar">✎</button>
                        <button className="btn sm icon-btn danger" onClick={() => del(d)} title="Excluir" aria-label="Excluir"><TrashIcon size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
      {viewing && <Viewer doc={viewing} onClose={() => setViewing(null)} />}
      {modal && <UploadModal studentId={studentId} business={business} initial={modal.id ? modal : null} onClose={() => setModal(null)} onDone={() => { setModal(null); state.reload(); }} />}
    </div>
  );
}

export default function Documents() {
  const [tab, setTab] = useState('docs');
  const [business, setBusiness] = useBusiness();
  return (
    <div>
      <PageHead title="Documentação e links" sub="Documentos com controle de acesso e os links das ferramentas de todas as empresas." />
      <Tabs tabs={[['docs', 'Documentos'], ['links', 'Links e ferramentas']]} value={tab} onChange={setTab} />
      <BusinessTabs value={business} onChange={setBusiness} />
      {tab === 'docs' && <DocumentsPanel business={business} />}
      {tab === 'links' && (
        <>
          <p className="small muted">Links da área “Geral” aparecem como atalhos no topo do CEO 360 (ex.: Treinadora Gika, Game Soul Sports, GFIT Trainer).</p>
          <EntityTable entity="links" params={business ? { business } : {}} createLabel="Novo link"
            columns={['business', 'area', { name: 'title', label: 'Nome', render: (r) => <a href={r.url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}>{r.title} ↗</a> }, 'url']} />
        </>
      )}
    </div>
  );
}

import { useState } from 'react';
import { DOC_CATEGORIES, optionLabel } from '@shared/schema.js';
import { api, qs, br } from '../api.js';
import { EntityTable, Loading, Modal, PageHead, RefSelect, Tabs, useLoad, useToast } from '../components/ui.jsx';
import { BusinessTabs, useBusiness } from '../components/office.jsx';
import { useAuth } from '../auth.js';

const VIS = [['equipe', 'Equipe (administrador e profissionais)'], ['admin', 'Somente administrador'], ['aluno', 'Equipe + o próprio aluno']];
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

function UploadModal({ studentId, initial, onClose, onDone }) {
  const toast = useToast();
  const { user } = useAuth();
  const [f, setF] = useState(initial || { title: '', category: 'outros', visibility: 'equipe', student_id: studentId || null, notes: '' });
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
        <label className="field">Categoria
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{DOC_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="field">Aluno vinculado<RefSelect entity="students" value={f.student_id} onChange={(v) => setF({ ...f, student_id: v })} placeholder="Documento interno (sem aluno)" disabled={!!studentId} /></label>
        <label className={`field ${errors.visibility ? 'has-error' : ''}`}>Quem pode acessar
          <select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
            {VIS.filter(([k]) => k !== 'admin' || user.role === 'admin').map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {errors.visibility && <span className="field-error">{errors.visibility}</span>}
        </label>
        <label className="field full">Observações<textarea value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      </div>
    </Modal>
  );
}

export function DocumentsPanel({ studentId }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [modal, setModal] = useState(null);
  const state = useLoad(() => api(`/documents${qs({ student_id: studentId, category, q })}`), [studentId, category, q]);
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
              <thead><tr><th>Título</th><th>Categoria</th>{!studentId && <th>Aluno</th>}<th>Acesso</th><th>Arquivo</th><th>Enviado</th><th /></tr></thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.title}</strong>{d.notes && <div className="muted small">{d.notes}</div>}</td>
                    <td>{optionLabel(DOC_CATEGORIES, d.category)}</td>
                    {!studentId && <td>{d.student_id_label || <span className="muted">Interno</span>}</td>}
                    <td><span className="badge">{d.visibility === 'admin' ? 'Administrador' : d.visibility === 'aluno' ? 'Equipe + aluno' : 'Equipe'}</span></td>
                    <td className="small">{d.original_name}<div className="muted">{size(d.size)}</div></td>
                    <td className="small">{br(d.created_at)}<div className="muted">{d.uploaded_by_name}</div></td>
                    <td className="actions">
                      <a className="btn sm ghost" href={`/api/documents/${d.id}/file`}>Baixar</a>
                      <button className="btn sm ghost" onClick={() => setModal(d)}>Editar</button>
                      <button className="btn sm ghost danger" onClick={() => del(d)}>Excluir</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
      {modal && <UploadModal studentId={studentId} initial={modal.id ? modal : null} onClose={() => setModal(null)} onDone={() => { setModal(null); state.reload(); }} />}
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
      {tab === 'docs' && <DocumentsPanel />}
      {tab === 'links' && (
        <>
          <BusinessTabs value={business} onChange={setBusiness} />
          <p className="small muted">Links da área “Geral” aparecem como atalhos no topo do CEO 360 (ex.: Treinadora Gika, Game Soul Sports, GFIT Trainer).</p>
          <EntityTable entity="links" params={business ? { business } : {}} createLabel="Novo link"
            columns={['business', 'area', { name: 'title', label: 'Nome', render: (r) => <a href={r.url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}>{r.title} ↗</a> }, 'url']} />
        </>
      )}
    </div>
  );
}

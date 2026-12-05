import { useState } from 'react';
import { BUSINESSES } from '@shared/schema.js';
import { api } from '../../api.js';
import { Loading, Modal, PageHead, useLoad, useToast } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, useBusiness } from '../../components/office.jsx';

function VaultForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!initial?.id;
  const [v, setV] = useState({ business: 'grupo', ...initial, secret: '' });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  async function save(e) {
    e?.preventDefault();
    try {
      const body = { business: v.business, area: v.area, title: v.title, login: v.login, url: v.url, notes: v.notes };
      if (v.secret) body.secret = v.secret;
      await api(isEdit ? `/vault/${initial.id}` : '/vault', { method: isEdit ? 'PUT' : 'POST', body });
      toast('Acesso salvo.');
      onSaved();
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, 'error');
    }
  }
  const F = ({ k, label, type = 'text', full }) => (
    <label className={`field ${full ? 'full' : ''} ${errors[k] ? 'has-error' : ''}`}>
      <span>{label}</span>
      {type === 'textarea' ? <textarea value={v[k] || ''} onChange={set(k)} /> : <input type={type} value={v[k] || ''} onChange={set(k)} autoComplete={type === 'password' ? 'new-password' : 'off'} />}
      {errors[k] && <span className="field-error">{errors[k]}</span>}
    </label>
  );
  return (
    <Modal title={isEdit ? 'Editar acesso' : 'Novo acesso'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Salvar</button></>}>
      <form className="form-grid" onSubmit={save}>
        <label className="field"><span>Empresa</span><select value={v.business} onChange={set('business')}>{BUSINESSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {F({ k: 'area', label: 'Área / categoria' })}
        {F({ k: 'title', label: 'Nome do acesso *' })}
        {F({ k: 'url', label: 'Endereço (URL)', type: 'url' })}
        {F({ k: 'login', label: 'Usuário / e-mail de login' })}
        {F({ k: 'secret', label: isEdit ? 'Nova senha (deixe vazio para manter)' : 'Senha', type: 'password' })}
        {F({ k: 'notes', label: 'Observações', type: 'textarea', full: true })}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export default function Vault() {
  const toast = useToast();
  const [business, setBusiness] = useBusiness();
  const [q, setQ] = useState('');
  const [rk, setRk] = useState(0);
  const [editing, setEditing] = useState(null);
  const [shown, setShown] = useState({});
  const state = useLoad(() => api(`/vault?${new URLSearchParams({ ...(business ? { business } : {}), ...(q ? { q } : {}) })}`), [business, q, rk]);
  async function reveal(r) {
    if (shown[r.id] !== undefined) return setShown((s) => { const n = { ...s }; delete n[r.id]; return n; });
    try {
      const { secret } = await api(`/vault/${r.id}/reveal`, { method: 'POST' });
      setShown((s) => ({ ...s, [r.id]: secret }));
      setTimeout(() => setShown((s) => { const n = { ...s }; delete n[r.id]; return n; }), 30000);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  async function copy(r) {
    try {
      const { secret } = await api(`/vault/${r.id}/reveal`, { method: 'POST' });
      await navigator.clipboard.writeText(secret);
      toast('Senha copiada.');
    } catch (e) {
      toast(e.message || 'Não foi possível copiar.', 'error');
    }
  }
  async function del(r) {
    if (!window.confirm(`Excluir o acesso "${r.title}"?`)) return;
    try {
      await api(`/vault/${r.id}`, { method: 'DELETE' });
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  return (
    <div>
      <PageHead title="Acessos (cofre)" sub="Logins e senhas das ferramentas do grupo. As senhas ficam criptografadas e cada visualização fica registrada no histórico." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <div className="card flush">
        <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <input className="search" type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn primary" onClick={() => setEditing({ business: business || 'grupo' })}>+ Novo acesso</button>
        </div>
        <Loading state={state}>
          {(rows) =>
            !rows.length ? <div className="empty">Nenhum acesso cadastrado.</div> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Empresa</th><th>Área</th><th>Acesso</th><th>Login</th><th>Senha</th><th /></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td><BizTag value={r.business} /></td>
                        <td>{r.area || '—'}</td>
                        <td>{r.url ? <a href={r.url} target="_blank" rel="noreferrer noopener">{r.title} ↗</a> : r.title}{r.notes && <div className="small muted">{r.notes}</div>}</td>
                        <td>{r.login || '—'}</td>
                        <td>{r.has_secret ? (shown[r.id] !== undefined ? <span className="vault-secret">{shown[r.id]}</span> : '••••••••') : <span className="muted">—</span>}</td>
                        <td className="actions">
                          {r.has_secret && <button className="btn sm" onClick={() => reveal(r)}>{shown[r.id] !== undefined ? 'Ocultar' : 'Ver'}</button>}
                          {r.has_secret && <button className="btn sm" onClick={() => copy(r)}>Copiar</button>}
                          <button className="btn sm ghost" onClick={() => setEditing(r)}>Editar</button>
                          <button className="btn sm ghost danger" onClick={() => del(r)}>Excluir</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loading>
      </div>
      {editing && <VaultForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}

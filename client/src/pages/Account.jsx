import { useState } from 'react';
import { api } from '../api.js';
import { PageHead, useToast } from '../components/ui.jsx';
import { useAuth } from '../auth.js';
import { ROLES } from '@shared/schema.js';
import PasswordInput from '../components/PasswordInput.jsx';

export default function Account() {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (f.next !== f.confirm) return setErr('As senhas não conferem.');
    try {
      await api('/auth/password', { method: 'POST', body: f });
      setF({ current: '', next: '', confirm: '' });
      toast('Senha alterada. Outras sessões abertas foram encerradas.');
    } catch (e2) {
      setErr(e2.message);
    }
  }
  return (
    <div style={{ maxWidth: 480 }}>
      <PageHead title="Minha conta" sub={`${user.name} · ${user.email} · ${ROLES[user.role]}`} />
      <form className="card stack" onSubmit={submit}>
        <h2>Alterar senha</h2>
        <label className="field">Senha atual<PasswordInput value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" /></label>
        <label className="field">Nova senha<PasswordInput value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} autoComplete="new-password" /></label>
        <label className="field">Confirmar nova senha<PasswordInput value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" /></label>
        {err && <div className="alert danger">{err}</div>}
        <div><button className="btn primary">Salvar nova senha</button></div>
      </form>
    </div>
  );
}

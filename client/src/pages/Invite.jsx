// Página aberta pelo link de convite (ou de nova senha): a pessoa cria a própria senha.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import gikaLogo from '../assets/logos/gika-logo.png';
import PasswordInput from '../components/PasswordInput.jsx';

export default function Invite({ onLogin }) {
  const token = window.location.pathname.split('/convite/')[1] || '';
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/auth/link/${encodeURIComponent(token)}`).then(setInfo).catch((e) => setError(e.message));
  }, [token]);
  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('As senhas não conferem.');
    setBusy(true);
    try {
      onLogin(await api(`/auth/link/${encodeURIComponent(token)}`, { method: 'POST', body: { password: form.password } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-wrap">
      <form className="auth-card stack" onSubmit={submit}>
        <div>
          <img className="auth-logo" src={gikaLogo} alt="Gika Personal Trainer" />
          <div className="muted small" style={{ textAlign: 'center' }}>Ecossistema Gika 360 · Sistema operacional</div>
        </div>
        {!info && !error && <div className="muted">Conferindo o link…</div>}
        {info && (
          <>
            <div className="alert">{info.kind === 'convite' ? `Olá, ${info.name}! Crie sua senha para entrar no sistema.` : `Olá, ${info.name}! Defina sua nova senha.`}</div>
            <label className="field">Seu login<input value={info.email} readOnly autoComplete="username" /></label>
            <label className="field">Nova senha<PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="new-password" /></label>
            <label className="field">Confirmar senha<PasswordInput value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required autoComplete="new-password" /></label>
            <div className="muted small">Mínimo de 8 caracteres, com letras e números. Ninguém mais conhece esta senha.</div>
          </>
        )}
        {error && <div className="alert danger">{error}</div>}
        {info && <button className="btn primary" style={{ justifyContent: 'center' }} disabled={busy}>{busy ? 'Aguarde…' : 'Salvar senha e entrar'}</button>}
        {!info && error && <a className="btn" href="/" style={{ justifyContent: 'center' }}>Ir para o login</a>}
      </form>
    </div>
  );
}

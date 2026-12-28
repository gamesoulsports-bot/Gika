import { useEffect, useState } from 'react';
import { api } from '../api.js';
import gikaLogo from '../assets/logos/gika-logo.png';
import { BizMark } from '../components/office.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

export default function Login({ onLogin, notice }) {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/auth/status').then(setStatus).catch((e) => setError(e.message));
  }, []);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setup = status?.needsSetup;

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (setup && form.password !== form.confirm) return setError('As senhas não conferem.');
    setBusy(true);
    try {
      const user = await api(setup ? '/auth/setup' : '/auth/login', { method: 'POST', body: form });
      onLogin(user);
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
          {status?.app_mode === 'crm' ? (
            <div className="crm-auth-brand">
              <div className="crm-auth-mark">G3</div>
              <div className="crm-auth-title">CRM Grupo G3</div>
              <div className="crm-auth-cos"><span><BizMark value="gika" size={18} />Gika</span><span><BizMark value="gfit" size={18} />GFIT Trainer</span><span><BizMark value="gamesoul" size={18} />Game Soul</span></div>
            </div>
          ) : (
            <>
              <img className="auth-logo" src={gikaLogo} alt="Gika Personal Trainer" />
              <div className="muted small" style={{ textAlign: 'center' }}>Ecossistema Gika 360 · Sistema operacional</div>
            </>
          )}
        </div>
        {notice && !error && <div className="alert">{notice}</div>}
        {setup && <div className="alert">Primeiro acesso: crie a conta de administrador.</div>}
        {setup && (
          <label className="field">Nome<input value={form.name} onChange={set('name')} required autoComplete="name" /></label>
        )}
        <label className="field">E-mail<input type="email" value={form.email} onChange={set('email')} required autoComplete="username" /></label>
        <label className="field">Senha<PasswordInput value={form.password} onChange={set('password')} required autoComplete={setup ? 'new-password' : 'current-password'} /></label>
        {setup && (
          <>
            <label className="field">Confirmar senha<PasswordInput value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" /></label>
            <div className="muted small">Mínimo de 8 caracteres, com letras e números.</div>
          </>
        )}
        {error && <div className="alert danger">{error}</div>}
        <button className="btn primary" style={{ justifyContent: 'center' }} disabled={busy || !status}>
          {busy ? 'Aguarde…' : setup ? 'Criar administrador' : 'Entrar'}
        </button>
        <a className="muted small" style={{ textAlign: 'center' }} href="/privacidade" target="_blank" rel="noreferrer">Política de privacidade</a>
      </form>
    </div>
  );
}

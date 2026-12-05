import { StrictMode, useEffect, useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MODULES, MODULE_GROUPS, ROLES } from '@shared/schema.js';
import { api, setUnauthorizedHandler } from './api.js';
import { ToastProvider } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import { AuthCtx, can } from './auth.js';
import './styles.css';

const pages = {
  ceo: lazy(() => import('./pages/office/Ceo.jsx')),
  tarefas: lazy(() => import('./pages/office/Tasks.jsx')),
  reunioes: lazy(() => import('./pages/office/Meetings.jsx')),
  marketing: lazy(() => import('./pages/office/Marketing.jsx')),
  financeiro: lazy(() => import('./pages/office/Finance.jsx')),
  operacional: lazy(() => import('./pages/office/Operational.jsx')),
  cultura: lazy(() => import('./pages/office/Culture.jsx')),
  estrategia: lazy(() => import('./pages/office/Strategy.jsx')),
  acessos: lazy(() => import('./pages/office/Vault.jsx')),
  dashboard: lazy(() => import('./pages/Dashboard.jsx')),
  crm: lazy(() => import('./pages/Crm.jsx')),
  alunos: lazy(() => import('./pages/Students.jsx')),
  programas: lazy(() => import('./pages/Programs.jsx')),
  avaliacoes: lazy(() => import('./pages/Assessments.jsx')),
  treinamentos: lazy(() => import('./pages/Trainings.jsx')),
  consultoria: lazy(() => import('./pages/Consulting.jsx')),
  evolucao: lazy(() => import('./pages/Evolution.jsx')),
  agenda: lazy(() => import('./pages/Agenda.jsx')),
  comunicacao: lazy(() => import('./pages/Communication.jsx')),
  processos: lazy(() => import('./pages/Processes.jsx')),
  indicadores: lazy(() => import('./pages/Indicators.jsx')),
  documentacao: lazy(() => import('./pages/Documents.jsx')),
  configuracoes: lazy(() => import('./pages/Settings.jsx')),
};
const StudentProfile = lazy(() => import('./pages/StudentProfile.jsx'));
const StudentArea = lazy(() => import('./pages/StudentArea.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));


function Shell({ user, logout }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const [dark, setDark] = useState(() => localStorage.getItem('gika_dark') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('gika_dark', dark ? '1' : '0');
  }, [dark]);
  const toggleDark = () => setDark((d) => !d);
  const allowed = MODULES.filter((m) => can(user, m.key));
  const current = MODULES.find((m) => (m.path === '/' ? loc.pathname === '/' : loc.pathname.startsWith(m.path)));
  return (
    <div className="layout">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="logo">ECOSSISTEMA GIKA 360<span>Gika Treinadora · GFIT Trainer · Game Soul Sports</span></div>
        <nav aria-label="Módulos">
          {MODULE_GROUPS.map(([g, glabel]) => {
            const items = allowed.filter((m) => m.group === g);
            if (!items.length) return null;
            return (
              <div key={g}>
                <div className="group">{glabel}</div>
                {items.map((m) => (
                  <NavLink key={m.key} to={m.path} end={m.path === '/'}>{m.label}</NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="user">
          <div style={{ color: '#fff', fontWeight: 600 }}>{user.name}</div>
          <div style={{ color: '#9fbcbc', marginBottom: 6 }}>{ROLES[user.role]}</div>
          <NavLink to="/conta" style={{ color: '#9fd0d0', marginRight: 12 }}>Minha conta</NavLink>
          <button onClick={toggleDark}>{dark ? 'Modo claro' : 'Modo escuro'}</button>
          <button onClick={logout}>Sair</button>
        </div>
      </aside>
      <div className={`overlay ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <div className="main">
        <div className="topbar">
          <button className="btn sm burger" onClick={() => setOpen(true)} aria-label="Abrir menu">☰</button>
          <strong>{current?.label || ''}</strong>
        </div>
        <div className="content">
          <Suspense fallback={<div className="empty">Carregando…</div>}>
            <Routes>
              {allowed.map((m) => {
                const P = pages[m.key];
                return <Route key={m.key} path={m.path === '/' ? '/' : `${m.path}/*`} element={<P />} />;
              })}
              {can(user, 'alunos') && <Route path="/alunos/:id" element={<StudentProfile />} />}
              <Route path="/conta" element={<Account />} />
              <Route path="*" element={allowed.length ? <Navigate to={allowed[0].path} replace /> : <div className="empty">Nenhum módulo liberado para o seu usuário. Fale com o administrador.</div>} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    api('/auth/me').then(setUser).catch(() => setUser(null));
  }, []);
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };
  if (user === undefined) return <div className="empty">Carregando…</div>;
  if (!user) return <Login onLogin={setUser} />;
  return (
    <AuthCtx.Provider value={{ user, setUser, logout }}>
      <BrowserRouter>
        {user.role === 'aluno' ? (
          <Suspense fallback={<div className="empty">Carregando…</div>}>
            <Routes>
              <Route path="/conta" element={<div className="content"><Account /></div>} />
              <Route path="*" element={<StudentArea />} />
            </Routes>
          </Suspense>
        ) : (
          <Shell user={user} logout={logout} />
        )}
      </BrowserRouter>
    </AuthCtx.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>
);

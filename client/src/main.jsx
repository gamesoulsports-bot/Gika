import { StrictMode, useEffect, useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MENU_SHORTCUTS, MODULES, MODULE_GROUPS, ROLES } from '@shared/schema.js';
import { api, setUnauthorizedHandler } from './api.js';
import { BizMark } from './components/office.jsx';
import { ICONS, Icon, ToastProvider } from './components/ui.jsx';
import { TourProvider } from './components/Tour.jsx';
import Login from './pages/Login.jsx';
const Invite = lazy(() => import('./pages/Invite.jsx'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy.jsx'));
const Security = lazy(() => import('./pages/Security.jsx'));
const SecretaryBubble = lazy(() => import('./components/SecretaryBubble.jsx'));
import NoticeBell from './components/NoticeBell.jsx';
const StudentForm = lazy(() => import('./pages/StudentForm.jsx'));
import { AuthCtx, can } from './auth.js';
import './styles.css';

const pages = {
  crm_painel: lazy(() => import('./pages/crm/Painel.jsx')),
  crm_contatos: lazy(() => import('./pages/crm/Contatos.jsx')),
  crm_funil: lazy(() => import('./pages/crm/Funil.jsx')),
  crm_tarefas: lazy(() => import('./pages/crm/Tarefas.jsx')),
  crm_whatsapp: lazy(() => import('./pages/crm/WhatsApp.jsx')),
  crm_relatorios: lazy(() => import('./pages/crm/Relatorios.jsx')),
  crm_config: lazy(() => import('./pages/crm/Config.jsx')),
  ceo: lazy(() => import('./pages/office/Ceo.jsx')),
  escritorio_virtual: () => <Navigate to="/agentes?tab=escritorio" replace />,
  agentes: lazy(() => import('./pages/office/Agents.jsx')),
  automacoes: lazy(() => import('./pages/Automations.jsx')),
  escritorio_3d: () => <Navigate to="/agentes" replace />,
  tarefas: lazy(() => import('./pages/office/Tasks.jsx')),
  onboarding: lazy(() => import('./pages/Onboarding.jsx')),
  reunioes: lazy(() => import('./pages/office/Meetings.jsx')),
  marketing: lazy(() => import('./pages/office/Marketing.jsx')),
  financeiro: lazy(() => import('./pages/office/Finance.jsx')),
  operacional: lazy(() => import('./pages/office/Operational.jsx')),
  cultura: lazy(() => import('./pages/office/Culture.jsx')),
  estrategia: lazy(() => import('./pages/office/Strategy.jsx')),
  acessos: lazy(() => import('./pages/office/Vault.jsx')),
  gfit: lazy(() => import('./pages/gfit/GfitDashboard.jsx')),
  gfit_clientes: lazy(() => import('./pages/gfit/GfitCustomers.jsx')),
  gfit_comercial: lazy(() => import('./pages/gfit/GfitSales.jsx')),
  gfit_produto: lazy(() => import('./pages/gfit/GfitProduct.jsx')),
  gamesoul: lazy(() => import('./pages/gamesoul/GsDashboard.jsx')),
  gs_pedidos: lazy(() => import('./pages/gamesoul/GsOrders.jsx')),
  gs_produtos: lazy(() => import('./pages/gamesoul/GsProducts.jsx')),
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
  usuarios: lazy(() => import('./pages/Admin.jsx')),
  configuracoes: lazy(() => import('./pages/Settings.jsx')),
  seguranca: Security,
};
const StudentProfile = lazy(() => import('./pages/StudentProfile.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));


const GROUP_ICON = { crm_g3: <span className="g3-ico">G3</span>, escritorio: <Icon d={ICONS.building} />, gika: <BizMark value="gika" size={18} />, gfit: <BizMark value="gfit" size={18} />, gamesoul: <BizMark value="gamesoul" size={18} />, sistema: <Icon d={ICONS.gear} /> };

function Shell({ user, logout }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('menu_collapsed') === '1');
  const toggleCollapsed = () => setCollapsed((c) => { localStorage.setItem('menu_collapsed', c ? '0' : '1'); return !c; });
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const [dark, setDark] = useState(() => localStorage.getItem('gika_dark') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('gika_dark', dark ? '1' : '0');
  }, [dark]);
  const toggleDark = () => setDark((d) => !d);
  // Modo CRM (APP_MODE=crm no servidor): só o CRM Grupo G3 e a tela de Segurança e LGPD.
  const crmOnly = user.app_mode === 'crm';
  useEffect(() => { if (crmOnly) document.title = 'CRM Grupo G3'; }, [crmOnly]);
  const allowed = MODULES.filter((m) => can(user, m.key) && (!crmOnly || m.group === 'crm_g3' || m.key === 'seguranca'));
  const shortcutGroup = Object.entries(MENU_SHORTCUTS).find(([, list]) => list.some(([, , to]) => to === loc.pathname + loc.search))?.[0];
  const routeGroup = MODULES.find((m) => (m.path === '/' ? loc.pathname === '/' : loc.pathname === m.path || loc.pathname.startsWith(m.path + '/')))?.group;
  const currentGroup = shortcutGroup || routeGroup;
  const [openGroups, setOpenGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('gika_menu') || '{}'); } catch { return {}; }
  });
  // Tour guiado: abre o grupo do menu que a setinha está apontando (e o menu no celular), sem mudar a preferência salva.
  const [tourGroup, setTourGroup] = useState(null);
  useEffect(() => {
    const h = (e) => {
      const g = e.detail?.group || null;
      setTourGroup(g);
      setOpen(!!g && window.matchMedia('(max-width: 900px)').matches);
    };
    window.addEventListener('gika-tour-menu', h);
    return () => window.removeEventListener('gika-tour-menu', h);
  }, []);
  const toggleGroup = (g, v) => setOpenGroups((o) => {
    const n = { ...o, [g]: v };
    localStorage.setItem('gika_menu', JSON.stringify(n));
    return n;
  });
  const current = MODULES.find((m) => (m.path === '/' ? loc.pathname === '/' : loc.pathname === m.path || loc.pathname.startsWith(m.path + '/')));
  return (
    <div className={`layout ${collapsed ? 'menu-collapsed' : ''}`}>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="side-top">
          <button className="side-toggle" onClick={toggleCollapsed} title={collapsed ? 'Mostrar o menu' : 'Esconder o menu'} aria-label={collapsed ? 'Mostrar o menu' : 'Esconder o menu'}>☰</button>
          <div className="logo">{crmOnly ? 'CRM GRUPO G3' : 'ECOSSISTEMA GIKA 360'}<span>Gika Treinadora · GFIT Trainer · Game Soul Sports</span></div>
        </div>
        <nav aria-label="Módulos">
          {MODULE_GROUPS.map(([g, glabel]) => {
            const items = allowed.filter((m) => m.group === g && m.menu !== false);
            const shortcuts = crmOnly ? [] : (MENU_SHORTCUTS[g] || []).filter(([mod]) => can(user, mod));
            if (!items.length && !shortcuts.length) return null;
            const isOpen = (crmOnly && g === 'crm_g3') || g === tourGroup || (openGroups[g] ?? g === currentGroup);
            return (
              <div key={g} className={`menu-group ${isOpen ? 'open' : ''}`}>
                <button className="group-btn" title={glabel} onClick={() => { if (collapsed) { toggleCollapsed(); toggleGroup(g, true); } else toggleGroup(g, !isOpen); }} aria-expanded={isOpen}>
                  <span className="gi">{GROUP_ICON[g]}</span><span className="grow">{glabel}</span><span className="chev">▸</span>
                </button>
                {isOpen && (
                  <div className="group-items">
                    {items.map((m) => (
                      <NavLink key={m.key} to={m.path} end={m.path === '/'} className={({ isActive }) => (isActive && !shortcutGroup ? 'active' : '')}>{m.label}</NavLink>
                    ))}
                    {shortcuts.map(([mod, label, to]) => (
                      <Link key={to} to={to} className={`shortcut ${loc.pathname + loc.search === to ? 'active' : ''}`}>{label}</Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="user">
          <div style={{ color: '#fff', fontWeight: 600 }}>{user.name}</div>
          <div style={{ color: user.is_owner ? '#f3dc8a' : '#a8a8a8', marginBottom: 6 }}>{user.is_owner ? 'Proprietária' : ROLES[user.role]}</div>
          <NavLink to="/conta" style={{ color: '#fff1a8', marginRight: 12 }}>Minha conta</NavLink>
          <button onClick={toggleDark}>{dark ? 'Modo claro' : 'Modo escuro'}</button>
          <button onClick={logout}>Sair</button>
        </div>
      </aside>
      <div className={`overlay ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <div className="main">
        <div className="topbar">
          <button className="btn sm burger" onClick={() => setOpen(true)} aria-label="Abrir menu">☰</button>
          <strong>{current?.label || ''}</strong>
          <NoticeBell />
        </div>
        <div className="content">
          <Suspense fallback={<div className="empty">Carregando…</div>}>
            <Routes>
              {allowed.map((m) => {
                const P = pages[m.key];
                return <Route key={m.key} path={m.path === '/' ? '/' : `${m.path}/*`} element={<P />} />;
              })}
              {!crmOnly && can(user, 'alunos') && <Route path="/alunos/:id" element={<StudentProfile />} />}
              <Route path="/conta" element={<Account />} />
              <Route path="*" element={allowed.length ? <Navigate to={allowed[0].path} replace /> : <div className="empty">Nenhum módulo liberado para o seu usuário. Fale com o administrador.</div>} />
            </Routes>
          </Suspense>
        </div>
      </div>
      {!crmOnly && <Suspense fallback={null}><SecretaryBubble user={user} /></Suspense>}
    </div>
  );
}

function App() {
  const [user, setUser] = useState(undefined);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    setUnauthorizedHandler((msg) => { setUser(null); if (msg && /inatividade|encerrad/i.test(msg)) setNotice(msg); });
    api('/auth/me').then(setUser).catch(() => setUser(null));
  }, []);
  const logout = async (why) => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setNotice(typeof why === 'string' ? why : '');
  };
  // Encerramento automático por inatividade (o servidor também encerra; isto limpa a tela mesmo com a aba aberta).
  useEffect(() => {
    if (!user || user.role === 'aluno' || user.idle_minutes === 0) return undefined; // 0 = desligado
    const limit = (user.idle_minutes || 30) * 60000;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const evs = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'wheel'];
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => {
      if (Date.now() - last > limit) logout(`Sua sessão foi encerrada por inatividade (${user.idle_minutes || 30} min sem uso). Entre novamente.`);
    }, 20000);
    return () => { clearInterval(t); evs.forEach((e) => window.removeEventListener(e, touch)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.idle_minutes]);
  // Ficha que o aluno preenche pelo link: abre sem login.
  if (window.location.pathname === '/privacidade') {
    return <Suspense fallback={<div className="empty">Carregando…</div>}><PrivacyPolicy /></Suspense>;
  }
  if (window.location.pathname.startsWith('/ficha/')) {
    return <Suspense fallback={<div className="empty">Carregando…</div>}><StudentForm /></Suspense>;
  }
  // Link de convite / nova senha: abre mesmo sem estar logado.
  if (window.location.pathname.startsWith('/convite/')) {
    return <Suspense fallback={<div className="empty">Carregando…</div>}><Invite onLogin={(u) => { window.history.replaceState(null, '', '/'); setUser(u); }} /></Suspense>;
  }
  if (user === undefined) return <div className="empty">Carregando…</div>;
  if (!user) return <Login notice={notice} onLogin={(u) => { setNotice(''); setUser(u); }} />;
  return (
    <AuthCtx.Provider value={{ user, setUser, logout }}>
      <BrowserRouter>
        <TourProvider><Shell user={user} logout={() => logout()} /></TourProvider>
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

import { StrictMode, useEffect, useRef, useState, lazy, Suspense } from 'react';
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
import { MobileNav, QuickAdd, SearchBox } from './components/TopTools.jsx';
import { is50, setVersion } from './version.js';
const StudentForm = lazy(() => import('./pages/StudentForm.jsx'));
import { AuthCtx, can } from './auth.js';
import './styles.css';

const pages = {
  ceo: is50 ? lazy(() => import('./pages/office/Ceo.jsx')) : lazy(() => import('./pages/office/Home.jsx')),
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
  crm_g3: lazy(() => import('./pages/CrmG3.jsx')),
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
  documentos: lazy(() => import('./pages/DocumentsLibrary.jsx')),
  documentacao: lazy(() => import('./pages/Documents.jsx')),
  usuarios: lazy(() => import('./pages/Admin.jsx')),
  configuracoes: lazy(() => import('./pages/Settings.jsx')),
  seguranca: Security,
};
const StudentProfile = lazy(() => import('./pages/StudentProfile.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));


const GROUP_ICON = { escritorio: <Icon d={ICONS.building} />, gika: <BizMark value="gika" size={18} />, gfit: <BizMark value="gfit" size={18} />, gamesoul: <BizMark value="gamesoul" size={18} />, sistema: <Icon d={ICONS.gear} /> };

// Menu organizado por seções dentro de cada empresa. [permissão, rótulo, link, ícone]
const MENU = {
  escritorio: [
    ['Visão geral', [['ceo', 'CEO 360', '/', 'grid']]],
    ['Gestão', [['estrategia', 'Estratégia', '/estrategia', 'target'], ['financeiro', 'Financeiro', '/financeiro', 'wallet'], ['marketing', 'Marketing', '/marketing', 'megaphone'], ['processos', 'Processos', '/processos', 'clipboard'], ['documentos', 'Documentos', '/documentos', 'file']]],
    ['Rotina', [['agenda', 'Agenda', '/agenda', 'calendar'], ['reunioes', 'Reuniões', '/reunioes', 'meeting'], ['tarefas', 'Checklists', '/tarefas', 'check'], ['agentes', 'Assistentes', '/agentes', 'bot']]],
    ['Pessoas', [['cultura', 'Cultura & Pessoas', '/cultura', 'heart'], ['onboarding', 'Onboarding Equipe', '/onboarding', 'userplus']]],
  ],
  gika: [
    ['Visão geral', [['dashboard', 'Dashboard Geral', '/gika', 'grid']]],
    ['Comercial', [['crm_g3', 'CRM Grupo G3', '/crm-g3?empresa=gika&so=1', 'funnel'], ['alunos', 'Gestão de Alunos', '/alunos', 'idcard'], ['programas', 'Programas e Serviços', '/programas', 'box']]],
    ['Operação', [['consultoria', 'Consultoria Online', '/consultoria', 'laptop'], ['treinamentos', 'Treinos e Avaliações', '/treinamentos', 'dumbbell'], ['agenda', 'Agenda e Atendimentos', '/agenda?empresa=gika&so=1', 'calendar'], ['gfit_produto', 'Roadmap', '/gfit-produto?empresa=gika', 'rocket']]],
    ['Gestão', [['financeiro', 'Financeiro', '/financeiro?empresa=gika&so=1', 'wallet'], ['indicadores', 'Indicadores e Relatórios', '/indicadores', 'chart'], ['processos', 'Processos e Operação', '/processos?empresa=gika&so=1', 'clipboard'], ['documentos', 'Documentos', '/documentos?empresa=gika&so=1', 'file'], ['onboarding', 'Onboarding e Integração', '/onboarding?empresa=gika&so=1', 'userplus']]],
  ],
  gfit: [
    ['Visão geral', [['gfit', 'Dashboard Geral', '/gfit', 'grid']]],
    ['Comercial', [['crm_g3', 'CRM Grupo G3', '/crm-g3?empresa=gfit&so=1', 'funnel'], ['gfit_comercial', 'Funil Comercial', '/gfit-comercial', 'funnel'], ['gfit_clientes', 'Gestão de Assinantes', '/gfit-assinantes', 'idcard']]],
    ['Operação', [['gfit_produto', 'Roadmap', '/gfit-produto?empresa=gfit', 'rocket']]],
    ['Gestão', [['financeiro', 'Financeiro', '/financeiro?empresa=gfit&so=1', 'wallet'], ['processos', 'Processos e Operação', '/processos?empresa=gfit&so=1', 'clipboard'], ['documentos', 'Documentos', '/documentos?empresa=gfit&so=1', 'file'], ['onboarding', 'Onboarding e Integração', '/onboarding?empresa=gfit&so=1', 'userplus']]],
  ],
  gamesoul: [
    ['Visão geral', [['gamesoul', 'Dashboard Geral', '/gamesoul', 'grid']]],
    ['Comercial', [['crm_g3', 'CRM Grupo G3', '/crm-g3?empresa=gamesoul&so=1', 'funnel'], ['gs_pedidos', 'Pedidos', '/gamesoul-pedidos', 'cart']]],
    ['Operação', [['gs_produtos', 'Produtos e Estoque', '/gamesoul-produtos', 'box'], ['gfit_produto', 'Roadmap', '/gfit-produto?empresa=gamesoul', 'rocket']]],
    ['Gestão', [['financeiro', 'Financeiro', '/financeiro?empresa=gamesoul&so=1', 'wallet'], ['processos', 'Processos e Operação', '/processos?empresa=gamesoul&so=1', 'clipboard'], ['documentos', 'Documentos', '/documentos?empresa=gamesoul&so=1', 'file'], ['onboarding', 'Onboarding e Integração', '/onboarding?empresa=gamesoul&so=1', 'userplus']]],
  ],
  sistema: [
    ['Administração', [['usuarios', 'Painel administrativo', '/admin', 'admin'], ['automacoes', 'Automações', '/automacoes', 'zap'], ['seguranca', 'Segurança e LGPD', '/seguranca', 'shield']]],
    ['Arquivos', [['documentacao', 'Documentação e Links', '/documentacao', 'file'], ['acessos', 'Acessos (cofre)', '/acessos', 'lock']]],
  ],
};
// Versão nova: o menu do Escritório 360 fica inteiro na lateral, em uma lista só (na 5.0 ele se dividia com a barra de cima).
if (!is50) {
  MENU.escritorio = [['', [['ceo', 'Início', '/', 'grid'], ['agenda', 'Agenda', '/agenda', 'calendar'], ['financeiro', 'Financeiro', '/financeiro', 'wallet'], ['marketing', 'Marketing', '/marketing', 'megaphone'], ['estrategia', 'Estratégia', '/estrategia', 'target'], ['processos', 'Processos', '/processos', 'clipboard'], ['tarefas', 'Checklists', '/tarefas', 'check'], ['reunioes', 'Reuniões', '/reunioes', 'meeting'], ['documentos', 'Documentos', '/documentos', 'file'], ['cultura', 'Cultura & Pessoas', '/cultura', 'heart'], ['onboarding', 'Onboarding Equipe', '/onboarding', 'userplus'], ['agentes', 'Assistentes', '/agentes', 'bot']]]];
}
const MENU_FOOT = { sistema: true }; // Configurações no fim do grupo

/** Engrenagem ao lado do sino: Administração, Arquivos e Configurações (antes no grupo Sistema do menu lateral). */
function SystemMenu({ user, activeTo }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const secs = (MENU.sistema || []).map(([t, list]) => [t, list.filter(([mod]) => can(user, mod))]).filter(([, list]) => list.length);
  const conf = can(user, 'configuracoes');
    const item = ([, label, to, ic]) => (
    <Link key={to} to={to} className={`sys-item ${activeTo === to ? 'on' : ''}`}><Icon d={ICONS[ic]} size={16} />{label}</Link>
  );
  return (
    <div className="sys-menu" ref={box}>
      <button className={`bell-btn ${activeTo ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-label="Sistema e configurações" title="Sistema e configurações" aria-expanded={open}><Icon d={ICONS.gear} /></button>
      {open && (
        <div className="sys-panel" role="menu">
          {secs.map(([t, list]) => (
            <div key={t} className="sys-sec"><div className="sys-sec-title">{t}</div>{list.map(item)}</div>
          ))}
          <div className="sys-sec"><button className="sys-item" onClick={() => setVersion(is50 ? 'nova' : '5.0')}><Icon d={ICONS.clock} size={16} />{is50 ? 'Usar a versão nova' : 'Voltar para a versão 5.0'}</button></div>
          {conf && <div className="sys-sec sys-foot">{item(['configuracoes', 'Configurações', '/configuracoes', 'gear'])}</div>}
        </div>
      )}
    </div>
  );
}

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
  const allowed = MODULES.filter((m) => can(user, m.key));
  // Um atalho fica ativo pela página e pela empresa (?empresa=…&so=1), mesmo com outros parâmetros (aba, lead…).
  const isShortcut = (to) => {
    const u = new URL(to, 'http://x'); const q = new URLSearchParams(loc.search);
    return u.pathname === loc.pathname && q.get('so') === '1' && q.get('empresa') === u.searchParams.get('empresa');
  };
  // Item ativo do menu: mesma página e todos os parâmetros do link iguais (o mais específico vence).
  const activeItem = (() => {
    const q = new URLSearchParams(loc.search);
    const so = q.get('so') === '1';
    let best = null;
    for (const [g, secs] of Object.entries(MENU)) {
      const all = secs.flatMap(([, list]) => list).concat(MENU_FOOT[g] ? [['configuracoes', 'Configurações', '/configuracoes', 'gear']] : []);
      for (const it of all) {
        const u = new URL(it[2], 'http://x');
        const pathOk = u.pathname === '/' ? loc.pathname === '/' : loc.pathname === u.pathname || loc.pathname.startsWith(u.pathname + '/');
        if (!pathOk) continue;
        const ps = [...u.searchParams.entries()];
        if (!ps.every(([k, v]) => q.get(k) === v)) continue;
        if (so && !u.searchParams.has('so')) continue;
        const score = ps.length * 10 + (g === 'sistema' && it[0] === 'configuracoes' ? 1 : 0);
        if (!best || score > best.score) best = { g, to: it[2], label: it[1], score };
      }
    }
    return best;
  })();
  const urlBiz = new URLSearchParams(loc.search).get('empresa');
  const shortcutGroup = Object.entries(MENU_SHORTCUTS).find(([, list]) => list.some(([, , to]) => isShortcut(to)))?.[0];
  const routeGroup = MODULES.find((m) => (m.path === '/' ? loc.pathname === '/' : loc.pathname === m.path || loc.pathname.startsWith(m.path + '/')))?.group;
  const currentGroup = activeItem?.g || shortcutGroup || routeGroup;
  // Cor da empresa que está na tela (vem da página ou do ?empresa=…).
  const brand = ['gika', 'gfit', 'gamesoul'].find((b) => b === urlBiz) || ['gika', 'gfit', 'gamesoul'].find((b) => b === currentGroup) || 'grupo';
  const [openGroups, setOpenGroups] = useState(() => {
    try {
      const o = JSON.parse(localStorage.getItem('gika_menu') || '{}');
      let one = false; // só uma empresa aberta por vez
      for (const k of ['gika', 'gfit', 'gamesoul']) { if (o[k] && one) o[k] = false; if (o[k]) one = true; }
      return o;
    } catch { return {}; }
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
  // Uma empresa aberta por vez (o Escritório 360 fica independente), para o menu caber na tela.
  const toggleGroup = (g, v) => setOpenGroups((o) => {
    const n = { ...o, [g]: v };
    if (v && g !== 'escritorio') for (const k of ['gika', 'gfit', 'gamesoul']) if (k !== g) n[k] = false;
    localStorage.setItem('gika_menu', JSON.stringify(n));
    return n;
  });
  // Ao entrar numa tela de outra empresa, abre essa empresa no menu (e fecha as outras).
  useEffect(() => {
    if (['gika', 'gfit', 'gamesoul'].includes(currentGroup) && !openGroups[currentGroup]) toggleGroup(currentGroup, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentGroup]);
  const current = MODULES.find((m) => (m.path === '/' ? loc.pathname === '/' : loc.pathname === m.path || loc.pathname.startsWith(m.path + '/')));
  return (
    <div className={`layout ${collapsed ? 'menu-collapsed' : ''} ${is50 ? '' : 'v6'}`} data-empresa={is50 ? undefined : brand}>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="side-top">
          <button className="side-toggle" onClick={toggleCollapsed} title={collapsed ? 'Mostrar o menu' : 'Esconder o menu'} aria-label={collapsed ? 'Mostrar o menu' : 'Esconder o menu'}>☰</button>
          <div className="logo">ECOSSISTEMA GIKA 360<span>Gika Treinadora · GFIT Trainer · Game Soul Sports</span></div>
        </div>
        <nav aria-label="Módulos">
          {MODULE_GROUPS.filter(([g]) => g !== 'sistema').map(([g, glabel]) => { // Escritório 360: só a Rotina fica aqui; o resto está no menu de cima. Sistema fica na engrenagem do topo.
            const secs = (MENU[g] || []).filter(([t]) => !is50 || g !== 'escritorio' || t === 'Rotina').map(([t, list]) => [t, list.filter(([mod]) => can(user, mod))]).filter(([, list]) => list.length);
            const foot = MENU_FOOT[g] && can(user, 'configuracoes');
            if (!secs.length && !foot) return null;
            const fixed = g === 'escritorio'; // Escritório 360 (Rotina) fica sempre aberto
            const isOpen = fixed || g === tourGroup || (openGroups[g] ?? g === currentGroup);
            const link = ([mod, label, to, ic]) => (
              <Link key={to} to={to} className={`mi ${activeItem?.g === g && activeItem?.to === to ? 'active' : ''}`}>
                <span className="mi-ic"><Icon d={ICONS[ic]} size={17} /></span>{label}
              </Link>
            );
            return (
              <div key={g} className={`menu-group ${isOpen ? 'open' : ''}`}>
                <button className={`group-btn ${fixed ? 'fixed' : ''}`} title={collapsed ? glabel : undefined} onClick={() => { if (collapsed) { toggleCollapsed(); toggleGroup(g, true); } else if (!fixed) toggleGroup(g, !isOpen); }} aria-expanded={isOpen}>
                  <span className="gi">{GROUP_ICON[g]}</span><span className="grow">{glabel}</span>{!fixed && <span className="chev">▸</span>}
                </button>
                {isOpen && (
                  <div className="group-items sectioned">
                    {secs.map(([t, list]) => (
                      <div key={t} className="menu-sec">
                        {t && <div className="menu-sec-title">{t}</div>}
                        {list.map(link)}
                      </div>
                    ))}
                    {foot && <div className="menu-foot">{link(['configuracoes', 'Configurações', '/configuracoes', 'gear'])}</div>}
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
          <strong>{activeItem?.label || current?.label || ''}</strong>
          {!is50 && <SearchBox />}
          {!is50 && <QuickAdd user={user} />}
          <NoticeBell />
          <SystemMenu user={user} activeTo={activeItem?.g === 'sistema' ? activeItem.to : null} />
        </div>
        {is50 && (() => {
          const items = (MENU.escritorio || []).filter(([t]) => t !== 'Rotina').flatMap(([, list]) => list).filter(([mod]) => can(user, mod));
          if (!items.length) return null;
          return (
            <nav className="top-nav" aria-label="Escritório 360">
              <span className="top-nav-title"><Icon d={ICONS.building} size={16} />Escritório 360</span>
              {items.map(([, label, to]) => (
                <Link key={to} to={to} className={activeItem?.g === 'escritorio' && activeItem?.to === to ? 'on' : ''}>{label}</Link>
              ))}
            </nav>
          );
        })()}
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
      {!is50 && <MobileNav user={user} onMenu={() => setOpen(true)} />}
      <Suspense fallback={null}><SecretaryBubble user={user} /></Suspense>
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

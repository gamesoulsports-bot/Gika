import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MENU_SHORTCUTS, MODULES, SYSTEM_PAGES, optionLabel } from '@shared/schema.js';

/**
 * Tour guiado: uma setinha que vai de página em página apontando onde clicar.
 * Cada passo: { path?, target?, title, text, menu? }
 *  - path: página para abrir antes de apontar (o tour navega sozinho)
 *  - target: seletor CSS, "text:Nome do botão" ou lista de alternativas (a primeira encontrada vale)
 *  - menu: grupo do menu lateral que precisa estar aberto (o tour abre)
 */
const TourCtx = createContext({ start() {}, active: false });
export const useTour = () => useContext(TourCtx);

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();

function isVisible(el) {
  if (!el || el.closest('.tour-layer')) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0 || r.right <= 0 || r.left >= window.innerWidth) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}

function findByText(text, preferMenu) {
  const want = norm(text);
  if (!want) return null;
  const sel = 'button, a, [role=tab], label, h1, h2, h3, th, summary, .kcol strong';
  const all = [...document.querySelectorAll(sel)].filter(isVisible);
  const inMenu = (e) => !!e.closest('.sidebar');
  const scopes = preferMenu ? [all.filter(inMenu), all.filter((e) => !inMenu(e))] : [all.filter((e) => !inMenu(e)), all.filter(inMenu)];
  for (const list of scopes) {
    const exact = list.find((e) => norm(e.textContent) === want);
    if (exact) return exact;
    const partial = list.filter((e) => norm(e.textContent).includes(want)).sort((a, b) => a.textContent.length - b.textContent.length)[0];
    if (partial) return partial;
  }
  return null;
}

export function findTarget(target, preferMenu) {
  if (!target) return null;
  for (const t of Array.isArray(target) ? target : [target]) {
    if (!t) continue;
    const el = t.startsWith('text:') ? findByText(t.slice(5), preferMenu) : [...document.querySelectorAll(t)].find(isVisible);
    if (el) return el;
  }
  return null;
}

/** Abre o grupo do menu lateral (e o menu no celular) durante o tour. */
const openMenu = (group) => window.dispatchEvent(new CustomEvent('gika-tour-menu', { detail: { group } }));

/** Grupo do menu e endereço do link que leva a uma página. */
export function menuFor(path) {
  if (!path) return null;
  for (const [g, list] of Object.entries(MENU_SHORTCUTS)) {
    const s = list.find(([, , to]) => to === path);
    if (s) return { group: g, href: to(s), label: s[1] };
  }
  const base = path.split('?')[0];
  const m = MODULES.find((x) => x.path === base);
  return m ? { group: m.group, href: m.path, label: m.label } : null;
}
const to = (s) => s[2];

export function TourProvider({ children }) {
  const [tour, setTour] = useState(null); // { steps, i, onFinish }
  const [rect, setRect] = useState(null);
  const [searching, setSearching] = useState(false);
  const elRef = useRef(null);
  const navigate = useNavigate();
  const loc = useLocation();
  const step = tour?.steps[tour.i];

  const start = useCallback((steps, opts = {}) => {
    if (!steps?.length) return;
    setTour({ steps, i: 0, onFinish: opts.onFinish });
  }, []);
  const close = useCallback((finished) => {
    const fin = tour?.onFinish;
    setTour(null);
    setRect(null);
    elRef.current = null;
    openMenu(null);
    if (finished && fin) fin();
  }, [tour]);
  const go = useCallback((d) => setTour((t) => (t ? { ...t, i: Math.max(0, Math.min(t.steps.length - 1, t.i + d)) } : t)), []);

  // Abre a página do passo.
  useEffect(() => {
    if (!step?.path) return;
    if (loc.pathname + loc.search !== step.path) navigate(step.path);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Procura o elemento do passo (a página pode demorar a carregar).
  useEffect(() => {
    if (!step) return undefined;
    elRef.current = null;
    setRect(null);
    openMenu(step.menu || null);
    if (!step.target) {
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      const samePage = !step.path || loc.pathname + loc.search === step.path || window.location.pathname + window.location.search === step.path;
      const el = samePage ? findTarget(step.target, !!step.menu) : null;
      if (el) {
        clearInterval(iv);
        elRef.current = el;
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        setTimeout(() => setSearching(false), 250);
      } else if (tries > 30) {
        clearInterval(iv);
        setSearching(false);
      }
    }, 120);
    return () => clearInterval(iv);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Acompanha a posição do elemento (rolagem, redimensionamento, página carregando).
  useEffect(() => {
    if (!tour) return undefined;
    const upd = () => {
      const el = elRef.current;
      if (!el || !el.isConnected) {
        setRect((r) => (r ? null : r));
        return;
      }
      const r = el.getBoundingClientRect();
      setRect((o) => (o && o.top === r.top && o.left === r.left && o.width === r.width && o.height === r.height ? o : { top: r.top, left: r.left, width: r.width, height: r.height }));
    };
    const iv = setInterval(upd, 120);
    window.addEventListener('resize', upd);
    window.addEventListener('scroll', upd, true);
    return () => {
      clearInterval(iv);
      window.removeEventListener('resize', upd);
      window.removeEventListener('scroll', upd, true);
    };
  }, [tour]);

  useEffect(() => {
    if (!tour) return undefined;
    const k = (e) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'ArrowRight') (tour.i === tour.steps.length - 1 ? close(true) : go(1));
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [tour, close, go]);

  return (
    <TourCtx.Provider value={{ start, active: !!tour }}>
      {children}
      {tour && step && (
        <TourLayer step={step} rect={searching ? null : rect} searching={searching} index={tour.i} total={tour.steps.length}
          onBack={() => go(-1)} onNext={() => (tour.i === tour.steps.length - 1 ? close(true) : go(1))} onClose={() => close(false)} />
      )}
    </TourCtx.Provider>
  );
}

const CARD_W = 340;
const PAD = 6;

function TourLayer({ step, rect, searching, index, total, onBack, onNext, onClose }) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let arrow = null;
  let card;
  if (rect) {
    const hole = { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
    const cx = hole.left + hole.width / 2;
    const cy = hole.top + hole.height / 2;
    const roomRight = vw - (hole.left + hole.width);
    const cardH = 230;
    let dir;
    if (hole.left + hole.width < vw * 0.4 && roomRight > CARD_W + 90) dir = 'left'; // alvo à esquerda (menu): seta à direita apontando para ele
    else if (vh - (hole.top + hole.height) > cardH + 80) dir = 'up';
    else if (hole.top > cardH + 80) dir = 'down';
    else dir = roomRight > CARD_W + 90 ? 'left' : 'up';
    const clampX = (x) => Math.max(12, Math.min(vw - CARD_W - 12, x));
    const clampY = (y) => Math.max(12, Math.min(vh - cardH - 12, y));
    if (dir === 'left') {
      arrow = { dir, left: hole.left + hole.width + 6, top: cy - 22 };
      card = { left: hole.left + hole.width + 70, top: clampY(cy - 50) };
    } else if (dir === 'up') {
      arrow = { dir, left: Math.max(8, Math.min(vw - 52, cx - 22)), top: hole.top + hole.height + 6 };
      card = { left: clampX(cx - CARD_W / 2), top: Math.min(vh - cardH - 12, hole.top + hole.height + 62) };
    } else {
      arrow = { dir, left: Math.max(8, Math.min(vw - 52, cx - 22)), top: hole.top - 56 };
      card = { left: clampX(cx - CARD_W / 2), top: Math.max(12, hole.top - 62 - cardH) };
    }
    return (
      <div className="tour-layer" aria-live="polite">
        <div className="tour-hole" style={hole} />
        <TourArrow {...arrow} />
        <TourCard style={card} {...{ step, index, total, onBack, onNext, onClose }} />
      </div>
    );
  }
  card = { left: Math.max(12, (vw - CARD_W) / 2), top: Math.max(12, vh * 0.28) };
  return (
    <div className="tour-layer" aria-live="polite">
      <div className="tour-dim" />
      <TourCard style={card} searching={searching} {...{ step, index, total, onBack, onNext, onClose }} />
    </div>
  );
}

function TourArrow({ dir, left, top }) {
  const rot = { left: 180, up: -90, down: 90 }[dir];
  return (
    <div className={`tour-arrow ${dir}`} style={{ left, top }}>
      <svg width="46" height="46" viewBox="0 0 48 48" style={{ transform: `rotate(${rot}deg)` }} aria-hidden="true">
        <path d="M4 24h30" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        <path d="M24 10l16 14-16 14" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function TourCard({ style, step, index, total, onBack, onNext, onClose, searching }) {
  return (
    <div className="tour-card" style={style} role="dialog" aria-label={step.title}>
      <div className="spread" style={{ marginBottom: 4 }}>
        <span className="small muted">Passo {index + 1} de {total}</span>
        <button className="btn ghost sm" onClick={onClose} aria-label="Sair do tour">✕</button>
      </div>
      <div className="tour-bar"><div style={{ width: `${Math.round(((index + 1) / total) * 100)}%` }} /></div>
      <h3 style={{ margin: '8px 0 6px' }}>{step.title}</h3>
      <div className="pre" style={{ fontSize: 14 }}>{searching ? 'Abrindo a página…' : step.text}</div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        {index > 0 && <button className="btn sm" onClick={onBack}>← Voltar</button>}
        <button className="btn sm primary" onClick={onNext}>{index === total - 1 ? 'Concluir ✓' : 'Próximo →'}</button>
      </div>
    </div>
  );
}

// ---------------- Tours prontos ----------------

/** Páginas apresentadas no tour de cada empresa: [endereço, título, explicação, botão/aba para apontar]. */
export const COMPANY_TOURS = {
  grupo: [
    ['/cultura?empresa=grupo', 'Cultura & Pessoas', 'Propósito, valores e o jeito de trabalhar do grupo. Sua primeira tarefa começa aqui: leia com calma e anote as dúvidas.'],
    ['/', 'CEO 360', 'Visão geral do grupo: contas em atraso, tarefas do dia, compromissos e o resultado de cada empresa. Comece o dia por aqui.'],
    ['/agenda', 'Agenda', 'Todos os compromissos: aulas, avaliações, reuniões e lembretes. Confira a agenda do dia logo cedo.'],
    ['/tarefas?empresa=grupo', 'Checklists', 'Rotinas diárias, semanais e mensais. Marque cada item conforme fizer — os diários reiniciam sozinhos no dia seguinte.'],
    ['/reunioes', 'Reuniões', 'Pauta, decisões e tarefas de cada reunião ficam registradas aqui.', 'Nova reunião'],
    ['/financeiro?empresa=grupo', 'Financeiro', 'Contas a pagar e a receber, separadas por empresa. Clique na situação de um lançamento para dar baixa.'],
    ['/processos?empresa=grupo', 'Processos', 'Como cada atividade deve ser feita, etapa por etapa. Na dúvida, consulte aqui antes de perguntar.', 'Fluxograma'],
    ['/documentacao', 'Documentação e Links', 'Contratos, modelos e links importantes de todas as empresas.'],
  ],
  gika: [
    ['/cultura?empresa=gika', 'Cultura & Pessoas', 'Propósito, valores e o jeito de trabalhar da Gika Treinadora. Sua primeira tarefa começa aqui: leia com calma e anote as dúvidas.'],
    ['/gika', 'Dashboard Gika', 'Primeira tela do dia na Gika: mensalidades vencidas, treinos vencendo e alunos que precisam de atenção.'],
    ['/agenda', 'Agenda', 'Aulas, avaliações, check-ins e compromissos. Confira a agenda do dia logo cedo e confirme as aulas presenciais.'],
    ['/crm', 'CRM e Comercial', 'Funil de vendas: cada contato interessado vira um lead. Arraste o cartão para a etapa certa e sempre registre a próxima ação.', 'Novo lead'],
    ['/alunos', 'Alunos', 'Cadastro e ficha completa de cada aluno: dados, avaliações, treinos, evolução e pagamentos.', 'Novo aluno'],
    ['/programas', 'Programas e Serviços', 'Os programas vendidos, com valores e o que está incluído em cada um.'],
    ['/treinamentos', 'Treinamentos', 'Montagem e entrega dos treinos. Fique de olho nos que estão vencendo.'],
    ['/consultoria', 'Consultoria Online', 'Etapa de cada aluno online: onboarding, anamnese, avaliação, treino e check-ins semanais.'],
    ['/crm?aba=comunicacao', 'CRM e Comercial → Comunicação', 'WhatsApp, e-mail e os modelos de mensagem (boas-vindas, check-in, renovação).'],
    ['/financeiro?empresa=gika', 'Financeiro Gika', 'Mensalidades e contas da Gika. Cobre as vencidas e dê baixa nas pagas.'],
    ['/tarefas?empresa=gika', 'Checklists Gika', 'Rotina diária e semanal da Gika. Marque cada item conforme fizer.'],
    ['/indicadores', 'Indicadores e Relatórios', 'Números da operação: alunos, conversão, receita e relatórios em PDF.'],
  ],
  gfit: [
    ['/cultura?empresa=gfit', 'Cultura & Pessoas', 'Propósito, valores e o jeito de trabalhar do GFIT Trainer. Sua primeira tarefa começa aqui: leia com calma e anote as dúvidas.'],
    ['/gfit', 'Painel GFIT', 'Visão do GFIT Trainer: assinantes, MRR, testes grátis em andamento e cancelamentos.'],
    ['/gfit-comercial', 'Comercial (funil)', 'Funil dos treinadores interessados. Arraste o cartão conforme a negociação avança.', 'Novo lead'],
    ['/gfit-assinantes', 'Assinantes', 'Todos os treinadores assinantes, com plano, situação e vencimento.', 'Novo assinante'],
    ['/gfit-produto', 'Produto e roadmap', 'Bugs e pedidos de melhoria. Tudo o que um treinador pedir ou reclamar vira um item aqui.', 'Novo item'],
    ['/financeiro?empresa=gfit', 'Financeiro GFIT', 'Recebimentos das assinaturas e contas do GFIT.'],
    ['/marketing?empresa=gfit', 'Marketing GFIT', 'Calendário de conteúdo e ações de marketing do GFIT.'],
    ['/tarefas?empresa=gfit', 'Checklists GFIT', 'Rotina diária e semanal do GFIT. Marque cada item conforme fizer.'],
  ],
  gamesoul: [
    ['/cultura?empresa=gamesoul', 'Cultura & Pessoas', 'Propósito, valores e o jeito de trabalhar da Game Soul Sports. Sua primeira tarefa começa aqui: leia com calma e anote as dúvidas.'],
    ['/gamesoul', 'Painel Game Soul', 'Visão da loja: vendas, pedidos a despachar e produtos com estoque baixo.'],
    ['/gamesoul-pedidos', 'Pedidos', 'Todo pedido de qualquer canal é registrado aqui. Atualize a situação: pago → enviado → entregue.', 'Novo pedido'],
    ['/gamesoul-produtos', 'Produtos e estoque', 'Produtos, preços e estoque. O estoque precisa bater com o físico.'],
    ['/financeiro?empresa=gamesoul', 'Financeiro Game Soul', 'Vendas recebidas e contas da Game Soul.'],
    ['/marketing?empresa=gamesoul', 'Marketing Game Soul', 'Calendário de conteúdo e divulgação dos produtos.'],
    ['/tarefas?empresa=gamesoul', 'Checklists Game Soul', 'Rotina diária e semanal da loja. Marque cada item conforme fizer.'],
    ['/processos?empresa=gamesoul', 'Processos', 'Venda, separação e envio, pós-venda, trocas e estoque — etapa por etapa.', 'Fluxograma'],
  ],
};

const moduleOf = (path) => MODULES.find((m) => m.path === path.split('?')[0])?.key;

/** Passos do tour guiado de uma empresa (só as páginas que o usuário pode abrir). */
export function companyTourSteps(business, label, canOpen) {
  const pages = (COMPANY_TOURS[business] || []).filter(([p]) => canOpen(moduleOf(p)));
  const steps = [{ title: `Tour guiado — ${label}`, text: `Vou te mostrar, página por página, onde fica cada coisa da ${label} e o que fazer em cada tela.\n\nA setinha aponta onde clicar. Use "Próximo" e "Voltar" (ou as setas do teclado). Pode clicar nas telas enquanto o tour está aberto.` }];
  for (const [path, title, text, action] of pages) {
    const m = menuFor(path);
    if (m) steps.push({ menu: m.group, target: [`.sidebar a[href="${m.href}"]`, '.burger'], title: `Menu › ${m.label}`, text: `Para abrir "${m.label}", clique aqui no menu lateral.` });
    steps.push({ path, target: action ? [`text:${action}`, '.content h1'] : '.content h1', title, text: action ? `${text}\n\n👉 Para cadastrar, clique em "${action}".` : text });
  }
  steps.push({ path: `/onboarding?empresa=${business}`, target: ['.onb-tasks', '.content h1'], title: 'Pronto! Agora é com você', text: 'Aqui no Onboarding ficam as suas tarefas, em etapas. Em cada tarefa, clique em "👉 Mostrar na tela" que a setinha te leva até a página e mostra o passo a passo.' });
  return steps;
}

const QUOTE_RE = /["“”‘’']([^"“”‘’']{2,60})["“”‘’']/;

/** Passos do tour de uma tarefa: abre a página e aponta cada passo (o texto entre aspas vira o alvo da setinha). */
export function taskTourSteps(task, backTo) {
  const steps = [];
  const how = task.how_to || [];
  const m = menuFor(task.page);
  const pageLabel = task.page ? optionLabel(SYSTEM_PAGES, task.page) : null;
  if (m && !(how[0] || '').toLowerCase().includes('menu')) {
    steps.push({ menu: m.group, target: [`.sidebar a[href="${m.href}"]`, '.burger'], title: task.title, text: `Primeiro, abra "${m.label}" no menu lateral. É aqui.` });
  }
  if (task.page) steps.push({ path: task.page, target: '.content h1', title: task.title, text: `${task.description || ''}${pageLabel ? `\n\nVocê está em: ${pageLabel}.` : ''}`.trim() });
  how.forEach((line, i) => {
    const q = line.match(QUOTE_RE)?.[1];
    const isMenu = /\bmenu\b/i.test(line);
    const target = q ? (isMenu && m ? [`.sidebar a[href="${m.href}"]`, `text:${q}`] : [`text:${q}`]) : null;
    steps.push({ path: isMenu ? undefined : task.page || undefined, menu: isMenu && m ? m.group : undefined, target, title: `Passo ${i + 1} de ${how.length}`, text: line });
  });
  if (!steps.length) steps.push({ title: task.title, text: task.description || 'Esta tarefa ainda não tem passo a passo cadastrado.' });
  if (backTo) steps.push({ path: backTo, target: [`[data-task="${task.id}"] .onb-checklist`, `[data-task="${task.id}"]`], title: 'Marque o checklist', text: 'Terminou? Marque aqui os itens do checklist de conclusão e escreva suas dúvidas ou observações, se tiver.' });
  return steps;
}

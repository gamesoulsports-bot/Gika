/* =========================================================================
   CONFIGURAÇÃO — preencha os campos vazios antes de publicar.
   Campo vazio = o recurso correspondente fica desligado ou usa o WhatsApp.
   ========================================================================= */
const CONFIG = {
  links: {
    trainerIos: 'https://admin.gfitrainer.com.br/loja/trainer/ios',
    trainerAndroid: 'https://admin.gfitrainer.com.br/loja/trainer/android', // confirmar
    studentIos: 'https://admin.gfitrainer.com.br/loja/aluno/ios',
    studentAndroid: 'https://admin.gfitrainer.com.br/loja/aluno/android',
    webPanel: '',  // URL do painel web do personal (cadastro no computador)
    checkout: '',  // URL da página de assinatura do PRO
  },
  whatsapp: {
    number: '5547991525920',
    message: 'Olá! Vim pelo site e quero saber mais sobre o GFIT.',
  },
  ga4Id: '',      // ex.: 'G-XXXXXXX'
  metaPixelId: '', // ex.: '1234567890'
  rating: '',     // ex.: '4,9' — nota real nas lojas
  // Números reais da prova social. Deixe null para esconder a faixa.
  // ex.: [{ value: '+1.200', label: 'personais' }, { value: '+15 mil', label: 'alunos' }, ...]
  stats: null,
};

const PLANS = {
  mensal:     { total: 'R$ 24,90',  per: '/mês',       month: '',                         badge: '' },
  trimestral: { total: 'R$ 69,90',  per: '/trimestre', month: 'equivale a R$ 23,30/mês', badge: 'Economize 6%' },
  semestral:  { total: 'R$ 134,90', per: '/semestre',  month: 'equivale a R$ 22,48/mês', badge: 'Economize 10%' },
  anual:      { total: 'R$ 239,90', per: '/ano',       month: 'equivale a R$ 19,99/mês', badge: 'Mais popular – economize 20%' },
};
const DEFAULT_PERIOD = 'anual';

/* ---------------------------------------------------------------------- */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const ua = navigator.userAgent;
const OS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ? 'ios'
  : /Android/i.test(ua) ? 'android' : 'desktop';

const wa = (msg = CONFIG.whatsapp.message) =>
  `https://wa.me/${CONFIG.whatsapp.number}?text=${encodeURIComponent(msg)}`;

/* ---------- Analytics (só carrega se houver ID) ---------- */
if (CONFIG.ga4Id) {
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${CONFIG.ga4Id}`;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', CONFIG.ga4Id);
}
if (CONFIG.metaPixelId) {
  !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', CONFIG.metaPixelId);
  fbq('track', 'PageView');
}
const PIXEL_EVENTS = { comecar_gratis: 'Lead', assinar: 'InitiateCheckout', baixar_app: 'Lead', whatsapp: 'Contact' };
function track(name, params = {}) {
  if (window.gtag) gtag('event', name, params);
  if (window.fbq) fbq('track', PIXEL_EVENTS[name] || 'Lead', { content_name: name, ...params });
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-track]');
  if (el) track(el.dataset.track, { link_text: el.textContent.trim().slice(0, 60), os: OS });
});

/* ---------- Links por sistema ---------- */
const L = CONFIG.links;
function signupHref() {
  if (OS === 'ios') return L.trainerIos;
  if (OS === 'android') return L.trainerAndroid;
  return L.webPanel || wa('Olá! Vim pelo site e quero criar minha conta grátis no GFIT.');
}
function setLink(el, href) {
  el.href = href;
  const external = /^https?:/.test(href) && !href.includes(location.host);
  if (external) { el.target = '_blank'; el.rel = 'noopener'; } else { el.removeAttribute('target'); }
}
$$('[data-link="signup"]').forEach((el) => setLink(el, signupHref()));
$$('[data-link="whatsapp"]').forEach((el) => setLink(el, wa()));
$$('[data-link="student"]').forEach((el) => {
  if (OS === 'ios') setLink(el, L.studentIos);
  else if (OS === 'android') setLink(el, L.studentAndroid);
  // computador: mantém a âncora #para-alunos, onde estão os dois selos
});

if (L.webPanel) {
  const p = $('[data-faq-access]');
  const host = L.webPanel.replace(/^https?:\/\//, '').replace(/\/$/, '');
  p.innerHTML = `Como personal, você acessa pelo navegador em <a href="${L.webPanel}" target="_blank" rel="noopener">${host}</a> ou pelo app no celular.`;
}

/* ---------- Selos das lojas (app do aluno) ---------- */
const ICON_APPLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-4zM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5v19c0 .4.4.6.7.4L15 12 4.7 2.1c-.3-.2-.7 0-.7.4zM16.3 13.3l-2.2-1.3L5.6 21.6l10.7-8.3zm0-2.6L5.6 2.4l8.5 9.6 2.2-1.3zm1.2.7L20.3 13c.6-.4.6-1.6 0-2l-2.8-1.6-2.3 1.6 2.3 1.4z"/></svg>';
function storeBtn(kind) {
  const ios = kind === 'ios';
  return `<a class="store${OS === kind ? ' store--featured' : ''}" data-track="baixar_app" href="${ios ? L.studentIos : L.studentAndroid}" target="_blank" rel="noopener">
    ${ios ? ICON_APPLE : ICON_PLAY}<span><small>${ios ? 'Baixar na' : 'Disponível no'}</small><b>${ios ? 'App Store' : 'Google Play'}</b></span></a>`;
}
$$('[data-stores]').forEach((box) => {
  const order = OS === 'android' ? ['android'] : OS === 'ios' ? ['ios'] : ['ios', 'android'];
  // No celular destaca a loja do sistema, mas mantém a outra disponível em segundo lugar.
  if (OS !== 'desktop') order.push(OS === 'ios' ? 'android' : 'ios');
  box.innerHTML = order.map(storeBtn).join('');
});

/* ---------- Nota e números (só aparecem com dados reais) ---------- */
if (CONFIG.rating) {
  $$('[data-rating-inline]').forEach((el) => { el.textContent = `Nota ${CONFIG.rating} nas lojas`; el.hidden = false; });
  const b = $('[data-rating-block]');
  b.textContent = `Avaliação ${CONFIG.rating} ★ na App Store e no Google Play`;
  b.hidden = false;
}
if (Array.isArray(CONFIG.stats) && CONFIG.stats.length) {
  const sec = $('#numeros');
  $('.stats__grid', sec).innerHTML = CONFIG.stats
    .map((s) => `<div><strong>${s.value}</strong><span>${s.label}</span></div>`).join('');
  sec.hidden = false;
}

/* ---------- Faixa de fotos: só aparece com as fotos reais em /img ---------- */
const band = $('[data-photoband]');
if (band) {
  const imgs = $$('img', band);
  let pending = imgs.length;
  const done = () => { if (--pending === 0 && $$('img', band).length) band.hidden = false; };
  imgs.forEach((img) => {
    if (img.complete) { if (!img.naturalWidth) img.remove(); done(); return; }
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', () => { img.remove(); done(); }, { once: true });
  });
}

/* ---------- Planos ---------- */
const checkoutBtn = $('[data-link="checkout"]');
function selectPeriod(key) {
  const p = PLANS[key];
  $$('.periods button').forEach((b) => {
    const on = b.dataset.period === key;
    b.setAttribute('aria-checked', on);
    b.tabIndex = on ? 0 : -1;
  });
  $('[data-plan-value]').textContent = p.total;
  $('[data-plan-per]').textContent = p.per;
  $('[data-plan-month]').textContent = p.month;
  $('[data-plan-badge]').textContent = p.badge;
  const label = key[0].toUpperCase() + key.slice(1);
  if (L.checkout) {
    const u = new URL(L.checkout);
    u.searchParams.set('plano', key);
    setLink(checkoutBtn, u.toString());
  } else {
    setLink(checkoutBtn, wa(`Olá! Vim pelo site e quero assinar o GFIT PRO no plano ${label} (${p.total}).`));
  }
  checkoutBtn.dataset.plan = key;
}
const periodBtns = $$('.periods button');
periodBtns.forEach((b, i) => {
  b.addEventListener('click', () => selectPeriod(b.dataset.period));
  b.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const next = periodBtns[(i + d + periodBtns.length) % periodBtns.length];
    selectPeriod(next.dataset.period);
    next.focus();
  });
});
selectPeriod(DEFAULT_PERIOD);
checkoutBtn.addEventListener('click', () => track('assinar_plano', { plano: checkoutBtn.dataset.plan }));

/* ---------- Menu ---------- */
const nav = $('#topo-nav');
const toggle = $('.nav__toggle');
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('is-open');
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
});
$$('#menu a').forEach((a) => a.addEventListener('click', () => {
  nav.classList.remove('is-open');
  toggle.setAttribute('aria-expanded', 'false');
}));
const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 20);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- Carrossel ---------- */
const track_ = $('.carousel__track');
$$('.carousel__nav button').forEach((b) => b.addEventListener('click', () => {
  const card = track_.firstElementChild;
  track_.scrollBy({ left: Number(b.dataset.dir) * (card.offsetWidth + 18), behavior: 'smooth' });
}));

/* ---------- Animação ao rolar ---------- */
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el) => io.observe(el));
} else {
  $$('.reveal').forEach((el) => el.classList.add('is-in'));
}

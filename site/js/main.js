/* Gika Treinadora — cabeçalho, rodapé e interações comuns a todas as páginas.
   Dados de contato ficam aqui, em um lugar só. */

const CONTATO = {
  whatsapp: '5547988992928',
  whatsappTexto: '(47) 98899-2928',
  // Conferir: no site antigo aparece "giseledasilva-@hotmail.com" (hífen antes do @).
  email: 'giseledasilva-@hotmail.com',
  instagram: 'treinadora_gika',
};

const waLink = (msg = 'Olá Gika! Vim pelo site e gostaria de saber mais sobre os treinos.') =>
  `https://wa.me/${CONTATO.whatsapp}?text=${encodeURIComponent(msg)}`;

const ICONS = {
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.48.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.21-3.58.94.96-3.49-.23-.36a9.44 9.44 0 0 1-1.45-5.03c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.9.99 6.7 2.78a9.4 9.4 0 0 1 2.77 6.7c0 5.23-4.25 9.47-9.47 9.47m8.06-17.53A11.32 11.32 0 0 0 12.05.63C5.77.63.66 5.74.66 12.02c0 2 .53 3.96 1.52 5.69L.56 23.6l6.03-1.58a11.36 11.36 0 0 0 5.45 1.39h.01c6.28 0 11.39-5.11 11.39-11.39 0-3.04-1.18-5.9-3.33-8.05"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
};

const PAGES = [
  ['/', 'Início'],
  ['/sobre/', 'Sobre'],
  ['/blog/', 'Blog'],
  ['/cursos/', 'Cursos'],
  ['/depoimentos/', 'Depoimentos'],
  ['/contato/', 'Contato'],
];

const LOGO = `<img class="logo__img" src="/img/logo.jpg" alt="Gika Personal Trainer" width="52" height="52"><span class="logo__text">Gika Treinadora<small>performance / especificidade / sem lesão</small></span>`;

function currentPath() {
  let p = location.pathname.replace(/index\.html$/, '');
  if (!p.endsWith('/')) p += '/';
  return p;
}

function renderHeader() {
  const el = document.querySelector('[data-header]');
  if (!el) return;
  const here = currentPath();
  const links = PAGES.map(([href, label]) =>
    `<a href="${href}"${href === here ? ' class="active" aria-current="page"' : ''}>${label}</a>`).join('');
  el.outerHTML = `
  <header class="site-header">
    <div class="container">
      <a href="/" class="logo" aria-label="Gika Treinadora, página inicial">${LOGO}</a>
      <button class="nav-toggle" aria-label="Abrir menu" aria-expanded="false" aria-controls="menu"><span></span></button>
      <nav class="nav" id="menu" aria-label="Menu principal">
        ${links}
        <a class="nav__cta" href="${waLink()}" target="_blank" rel="noopener">Agendar avaliação</a>
      </nav>
    </div>
  </header>`;
  const btn = document.querySelector('.nav-toggle');
  btn.addEventListener('click', () => {
    const open = document.body.classList.toggle('nav-open');
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  });
}

function renderFooter() {
  const el = document.querySelector('[data-footer]');
  if (!el) return;
  const year = new Date().getFullYear();
  el.outerHTML = `
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a href="/" class="logo">${LOGO}</a>
          <p class="footer-tag">Performance &amp; Especificidade sem Lesão</p>
          <p style="margin-top:10px">Treinos personalizados, reabilitação e performance, com base em ciência e segurança.</p>
        </div>
        <div>
          <h4>Links rápidos</h4>
          <ul>${PAGES.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ul>
        </div>
        <div>
          <h4>Redes sociais</h4>
          <div class="socials">
            <a href="https://instagram.com/${CONTATO.instagram}" target="_blank" rel="noopener" aria-label="Instagram">${ICONS.instagram}</a>
            <a href="${waLink()}" target="_blank" rel="noopener" aria-label="WhatsApp">${ICONS.whatsapp}</a>
          </div>
        </div>
        <div>
          <h4>Contato</h4>
          <ul>
            <li><a href="${waLink()}" target="_blank" rel="noopener">WhatsApp ${CONTATO.whatsappTexto}</a></li>
            <li><a href="mailto:${CONTATO.email}">${CONTATO.email}</a></li>
            <li><a href="https://instagram.com/${CONTATO.instagram}" target="_blank" rel="noopener">@${CONTATO.instagram}</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">© ${year} Gika Treinadora — Movimento inteligente, resultados reais.</div>
    </div>
  </footer>
  <a class="wa-float" href="${waLink()}" target="_blank" rel="noopener" aria-label="Falar com a Gika no WhatsApp">${ICONS.whatsapp}</a>`;
}

/* Links de WhatsApp com mensagem pronta: <a data-wa="mensagem"> */
function wireWhatsApp() {
  document.querySelectorAll('[data-wa]').forEach((a) => {
    a.href = waLink(a.dataset.wa || undefined);
    a.target = '_blank';
    a.rel = 'noopener';
  });
  document.querySelectorAll('[data-contact]').forEach((a) => {
    const kind = a.dataset.contact;
    if (kind === 'email') { a.href = `mailto:${CONTATO.email}`; a.querySelector('strong').textContent = CONTATO.email; }
    if (kind === 'instagram') { a.href = `https://instagram.com/${CONTATO.instagram}`; a.target = '_blank'; a.rel = 'noopener'; }
  });
}

/* Foto ainda não enviada: mostra o fundo provisório com a legenda (data-label) */
function wirePhotos() {
  document.querySelectorAll('.photo img').forEach((img) => {
    const box = img.closest('.photo');
    const fail = () => box.classList.add('is-missing');
    if (img.complete && img.naturalWidth === 0) fail();
    img.addEventListener('error', fail);
  });
}

function wireReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  items.forEach((i) => io.observe(i));
}

/* Formulário de contato: monta a mensagem e abre o WhatsApp (ou o e-mail) */
function wireContactForm() {
  const form = document.querySelector('#contact-form');
  if (!form) return;
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    const d = Object.fromEntries(new FormData(form));
    const texto = `Olá Gika! Meu nome é ${d.nome}.\nAssunto: ${d.assunto}\n\n${d.mensagem}\n\nE-mail: ${d.email}`;
    const via = ev.submitter?.value || 'whatsapp';
    if (via === 'email') {
      location.href = `mailto:${CONTATO.email}?subject=${encodeURIComponent('[Site] ' + d.assunto)}&body=${encodeURIComponent(texto)}`;
    } else {
      window.open(waLink(texto), '_blank', 'noopener');
    }
    form.querySelector('.form__ok').classList.add('show');
  });
}

/* Artigos do blog abrem em janela: <button data-article="id"> abre <template id="id"> */
function wireArticles() {
  const dialog = document.querySelector('.article-dialog');
  if (!dialog) return;
  const content = dialog.querySelector('[data-article-content]');
  const open = (id) => {
    const tpl = document.getElementById(id);
    if (!tpl) return;
    content.replaceChildren(tpl.content.cloneNode(true));
    wirePhotos();
    wireWhatsApp();
    dialog.showModal();
    dialog.scrollTop = 0;
    history.replaceState(null, '', '#' + id);
  };
  document.querySelectorAll('[data-article]').forEach((b) => b.addEventListener('click', () => open(b.dataset.article)));
  dialog.querySelector('.article-dialog__close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => history.replaceState(null, '', location.pathname));
  if (location.hash) open(location.hash.slice(1));
}

renderHeader();
renderFooter();
wireWhatsApp();
wirePhotos();
wireReveal();
wireContactForm();
wireArticles();

/* Public home on phones: the ☰ menu becomes a side drawer holding every section (it replaces the
   Home / Map / Trees / Updates / More tab strip, which is hidden on phones). Desktop is unchanged. */
(function () {
  'use strict';
  const mobile = matchMedia('(max-width: 768px), (max-width: 1024px) and (max-height: 600px) and (pointer: coarse)');
  const ICONS = {
    '#hero': '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    '#live-map': '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    '#species': '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6C9.5 14.5 12 13 12 13"/>',
    '#updates': '<path d="M4 4h16v12H5.5L4 17.5z"/><path d="M8 9h8M8 12h5"/>',
    '#about': '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>',
    '#sectors': '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    '#roles': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/>',
    '#how-it-works': '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
  };
  // Order of the screens in mobile-sections.js for the public page → which link is "current"
  const SCREEN_HASH = ['#hero', '#live-map', '#species', '#updates', '#about', '#sectors', '#roles', '#how-it-works', '#hero'];

  function init() {
    const nav = document.getElementById('navLinks');
    const btn = document.getElementById('mobileMenuBtn');
    if (!nav || !btn || nav.dataset.drawer) return;
    nav.dataset.drawer = '1';

    // "Install App": opens the install pop-up on demand (hidden once the app is installed)
    const installLink = nav.querySelector('.nav-link-install');
    if (installLink) {
      const pwa = window.ATAMAN_PWA;
      const installed = (pwa && typeof pwa.isStandalone === 'function' && pwa.isStandalone()) || matchMedia('(display-mode: standalone)').matches;
      if (installed) installLink.parentElement.hidden = true;
      installLink.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        nav.classList.remove('open');
        btn.innerHTML = '☰';
        btn.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('pd-open');
        const p = window.ATAMAN_PWA;
        if (p && typeof p.openInstall === 'function') p.openInstall();
        else if (p && typeof p.triggerInstall === 'function') p.triggerInstall();
      });
    }

    // Icons in front of each section link
    nav.querySelectorAll('a.nav-link').forEach(a => {
      const d = ICONS[a.getAttribute('href')];
      if (d && !a.querySelector('.pd-ico')) a.insertAdjacentHTML('afterbegin', `<svg class="pd-ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
    });

    // Drawer head (logo + close) and a backdrop
    const head = document.createElement('li');
    head.className = 'pd-head';
    head.innerHTML = '<img src="/assets/ataman-logo-dark.png" alt="ATAMAN" class="pd-logo"><button type="button" class="pd-close" aria-label="Close menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
    nav.prepend(head);
    const backdrop = document.createElement('div');
    backdrop.className = 'pd-backdrop';
    // inside the same header layer as the drawer, so it sits above the page but under the drawer
    (nav.parentElement || document.body).appendChild(backdrop);
    nav.setAttribute('aria-label', 'Sections');

    const isOpen = () => nav.classList.contains('open');
    const close = () => {
      if (!isOpen()) return;
      nav.classList.remove('open');
      btn.innerHTML = '☰';
      btn.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('pd-open');
      btn.focus({ preventScroll: true });
    };
    const sync = () => {
      // the menu opens right under the header, whatever its height
      const bar = btn.closest('header, .portal-nav');
      if (bar) document.documentElement.style.setProperty('--pd-top', Math.round(bar.getBoundingClientRect().bottom) + 'px');
      document.body.classList.toggle('pd-open', isOpen() && mobile.matches);
      if (isOpen() && mobile.matches) setTimeout(() => (nav.querySelector('a.is-current') || nav.querySelector('a.nav-link'))?.focus({ preventScroll: true }), 50);
    };
    // the page's own toggle runs first; we only follow its state
    btn.addEventListener('click', () => setTimeout(sync, 0));
    head.querySelector('.pd-close').addEventListener('click', close);
    backdrop.addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });
    nav.addEventListener('click', e => { if (e.target.closest('a')) setTimeout(() => document.body.classList.remove('pd-open'), 0); });
    mobile.addEventListener?.('change', () => { if (!mobile.matches) document.body.classList.remove('pd-open'); });

    // Highlight the section that is on screen
    const mark = () => {
      const content = document.querySelector('[data-mobile-screen]');
      const hash = content ? SCREEN_HASH[Number(content.dataset.mobileScreen) || 0] : (location.hash || '#hero');
      nav.querySelectorAll('a.nav-link').forEach(a => {
        const on = a.getAttribute('href') === hash;
        a.classList.toggle('is-current', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    };
    mark();
    window.addEventListener('hashchange', mark);
    const watch = () => {
      const content = document.querySelector('[data-mobile-screen]');
      if (content && !content.dataset.pdWatch) { content.dataset.pdWatch = '1'; new MutationObserver(mark).observe(content, { attributes: true, attributeFilter: ['data-mobile-screen'] }); mark(); }
    };
    watch(); setTimeout(watch, 800); setTimeout(watch, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();

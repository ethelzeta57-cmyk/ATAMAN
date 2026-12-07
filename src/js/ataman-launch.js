/* ATAMAN — app-open loading screen.
 * Loaded first in <head> of the start page. When ATAMAN is opened as an installed app (from the home
 * screen), it shows the same animated loading screen as sign-in (tree photo, light beam, logo, letters,
 * tagline) once per app launch, then fades into the page. In a normal browser tab nothing happens.
 * Test in a browser by adding ?launch=1 to the address. */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const forced = params.get('launch') === '1';
  const standalone = (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: minimal-ui)').matches)) ||
    window.navigator.standalone === true;
  let shown = false;
  try { shown = sessionStorage.getItem('ATAMAN_launch_shown') === '1'; } catch (_) {}
  if (!forced && (!standalone || shown)) return;
  try { sessionStorage.setItem('ATAMAN_launch_shown', '1'); } catch (_) {}

  const root = document.documentElement;
  // Cover the page at once with the loading-screen background (same look as the phone's own splash colour)
  const style = document.createElement('style');
  style.textContent = `
    html.atm-launch::after{content:"";position:fixed;inset:0;z-index:999999;pointer-events:none;
      background:linear-gradient(180deg,rgba(5,26,17,.74),rgba(4,22,14,.86)),url('/assets/tree1.jpg') center/cover no-repeat,#0b2a1d;
      opacity:1;transition:opacity .4s cubic-bezier(.45,.05,.25,1)}
    html.atm-launch.atm-launch-leave::after{opacity:0}
    html.atm-launch body{overflow:hidden}`;
  document.head.appendChild(style);
  root.classList.add('atm-launch');

  const finish = () => {
    root.classList.add('atm-launch-leave');
    setTimeout(() => root.classList.remove('atm-launch', 'atm-launch-leave'), 420);
  };

  // The reveal has the same background: once it is on screen, drop the cover underneath it
  document.addEventListener('ataman:launch-shown', () => {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('atm-launch', 'atm-launch-leave')));
  }, { once: true });

  // Load the reveal right away (the page also loads it at the very end; it runs only once)
  const src = (document.currentScript && document.currentScript.dataset.reveal) || '/js/ataman-reveal.js?v=20261201_r17';
  const tag = document.createElement('script');
  tag.src = src; tag.async = true;
  document.head.appendChild(tag);

  // Start as soon as the reveal and the page body exist — no need to wait for the whole page
  const started = Date.now();
  const tryStart = () => {
    const reveal = window.AtamanPremiumLoginTransition;
    if (reveal && typeof reveal.launch === 'function' && document.body) {
      try { reveal.launch(); } catch (_) { finish(); }
      return;
    }
    if (Date.now() - started > 6000) { finish(); return; }   // never keep the cover up if something failed
    setTimeout(tryStart, 30);
  };
  tryStart();
  // Safety net: whatever happens, the page shows within 8 seconds
  setTimeout(() => { if (root.classList.contains('atm-launch')) finish(); }, 8000);
})();

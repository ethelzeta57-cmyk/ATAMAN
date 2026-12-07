/* ATAMAN — smooth, accurate page changes (loaded first in <head> on every signed-in page).
 *
 * 1. Page-to-page navigation crossfades (browser View Transitions) instead of flashing white,
 *    and the bottom navigation bar stays perfectly still between pages.
 * 2. The page content waits until its scripts have built the phone layout and filled in the real
 *    numbers, then fades in once — no half-built layout, no "₱0 → ₱350" or placeholder-name flicker.
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const style = document.createElement('style');
  style.id = 'atmPageStyles';
  style.textContent = `
    @view-transition { navigation: auto; }
    ::view-transition-old(root), ::view-transition-new(root) { animation-duration: ${reduced ? '0s' : '.22s'}; animation-timing-function: cubic-bezier(.45,.05,.25,1); }
    .ataman-bottom-nav { view-transition-name: atm-bottom-nav; }
    ::view-transition-group(atm-bottom-nav) { animation-duration: 0s; }
    html.atm-entering body > :not(.ataman-bottom-nav):not(script):not(style) { opacity: 0 !important; }
    html.atm-entered body > :not(.ataman-bottom-nav) { transition: opacity ${reduced ? '0s' : '.2s'} cubic-bezier(.16,1,.3,1); }`;
  document.head.appendChild(style);
  root.classList.add('atm-entering');

  let shown = false;
  function show() {
    if (shown) return;
    shown = true;
    root.classList.add('atm-entered');
    root.classList.remove('atm-entering');
    setTimeout(() => root.classList.remove('atm-entered'), 400);
  }
  // Two frames after the page's own start-up scripts (they run on DOMContentLoaded) have finished
  function afterStartup() {
    setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(show)), 30);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', afterStartup, { once: true });
  else afterStartup();
  // Never keep the page hidden for long, even if a script fails
  setTimeout(show, 700);
  // Coming back with the browser Back button restores the page instantly
  window.addEventListener('pageshow', e => { if (e.persisted) show(); });
})();

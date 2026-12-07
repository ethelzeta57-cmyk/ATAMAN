/* ATAMAN — dashboard side of the login reveal.
 * Loaded early in <head>. If the user just came from the login reveal, the dashboard
 * opens on the same settled white logo frame (painted before anything else), then
 * crossfades in once the page has loaded. */
(function () {
  'use strict';
  let since = 0;
  try {
    since = Number(sessionStorage.getItem('ATAMAN_reveal_arrival')) || 0;
    sessionStorage.removeItem('ATAMAN_reveal_arrival');
  } catch (_) { return; }
  if (!since || Date.now() - since > 15000) return;

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Same framing as the reveal's final frame (logo fit to 84% width / 46% height, pushed in 4.5%)
  // Same size as the reveal's last frame: 84% of the width or 46% of the height, at most 1.1×.
  // Expressed in screen units (vw/vh), so it is right even before the page's viewport tag applies.
  const size = 'min(84vw, calc(46vh * 1024 / 548), 1126px)';
  const root = document.documentElement;

  const style = document.createElement('style');
  style.textContent = `
    html.arv-arriving::after{content:"";position:fixed;inset:0;z-index:2147483000;pointer-events:none;
      background: url('/assets/ataman-logo-dark.png') center / ${size} auto no-repeat,
        linear-gradient(180deg, rgba(5,26,17,.74), rgba(4,22,14,.86)), url('/assets/tree1.jpg') center / cover no-repeat, #0b2a1d;
      opacity:1;transition:opacity ${reduced ? 200 : 380}ms cubic-bezier(.45,.05,.25,1)}
    html.arv-arriving.arv-leave::after{opacity:0}`;
  document.head.appendChild(style);
  root.classList.add('arv-arriving');

  let gone = false;
  function reveal() {
    if (gone) return;
    gone = true;
    root.classList.add('arv-leave');
    setTimeout(() => { root.classList.remove("arv-arriving", "arv-leave"); style.remove(); }, 500);
  }
  // Crossfade once the dashboard has loaded (plus a beat for its data to paint); never hold it more than 3 s
  window.addEventListener('load', () => setTimeout(reveal, 80), { once: true });
  setTimeout(reveal, 3000);
})();

/* Phone header follows the current screen:
   - the ☰ menu button shows only on the dashboard Home screen
   - every other screen shows its own title and one-line description
   The original header text is left untouched (other scripts keep updating it) and comes back on Home. */
(function () {
  'use strict';

  const page = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  const role = new URLSearchParams(location.search).get('role') || '';

  // [title, description] per mobile screen index; null = keep the original header (Home)
  const TITLES = {
    'adopter-dashboard': [null,
      ['My Adoptions', 'Trees you adopted and their status'],
      ['Funding', 'Your contribution and where it goes'],
      ['Tree Map', 'Where your trees are planted'],
      ['Health & Activity', 'Tree health and recent updates'],
      ['My Profile', 'Your account and settings']],
    'caretaker-dashboard': [null,
      ['Claims', 'Trees waiting for a caretaker'],
      ['Monitoring Check', 'Record a tree’s health'],
      ['Wallet', 'Earnings and GCash payout'],
      ['Schedule', 'Upcoming care tasks'],
      ['Zones & Map', 'Your planting zones'],
      ['My Profile', 'Your account and settings']],
    // Separate pages already carry their own title — only the ☰ button is hidden there
    'my-trees': [null],
    'caretaker-tree-map': [null],
  };
  const titles = TITLES[page];
  if (!titles) return;
  const isDashboard = page.endsWith('-dashboard');
  const mobile = matchMedia('(max-width: 768px), (max-width: 1024px) and (max-height: 600px) and (pointer: coarse)');

  let header, ctx, content;

  function find() {
    header = header || document.querySelector('.mobile-screen-header') || document.querySelector('.ad-header, .ct-header');
    content = content || document.querySelector('[data-mobile-screen]');
    if (!header) return false;
    const h1 = header.querySelector('h1');
    if (!h1) return true;
    if (!ctx) {
      ctx = document.createElement('div');
      ctx.className = 'hdr-context';
      ctx.setAttribute('aria-live', 'polite');
      ctx.innerHTML = '<p class="hdr-context-title" role="heading" aria-level="1"></p><p class="hdr-context-sub"></p>';
    }
    // Other scripts may wrap the title later — always sit next to the h1, wherever it is now
    if (ctx.previousElementSibling !== h1) h1.after(ctx);
    header.querySelectorAll('.hdr-title-box').forEach(el => { if (el !== h1.parentElement) el.classList.remove('hdr-title-box'); });
    h1.parentElement.classList.add('hdr-title-box');
    return true;
  }

  function update() {
    if (!find()) return;
    if (!mobile.matches) { header.classList.remove('hdr-sub', 'hdr-no-menu'); return; }
    const index = content ? Number(content.dataset.mobileScreen || 0) : 0;
    const t = titles[index] ?? titles[0];
    header.classList.toggle('hdr-no-menu', !(isDashboard && index === 0));
    header.classList.toggle('hdr-sub', !!t && !!ctx);
    if (!t && ctx) return;
    if (t && ctx) {
      ctx.querySelector('.hdr-context-title').textContent = t[0];
      ctx.querySelector('.hdr-context-sub').textContent = t[1];
    }
  }

  function start() {
    update();
    // mobile-sections sets data-mobile-screen when the tab changes
    const watch = () => {
      content = document.querySelector('[data-mobile-screen]') || content;
      if (content && !content.dataset.hdrWatched) {
        content.dataset.hdrWatched = '1';
        new MutationObserver(update).observe(content, { attributes: true, attributeFilter: ['data-mobile-screen'] });
      }
    };
    watch();
    window.addEventListener('ataman:screenchange', () => { watch(); update(); });
    window.addEventListener('hashchange', () => setTimeout(update, 0));
    mobile.addEventListener?.('change', update);
    // mobile-sections may finish after us
    setTimeout(() => { watch(); update(); }, 400);
    setTimeout(() => { watch(); update(); }, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

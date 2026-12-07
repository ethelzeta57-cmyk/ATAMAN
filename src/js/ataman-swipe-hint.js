/* Wide tables on phones and tablets: show "Swipe sideways to see all columns" above any table that
   is wider than its box, and a soft edge shadow until the user has scrolled to the end. */
(function () {
  'use strict';
  const BOXES = '.table-responsive, .table-wrapper, .table-container, .log-table-container, .history-table-container';
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8l-4 4 4 4"/><path d="M17 8l4 4-4 4"/><path d="M3 12h18"/></svg>';

  function update(box) {
    const more = box.scrollWidth - box.clientWidth > 8;
    const atEnd = box.scrollLeft + box.clientWidth >= box.scrollWidth - 8;
    box.classList.toggle('has-more', more && !atEnd);
    const hint = box.previousElementSibling;
    if (hint && hint.classList.contains('ataman-swipe-hint')) hint.classList.toggle('is-on', more);
  }

  function setup(box) {
    if (box.dataset.swipeHint || !box.querySelector('table')) return;
    box.dataset.swipeHint = '1';
    box.classList.add('ataman-scroll-x');
    const hint = document.createElement('p');
    hint.className = 'ataman-swipe-hint';
    hint.innerHTML = ICON + '<span>Swipe sideways to see all columns</span>';
    box.before(hint);
    box.addEventListener('scroll', () => update(box), { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(() => update(box)).observe(box);
    update(box);
  }

  function scan() { document.querySelectorAll(BOXES).forEach(setup); document.querySelectorAll('.ataman-scroll-x').forEach(update); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan, { once: true }); else scan();
  window.addEventListener('load', scan);
  window.addEventListener('ataman:screenchange', scan);
  // tables are often filled after the data loads
  let n = 0; const t = setInterval(() => { scan(); if (++n > 10) clearInterval(t); }, 1500);
})();

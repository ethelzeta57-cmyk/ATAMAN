/* ATAMAN — "More" section menu for the phone tab bar.
 * Replaces the look of the phone's plain built-in dropdown with an app-styled menu.
 * The original <select> stays in the page (visually hidden) and still drives the section switching. */
(function () {
  'use strict';

  const css = `
    .ms-native-hidden { position: absolute !important; width: 1px !important; height: 1px !important; opacity: 0 !important; pointer-events: none !important; overflow: hidden !important; }
    .ms-more { position: relative; flex: 0 0 auto; min-width: 96px; max-width: 132px; display: flex; }
    .ms-more-btn {
      display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 44px;
      padding: 4px 10px; border: 1px solid #d5e3d4; border-radius: 14px; background: #fffefa; color: #1f4a34;
      font: inherit; font-size: 12.5px; font-weight: 750; cursor: pointer; white-space: nowrap;
      box-shadow: 0 6px 14px -12px rgba(6, 40, 25, .6);
    }
    .ms-more-btn[data-current="true"] { background: linear-gradient(120deg, #1d5a3d, #2c7350); border-color: transparent; color: #fff; }
    .ms-more-btn svg { width: 16px; height: 16px; flex: 0 0 auto; transition: transform .2s cubic-bezier(.16,1,.3,1); }
    .ms-more-btn[aria-expanded="true"] svg { transform: rotate(180deg); }
    .ms-more-btn span { overflow: hidden; text-overflow: ellipsis; }
    .ms-more-menu {
      position: fixed; z-index: 100001; min-width: 210px; max-width: calc(100vw - 24px); max-height: min(60vh, 420px); overflow: auto;
      padding: 6px; border: 1px solid #dfe9dd; border-radius: 18px; background: #fffefa;
      box-shadow: 0 22px 44px -18px rgba(6, 40, 25, .55), 0 2px 6px rgba(6, 40, 25, .08);
      opacity: 0; transform: translateY(-6px) scale(.98); transform-origin: top right; pointer-events: none;
      transition: opacity .16s ease, transform .2s cubic-bezier(.16,1,.3,1);
    }
    .ms-more-menu.is-open { opacity: 1; transform: none; pointer-events: auto; }
    .ms-more-menu .ms-more-title { margin: 6px 10px 4px; color: #6d846e; font-size: 10.5px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    .ms-more-item {
      display: flex; align-items: center; gap: 10px; width: 100%; min-height: 46px; padding: 8px 12px; border: 0; border-radius: 12px;
      background: transparent; color: #173b2a; font: inherit; font-size: 14px; font-weight: 650; text-align: left; cursor: pointer;
    }
    .ms-more-item:hover, .ms-more-item:focus-visible { background: #eef6ef; outline: none; }
    .ms-more-item .ms-dot { flex: 0 0 8px; height: 8px; border-radius: 50%; background: #b9d3bd; }
    .ms-more-item[aria-checked="true"] { background: #e4f2e6; color: #1f6a45; }
    .ms-more-item[aria-checked="true"] .ms-dot { background: #1f6a45; box-shadow: 0 0 0 3px rgba(31, 106, 69, .15); }
    .ms-more-item .ms-check { margin-left: auto; width: 16px; height: 16px; opacity: 0; color: #1f6a45; }
    .ms-more-item[aria-checked="true"] .ms-check { opacity: 1; }
    @media (prefers-reduced-motion: reduce) { .ms-more-menu, .ms-more-btn svg { transition: none; } }`;

  const chevron = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const check = '<svg class="ms-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

  function enhance(select) {
    if (select.dataset.msEnhanced) return;
    select.dataset.msEnhanced = '1';
    if (!document.getElementById('msMoreStyles')) {
      const s = document.createElement('style');
      s.id = 'msMoreStyles';
      s.textContent = css;
      document.head.appendChild(s);
    }

    const wrap = document.createElement('div');
    wrap.className = 'ms-more';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ms-more-btn';
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div');
    menu.className = 'ms-more-menu';
    menu.setAttribute('role', 'menu');
    const menuId = 'msMoreMenu' + Math.random().toString(36).slice(2, 7);
    menu.id = menuId;
    btn.setAttribute('aria-controls', menuId);

    select.before(wrap);
    wrap.append(btn, select);
    select.classList.add('ms-native-hidden');
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');
    document.body.appendChild(menu);

    const options = () => [...select.options].filter(o => !o.disabled && o.value !== '-1');
    function syncButton() {
      const current = options().find(o => o.value === select.value);
      btn.innerHTML = `<span>${current ? current.text : 'More'}</span>${chevron}`;
      btn.dataset.current = String(!!current);
      btn.setAttribute('aria-label', current ? `More sections, showing ${current.text}` : 'More sections');
    }
    function build() {
      menu.innerHTML = '<p class="ms-more-title">More sections</p>';
      options().forEach(o => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'ms-more-item';
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', String(o.value === select.value));
        item.dataset.value = o.value;
        item.innerHTML = `<span class="ms-dot" aria-hidden="true"></span><span></span>${check}`;
        item.children[1].textContent = o.text;
        item.addEventListener('click', () => {
          select.value = o.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          close(true);
          syncButton();
        });
        menu.appendChild(item);
      });
    }
    function place() {
      const r = btn.getBoundingClientRect();
      const w = Math.max(210, r.width);
      menu.style.minWidth = w + 'px';
      const left = Math.min(window.innerWidth - 12 - w, Math.max(12, r.right - w));
      menu.style.left = left + 'px';
      menu.style.top = (r.bottom + 8) + 'px';
    }
    function open() {
      build();
      place();
      menu.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      const first = menu.querySelector('[aria-checked="true"]') || menu.querySelector('.ms-more-item');
      requestAnimationFrame(() => first && first.focus({ preventScroll: true }));
    }
    function close(focusBtn) {
      if (!menu.classList.contains('is-open')) return;
      menu.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      if (focusBtn) btn.focus({ preventScroll: true });
    }

    btn.addEventListener('click', e => { e.stopPropagation(); menu.classList.contains('is-open') ? close() : open(); });
    document.addEventListener('click', e => { if (!menu.contains(e.target) && e.target !== btn) close(); });
    document.addEventListener('keydown', e => {
      if (!menu.classList.contains('is-open')) return;
      const items = [...menu.querySelectorAll('.ms-more-item')];
      const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); (items[i + 1] || items[0]).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (items[i - 1] || items[items.length - 1]).focus(); }
      else if (e.key === 'Tab') close();
    });
    window.addEventListener('resize', () => close());
    window.addEventListener('scroll', () => close(), true);
    // The other tabs reset the picker; keep the button label in step
    const bar = select.closest('.mobile-screen-switcher');
    bar && bar.addEventListener('click', () => setTimeout(syncButton, 0));
    select.addEventListener('change', syncButton);
    syncButton();
  }

  function scan() {
    document.querySelectorAll('.mobile-screen-switcher select.mobile-screen-picker').forEach(enhance);
  }
  // The tab bar is built by another script after load; watch for it
  function start() {
    scan();
    if (document.querySelector('[data-ms-enhanced]')) return;
    const mo = new MutationObserver(() => { scan(); if (document.querySelector('[data-ms-enhanced]')) mo.disconnect(); });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 8000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

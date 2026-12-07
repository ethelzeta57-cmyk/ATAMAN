/* ATAMAN action guard: asks before any irreversible or money-moving action runs.
 * Works for every page without touching each handler. Buttons that already ask
 * (their own confirm()) are not asked twice. Opt out with data-no-confirm. */
(function () {
  'use strict';

  const DANGER = /\b(delete|remove|reject|decline|archive|deactivate|suspend|revoke|purge|wipe|clear all|reset all|reset system|unassign|ban user|release (?:funds?|payout|incentive|escrow)|disburse|pay ?out|mark(?:ed)? (?:as )?dead|log ?out|sign ?out)\b/i;
  const ALREADY_CONFIRMING = /^(confirm|yes|ok|proceed|continue)\b/i;
  const SAFE = /\b(filter|search|photo preview|close|cancel|clear filters?|clear search|dismiss)\b/i;

  let bypass = false;

  function labelOf(el) {
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    const aria = (el.getAttribute('aria-label') || el.title || '').replace(/\s+/g, ' ').trim();
    // Prefer the more descriptive of the visible text and the accessible label
    return (aria.length > text.length ? aria : text || aria).slice(0, 120);
  }

  function describe(label) {
    const verb = (label.match(DANGER) || [''])[0].toLowerCase();
    if (/log ?out|sign ?out/.test(verb)) return 'Sign out of ATAMAN?';
    if (/release|disburse|pay/.test(verb)) return `${label}?\n\nThis moves incentive funds and cannot be undone.`;
    return `${label}?\n\nThis change is saved right away and cannot be undone.`;
  }

  document.addEventListener('click', function (e) {
    if (bypass) return;
    const el = e.target.closest('button, a, [role="button"], input[type="submit"], input[type="button"]');
    if (!el || el.disabled || el.closest('[data-no-confirm]') || el.hasAttribute('data-no-confirm')) return;
    if (el.closest('.ataman-bottom-nav, .ms-tabbar, [role="tablist"]') || el.getAttribute('role') === 'tab') return;
    const label = labelOf(el) || el.value || '';
    // Plain navigation links (e.g. an "Archive" page link) are not actions — except signing out
    const href = el.tagName === 'A' ? (el.getAttribute('href') || '') : '';
    if (href && !/^(#|javascript:)/i.test(href) && !/log ?out|sign ?out/i.test(label)) return;
    if (!label || !DANGER.test(label + ' ' + (el.id || '')) || ALREADY_CONFIRMING.test(label) || SAFE.test(label)) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    if (!window.confirm(describe(label))) return;

    // Re-run the original click; the handler's own confirm() (if any) is auto-accepted.
    const nativeConfirm = window.confirm;
    bypass = true;
    window.confirm = () => true;
    try { el.click(); } finally {
      bypass = false;
      setTimeout(() => { window.confirm = nativeConfirm; }, 0);
    }
  }, true);
})();

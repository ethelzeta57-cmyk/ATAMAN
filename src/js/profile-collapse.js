/* Profile / settings screens (.ct-profile-screen on the adopter and caretaker dashboards):
   the sections become a clean list of rows. Tapping a row opens that section as its own page
   with a Back button; the phone's back button also returns to the list. */
(function () {
  'use strict';

  const HINTS = {
    'contact details': 'Name, phone, address and alerts',
    'security': 'Last sign-in and password',
    'shortcuts': 'Quick links around the app',
    'account & app': 'Role, ID and connection',
    'gcash payout': 'Where your earnings are sent',
  };
  const ICON_NEXT = '<svg class="pf-row-next" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const ICON_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';

  function setup(screen) {
    if (screen.dataset.pagesReady) return;
    screen.dataset.pagesReady = '1';
    screen.classList.add('pf-paged');

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'pf-back';
    back.innerHTML = ICON_BACK + '<span>Profile</span>';
    screen.insertBefore(back, screen.firstChild);

    let current = null;

    function open(card, fromHistory) {
      if (current) current.classList.remove('pf-current');
      current = card;
      card.classList.add('pf-current');
      screen.classList.add('pf-detail-open');
      if (!fromHistory) { try { history.pushState({ pfSection: card.dataset.pfKey }, ''); } catch (_) {} }
      window.scrollTo(0, 0);
      back.focus({ preventScroll: true });
    }
    function close(fromHistory) {
      if (!current) return;
      const was = current;
      current.classList.remove('pf-current');
      current = null;
      screen.classList.remove('pf-detail-open');
      if (!fromHistory && history.state && history.state.pfSection) { try { history.back(); } catch (_) {} return; }
      const t = was.querySelector('.pf-row-title');
      if (t) t.focus({ preventScroll: false });
    }

    screen.querySelectorAll('.ct-account-card > .ct-account-card-title').forEach((title, i) => {
      const card = title.parentElement;
      const name = title.textContent.replace(/\s+/g, ' ').trim();
      card.dataset.pfKey = String(i);
      card.classList.add('pf-section');
      title.classList.add('pf-row-title');
      title.setAttribute('role', 'button');
      title.setAttribute('tabindex', '0');
      title.setAttribute('aria-label', 'Open ' + name);
      if (!title.querySelector('.pf-row-text')) {
        // keep the icon, wrap the words with a one-line hint underneath
        const words = [...title.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
        const text = document.createElement('span');
        text.className = 'pf-row-text';
        text.innerHTML = '<span class="pf-row-name"></span><small class="pf-row-hint"></small>';
        text.querySelector('.pf-row-name').textContent = name;
        text.querySelector('.pf-row-hint').textContent = HINTS[name.toLowerCase()] || '';
        words.forEach(n => n.remove());
        title.appendChild(text);
        title.insertAdjacentHTML('beforeend', ICON_NEXT);
      }
      const go = () => { if (!card.classList.contains('pf-current')) open(card); };
      title.addEventListener('click', e => { e.preventDefault(); go(); });
      title.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });

    back.addEventListener('click', () => close(false));
    window.addEventListener('popstate', e => {
      const key = e.state && e.state.pfSection;
      if (key != null) {
        const card = screen.querySelector(`.pf-section[data-pf-key="${key}"]`);
        if (card) { open(card, true); return; }
      }
      if (current) {
        const was = current;
        close(true);
        const t = was.querySelector('.pf-row-title'); if (t) t.focus({ preventScroll: false });
      }
    });
    // Leaving the Profile tab resets to the list
    window.addEventListener('hashchange', () => { if (current) { current.classList.remove('pf-current'); current = null; screen.classList.remove('pf-detail-open'); } });
  }

  function init() { document.querySelectorAll('.ct-profile-screen').forEach(setup); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

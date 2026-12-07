/* Shared navigation for the signed-in mobile pages. */
(function () {
  'use strict';

  const icons = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    tree: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 12 13"/>',
    map: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9V6a2 2 0 0 1 2-2h12M21 10h-5a2.5 2.5 0 0 0 0 5h5"/><path d="M16 12.5h.01"/>',
    profile: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/>',
    add: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2.3 2.3 0 0 0 4 0"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  };

  const routes = {
    admin: [
      ['Home', 'home', '/pages/admin/dashboard.html'],
      ['Trees', 'tree', '/pages/admin/admin-trees.html'],
      ['Map', 'map', '/pages/admin/admin-tree-map.html'],
      ['Alerts', 'bell', '/pages/admin/admin-notifications.html', 'adm-nav-alerts'],
    ],
    caretaker: [
      ['Home', 'home', '/pages/caretaker/caretaker-dashboard.html'],
      ['My Trees', 'tree', '/pages/adopter/my-trees.html?role=caretaker'],
      ['Map', 'map', '/pages/caretaker/caretaker-tree-map.html'],
      ['Wallet', 'wallet', '/pages/caretaker/caretaker-dashboard.html#caretaker-wallet'],
      ['Profile', 'profile', '/pages/caretaker/caretaker-dashboard.html#caretaker-profile'],
    ],
    adopter: [
      ['Home', 'home', '/pages/adopter/adopter-dashboard.html'],
      ['My Trees', 'tree', '/pages/adopter/my-trees.html?role=adopter'],
      ['Map', 'map', '/pages/adopter/adopter-dashboard.html#adopterMap'],
      ['Adopt', 'add', '/pages/adopter/adopter-dashboard.html?action=adopt'],
      ['Profile', 'profile', '/pages/adopter/adopter-dashboard.html#adopter-profile', 'ad-bottom-nav-profile'],
    ],
  };

  function pagePath(pathname) {
    return pathname.toLowerCase().replace(/\/$/, '').replace(/\.html$/, '');
  }

  function initBottomNav() {
    const path = pagePath(location.pathname);
    const sidebar = document.getElementById('sidebar');
    if (!sidebar || document.querySelector('.ataman-bottom-nav')) return;

    const params = new URLSearchParams(location.search);
    let role = 'admin';
    if (path.includes('/caretaker/')) role = 'caretaker';
    if (path.endsWith('/adopter-dashboard')) role = 'adopter';
    if (path.endsWith('/my-trees')) {
      let storedRole = '';
      try { storedRole = (localStorage.getItem('ATAMAN_user_role') || '').toLowerCase(); } catch (_) {}
      role = (params.get('role') || storedRole) === 'adopter' ? 'adopter' : 'caretaker';
    }

    const icon = name => `<span class="ataman-bottom-nav-icon-wrap"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg></span>`;
    const nav = document.createElement('nav');
    nav.className = 'ataman-bottom-nav';
    nav.setAttribute('aria-label', 'Main navigation');
    nav.innerHTML = routes[role].map(([label, name, href, id]) =>
      `<a href="${href}" class="ataman-bottom-nav-item"${id ? ` id="${id}"` : ''}>${icon(name)}<span class="ataman-bottom-nav-label">${label}</span></a>`
    ).join('');
    // Caretakers and adopters have Profile in the bar; the admin bar keeps the More (menu) button
    if (role === 'admin') {
      nav.insertAdjacentHTML('beforeend', `<button type="button" class="ataman-bottom-nav-item" aria-controls="sidebar" aria-expanded="false">${icon('menu')}<span class="ataman-bottom-nav-label">More</span></button>`);
    }
    document.body.appendChild(nav);

    const links = Array.from(nav.querySelectorAll('a'));
    function updateCurrent() {
      const matches = links.filter(link => pagePath(link.pathname) === path && !link.search.includes('action='));
      const screenRoute = document.querySelector('[data-mobile-section-route]')?.dataset.mobileSectionRoute;
      const current = matches.find(link => link.hash && link.hash === (screenRoute ?? location.hash))
        || matches.find(link => !link.hash);
      for (const link of links) {
        link.classList.toggle('active', link === current);
        if (link === current) link.setAttribute('aria-current', link.hash ? 'location' : 'page');
        else link.removeAttribute('aria-current');
      }
    }
    updateCurrent();
    window.addEventListener('hashchange', updateCurrent);
    window.addEventListener('ataman:screenchange', updateCurrent);

    const more = nav.querySelector('button');
    const toggle = document.querySelector('header :is(.mobile-nav-toggle, #mobileMenuBtn, .ct-mobile-menu-btn, #sidebarToggle)');
    if (toggle) {
      let openedFromMore = false;
      let opener;
      toggle.setAttribute('aria-controls', sidebar.id);
      toggle.setAttribute('aria-expanded', String(sidebar.matches('.open, .mobile-open')));
      more?.addEventListener('click', () => {
        openedFromMore = true;
        toggle.click();
      });
      new MutationObserver(() => {
        const open = sidebar.matches('.open, .mobile-open');
        const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
        more?.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-expanded', String(open));
        if (open && !wasOpen) {
          opener = openedFromMore ? more : toggle;
          const closeButtons = sidebar.querySelectorAll('.sidebar-close-btn, .ct-drawer-close-btn, .ad-drawer-close-btn, .drawer-close-btn');
          const close = Array.from(closeButtons).find(button => button.getClientRects().length);
          (close || sidebar.querySelector('a[href]'))?.focus({ preventScroll: true });
        } else if (!open && wasOpen) {
          openedFromMore = false;
          if (sidebar.contains(document.activeElement) || document.activeElement === document.body) {
            opener?.focus({ preventScroll: true });
          }
          opener = undefined;
        }
      }).observe(sidebar, { attributes: true, attributeFilter: ['class'] });
      if (more) document.body.classList.add('mobile-nav-ready');
    } else if (more) {
      more.hidden = true;
    }

    const adopt = links.find(link => link.search.includes('action=adopt'));
    if (adopt && pagePath(adopt.pathname) === path && typeof window.openAdoptTreeModal === 'function') {
      adopt.addEventListener('click', event => {
        event.preventDefault();
        window.openAdoptTreeModal();
      });
      if (params.get('action') === 'adopt') {
        const url = new URL(location.href);
        url.searchParams.delete('action');
        history.replaceState(history.state, '', url);
        window.openAdoptTreeModal();
      }
    }

    const alerts = nav.querySelector('#adm-nav-alerts');
    const sourceBadge = document.getElementById('notifBadge') || document.querySelector('.badge-pill');
    if (alerts && sourceBadge) {
      const badge = document.createElement('span');
      badge.className = 'ataman-bottom-nav-badge';
      alerts.querySelector('.ataman-bottom-nav-icon-wrap').appendChild(badge);
      const updateBadge = () => {
        const count = Number.parseInt(sourceBadge.textContent, 10) || 0;
        badge.hidden = count <= 0;
        badge.textContent = count > 99 ? '99+' : count;
      };
      updateBadge();
      new MutationObserver(updateBadge).observe(sourceBadge, { childList: true, characterData: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBottomNav);
  else initBottomNav();
  window.ATAMAN_BOTTOM_NAV = { init: initBottomNav };
})();

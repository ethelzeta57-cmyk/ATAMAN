/* Mobile screens reuse existing page sections and handlers. */
(function () {
  'use strict';

  const layouts = {
    'index.html': ['.portal-mobile-content', [
      ['Home', '#hero .hero-content > *'], ['Map', '#live-map'],
      ['Trees', '#species'], ['Updates', '#updates'],
      ['About', '#about'], ['Sectors', '#sectors'],
      ['Portals', '#roles'], ['How it works', '#how-it-works, .cta-banner, .portal-footer'],
      ['Program figures', '.hero-stats-bar'],
    ]],
    'caretaker-dashboard.html': ['.ct-body', [
      ['Home', '.role-page-intro, .ct-wallet-balance-card, #ctRewardsIncentivesSection, .ct-tree-stats'],
      ['Claims', '#ctAwaitingQueueSection'],
      ['Check', '.ct-mid-grid > .ct-card:nth-child(2)'],
      ['Wallet', '.ct-wallet-balance-card, #ctRewardsIncentivesSection'],
      ['Schedule', '.ct-bot-grid'],
      ['Zones & Map', '#ctZonePlotMatrixSection, .ct-mid-grid > .ct-card:first-child'],
      ['Profile', '#caretaker-profile'],
    ]],
    'adopter-dashboard.html': ['.ad-body', [
      ['Home', '#adPendingApprovalsBanner, .ad-overview-intro, .ad-stats-grid, .ad-home-allocation, .ad-overview-actions'],
      ['Adoptions', '#adAdoptedTreesSection'], ['Funding', '#adPoolAllocationSection'],
      ['Map', '.ad-mid-grid > .ad-card:first-child'],
      ['Health & activity', '.ad-mid-grid > .ad-card:nth-child(2), .ad-bot-grid'],
      ['Profile', '#adopter-profile'],
    ]],
    'my-trees.html': ['.ct-body', [
      ['Trees', '.tree-list-card, .filters-bar-inline .search-box-wrap'],
      ['Filters', '.filters-bar-inline > :not(.search-box-wrap)'],
      ['Summary', '.mytrees-stats-grid, .role-queue-callout'],
      ['Profile', '.tree-profile-panel'],
    ]],
    'caretaker-tree-map.html': ['.tree-map-container', [
      ['Map', '.map-wrapper-card'], ['Filters', '.map-controls-card'],
      ['Tree profile', '.selected-tree-panel'], ['Attention', '.summary-cards-grid, .attention-panel-card'],
    ]],
    'dashboard.html': ['.dash-body', [
      ['Overview', '.admin-overview'], ['Map & health', '.mid-grid'],
      ['Activity', '.bot-grid'], ['Quick actions', '.foot-grid'],
    ]],
    'admin-tree-map.html': ['.map-content-area', [
      ['Map', '.map-card-wrapper'], ['Filters', '.filters-panel'],
      ['Area summary', '.map-workspace-layout > :not(.map-card-wrapper)'],
    ]],
    'admin-trees.html': ['.content-area', [
      ['Registry', '.registry-mode-switcher-bar, .table-card'],
      ['Filters', '.table-filters-card'], ['Summary', '#summaryCardsGrid'],
    ]],
    'admin-adopters.html': ['.content-container', [
      ['Directory', '.table-card'], ['Filters', '.filter-card'], ['Summary', '.summary-cards-grid'],
    ]],
    'admin-caretakers.html': ['.content-container', [
      ['Directory', '#viewDirectorySection > .table-card'],
      ['Filters', '#viewDirectorySection > .filter-card'],
      ['Summary', '#viewDirectorySection > .summary-cards-grid'],
      ['Queue', '#viewQueueSection'],
    ]],
    'admin-users.html': ['.page-body', [
      ['Users', '.table-card, #bulkActionBar'], ['Filters', '.filter-toolbar'],
      ['Summary', '.user-summary-grid'], ['Audit log', '#activityLogSection'],
    ]],
    'admin-notifications.html': ['.page-body', [
      ['Inbox', '.notif-feed-container'], ['Filters', '.notif-controls-card'],
      ['Summary', '.notif-summary-grid'], ['History', '.notif-history-section'],
    ]],
    'admin-system-logs.html': ['.page-body', [
      ['Logs', '.logs-nav-tabs, #logTableSection, #logTimelineSection'],
      ['Filters', '.filter-toolbar'], ['Summary', '.summary-cards-grid'],
    ]],
    'admin-analytics.html': ['.page-body', [
      ['Overview', '#secKPI'], ['Health', '#secHealth, #secSurvival, #secCritical'],
      ['Monitoring', '#secCaretakers, #secMonitoring, #secMaintenance'],
      ['Areas & species', '#secGeo, #secSpecies'], ['Adoption & growth', '#secAdopters, #secGrowth'],
      ['Insights', '#secInsights, #secPrograms'],
    ]],
    'admin-reports.html': ['.content-container', [
      ['Overview', '#secOverview'], ['Filters', '.filter-card'],
      ['Health & species', '#secHealth, #secSpecies'],
      ['Fieldwork', '#secCaretakers, #secMonitoring, #secCritical'],
      ['Impact', '#secAdopters, #secAllDashboards'], ['Recent reports', '#secRecentReports'],
    ]],
    'admin-impact.html': ['.page-body', [
      ['Summary', '#secImpactSummary'], ['Survival', '#secSurvivalImpact'],
      ['Planting', '#secPlantingProgress, #secGeoImpact'],
      ['Community', '#secCommunityAdopter'], ['Species & maintenance', '#secSpeciesMaint'],
      ['Projects', '#secProjectsProblems'], ['Stories', '#secStories'],
    ]],
    'admin-content.html': ['.page-body', []],
    'admin-settings.html': ['.page-body', []],
  };

  function pagePath(pathname) {
    return pathname.toLowerCase().replace(/\/$/, '').replace(/\.html$/, '') || '/index';
  }

  function setup() {
    const path = pagePath(location.pathname);
    const filename = path.split('/').pop() + '.html';
    const layout = layouts[filename];
    if (!layout) return;
    const [selector, screens] = layout;
    const content = document.querySelector(selector);
    const header = document.querySelector('header:is(.portal-nav, .dash-header, .top-navbar, .topbar, .page-header, .ad-header, .ct-header, .ct-navbar)');
    if (!content || !header || content.parentElement !== header.parentElement) return;

    const mobile = matchMedia('(max-width: 768px), (max-width: 1024px) and (max-height: 600px) and (pointer: coarse)');
    const shell = content.parentElement;
    const regions = screens.map(([, query]) => [...content.querySelectorAll(query)]);
    const queueRequested = filename === 'admin-caretakers.html' &&
      (new URLSearchParams(location.search).get('view') === 'queue' || location.hash === '#queue');
    let current = queueRequested ? 3 : 0;
    let controls;
    let select;
    let moveTreeActions;
    const buttons = [];
    const allRegions = new Set(regions.flat());
    const isPublic = header.classList.contains('portal-nav');
    const caretakerBalanceCard = content.querySelector('.ct-wallet-balance-card');
    const caretakerProfile = content.querySelector('#caretaker-profile');
    const adopterProfile = content.querySelector('#adopter-profile');
    const adopterActions = content.querySelector('.ad-overview-actions');
    const adopterActionsHeader = adopterActions?.parentElement;
    const adopterOverview = adopterActions?.closest('.ad-overview-panel');
    const adopterShortcuts = adopterOverview?.querySelectorAll('[data-mobile-section-link]');
    const queueFilterToggle = content.querySelector('.ct-queue-filter-toggle');
    queueFilterToggle?.addEventListener('click', () => {
      const open = queueFilterToggle.getAttribute('aria-expanded') === 'true';
      queueFilterToggle.setAttribute('aria-expanded', String(!open));
    });
    shell.classList.add(isPublic ? 'mobile-public-shell' : 'mobile-app-shell');
    content.classList.add('mobile-screen-content');
    header.classList.add('mobile-screen-header');
    if (!isPublic && (filename.startsWith('admin-') || filename === 'dashboard.html')) {
      const actions = header.querySelector('.nav-actions-group, .topbar-actions, .header-right, .header-actions');
      if (actions?.childElementCount) {
        actions.classList.add('mobile-screen-actions');
        const button = document.createElement('button');
        button.className = 'mobile-screen-actions-toggle';
        button.type = 'button';
        button.textContent = 'Actions';
        button.setAttribute('aria-expanded', 'false');
        actions.id ||= 'mobile-header-actions';
        button.setAttribute('aria-controls', actions.id);
        function setActions(open) {
          header.classList.toggle('mobile-actions-open', open);
          button.setAttribute('aria-expanded', String(open));
        }
        button.addEventListener('click', () => setActions(!header.classList.contains('mobile-actions-open')));
        document.addEventListener('click', event => {
          if (mobile.matches && !header.contains(event.target)) setActions(false);
        });
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape' && header.classList.contains('mobile-actions-open')) {
            setActions(false);
            button.focus();
          }
        });
        actions.before(button);
        if (filename === 'admin-trees.html') {
          const mainButtons = [...header.querySelectorAll('.nav-title-group :is(#btnAddTree, #btnExistingTree, #btnHeldPaymentsQueue)')];
          const positions = mainButtons.map(control => {
            const placeholder = document.createComment('Tree registry header action');
            control.before(placeholder);
            return placeholder;
          });
          moveTreeActions = () => {
            if (mobile.matches) actions.prepend(...mainButtons);
            else mainButtons.forEach((control, index) => positions[index].after(control));
          };
        }
      }
    }

    function show(index, force = false) {
      if (!mobile.matches || !regions[index]?.length || (current === index && !force)) return;
      current = index;
      if (filename === 'admin-caretakers.html' &&
          document.getElementById('tabViewQueue')?.classList.contains('active') !== (index === 3)) {
        window.switchAdminCaretakersView?.(index === 3 ? 'queue' : 'directory');
      }
      for (const region of allRegions) {
        region.classList.toggle('mobile-screen-inactive', !regions[index].includes(region));
      }
      if (caretakerBalanceCard && controls) {
        const insideWallet = index === 0;
        const currentSlot = insideWallet ? caretakerBalanceCard.lastElementChild : content.previousElementSibling;
        if (currentSlot !== controls) {
          const focused = controls.contains(document.activeElement) ? document.activeElement : null;
          if (insideWallet) caretakerBalanceCard.append(controls);
          else content.before(controls);
          focused?.focus({ preventScroll: true });
        }
      }
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      if (select) select.value = index > 3 ? String(index) : '-1';
      content.scrollTop = 0;
      content.dataset.mobileScreen = String(index);
      if (filename === 'caretaker-dashboard.html' || filename === 'adopter-dashboard.html') {
        const route = filename === 'caretaker-dashboard.html' ? '#caretaker-wallet' : '#adopterMap';
        content.dataset.mobileSectionRoute = regions[index].includes(caretakerProfile) ? '#caretaker-profile'
          : (adopterProfile && regions[index].includes(adopterProfile)) ? '#adopter-profile'
          : index === 3 ? route : '';
        window.dispatchEvent(new Event('ataman:screenchange'));
      }
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }

    function reveal(target) {
      if (!mobile.matches || !(target instanceof Element)) return false;
      if (isPublic && target.id === 'hero') {
        show(0);
        return true;
      }
      const contains = region => region === target || region.contains(target);
      if (regions[current]?.some(contains)) return true;
      const index = regions.findIndex(group => group.some(contains));
      if (index < 0) return false;
      show(index);
      return true;
    }

    if (filename !== 'adopter-dashboard.html' && regions.filter(group => group.length).length > 1) {
      controls = document.createElement('nav');
      controls.className = 'mobile-screen-switcher';
      controls.setAttribute('aria-label', 'Page sections');
      screens.forEach(([label], index) => {
        const inTabRow = caretakerBalanceCard
          ? index !== 0 && index !== 3 && !regions[index].includes(caretakerProfile)
          : index < 4;
        if (!regions[index].length || !inTabRow) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.dataset.screen = label.toLowerCase().replace(/[^a-z]+/g, "-");
        button.addEventListener('click', () => show(index));
        buttons[index] = button;
        controls.append(button);
      });
      if (!caretakerBalanceCard && regions.slice(4).some(group => group.length)) {
        select = document.createElement('select');
        select.className = 'mobile-screen-picker';
        select.setAttribute('aria-label', 'All page sections');
        const prompt = new Option('More', '-1');
        prompt.disabled = true;
        select.add(prompt);
        screens.slice(4).forEach(([label], offset) => {
          const index = offset + 4;
          if (regions[index].length) select.add(new Option(label, String(index)));
        });
        select.addEventListener('change', () => show(Number(select.value)));
        controls.append(select);
      }
      content.before(controls);
    }

    function revealHash() {
      const target = document.getElementById(location.hash.slice(1));
      if (filename === 'caretaker-dashboard.html' && location.hash === '#caretaker-wallet') show(3);
      else if (target) reveal(target);
      else if (!location.hash) show(0);
    }

    document.addEventListener('click', event => {
      if (!mobile.matches) return;
      const link = event.target.closest('a[href]');
      if (!link || link.origin !== location.origin || pagePath(link.pathname) !== path) return;
      const shortcut = link.hasAttribute('data-mobile-section-link');
      if (shortcut && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
      const samePageHome = link.closest('.ataman-bottom-nav') && !link.hash && !link.search;
      if (!link.hash && !samePageHome) return;
      const wallet = filename === 'caretaker-dashboard.html' && link.hash === '#caretaker-wallet';
      const target = document.getElementById(link.hash.slice(1));
      if (wallet || samePageHome) show(wallet ? 3 : 0, true);
      else if (!reveal(target)) return;
      if (shortcut || link.closest('.ataman-bottom-nav') || isPublic) {
        event.preventDefault();
        if (location.hash !== link.hash) {
          history.pushState(history.state, '', location.pathname + location.search + link.hash);
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
        content.scrollTop = 0;
        if (shortcut) target.focus({ preventScroll: true });
      }
    }, true);
    if (filename === 'my-trees.html') {
      document.getElementById('panelCloseBtn')?.addEventListener('click', () => {
        if (mobile.matches) {
          show(0);
          content.querySelector('.selected-row .btn-row-action')?.focus({ preventScroll: true });
        }
      });
    }

    function enable() {
      moveTreeActions?.();
      if (adopterOverview) {
        const actionsParent = mobile.matches ? adopterOverview : adopterActionsHeader;
        if (adopterActions.parentElement !== actionsParent) actionsParent.append(adopterActions);
        for (const shortcut of adopterShortcuts) shortcut.hidden = !mobile.matches;
      }
      if (mobile.matches) {
        show(current, true);
        if (location.hash) revealHash();
      } else {
        for (const region of allRegions) region.classList.remove('mobile-screen-inactive');
        delete content.dataset.mobileScreen;
        delete content.dataset.mobileSectionRoute;
      }
    }
    enable();
    mobile.addEventListener('change', enable);
    window.addEventListener('hashchange', revealHash);
    window.ATAMAN_MOBILE_SCREENS = { reveal };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();

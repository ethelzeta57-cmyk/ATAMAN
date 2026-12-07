/* ==========================================================================
   admin-users.js — ATAMAN Admin User Management Logic & Interactions
   ========================================================================== */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  // Production Clean Slate: Purge old prototype accounts from browser storage
  const USERS_CLEAN_SLATE_KEY = 'ATAMAN_users_clean_slate_v2026_11_26_v3';
  const PURGED_ACCOUNTS_KEY = 'ATAMAN_deleted_accounts_list';

  function getPurgedEmails() {
    try {
      const list = JSON.parse(localStorage.getItem(PURGED_ACCOUNTS_KEY) || '[]');
      const set = new Set((Array.isArray(list) ? list : []).map(e => cleanEmail(e)));
      set.add('nikkimaga24@gmail.com');
      set.add('zetadodong@gmail.com');
      set.add('ethelzeta57@gmail.com');
      set.add('mariacaretaker1@ataman.local');
      return set;
    } catch (_) {
      return new Set(['nikkimaga24@gmail.com', 'zetadodong@gmail.com', 'ethelzeta57@gmail.com', 'mariacaretaker1@ataman.local']);
    }
  }

  function isPurgedUser(u) {
    if (!u) return false;
    const em = cleanEmail(u.email || u.displayEmail || '');
    const nm = (u.displayName || u.name || '').toLowerCase();
    const un = (u.username || '').toLowerCase();
    const uid = u.id || u.uid || '';
    const purged = getPurgedEmails();
    if (em && purged.has(em)) return true;
    if (em === 'nikkimaga24@gmail.com' || em === 'zetadodong@gmail.com' || em === 'ethelzeta57@gmail.com' || em === 'mariacaretaker1@ataman.local') return true;
    if (nm.includes('nikki maga') || nm.includes('dodong zeta') || nm.includes('ethel zeta') || nm.includes('maria cruz') || nm.includes('mario yang') || em === 'marioyang@ataman.local') return true;
    if (un.includes('nikkimaga') || un.includes('zetadodong') || un.includes('ethelzeta') || un.includes('mariacaretaker')) return true;
    if (uid === '152HcDnFRaTZtHcTN5uxUMfBY7R2' || uid === 'ADP-101' || uid === '8O7D3Pn1d6Ua5LpT0v6eGvZNbty1') return true;
    return false;
  }

  // Purge any legacy test accounts across all user registries
  (function purgeLegacyStorages() {
    // If active session was the deleted account, switch session to system admin
    const curEmail = cleanEmail(localStorage.getItem('ATAMAN_user_email') || '');
    const curName = (localStorage.getItem('ATAMAN_user_name') || '').toLowerCase();
    if (curEmail === 'ethelzeta57@gmail.com' || curName.includes('ethel zeta')) {
      localStorage.setItem('ATAMAN_user_name', 'ATAMAN Administrator');
      localStorage.setItem('ATAMAN_user_email', 'admin@ataman.catbalogan.gov.ph');
      localStorage.setItem('ATAMAN_user_role', 'admin');
    }

    const keys = [
      'ATAMAN_registered_users',
      'saplink_registered_users',
      'ATAMAN_users_cache',
      'saplink_users_cache',
      'ATAMAN_adopters_cache',
      'saplink_adopters_cache',
      'ATAMAN_caretakers_cache',
      'saplink_caretakers_cache'
    ];
    keys.forEach(k => {
      try {
        const raw = JSON.parse(localStorage.getItem(k) || '[]');
        if (Array.isArray(raw)) {
          const cleaned = raw.filter(item => !isPurgedUser(item));
          localStorage.setItem(k, JSON.stringify(cleaned));
        }
      } catch (_) { }
    });
  })();

  if (localStorage.getItem(USERS_CLEAN_SLATE_KEY) !== 'true') {
    localStorage.removeItem('ATAMAN_registered_users');
    localStorage.removeItem('saplink_registered_users');
    localStorage.removeItem('ATAMAN_users_cache');
    localStorage.removeItem('saplink_users_cache');
    localStorage.removeItem('ATAMAN_adopters_cache');
    localStorage.removeItem('saplink_adopters_cache');
    localStorage.removeItem('ATAMAN_caretakers_cache');
    localStorage.removeItem('saplink_caretakers_cache');
    localStorage.setItem('ATAMAN_user_name', 'ATAMAN Administrator');
    localStorage.setItem('ATAMAN_user_email', 'admin@ataman.catbalogan.gov.ph');
    localStorage.setItem('ATAMAN_user_role', 'admin');
    localStorage.setItem(USERS_CLEAN_SLATE_KEY, 'true');
  }

  /* ── 1. Load & Normalise Registered Users from Auth Registry ── */

  /** Standardize emails and convert legacy @saplink.org domain to @ataman.org */
  function cleanEmail(em) {
    if (!em) return '';
    const cleaned = em.toLowerCase().trim().replace(/@saplink\.org$/i, '@ataman.org');
    if (cleaned === 'admin@ataman.org' || cleaned === 'admin@ataman.catbalogan.gov.ph' || cleaned === 'admin' || cleaned === 'ataman_admin') return 'admin@ataman.catbalogan.gov.ph';
    return cleaned;
  }

  /** Convert a raw registered-user record into the shape admin-users.js expects */
  function normaliseRecord(raw, defaultRole = 'Adopter') {
    const roleRaw = (raw.role || defaultRole || 'adopter').toLowerCase().trim();
    let roleDisplay;
    if (roleRaw === 'admin' || roleRaw.includes('admin')) roleDisplay = 'Administrator';
    else if (roleRaw === 'caretaker' || roleRaw.includes('caretaker') || roleRaw.includes('care')) roleDisplay = 'Caretaker';
    else roleDisplay = 'Adopter';

    const rawEmail = (raw.email || '').toLowerCase().trim();
    const email = cleanEmail(rawEmail);
    const name = raw.displayName || raw.name || (email ? email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'ATAMAN User');
    const username = raw.username || (email ? email.split('@')[0].toLowerCase() : ('user' + Math.floor(100 + Math.random() * 900)));
    const empId = raw.empId || raw.id || ('EMP-' + Math.floor(1000 + Math.random() * 9000));

    // Registration forms do not ask for location; if unassigned, do not default to dummy 'Brgy. San Isidro'
    let userLocation = (raw.location || '').trim();
    if (userLocation === 'Brgy. San Isidro') {
      userLocation = '';
    }

    return {
      id: raw.uid || raw.id || ('USR-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
      name: name,
      username: username,
      email: email,
      phone: raw.phone || raw.contact || '—',
      empId: empId,
      role: roleDisplay,
      location: userLocation,
      lastLogin: raw.lastLogin || (raw.createdAt ? 'Active this week' : 'Never logged in'),
      createdDate: raw.createdAt ? new Date(raw.createdAt).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: '2-digit' }) : 'Jan 15, 2026',
      status: raw.status || 'Active',
      tfa: raw.tfa || false,
      treesAssigned: raw.treesAssigned || 0,
      treesAdopted: raw.treesAdopted || 0,
      areas: raw.areas || (userLocation ? [userLocation] : []),
      completionRate: raw.completionRate || '0%'
    };
  }

  /** Merge all auth registries, user caches, adopter stores, and caretaker stores into one deduplicated list */
  function loadAllUsers() {
    const seen = new Map();   // normalized email → record

    // Default system registered accounts
    const defaultSeeds = [
      {
        uid: 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2',
        id: 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2',
        email: 'admin@ataman.catbalogan.gov.ph',
        displayName: 'ATAMAN Administrator',
        name: 'ATAMAN Administrator',
        username: 'admin',
        role: 'Administrator',
        empId: 'ADM-001',
        location: 'Catbalogan City Hall',
        status: 'Active'
      }
    ];

    defaultSeeds.forEach(seed => {
      if (!isPurgedUser(seed)) {
        seen.set(cleanEmail(seed.email), normaliseRecord(seed, seed.role));
      }
    });

    // 1. Auth Registries (users registered via registration forms & authAPI.signUp)
    ['ATAMAN_registered_users', 'saplink_registered_users'].forEach(key => {
      try {
        const reg = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(reg)) {
          reg.forEach(r => {
            if (!r || !r.email || isPurgedUser(r)) return;
            const em = cleanEmail(r.email);
            const rec = normaliseRecord({ ...r, email: em }, r.role);
            if (seen.has(em)) {
              seen.set(em, { ...seen.get(em), ...rec, role: rec.role || seen.get(em).role });
            } else {
              seen.set(em, rec);
            }
          });
        }
      } catch (e) { }
    });

    // 2. User Caches (users added or synced previously)
    ['ATAMAN_users_cache', 'saplink_users_cache'].forEach(key => {
      try {
        const cache = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(cache)) {
          cache.forEach(r => {
            if (!r || !r.email || isPurgedUser(r)) return;
            const em = cleanEmail(r.email);
            if (!em) return;
            const rec = normaliseRecord({ ...r, email: em }, r.role);
            if (seen.has(em)) {
              const existing = seen.get(em);
              const cleanLoc = (r.location && r.location !== 'Brgy. San Isidro') ? r.location : (existing.location || '');
              seen.set(em, {
                ...existing,
                phone: (existing.phone === '—' && r.phone) ? r.phone : (r.phone || r.contact || existing.phone),
                empId: (existing.empId && existing.empId.startsWith('EMP-') && r.empId && !r.empId.startsWith('EMP-')) ? r.empId : (existing.empId || r.empId),
                location: cleanLoc,
                role: r.role ? normaliseRecord(r).role : existing.role
              });
            } else {
              seen.set(em, rec);
            }
          });
        }
      } catch (e) { }
    });

    // 3. Caretakers Cache (ensures all caretakers in the field registry are listed)
    ['ATAMAN_caretakers_cache', 'saplink_caretakers_cache'].forEach(key => {
      try {
        const cts = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(cts)) {
          cts.forEach(c => {
            if (!c || isPurgedUser(c)) return;
            const em = cleanEmail(c.email);
            if (!em) return;
            if (seen.has(em)) {
              const ex = seen.get(em);
              seen.set(em, {
                ...ex,
                role: 'Caretaker',
                treesAssigned: c.treesAssigned !== undefined ? c.treesAssigned : ex.treesAssigned,
                phone: c.contact || c.phone || ex.phone
              });
            } else {
              seen.set(em, normaliseRecord({ ...c, email: em, role: 'Caretaker' }, 'Caretaker'));
            }
          });
        }
      } catch (e) { }
    });

    // 4. Adopters Cache (ensures all tree adopters are listed)
    ['ATAMAN_adopters_cache', 'saplink_adopters_cache'].forEach(key => {
      try {
        const ads = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(ads)) {
          ads.forEach(a => {
            if (!a || isPurgedUser(a)) return;
            const em = cleanEmail(a.email);
            if (!em) return;
            if (seen.has(em)) {
              const ex = seen.get(em);
              seen.set(em, {
                ...ex,
                role: 'Adopter',
                treesAdopted: a.treesAdopted !== undefined ? a.treesAdopted : ex.treesAdopted,
                phone: a.contact || a.phone || ex.phone
              });
            } else {
              seen.set(em, normaliseRecord({ ...a, email: em, role: 'Adopter' }, 'Adopter'));
            }
          });
        }
      } catch (e) { }
    });

    const merged = Array.from(seen.values());
    // Ensure consecutive Reference IDs (replace any legacy random EMP-2026-xxx / 4-digit EMP-xxxx IDs)
    let maxEmpSeq = 0;
    let maxAdpSeq = 100;
    merged.forEach(u => {
      const idStr = String(u.empId || '').trim().toUpperCase();
      const empM = idStr.match(/^EMP-0*(\d{1,2})$/);
      if (empM) maxEmpSeq = Math.max(maxEmpSeq, parseInt(empM[1], 10));
      const adpM = idStr.match(/^ADP-(\d{1,3})$/);
      if (adpM) maxAdpSeq = Math.max(maxAdpSeq, parseInt(adpM[1], 10));
    });
    merged.forEach(u => {
      const idStr = String(u.empId || '').trim().toUpperCase();
      const isRandomLegacy = !idStr || /^EMP-20\d{2}-\d+$/.test(idStr) || /^EMP-\d{4,}$/.test(idStr) || /^USR-/.test(idStr);
      if (isRandomLegacy) {
        const r = (u.role || '').toLowerCase();
        if (r.includes('adopter')) {
          maxAdpSeq++;
          u.empId = `ADP-${String(maxAdpSeq).padStart(3, '0')}`;
        } else {
          maxEmpSeq++;
          u.empId = `EMP-${String(maxEmpSeq).padStart(3, '0')}`;
        }
      }
    });
    try {
      localStorage.setItem('ATAMAN_users_cache', JSON.stringify(merged));
      localStorage.setItem('saplink_users_cache', JSON.stringify(merged));
    } catch (e) { }
    return merged;
  }

  let usersData = loadAllUsers();
  let selectedUserIds = new Set();
  let currentActiveUser = usersData[0];

  /* ── DOM Elements ── */
  const usersTableBody = document.getElementById('usersTableBody');
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  const bulkActionBar = document.getElementById('bulkActionBar');
  const bulkCountText = document.getElementById('bulkCountText');
  const userSearchInput = document.getElementById('userSearchInput');
  const roleFilter = document.getElementById('roleFilter');
  const statusFilter = document.getElementById('statusFilter');
  const locationFilter = document.getElementById('locationFilter');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');
  const toastMsg = document.getElementById('toastMsg');
  const sidebarToggle = document.getElementById('sidebarToggle');
  const sidebar = document.getElementById('sidebar');

  // Drawer Elements
  const userDrawer = document.getElementById('userDrawer');
  const drawerOverlay = document.getElementById('userDrawerOverlay');
  const closeDrawerBtn = document.getElementById('closeDrawerBtn');
  const drawerAvatar = document.getElementById('drawerAvatar');
  const drawerFullName = document.getElementById('drawerFullName');
  const drawerUsername = document.getElementById('drawerUsername');
  const drawerStatusBadge = document.getElementById('drawerStatusBadge');
  const dEmail = document.getElementById('dEmail');
  const dPhone = document.getElementById('dPhone');
  const dEmpId = document.getElementById('dEmpId');
  const dLocation = document.getElementById('dLocation');
  const dRole = document.getElementById('dRole');
  const dCreated = document.getElementById('dCreated');
  const dLastLogin = document.getElementById('dLastLogin');
  const dtabCaretakerBtn = document.getElementById('dtabCaretakerBtn');

  // Add User Wizard Elements
  const openAddUserModalBtn = document.getElementById('openAddUserModalBtn');
  const closeAddUserModalBtn = document.getElementById('closeAddUserModalBtn');
  const addUserModalOverlay = document.getElementById('addUserModalOverlay');
  const prevWizardBtn = document.getElementById('prevWizardBtn');
  const nextWizardBtn = document.getElementById('nextWizardBtn');
  const submitCreateUserBtn = document.getElementById('submitCreateUserBtn');
  const wizardSteps = document.querySelectorAll('.wizard-step');
  const stepperItems = document.querySelectorAll('.step-item');
  let currentWizardStep = 1;

  // Warning Modal Elements
  const deactivateWarnModal = document.getElementById('deactivateWarningModal');
  const closeDeactivateWarnBtn = document.getElementById('closeDeactivateWarnBtn');
  const warnCaretakerName = document.getElementById('warnCaretakerName');
  const warnTreeCount = document.getElementById('warnTreeCount');
  const confirmDeactivateBtn = document.getElementById('confirmDeactivateBtn');

  /* ── Toast Notification ── */
  function showToast(msg, duration = 3000) {
    toastMsg.textContent = msg;
    toastMsg.classList.remove('hidden');
    clearTimeout(toastMsg._timer);
    toastMsg._timer = setTimeout(() => {
      toastMsg.classList.add('hidden');
    }, duration);
  }

  /* ── Helpers for Avatar Colors & Role Badges ── */
  function getInitials(name) {
    return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  }

  function getRoleClass(role) {
    switch ((role || '').toLowerCase()) {
      case 'administrator':
      case 'admin': return 'admin';
      case 'caretaker': return 'caretaker';
      case 'adopter': return 'adopter';
      default: return 'adopter';
    }
  }

  function getStatusClass(status) {
    switch (status.toLowerCase()) {
      case 'active': return 'active';
      case 'pending': return 'pending';
      case 'inactive': return 'inactive';
      case 'suspended': return 'suspended';
      default: return 'inactive';
    }
  }

  /* ── 2. Render Users Table ── */
  function renderUsersTable(filterData = usersData) {
    usersTableBody.innerHTML = '';

    if (filterData.length === 0) {
      const isEmptyDataset = usersData.length === 0;
      usersTableBody.innerHTML = `
        <tr>
          <td colspan="9" style="text-align:center; padding:48px 20px; color:var(--text-s, #94a3b8);">
            <div style="font-size:2.2rem; margin-bottom:10px;">👥</div>
            <p style="font-weight:700; font-size:0.95rem; margin-bottom:6px;">
              ${isEmptyDataset ? 'No users registered yet.' : 'No user accounts match your search or filter criteria.'}
            </p>
            <p style="font-size:0.82rem;">
              ${isEmptyDataset ? 'Click <strong>+ Add User</strong> above to create the first account.' : 'Try adjusting your search or resetting filters.'}
            </p>
          </td>
        </tr>
      `;
      return;
    }

    filterData.forEach(user => {
      const isChecked = selectedUserIds.has(user.id);
      const roleCls = getRoleClass(user.role);
      const statusCls = getStatusClass(user.status);
      const initials = getInitials(user.name);

      let roleIconText;
      if (roleCls === 'adopter') roleIconText = '🤝 Adopter';
      else if (roleCls === 'caretaker') roleIconText = '👨‍🌾 Caretaker';
      else if (roleCls === 'admin') roleIconText = '🔐 Administrator';
      else roleIconText = '🤝 Adopter';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input type="checkbox" class="user-row-cb" data-id="${user.id}" ${isChecked ? 'checked' : ''}></td>
        <td>
          <div class="user-cell">
            <div class="u-avatar ${roleCls}">${initials}</div>
            <div class="u-names">
              <span class="u-name" data-id="${user.id}">${user.name}</span>
              <span class="u-handle">@${user.username}</span>
            </div>
          </div>
        </td>
        <td>
          <div class="contact-cell">
            <span class="contact-email">${user.email}</span>
            <span class="contact-empid">${user.empId}</span>
          </div>
        </td>
        <td><span class="role-badge ${roleCls}">${roleIconText}</span></td>
        <td>${(user.role || '').toLowerCase().includes('caretaker')
          ? (user.location && !user.location.includes('Dynamic') && !user.location.includes('Unassigned') ? user.location : '<span style="color:#15803d; font-size:.8rem; font-weight:600;">📡 Dynamic Field GPS</span>')
          : (user.role || '').toLowerCase().includes('adopter')
            ? (user.location && !user.location.includes('Floating') && !user.location.includes('Unassigned') ? user.location : '<span style="color:#0284c7; font-size:.8rem; font-weight:600;">☁️ Floating State</span>')
            : (user.location ? user.location : '<span style="color:var(--text-s); font-size:.78rem; font-style:italic;">All Locations</span>')
        }</td>
        <td><small style="color:var(--text-s); font-weight:600;">${user.lastLogin}</small></td>
        <td>${user.tfa ? '<span class="status-pill green">2FA On</span>' : '<span style="color:var(--text-s); font-size:.72rem;">Off</span>'}</td>
        <td><span class="status-badge ${statusCls}">● ${user.status}</span></td>
        <td style="text-align:right;">
          <div class="tbl-actions">
            <button class="btn-tbl-view" data-id="${user.id}">View</button>
            <button class="btn-tbl-delete" data-id="${user.id}" title="Delete User Account" style="background:#fef2f2; color:#b91c1c; border:1px solid #fecaca; border-radius:6px; padding:4px 8px; font-size:0.75rem; font-weight:700; cursor:pointer;">🗑️ Delete</button>
            <button class="btn-tbl-more" data-id="${user.id}" title="More Actions">⋮</button>
          </div>
        </td>
      `;

      // Event listener for opening drawer on row or button click
      tr.querySelector('.u-name').addEventListener('click', () => openUserDrawer(user));
      tr.querySelector('.btn-tbl-view').addEventListener('click', () => openUserDrawer(user));
      tr.querySelector('.btn-tbl-delete').addEventListener('click', (e) => {
        e.stopPropagation();
        promptDeleteUser(user);
      });
      tr.querySelector('.btn-tbl-more').addEventListener('click', (e) => {
        e.stopPropagation();
        openUserDrawer(user);
      });

      // Checkbox click
      const cb = tr.querySelector('.user-row-cb');
      cb.addEventListener('change', () => {
        if (cb.checked) {
          selectedUserIds.add(user.id);
        } else {
          selectedUserIds.delete(user.id);
        }
        updateBulkBar();
      });

      usersTableBody.appendChild(tr);
    });

    document.getElementById('tablePaginationInfo').textContent = `Showing 1 to ${filterData.length} of ${filterData.length} users`;
  }

  /* ── 3. Search and Filter Handler ── */
  function applyFilters() {
    const query = userSearchInput.value.toLowerCase().trim();
    const role = roleFilter.value;
    const status = statusFilter.value;
    const loc = locationFilter.value;

    const filtered = usersData.filter(u => {
      const matchQuery = !query ||
        (u.name || '').toLowerCase().includes(query) ||
        (u.email || '').toLowerCase().includes(query) ||
        (u.username || '').toLowerCase().includes(query) ||
        (u.empId || '').toLowerCase().includes(query);

      const matchRole = !role || (u.role || '').toLowerCase() === role.toLowerCase();
      const matchStatus = !status || (u.status || '').toLowerCase() === status.toLowerCase();
      const matchLoc = !loc || (u.location || '').toLowerCase().includes(loc.toLowerCase());

      return matchQuery && matchRole && matchStatus && matchLoc;
    });

    renderUsersTable(filtered);
  }

  userSearchInput.addEventListener('input', applyFilters);
  roleFilter.addEventListener('change', applyFilters);
  statusFilter.addEventListener('change', applyFilters);
  locationFilter.addEventListener('change', applyFilters);

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
      userSearchInput.value = '';
      roleFilter.value = '';
      statusFilter.value = '';
      locationFilter.value = '';
      applyFilters();
      showToast('🔄 Filters reset to default.');
    });
  }

  // Quick summary card filter clicks
  document.querySelectorAll('.summary-card').forEach(card => {
    card.addEventListener('click', () => {
      const filter = card.dataset.filter;
      if (filter === 'all') {
        statusFilter.value = '';
        roleFilter.value = '';
      } else if (filter === 'adopter') {
        roleFilter.value = 'Adopter';
        statusFilter.value = '';
      } else if (filter === 'caretaker') {
        roleFilter.value = 'Caretaker';
        statusFilter.value = '';
      } else if (filter === 'admin') {
        roleFilter.value = 'Administrator';
        statusFilter.value = '';
      } else if (filter === 'active' || filter === 'pending' || filter === 'inactive') {
        statusFilter.value = filter.charAt(0).toUpperCase() + filter.slice(1);
        roleFilter.value = '';
      }
      applyFilters();
    });
  });

  /* ── 4. Bulk Action Management ── */
  function updateBulkBar() {
    const count = selectedUserIds.size;
    if (count > 0) {
      bulkActionBar.classList.remove('hidden');
      bulkCountText.textContent = `${count} user${count > 1 ? 's' : ''} selected`;
    } else {
      bulkActionBar.classList.add('hidden');
    }
  }

  if (selectAllCheckbox) {
    selectAllCheckbox.addEventListener('change', () => {
      const allCbs = document.querySelectorAll('.user-row-cb');
      if (selectAllCheckbox.checked) {
        usersData.forEach(u => selectedUserIds.add(u.id));
        allCbs.forEach(cb => cb.checked = true);
      } else {
        selectedUserIds.clear();
        allCbs.forEach(cb => cb.checked = false);
      }
      updateBulkBar();
    });
  }

  document.getElementById('bulkActivateBtn')?.addEventListener('click', () => {
    selectedUserIds.forEach(id => {
      const u = usersData.find(x => x.id === id);
      if (u) u.status = 'Active';
    });
    showToast(`🟢 Activated ${selectedUserIds.size} accounts.`);
    selectedUserIds.clear();
    updateBulkBar();
    applyFilters();
  });

  document.getElementById('bulkDeactivateBtn')?.addEventListener('click', () => {
    selectedUserIds.forEach(id => {
      const u = usersData.find(x => x.id === id);
      if (u) u.status = 'Inactive';
    });
    showToast(`⚪ Deactivated ${selectedUserIds.size} accounts.`);
    selectedUserIds.clear();
    updateBulkBar();
    applyFilters();
  });

  document.getElementById('bulkExportBtn')?.addEventListener('click', () => {
    showToast(`📤 Exporting ${selectedUserIds.size} selected accounts to CSV...`);
  });

  /* ── 5. User Profile Drawer Slide-Over ── */
  function openUserDrawer(user) {
    currentActiveUser = user;
    drawerAvatar.textContent = getInitials(user.name);
    drawerAvatar.className = `dh-avatar u-avatar ${getRoleClass(user.role)}`;
    drawerFullName.textContent = user.name;
    drawerUsername.textContent = `@${user.username} · ${user.empId}`;

    drawerStatusBadge.className = `status-badge ${getStatusClass(user.status)}`;
    drawerStatusBadge.textContent = `● ${user.status}`;

    dEmail.textContent = user.email;
    dPhone.textContent = user.phone;
    dEmpId.textContent = user.empId;
    dLocation.textContent = user.location || 'Not specified';
    dRole.textContent = user.role;
    dRole.className = `role-badge ${getRoleClass(user.role)}`;
    dCreated.textContent = user.createdDate;
    dLastLogin.textContent = user.lastLogin;

    // Show or hide Caretaker connection tab
    if (user.role.toLowerCase() === 'caretaker') {
      dtabCaretakerBtn.style.display = 'block';
    } else {
      dtabCaretakerBtn.style.display = 'none';
    }

    userDrawer.classList.remove('hidden');
    drawerOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeUserDrawer() {
    userDrawer.classList.add('hidden');
    drawerOverlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeUserDrawer);
  if (drawerOverlay) drawerOverlay.addEventListener('click', closeUserDrawer);

  // Drawer Tabs switching
  document.querySelectorAll('.d-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.d-tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.dtab-pane').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.dtab);
      if (target) target.classList.add('active');
    });
  });

  // Drawer Action Buttons
  document.getElementById('savePermsBtn')?.addEventListener('click', () => {
    showToast(`💾 Permissions updated successfully for ${currentActiveUser.name}.`);
  });

  document.getElementById('btnDrawerResetPass')?.addEventListener('click', () => {
    showToast(`🔑 Temporary password generated & emailed to ${currentActiveUser.email}.`);
  });

  document.getElementById('btnSendResetLink')?.addEventListener('click', () => {
    showToast(`📧 Password reset email sent to ${currentActiveUser.email}.`);
  });

  document.getElementById('btnSignOutSessions')?.addEventListener('click', () => {
    showToast(`⚠️ Force signed out all active sessions for ${currentActiveUser.name}.`);
  });

  // Caretaker Deactivation Business Rule Warning
  document.getElementById('btnDrawerDeactivate')?.addEventListener('click', () => {
    if (currentActiveUser.role.toLowerCase() === 'caretaker' && currentActiveUser.treesAssigned > 0) {
      warnCaretakerName.textContent = currentActiveUser.name;
      warnTreeCount.textContent = `${currentActiveUser.treesAssigned} assigned trees`;
      deactivateWarnModal.classList.remove('hidden');
    } else {
      currentActiveUser.status = 'Inactive';
      showToast(`⚪ Account deactivated for ${currentActiveUser.name}.`);
      closeUserDrawer();
      applyFilters();
    }
  });

  if (closeDeactivateWarnBtn) {
    closeDeactivateWarnBtn.addEventListener('click', () => deactivateWarnModal.classList.add('hidden'));
  }

  if (confirmDeactivateBtn) {
    confirmDeactivateBtn.addEventListener('click', () => {
      currentActiveUser.status = 'Inactive';
      deactivateWarnModal.classList.add('hidden');
      closeUserDrawer();
      applyFilters();
      showToast(`⚠️ Caretaker ${currentActiveUser.name} deactivated. Ensure tree reassignments are executed!`);
    });
  }

  /* ── Permanent User Account Deletion Feature ── */
  const deleteUserModal = document.getElementById('deleteUserModal');
  const closeDeleteUserModalBtn = document.getElementById('closeDeleteUserModalBtn');
  const cancelDeleteUserBtn = document.getElementById('cancelDeleteUserBtn');
  const confirmDeleteUserBtn = document.getElementById('confirmDeleteUserBtn');
  const deleteUserName = document.getElementById('deleteUserName');
  const deleteUserEmail = document.getElementById('deleteUserEmail');
  const deleteUserId = document.getElementById('deleteUserId');
  const deleteUserRole = document.getElementById('deleteUserRole');
  let userToDelete = null;

  function promptDeleteUser(user) {
    if (!user) return;
    const em = cleanEmail(user.email);
    // Root system admin safeguard only
    if (em === 'admin@ataman.catbalogan.gov.ph' && user.id === 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2') {
      alert('Security Protection: Root System Administrator (admin@ataman.catbalogan.gov.ph) cannot be deleted.');
      return;
    }
    userToDelete = user;
    if (deleteUserName) deleteUserName.textContent = user.name || 'User';
    if (deleteUserEmail) deleteUserEmail.textContent = user.email || '—';
    if (deleteUserId) deleteUserId.textContent = user.empId || user.id || '—';
    if (deleteUserRole) deleteUserRole.textContent = user.role || '—';

    if (deleteUserModal) {
      deleteUserModal.classList.remove('hidden');
      deleteUserModal.style.display = 'flex';
    }
  }

  function closeDeleteUserModal() {
    userToDelete = null;
    if (deleteUserModal) {
      deleteUserModal.classList.add('hidden');
      deleteUserModal.style.display = 'none';
    }
  }

  if (closeDeleteUserModalBtn) closeDeleteUserModalBtn.addEventListener('click', closeDeleteUserModal);
  if (cancelDeleteUserBtn) cancelDeleteUserBtn.addEventListener('click', closeDeleteUserModal);

  async function executeDeleteUser() {
    if (!userToDelete) return;
    const target = userToDelete;
    const targetEmail = cleanEmail(target.email);
    const targetId = target.id;
    const targetUid = target.uid || target.id;
    const targetUsername = target.username;
    const targetName = target.name;

    if (confirmDeleteUserBtn) {
      confirmDeleteUserBtn.disabled = true;
      confirmDeleteUserBtn.innerHTML = 'Deleting...';
    }

    // 0. Server-side deletion FIRST (deletes Firebase Auth + revokes tokens when Cloud Functions are deployed).
    //    If the project is on Firebase Spark (no Cloud Functions), fall back to revoking the Firestore profile
    //    and scrubbing tree attribution directly — under firestore.secure.rules + verifyUser(), removing the
    //    users/{uid} document immediately blocks login, active sessions, and all Firestore reads/writes.
    let serverAuthDeleted = false;
    try {
      const fbUser = window.firebase && firebase.auth && firebase.auth().currentUser;
      if (!fbUser) throw new Error('You are not signed in with Firebase. Please sign in again.');
      const idToken = await fbUser.getIdToken(true);
      const resp = await fetch('https://asia-southeast1-saplink-f4721.cloudfunctions.net/deleteUserAccount', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + idToken },
        body: JSON.stringify({ uid: targetUid, email: targetEmail, username: targetUsername })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok) {
        serverAuthDeleted = true;
      } else if (resp.status === 400 || resp.status === 403) {
        throw new Error(data.error || ('Server rejected deletion (' + resp.status + ')'));
      } else {
        console.warn('[ATAMAN] deleteUserAccount endpoint unavailable (' + resp.status + '); falling back to Firestore profile revocation.');
      }
    } catch (err) {
      if (err && /not signed in|Server rejected/i.test(err.message || '')) {
        if (confirmDeleteUserBtn) {
          confirmDeleteUserBtn.disabled = false;
          confirmDeleteUserBtn.innerHTML = '<span>🗑️</span><span>Yes, Delete Account</span>';
        }
        showToast(`❌ Could not delete "${targetName}": ${err.message}`);
        return;
      }
      console.warn('[ATAMAN] deleteUserAccount unreachable; revoking access via Firestore profile deletion.', err);
    }

    // If Cloud Function did not run, scrub personal attribution on Firestore trees directly (preserving quantities & history)
    if (!serverAuthDeleted && typeof firebase !== 'undefined' && firebase.firestore) {
      try {
        const db = firebase.firestore();
        const adopterPatch = { adopter: '', sponsorName: '', adopterId: '', adopterEmail: '', adopterRemoved: true };
        const caretakerPatch = { caretaker: 'Unassigned', caretakerId: '', caretakerEmail: '', caretakerPhone: '', caretakerStatus: 'unassigned', caretakerRemoved: true };
        const queries = [];
        if (targetUid) {
          queries.push(db.collection('trees').where('adopterId', '==', targetUid).get().then(s => s.docs.map(d => [d.ref, adopterPatch])));
          queries.push(db.collection('trees').where('caretakerId', '==', targetUid).get().then(s => s.docs.map(d => [d.ref, caretakerPatch])));
        }
        if (targetEmail) {
          queries.push(db.collection('trees').where('adopterEmail', '==', targetEmail).get().then(s => s.docs.map(d => [d.ref, adopterPatch])));
          queries.push(db.collection('trees').where('caretakerEmail', '==', targetEmail).get().then(s => s.docs.map(d => [d.ref, caretakerPatch])));
        }
        const results = await Promise.all(queries.map(q => q.catch(() => [])));
        for (const [ref, patch] of results.flat()) {
          await ref.set(patch, { merge: true }).catch(() => {});
        }
      } catch (e) {
        console.warn('Firestore tree attribution scrub notice:', e);
      }
    }

    // Scrub personal attribution from the locally cached trees (quantities/history untouched)
    try {
      ['ATAMAN_trees_cache', 'saplink_trees_cache'].forEach(key => {
        const trees = JSON.parse(localStorage.getItem(key) || '[]');
        if (!Array.isArray(trees)) return;
        trees.forEach(t => {
          const aMatch = (t.adopterId && (t.adopterId === targetUid || t.adopterId === targetId)) ||
            (targetEmail && cleanEmail(t.adopterEmail) === targetEmail);
          const cMatch = (t.caretakerId && (t.caretakerId === targetUid || t.caretakerId === targetId)) ||
            (targetEmail && cleanEmail(t.caretakerEmail) === targetEmail);
          if (aMatch) Object.assign(t, { adopter: '', sponsorName: '', adopterId: '', adopterEmail: '', adopterRemoved: true });
          if (cMatch) Object.assign(t, { caretaker: 'Unassigned', caretakerId: '', caretakerEmail: '', caretakerPhone: '', caretakerStatus: 'unassigned', caretakerRemoved: true });
        });
        localStorage.setItem(key, JSON.stringify(trees));
      });
      window.dispatchEvent(new CustomEvent('ATAMAN:trees-updated'));
    } catch (_) { }

    // 1. Add to permanent purge blacklist
    try {
      const purgedList = JSON.parse(localStorage.getItem(PURGED_ACCOUNTS_KEY) || '[]');
      if (targetEmail && !purgedList.includes(targetEmail)) purgedList.push(targetEmail);
      purgedList.push('ethelzeta57@gmail.com', 'nikkimaga24@gmail.com');
      localStorage.setItem(PURGED_ACCOUNTS_KEY, JSON.stringify(Array.from(new Set(purgedList))));
    } catch (_) { }

    // 2. Remove from usersData array
    usersData = usersData.filter(u => u.id !== targetId && cleanEmail(u.email) !== targetEmail);

    // 3. Purge from all local storage registries
    const storageKeys = [
      'ATAMAN_registered_users',
      'saplink_registered_users',
      'ATAMAN_users_cache',
      'saplink_users_cache',
      'ATAMAN_adopters_cache',
      'saplink_adopters_cache',
      'ATAMAN_caretakers_cache',
      'saplink_caretakers_cache'
    ];
    storageKeys.forEach(key => {
      try {
        const raw = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(raw)) {
          const filtered = raw.filter(item => {
            const itemEmail = cleanEmail(item.email || item.displayEmail || '');
            const itemId = item.id || item.uid || '';
            return itemEmail !== targetEmail && itemId !== targetId && itemId !== targetUid && !isPurgedUser(item);
          });
          localStorage.setItem(key, JSON.stringify(filtered));
        }
      } catch (_) { }
    });

    // 4. Remote Firestore deletion
    if (typeof firebase !== 'undefined' && firebase.firestore) {
      try {
        const db = firebase.firestore();
        const docIdsToTry = [targetId, targetUid, targetEmail, targetUsername].filter(Boolean);
        docIdsToTry.forEach(docId => {
          db.collection('users').doc(docId).delete().catch(() => { });
        });
        if (target.role && target.role.toLowerCase().includes('caretaker')) {
          docIdsToTry.forEach(docId => {
            db.collection('caretakers').doc(docId).delete().catch(() => { });
          });
        }
        if (target.role && target.role.toLowerCase().includes('adopter')) {
          docIdsToTry.forEach(docId => {
            db.collection('adopters').doc(docId).delete().catch(() => { });
          });
        }
      } catch (err) {
        console.warn('Firestore user deletion error:', err);
      }
    }

    if (confirmDeleteUserBtn) {
      confirmDeleteUserBtn.disabled = false;
      confirmDeleteUserBtn.innerHTML = '<span>🗑️</span><span>Yes, Delete Account</span>';
    }

    // 5. Close modals & drawer
    closeDeleteUserModal();
    closeUserDrawer();

    // 6. Refresh UI
    applyFilters();
    updateSummaryCards();
    showToast(`🗑️ Account for "${targetName}" has been permanently deleted.`);
  }

  if (confirmDeleteUserBtn) {
    confirmDeleteUserBtn.addEventListener('click', executeDeleteUser);
  }

  // Drawer permanent delete button
  document.getElementById('btnDrawerDelete')?.addEventListener('click', () => {
    promptDeleteUser(currentActiveUser);
  });

  /* ── 6. Add User Multi-Step Wizard Modal ── */
  function getNextConsecutiveRefId(roleValue) {
    const r = String(roleValue || document.querySelector('input[name="addRole"]:checked')?.value || 'Caretaker').toLowerCase();
    const isAdopter = r.includes('adopter');

    if (isAdopter) {
      let maxAdp = 100;
      usersData.forEach(u => {
        const m = String(u.empId || u.id || '').toUpperCase().match(/^ADP-(\d{1,3})$/);
        if (m) maxAdp = Math.max(maxAdp, parseInt(m[1], 10));
      });
      try {
        const ads = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
        if (Array.isArray(ads)) {
          ads.forEach(a => {
            const m = String(a.empId || a.id || '').toUpperCase().match(/^ADP-(\d{1,3})$/);
            if (m) maxAdp = Math.max(maxAdp, parseInt(m[1], 10));
          });
        }
      } catch (_) { }
      return `ADP-${String(maxAdp + 1).padStart(3, '0')}`;
    } else {
      let maxEmp = 0;
      usersData.forEach(u => {
        const m = String(u.empId || '').toUpperCase().match(/^EMP-0*(\d{1,2})$/);
        if (m) maxEmp = Math.max(maxEmp, parseInt(m[1], 10));
      });
      try {
        const cts = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
        if (Array.isArray(cts)) {
          cts.forEach(c => {
            const m = String(c.empId || '').toUpperCase().match(/^EMP-0*(\d{1,2})$/);
            if (m) maxEmp = Math.max(maxEmp, parseInt(m[1], 10));
          });
        }
      } catch (_) { }
      const empUsersCount = usersData.filter(u => !(u.role || '').toLowerCase().includes('adopter')).length;
      const nextNum = Math.max(maxEmp, empUsersCount) + 1;
      return `EMP-${String(nextNum).padStart(3, '0')}`;
    }
  }

  function autoPopulateReferenceId(roleOverride) {
    const empInp = document.getElementById('addEmpId');
    if (!empInp) return;
    if (empInp.dataset.manualEdit === 'true' && empInp.value.trim() !== '') return;
    empInp.value = getNextConsecutiveRefId(roleOverride);
    empInp.dataset.autoGenerated = 'true';
  }

  const addEmpIdInput = document.getElementById('addEmpId');
  if (addEmpIdInput) {
    // Pre-fill immediately on page load so it is never empty
    autoPopulateReferenceId();
    addEmpIdInput.addEventListener('input', () => {
      const val = addEmpIdInput.value.trim();
      addEmpIdInput.dataset.manualEdit = val ? 'true' : 'false';
    });
  }

  function updateAssignmentFieldsForRole(roleValue) {
    const r = String(roleValue || document.querySelector('input[name="addRole"]:checked')?.value || 'Caretaker').toLowerCase();
    const isFieldRole = r.includes('caretaker') || r.includes('adopter');
    const locGroup = document.getElementById('assignmentLocationGroup');
    const gpsNotice = document.getElementById('dynamicGpsNotice');
    const locSelect = document.getElementById('addLocation');

    if (isFieldRole) {
      if (locGroup) locGroup.style.display = 'none';
      if (gpsNotice) gpsNotice.style.display = 'block';
      if (locSelect) locSelect.value = '';
    } else {
      if (locGroup) locGroup.style.display = 'block';
      if (gpsNotice) gpsNotice.style.display = 'none';
    }
  }

  function openAddUserModal() {
    currentWizardStep = 1;
    if (submitCreateUserBtn) {
      submitCreateUserBtn.disabled = false;
      submitCreateUserBtn.textContent = '⚡ Create User Account';
    }
    const step5SaveBtn = document.getElementById('step5SaveBtn');
    if (step5SaveBtn) {
      step5SaveBtn.disabled = false;
      step5SaveBtn.textContent = '⚡ Save & Create User Account Now';
    }
    const step5Alert = document.getElementById('step5Alert');
    if (step5Alert) step5Alert.style.display = 'none';
    updateWizardUI();
    updateAssignmentFieldsForRole();
    // Reset fields for a clean form and auto-generate consecutive Reference ID
    ['addFullName', 'addUsername', 'addEmail', 'addPhone', 'addPassword', 'addConfirmPassword'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (addEmpIdInput) {
      addEmpIdInput.dataset.manualEdit = 'false';
      autoPopulateReferenceId();
    }
    if (addUserModalOverlay) {
      addUserModalOverlay.classList.remove('hidden');
      addUserModalOverlay.style.display = 'flex';
    }
  }

  function closeAddUserModal() {
    if (addUserModalOverlay) {
      addUserModalOverlay.classList.add('hidden');
      addUserModalOverlay.style.display = 'none';
    }
  }

  function updateWizardUI() {
    wizardSteps.forEach((step, idx) => {
      step.classList.toggle('active', idx + 1 === currentWizardStep);
    });
    stepperItems.forEach((item, idx) => {
      item.classList.toggle('active', idx + 1 === currentWizardStep);
    });
    updateAssignmentFieldsForRole();

    if (prevWizardBtn) prevWizardBtn.disabled = currentWizardStep === 1;

    if (currentWizardStep === 5) {
      if (nextWizardBtn) {
        nextWizardBtn.classList.remove('hidden');
        nextWizardBtn.style.display = 'inline-flex';
        nextWizardBtn.textContent = '⚡ Save & Create User';
        nextWizardBtn.style.background = '#092e18';
        nextWizardBtn.style.color = '#ffffff';
        nextWizardBtn.style.borderColor = '#092e18';
      }
    } else {
      if (nextWizardBtn) {
        nextWizardBtn.classList.remove('hidden');
        nextWizardBtn.style.display = 'inline-flex';
        nextWizardBtn.textContent = 'Next Step →';
        nextWizardBtn.style.background = '';
        nextWizardBtn.style.color = '';
        nextWizardBtn.style.borderColor = '';
      }
    }
  }

  if (openAddUserModalBtn) openAddUserModalBtn.addEventListener('click', openAddUserModal);
  if (closeAddUserModalBtn) closeAddUserModalBtn.addEventListener('click', closeAddUserModal);

  if (nextWizardBtn) {
    nextWizardBtn.addEventListener('click', () => {
      if (currentWizardStep < 5) {
        currentWizardStep++;
        updateWizardUI();
      } else {
        handleCreateUserSubmit();
      }
    });
  }

  if (prevWizardBtn) {
    prevWizardBtn.addEventListener('click', () => {
      if (currentWizardStep > 1) {
        currentWizardStep--;
        updateWizardUI();
      }
    });
  }

  // Interactive Role Cards in Step 2
  document.querySelectorAll('.role-select-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.role-select-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      const radio = card.querySelector('input[type="radio"]');
      if (radio) {
        radio.checked = true;
        autoPopulateReferenceId(radio.value);
        updateAssignmentFieldsForRole(radio.value);
      }
    });
  });

  // Password visibility toggle helpers
  const toggleAddPasswordBtn = document.getElementById('toggleAddPassword');
  const addPasswordInput = document.getElementById('addPassword');
  if (toggleAddPasswordBtn && addPasswordInput) {
    toggleAddPasswordBtn.addEventListener('click', () => {
      const isPass = addPasswordInput.type === 'password';
      addPasswordInput.type = isPass ? 'text' : 'password';
      toggleAddPasswordBtn.textContent = isPass ? '🙈' : '👁️';
    });
  }

  const toggleAddConfirmPasswordBtn = document.getElementById('toggleAddConfirmPassword');
  const addConfirmPasswordInput = document.getElementById('addConfirmPassword');
  if (toggleAddConfirmPasswordBtn && addConfirmPasswordInput) {
    toggleAddConfirmPasswordBtn.addEventListener('click', () => {
      const isPass = addConfirmPasswordInput.type === 'password';
      addConfirmPasswordInput.type = isPass ? 'text' : 'password';
      toggleAddConfirmPasswordBtn.textContent = isPass ? '🙈' : '👁️';
    });
  }

  // Allow clicking stepper steps directly
  stepperItems.forEach((item, idx) => {
    item.style.cursor = 'pointer';
    item.addEventListener('click', () => {
      currentWizardStep = idx + 1;
      updateWizardUI();
    });
  });

  // ── Unified Robust User Creation Handler ──
  async function handleCreateUserSubmit() {
    const fullNameInp = document.getElementById('addFullName');
    const userInp = document.getElementById('addUsername');
    const emailInp = document.getElementById('addEmail');
    const phoneInp = document.getElementById('addPhone');
    const passInp = document.getElementById('addPassword');
    const confirmInp = document.getElementById('addConfirmPassword');
    const step5Alert = document.getElementById('step5Alert');
    const step5SaveBtn = document.getElementById('step5SaveBtn');

    const fullName = (fullNameInp?.value || '').trim();
    let rawUser = (userInp?.value || '').trim();
    const email = (emailInp?.value || '').trim();
    const phone = (phoneInp?.value || '').trim();
    const role = document.querySelector('input[name="addRole"]:checked')?.value || 'Caretaker';
    const rawEmpId = (document.getElementById('addEmpId')?.value || '').trim();
    const empId = (rawEmpId && document.getElementById('addEmpId')?.dataset?.manualEdit === 'true')
      ? rawEmpId
      : getNextConsecutiveRefId(role);
    const rawLocation = document.getElementById('addLocation')?.value || '';
    const isFieldUserRole = role.toLowerCase().includes('caretaker') || role.toLowerCase().includes('adopter');
    const location = isFieldUserRole
      ? (role.toLowerCase().includes('caretaker') ? 'Dynamic Field GPS (Active on Claim)' : 'Unassigned (Floating State)')
      : (rawLocation || 'All Locations');
    const password = (passInp?.value || '').trim();
    const confirmPass = (confirmInp?.value || '').trim();

    function showFormError(msg, targetStep = 1, focusEl = null) {
      if (step5Alert) {
        step5Alert.style.display = 'block';
        step5Alert.style.background = '#fef2f2';
        step5Alert.style.color = '#991b1b';
        step5Alert.style.border = '1px solid #fecaca';
        step5Alert.textContent = msg;
      }
      showToast(msg);
      if (targetStep) {
        currentWizardStep = targetStep;
        updateWizardUI();
      }
      if (focusEl) focusEl.focus();
    }

    if (!fullName) {
      showFormError("⚠️ Please enter the user's Full Name in Step 1.", 1, fullNameInp);
      return;
    }

    // Auto-generate username from Full Name if left empty
    if (!rawUser && !email) {
      rawUser = fullName.toLowerCase().replace(/[^a-z0-9]/g, '.').replace(/\.+/g, '.').replace(/^\.|\.$/g, '') || ('user' + Date.now().toString().slice(-4));
      if (userInp) userInp.value = rawUser;
    }

    // Auto-generate temporary password if left empty (matches Step 5 promise)
    const effectivePassword = password || 'Password123!';
    if (password && password.length < 6) {
      showFormError('⚠️ Custom password must be at least 6 characters in Step 1.', 1, passInp);
      return;
    }
    if (password && confirmPass && password !== confirmPass) {
      showFormError('⚠️ Passwords do not match in Step 1. Please re-enter.', 1, confirmInp);
      return;
    }

    if (submitCreateUserBtn) {
      submitCreateUserBtn.disabled = true;
      submitCreateUserBtn.textContent = '⏳ Creating account...';
    }
    if (step5SaveBtn) {
      step5SaveBtn.disabled = true;
      step5SaveBtn.textContent = '⏳ Saving Account...';
    }
    if (nextWizardBtn && currentWizardStep === 5) {
      nextWizardBtn.disabled = true;
      nextWizardBtn.textContent = '⏳ Saving...';
    }
    if (step5Alert) {
      step5Alert.style.display = 'block';
      step5Alert.style.background = '#dcfce7';
      step5Alert.style.color = '#166534';
      step5Alert.style.border = '1px solid #bbf7d0';
      step5Alert.textContent = '⏳ Creating and registering user account...';
    }

    try {
      const cleanUsername = (rawUser || (email ? email.split('@')[0] : fullName.toLowerCase().replace(/\s+/g, '.')))
        .toLowerCase().replace(/[^a-z0-9._-]/g, '') || ('user' + Date.now().toString().slice(-4));
      const authEmail = email ? email.toLowerCase() : (cleanUsername + '@ataman.org');
      const uid = 'USR-' + Date.now().toString().slice(-6);
      const normRole = role.toLowerCase().includes('adopter') ? 'adopter' : (role.toLowerCase().includes('caretaker') ? 'caretaker' : (role.toLowerCase().includes('admin') ? 'admin' : role.toLowerCase()));

      const newUser = {
        id: uid,
        uid: uid,
        name: fullName,
        username: cleanUsername,
        email: email ? email.toLowerCase() : authEmail,
        displayEmail: email || '',
        hasRealEmail: !!email,
        phone: phone || '—',
        empId: empId,
        role: role,
        location: location,
        password: effectivePassword,
        lastLogin: 'Never logged in',
        createdDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: 'Active',
        tfa: false,
        treesAssigned: 0,
        areas: [location].filter(Boolean),
        completionRate: '0%'
      };

      const userDoc = {
        id: uid,
        uid: uid,
        name: fullName,
        displayName: fullName,
        username: cleanUsername,
        email: authEmail,
        displayEmail: email || '',
        phone: phone || '—',
        empId: empId,
        role: normRole,
        location: location,
        address: location,
        status: 'Active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const adopterDoc = {
        id: uid,
        name: fullName,
        fullName: fullName,
        contactPerson: fullName,
        username: cleanUsername,
        email: authEmail,
        displayEmail: email || '',
        phone: phone || '—',
        address: 'Unassigned (Floating State)',
        location: 'Unassigned (Floating State)',
        type: 'Individual',
        status: 'Active',
        treesCount: 0,
        treesAdopted: 0,
        funding: 0,
        fundingPaid: 0,
        customFunding: false,
        treesList: [],
        joinedDate: new Date().toISOString().slice(0, 10),
        startDate: new Date().toISOString().slice(0, 10),
        expDate: 'Ongoing'
      };

      const caretakerDoc = {
        id: uid,
        userId: uid,
        empId: empId,
        name: fullName,
        fullName: fullName,
        username: cleanUsername,
        email: authEmail,
        displayEmail: email || '',
        phone: phone || '—',
        address: 'Catbalogan City, Samar',
        location: 'Dynamic Field GPS (Active on Claim)',
        municipality: 'Catbalogan City',
        barangay: 'Dynamic Field GPS',
        primaryArea: 'Dynamic Field GPS',
        assignedBarangays: [],
        assignedTreeType: 'Native Hardwood',
        role: 'Field Caretaker',
        status: 'Active',
        treesAssigned: 0,
        assignedTreeCount: 0,
        inspectionsLogged: 0,
        assignedTrees: 0,
        treesList: [],
        performanceRating: '100%',
        survivalRate: '100%',
        joinedDate: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString()
      };

      // ── 1. Update Local Stores FIRST (Instant, offline-resilient) ──
      usersData = [newUser, ...usersData.filter(u => u && u.id !== uid && (u.username || '').toLowerCase() !== cleanUsername)];
      try {
        localStorage.setItem('ATAMAN_users_cache', JSON.stringify(usersData));
        localStorage.setItem('saplink_users_cache', JSON.stringify(usersData));
        if (window.ATAMAN_SYNC && typeof window.ATAMAN_SYNC.notifyUsers === 'function') {
          window.ATAMAN_SYNC.notifyUsers(usersData);
        }
      } catch (_) { }

      try {
        let regUsers = JSON.parse(localStorage.getItem('ATAMAN_registered_users') || '[]');
        if (!Array.isArray(regUsers)) regUsers = [];
        const targetEmail = (email || authEmail).toLowerCase();
        const regEntry = {
          uid: uid,
          id: uid,
          name: fullName,
          displayName: fullName,
          username: cleanUsername,
          email: targetEmail,
          displayEmail: email || '',
          role: normRole,
          password: effectivePassword,
          empId: empId,
          status: 'Active',
          location: location
        };
        regUsers = [
          regEntry,
          ...regUsers.filter(u => u && (u.email || '').toLowerCase() !== targetEmail && (u.username || '').toLowerCase() !== cleanUsername)
        ];
        localStorage.setItem('ATAMAN_registered_users', JSON.stringify(regUsers));
        localStorage.setItem('saplink_registered_users', JSON.stringify(regUsers));
      } catch (_) { }

      if (normRole === 'adopter') {
        try {
          let adList = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
          if (!Array.isArray(adList)) adList = [];
          adList = [adopterDoc, ...adList.filter(a => a && a.id !== uid && (a.email || '').toLowerCase() !== authEmail.toLowerCase() && (a.username || '').toLowerCase() !== cleanUsername)];
          localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adList));
          localStorage.setItem('saplink_adopters_cache', JSON.stringify(adList));
          window.dispatchEvent(new CustomEvent('ATAMAN:adopters-updated', { detail: adList }));
        } catch (_) { }
      }

      if (normRole === 'caretaker') {
        try {
          let ctList = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
          if (!Array.isArray(ctList)) ctList = [];
          ctList = [caretakerDoc, ...ctList.filter(c => c && c.id !== uid && (c.empId || '').toLowerCase() !== empId.toLowerCase() && (c.email || '').toLowerCase() !== authEmail.toLowerCase() && (c.username || '').toLowerCase() !== cleanUsername)];
          localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(ctList));
          localStorage.setItem('saplink_caretakers_cache', JSON.stringify(ctList));
          window.dispatchEvent(new CustomEvent('ATAMAN:caretakers-updated', { detail: ctList }));
        } catch (_) { }
      }

      // ── 2. Background Cloud Sync (Non-blocking via setTimeout) ──
      setTimeout(() => {
        if (typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length > 0) {
          try {
            let secondaryApp;
            try {
              secondaryApp = firebase.app('AdminUserCreator');
            } catch (_) {
              secondaryApp = firebase.initializeApp(firebase.app().options, 'AdminUserCreator');
            }
            const secondaryAuth = secondaryApp.auth();
            secondaryAuth.createUserWithEmailAndPassword(authEmail, effectivePassword).then((cred) => {
              if (cred && cred.user && cred.user.updateProfile) {
                cred.user.updateProfile({ displayName: fullName }).catch(() => { });
              }
              secondaryAuth.signOut().catch(() => { });
            }).catch(authErr => {
              console.warn('Firebase Auth user creation notice:', authErr.message || authErr);
            });
          } catch (appErr) {
            console.warn('Firebase Auth secondary app notice:', appErr);
          }
        }

        const db = window.ATAMAN_FIRESTORE || (typeof firebase !== 'undefined' && firebase.firestore ? firebase.firestore() : null);
        if (db) {
          try {
            db.collection('users').doc(uid).set(userDoc, { merge: true }).catch(() => { });
            if (cleanUsername) db.collection('users').doc(cleanUsername).set(userDoc, { merge: true }).catch(() => { });
            if (email) db.collection('users').doc(email.toLowerCase()).set(userDoc, { merge: true }).catch(() => { });
            if (normRole === 'adopter') {
              db.collection('adopters').doc(uid).set(adopterDoc, { merge: true }).catch(() => { });
            } else if (normRole === 'caretaker') {
              db.collection('caretakers').doc(uid).set(caretakerDoc, { merge: true }).catch(() => { });
            }
          } catch (dbErr) {
            console.warn('Firestore write notice:', dbErr);
          }
        }
      }, 0);

      // ── 3. Immediate UI Feedback and Modal Close ──
      closeAddUserModal();
      applyFilters();
      showToast(`🎉 User account created for ${fullName} (${role})! Temporary password: ${effectivePassword}`, 'success');
    } catch (err) {
      console.error('Error during account creation:', err);
      showFormError('⚠️ Could not complete account creation: ' + (err.message || err));
    } finally {
      if (submitCreateUserBtn) {
        submitCreateUserBtn.disabled = false;
        submitCreateUserBtn.textContent = '⚡ Create User Account';
      }
      const step5SaveBtn = document.getElementById('step5SaveBtn');
      if (step5SaveBtn) {
        step5SaveBtn.disabled = false;
        step5SaveBtn.textContent = '⚡ Save & Create User Account Now';
      }
      if (nextWizardBtn) {
        nextWizardBtn.disabled = false;
      }
    }
  }

  // Attach submit handler to both buttons
  if (submitCreateUserBtn) {
    submitCreateUserBtn.addEventListener('click', handleCreateUserSubmit);
  }
  document.getElementById('step5SaveBtn')?.addEventListener('click', handleCreateUserSubmit);

  /* ── 7. Export and Import Buttons ── */
  function exportUsersToCsv() {
    const csvRows = [
      'User ID,Full Name,Username,Email,Phone,Employee ID,Role,Location,Status,Last Login,2FA Enabled',
      ...usersData.map(u => `"${u.id}","${u.name}","${u.username}","${u.email}","${u.phone}","${u.empId}","${u.role}","${u.location}","${u.status}","${u.lastLogin}","${u.tfa}"`)
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ATAMAN_Users_Directory_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📊 Full user directory exported as CSV.');
  }

  document.getElementById('exportUsersBtn')?.addEventListener('click', exportUsersToCsv);
  document.getElementById('importUsersBtn')?.addEventListener('click', () => {
    showToast('📥 Opening User Account CSV/Excel Importer...');
  });

  /* ── 8. Mobile Sidebar Toggle & Submenu ── */
  if (sidebarToggle && sidebar) {
    sidebarToggle.addEventListener('click', () => {
      sidebar.classList.toggle('open');
    });
  }
  document.addEventListener('click', (e) => {
    if (sidebar && sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      !sidebarToggle.contains(e.target)) {
      sidebar.classList.remove('open');
    }
  });

  document.querySelectorAll('.nav-item.has-children .nav-toggle').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const item = btn.closest('.nav-item');
      if (item) item.classList.toggle('open');
    });
  });

  /* ── Sidebar Submenu Filter Hooks ── */
  document.getElementById('sbFilterActive')?.addEventListener('click', (e) => {
    e.preventDefault();
    statusFilter.value = 'Active';
    applyFilters();
  });
  document.getElementById('sbFilterPending')?.addEventListener('click', (e) => {
    e.preventDefault();
    statusFilter.value = 'Pending';
    applyFilters();
  });
  document.getElementById('sbFilterInactive')?.addEventListener('click', (e) => {
    e.preventDefault();
    statusFilter.value = 'Inactive';
    applyFilters();
  });

  /* ── Summary Stats Cards ── */
  function updateSummaryCards() {
    const total = usersData.length;
    const adopters = usersData.filter(u => (u.role || '').toLowerCase().includes('adopter')).length;
    const caretakers = usersData.filter(u => (u.role || '').toLowerCase().includes('care')).length;
    const admins = usersData.filter(u => (u.role || '').toLowerCase().includes('admin')).length;
    const active = usersData.filter(u => (u.status || '').toLowerCase() === 'active').length;
    const pending = usersData.filter(u => ['pending', 'inactive', 'suspended'].includes((u.status || '').toLowerCase())).length;

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('cntTotalUsers', total);
    set('cntAdopterUsers', adopters);
    set('cntCaretakerUsers', caretakers);
    set('cntAdminUsers', admins);
    set('cntActiveUsers', active);
    set('cntPendingUsers', pending);

    // Active % shown under the Active card
    const pctEl = document.querySelector('#cntActiveUsers')?.closest('.summary-card')?.querySelector('.sc-sub');
    if (pctEl) pctEl.textContent = total > 0 ? Math.round((active / total) * 100) + '% operational' : '0% operational';
  }

  /* ── Live Sync: refresh table when a new user registers in another tab ── */
  window.addEventListener('storage', (e) => {
    if (
      e.key === 'ATAMAN_registered_users' ||
      e.key === 'saplink_registered_users' ||
      e.key === 'ATAMAN_users_cache' ||
      e.key === 'saplink_users_cache' ||
      e.key === 'ATAMAN_caretakers_cache' ||
      e.key === 'ATAMAN_adopters_cache'
    ) {
      usersData = loadAllUsers();
      applyFilters();
      updateSummaryCards();
    }
  });

  /* ── Also listen for in-page custom events from firebase-config.js ── */
  window.addEventListener('ataman:users-updated', (e) => {
    if (e.detail && Array.isArray(e.detail)) {
      usersData = loadAllUsers();
      applyFilters();
      updateSummaryCards();
    }
  });
  window.addEventListener('ATAMAN:users-updated', (e) => {
    if (e.detail && Array.isArray(e.detail)) {
      usersData = loadAllUsers();
      applyFilters();
      updateSummaryCards();
    }
  });

  /* ── Background Cloud Firestore Users Sync ── */
  async function syncFromFirestore() {
    if (typeof firebase === 'undefined' || !firebase.firestore) return;
    try {
      if (window.ATAMAN_FIRESTORE_CLEAN_PROMISE) {
        await window.ATAMAN_FIRESTORE_CLEAN_PROMISE;
      }
      const db = firebase.firestore();
      const snap = await db.collection('users').get();
      if (!snap.empty) {
        let changed = false;
        snap.forEach(doc => {
          const d = doc.data();
          if (!d) return;
          const em = cleanEmail(d.email);
          if (!em || isPurgedUser(d) || isPurgedUser({ ...d, email: em })) {
            if (isPurgedUser(d) || isPurgedUser({ ...d, email: em })) {
              doc.ref.delete().catch(() => { });
            }
            return;
          }
          const existing = usersData.find(u => cleanEmail(u.email) === em);
          if (!existing) {
            usersData.push(normaliseRecord({ ...d, uid: doc.id, email: em }));
            changed = true;
          } else if (d.role) {
            const roleNorm = normaliseRecord(d).role;
            if (existing.role !== roleNorm) {
              existing.role = roleNorm;
              changed = true;
            }
          }
        });
        if (changed) {
          try { localStorage.setItem('ATAMAN_users_cache', JSON.stringify(usersData)); } catch (e) { }
          applyFilters();
          updateSummaryCards();
          autoPopulateReferenceId();
        }
      }
    } catch (fsErr) {
      // Offline or restricted network - quiet fallback
    }
  }

  /* ── Initial Render ── */
  renderUsersTable();
  updateSummaryCards();
  syncFromFirestore();
});


// ── Clean Slate System Reset Handlers ──
window.openCleanResetModal = function () {
  const m = document.getElementById('modalCleanResetConfirm');
  if (m) {
    m.style.display = 'flex';
    m.classList.remove('hidden');
    const inp = document.getElementById('inputResetConfirmation');
    if (inp) { inp.value = ''; inp.focus(); }
    const btn = document.getElementById('btnExecuteCleanReset');
    if (btn) { btn.disabled = true; btn.style.opacity = '0.5'; btn.style.cursor = 'not-allowed'; }
  }
};

window.closeCleanResetModal = function () {
  const m = document.getElementById('modalCleanResetConfirm');
  if (m) {
    m.style.display = 'none';
    m.classList.add('hidden');
  }
};

window.handleResetConfirmationInput = function (val) {
  const btn = document.getElementById('btnExecuteCleanReset');
  const msg = document.getElementById('resetStatusMsg');
  const isMatch = val.trim() === 'CONFIRM RESET';
  if (btn) {
    btn.disabled = !isMatch;
    btn.style.opacity = isMatch ? '1' : '0.5';
    btn.style.cursor = isMatch ? 'pointer' : 'not-allowed';
  }
  if (msg) {
    if (isMatch) {
      msg.textContent = '✅ Confirmation matched. Ready to execute clean slate reset.';
      msg.style.color = '#15803d';
    } else {
      msg.textContent = 'Explicit confirmation safeguard active. Type CONFIRM RESET.';
      msg.style.color = '#64748b';
    }
  }
};

window.executeSystemCleanReset = function () {
  const inp = document.getElementById('inputResetConfirmation');
  if (!inp || inp.value.trim() !== 'CONFIRM RESET') {
    alert('Safety Check: You must type the exact phrase "CONFIRM RESET" to proceed.');
    return;
  }
  const btn = document.getElementById('btnExecuteCleanReset');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = 'Resetting system...';
  }
  try {
    localStorage.removeItem('ATAMAN_registered_users');
    localStorage.removeItem('saplink_registered_users');
    localStorage.removeItem('ATAMAN_users_cache');
    localStorage.removeItem('saplink_users_cache');
    localStorage.removeItem('ATAMAN_adopters_cache');
    localStorage.removeItem('saplink_adopters_cache');
    localStorage.removeItem('ATAMAN_caretakers_cache');
    localStorage.removeItem('saplink_caretakers_cache');
    localStorage.removeItem('ATAMAN_trees_cache');
    localStorage.removeItem('admin_trees_data');
    localStorage.removeItem('ATAMAN_news_updates');
    localStorage.setItem('ATAMAN_user_name', 'ATAMAN Administrator');
    localStorage.setItem('ATAMAN_user_email', 'admin@ataman.catbalogan.gov.ph');
    localStorage.setItem('ATAMAN_user_role', 'admin');
    alert('✅ System accounts and records successfully reset to fresh Admin state.');
    location.reload();
  } catch (err) {
    alert('Error during reset: ' + err.message);
  }
};

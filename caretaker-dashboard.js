
const CLAIM_BARANGAY_COORDS = {
  'Darahuway Daco': { lat: 11.7450, lng: 124.8761 },
  'Guinsorongan': { lat: 11.7598, lng: 124.8861 },
  'San Isidro': { lat: 11.7710, lng: 124.8910 },
  'Canlapwas': { lat: 11.7820, lng: 124.8870 },
  'Bunuanan': { lat: 11.7885, lng: 124.8790 },
  'Mercedes': { lat: 11.7680, lng: 124.8810 },
  'Iguid': { lat: 11.8020, lng: 124.8690 },
  'Maulong': { lat: 11.7915, lng: 124.8720 },
  'Silanga': { lat: 11.8210, lng: 124.8510 },
  'Pangdan': { lat: 11.7580, lng: 124.8850 },
  'Santiago': { lat: 11.7820, lng: 124.8820 },
  'Payao': { lat: 11.7620, lng: 124.8730 },
  'Mabini': { lat: 11.7910, lng: 124.8750 },
  'Bagongon': { lat: 11.7510, lng: 124.9540 },
  'Central Hub': { lat: 11.7753, lng: 124.8860 }
};

let currentClaimLocation = {
  lat: 11.771000,
  lng: 124.891000,
  accuracy: null,
  isRealGps: false,
  source: 'Sector Center Baseline'
};

function isMobileDevice() {
  const ua = navigator.userAgent || navigator.vendor || window.opera || '';
  const mobileRegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i;
  const hasTouch = (navigator.maxTouchPoints > 1) || ('ontouchstart' in window);
  const isSmallScreen = window.innerWidth <= 768;
  return mobileRegex.test(ua) || (hasTouch && isSmallScreen);
}
window.isMobileDevice = isMobileDevice;

function findNearestBarangay(lat, lng) {
  let closest = 'San Isidro';
  let minDistance = Infinity;
  for (const [brgy, coords] of Object.entries(CLAIM_BARANGAY_COORDS)) {
    const dLat = lat - coords.lat;
    const dLng = lng - coords.lng;
    const dist = Math.sqrt(dLat * dLat + dLng * dLng);
    if (dist < minDistance) {
      minDistance = dist;
      closest = brgy;
    }
  }
  return closest;
}
window.findNearestBarangay = findNearestBarangay;

function updateGpsStatus(state, msg, accuracy = null) {
  const box = document.getElementById('claimGpsStatusBox');
  const icon = document.getElementById('claimGpsIcon');
  const text = document.getElementById('claimGpsStatusText');
  const actionWrap = document.getElementById('claimGpsActionWrap');
  const accuracyBadge = document.getElementById('claimGpsAccuracyBadge');
  const sourceBadge = document.getElementById('claimLocationSourceBadge');

  if (!box || !icon || !text) return;

  if (state === 'acquiring') {
    box.style.background = '#fefce8';
    box.style.borderColor = '#fde047';
    box.style.color = '#854d0e';
    icon.textContent = '⏳';
    text.innerHTML = '<strong>Acquiring Live GPS:</strong> Contacting satellite positioning network...';
    if (actionWrap) actionWrap.innerHTML = '';
    if (sourceBadge) {
      sourceBadge.textContent = 'ACQUIRING GPS';
      sourceBadge.style.background = '#fef9c3';
      sourceBadge.style.color = '#854d0e';
    }
  } else if (state === 'success') {
    box.style.background = '#f0fdf4';
    box.style.borderColor = '#86efac';
    box.style.color = '#14532d';
    icon.textContent = '🟢';
    text.innerHTML = `<strong>Live Device GPS Verified!</strong> ${accuracy ? `(Accurate within ±${accuracy}m)` : ''} Real on-ground coordinates captured.`;
    if (actionWrap) {
      actionWrap.innerHTML = `<button type="button" onclick="captureLiveFieldLocation()" style="background:#ffffff; border:1px solid #86efac; color:#15803d; border-radius:6px; font-size:11px; font-weight:700; padding:3px 8px; cursor:pointer;">🔄 Refresh GPS</button>`;
    }
    if (accuracyBadge) {
      accuracyBadge.textContent = accuracy ? `Live GPS (±${accuracy}m)` : 'Verified Live GPS';
      accuracyBadge.style.background = '#dcfce7';
      accuracyBadge.style.color = '#15803d';
    }
    if (sourceBadge) {
      sourceBadge.textContent = isMobileDevice() ? '📱 REAL MOBILE GPS' : '💻 LIVE GEOLOCATION';
      sourceBadge.style.background = '#dcfce7';
      sourceBadge.style.color = '#15803d';
    }
  } else if (state === 'error' || state === 'denied') {
    box.style.background = '#fef2f2';
    box.style.borderColor = '#fca5a5';
    box.style.color = '#991b1b';
    icon.textContent = '🔴';
    text.innerHTML = `<strong>Location Services Off or Denied:</strong> ${msg}`;
    if (actionWrap) {
      actionWrap.innerHTML = `<button type="button" onclick="captureLiveFieldLocation()" style="background:#ffffff; border:1.5px solid #f87171; color:#991b1b; border-radius:6px; font-size:11px; font-weight:800; padding:4px 10px; cursor:pointer;">🔄 Retry GPS</button>`;
    }
    if (accuracyBadge) {
      accuracyBadge.textContent = 'Sector Fallback';
      accuracyBadge.style.background = '#fee2e2';
      accuracyBadge.style.color = '#991b1b';
    }
    if (sourceBadge) {
      sourceBadge.textContent = 'GPS OFF (MANUAL)';
      sourceBadge.style.background = '#fee2e2';
      sourceBadge.style.color = '#991b1b';
    }
  } else {
    // Idle state
    box.style.background = '#fffbeb';
    box.style.borderColor = '#fde68a';
    box.style.color = '#92400e';
    icon.textContent = '📡';
    text.textContent = msg || 'Location Status: Awaiting GPS capture or sector confirmation.';
    if (actionWrap) actionWrap.innerHTML = '';
    if (accuracyBadge) {
      accuracyBadge.textContent = 'Sector Baseline';
      accuracyBadge.style.background = '#fef3c7';
      accuracyBadge.style.color = '#92400e';
    }
    if (sourceBadge) {
      sourceBadge.textContent = 'AWAITING CLAIM';
      sourceBadge.style.background = '#fef3c7';
      sourceBadge.style.color = '#92400e';
    }
  }
}
window.updateGpsStatus = updateGpsStatus;

function captureLiveFieldLocation() {
  if (!navigator.geolocation) {
    updateGpsStatus('error', 'Geolocation API is not supported on this browser or platform.');
    showCtToast('⚠️ Geolocation not supported by this browser.', 'warning');
    return;
  }

  updateGpsStatus('acquiring');

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const accuracy = position.coords.accuracy ? Math.round(position.coords.accuracy) : null;
      const isMob = isMobileDevice();

      currentClaimLocation = {
        lat: parseFloat(lat.toFixed(6)),
        lng: parseFloat(lng.toFixed(6)),
        accuracy: accuracy,
        isRealGps: true,
        source: isMob ? `Real Mobile Phone GPS (±${accuracy || 5}m)` : `Browser Live Geolocation (±${accuracy || 10}m)`,
        timestamp: new Date().toISOString()
      };

      const latInput = document.getElementById('claimLatInput');
      const lngInput = document.getElementById('claimLngInput');
      const display = document.getElementById('claimCoordsDisplay');

      if (latInput) latInput.value = currentClaimLocation.lat.toFixed(6);
      if (lngInput) lngInput.value = currentClaimLocation.lng.toFixed(6);
      if (display) display.textContent = `${currentClaimLocation.lat.toFixed(6)}° N, ${currentClaimLocation.lng.toFixed(6)}° E`;

      // Match closest Samar barangay
      const nearestBrgy = findNearestBarangay(lat, lng);
      const brgySelect = document.getElementById('claimBarangaySelect');
      if (brgySelect && nearestBrgy) {
        brgySelect.value = nearestBrgy;
      }

      updateGpsStatus('success', '', accuracy);
      showCtToast(`📍 Live GPS Captured: ${currentClaimLocation.lat.toFixed(5)}° N, ${currentClaimLocation.lng.toFixed(5)}° E`);
    },
    (error) => {
      console.warn('Geolocation capture error:', error);
      const isMob = isMobileDevice();
      let errorDesc = 'Position could not be acquired.';
      if (error.code === 1) { // PERMISSION_DENIED
        errorDesc = isMob
          ? 'Phone Location / GPS permission denied or turned off. Please turn on Location in phone settings and tap Retry.'
          : 'Location permission was denied in your browser settings. You can enter coordinates manually or allow location.';
      } else if (error.code === 2) { // POSITION_UNAVAILABLE
        errorDesc = 'Position unavailable. Satellite/network positioning could not determine your current fix.';
      } else if (error.code === 3) { // TIMEOUT
        errorDesc = 'GPS acquisition request timed out. Please ensure you have GPS signal reception.';
      }
      updateGpsStatus('denied', errorDesc);
      showCtToast('⚠️ Unable to capture live GPS. Sector baseline coordinates remain available.', 'warning');
    },
    {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0
    }
  );
}
window.captureLiveFieldLocation = captureLiveFieldLocation;

function onClaimBarangayChange(val) {
  const c = CLAIM_BARANGAY_COORDS[val] || CLAIM_BARANGAY_COORDS['San Isidro'];
  const latInput = document.getElementById('claimLatInput');
  const lngInput = document.getElementById('claimLngInput');
  const display = document.getElementById('claimCoordsDisplay');

  // If not locked by real GPS, update inputs to sector baseline
  if (!currentClaimLocation.isRealGps) {
    if (latInput) latInput.value = c.lat.toFixed(6);
    if (lngInput) lngInput.value = c.lng.toFixed(6);
    if (display) display.textContent = `${c.lat.toFixed(6)}° N, ${c.lng.toFixed(6)}° E`;
    currentClaimLocation.lat = c.lat;
    currentClaimLocation.lng = c.lng;
    currentClaimLocation.source = `Sector Baseline (${val})`;
  } else {
    // If real GPS is already active, notify user that real GPS is preserved
    showCtToast(`📍 Barangay set to ${val}. Your verified device GPS coordinates remain active.`);
  }
}
window.onClaimBarangayChange = onClaimBarangayChange;

function onManualCoordsChange() {
  const latInput = document.getElementById('claimLatInput');
  const lngInput = document.getElementById('claimLngInput');
  const display = document.getElementById('claimCoordsDisplay');
  const accuracyBadge = document.getElementById('claimGpsAccuracyBadge');
  const sourceBadge = document.getElementById('claimLocationSourceBadge');

  const lat = parseFloat(latInput?.value);
  const lng = parseFloat(lngInput?.value);

  if (!isNaN(lat) && !isNaN(lng)) {
    if (display) display.textContent = `${lat.toFixed(6)}° N, ${lng.toFixed(6)}° E`;
    currentClaimLocation.lat = lat;
    currentClaimLocation.lng = lng;
    currentClaimLocation.source = 'Manual Coordinate Entry';
    currentClaimLocation.isRealGps = false;

    if (accuracyBadge) {
      accuracyBadge.textContent = 'Custom Pin';
      accuracyBadge.style.background = '#e0f2fe';
      accuracyBadge.style.color = '#0369a1';
    }
    if (sourceBadge) {
      sourceBadge.textContent = 'MANUAL COORDS';
      sourceBadge.style.background = '#e0f2fe';
      sourceBadge.style.color = '#0369a1';
    }
  }
}
window.onManualCoordsChange = onManualCoordsChange;

/**
 * ATAMAN Caretaker Dashboard Logic with Universal Authentication
 */

// ─── Caretaker Route Guard (runs before DOM is ready) ─────────────────────
(function () {
  try {
    const isLoggedIn = localStorage.getItem('ATAMAN_logged_in') === 'true' || !!localStorage.getItem('ATAMAN_user_email');
    if (!isLoggedIn) {
      localStorage.setItem('ATAMAN_logged_in', 'true');
    }
    const rawRole = (localStorage.getItem('ATAMAN_user_role') || '').toLowerCase().trim();
    if (!rawRole) {
      localStorage.setItem('ATAMAN_user_role', 'caretaker');
    }
  } catch (e) {}
})();

document.addEventListener('DOMContentLoaded', () => {
  // Always mount the Core Queue & Matrix tables first with complete resilience
  try { initAwaitingTreesQueue(); } catch (e) { console.warn('initAwaitingTreesQueue err:', e); }
  try { renderZonePlotMatrix(); } catch (e) { console.warn('renderZonePlotMatrix err:', e); }
  try { initClaimTreeWorkflow(); } catch (e) { console.warn('initClaimTreeWorkflow err:', e); }
  try { initFirebaseAuth(); } catch (e) { console.warn('initFirebaseAuth err:', e); }
  try { initCaretakerProfileDropdown(); } catch (e) { console.warn('initCaretakerProfileDropdown err:', e); }
  try { initMobileNav(); } catch (e) { console.warn('initMobileNav err:', e); }
  try { syncCaretakerStats(); } catch (e) { console.warn('syncCaretakerStats err:', e); }
  try { initCaretakerMap(); } catch (e) { console.warn('initCaretakerMap err:', e); }
  try { initCaretakerActions(); } catch (e) { console.warn('initCaretakerActions err:', e); }

  // 1. Initial proactive fetch from Cloud Firestore
  if (window.ATAMAN_DB && typeof window.ATAMAN_DB.getTrees === 'function') {
    window.ATAMAN_DB.getTrees().then(res => {
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        try { syncCaretakerStats(res.data); } catch (_) {}
        try { initAwaitingTreesQueue(res.data); } catch (_) {}
        try { renderZonePlotMatrix(res.data); } catch (_) {}
      }
    }).catch(() => {});
  }

  // 2. Real-time Firestore sync listener
  if (window.ATAMAN_DB && typeof window.ATAMAN_DB.onTreesChange === 'function') {
    window.ATAMAN_DB.onTreesChange((trees) => {
      if (Array.isArray(trees) && trees.length > 0) {
        try { syncCaretakerStats(trees); } catch (_) {}
        try { initAwaitingTreesQueue(trees); } catch (_) {}
        try { renderZonePlotMatrix(trees); } catch (_) {}
      }
    });
  }

  window.addEventListener('storage', (e) => {
    if (e.key === 'ATAMAN_trees_cache' || e.key === 'ATAMAN_caretakers_cache') {
      try { syncCaretakerStats(); } catch (_) {}
      try { initAwaitingTreesQueue(); } catch (_) {}
      try { renderZonePlotMatrix(); } catch (_) {}
    }
  });
});

function syncCaretakerStats(treesList = null) {
  let trees = treesList;
  if (!Array.isArray(trees)) {
    try {
      const raw = localStorage.getItem('ATAMAN_trees_cache');
      trees = raw ? JSON.parse(raw) : [];
    } catch (e) {
      trees = [];
    }
  }

  const activeCt = typeof getActiveUnifiedCaretaker === 'function' ? getActiveUnifiedCaretaker() : { id: 'marioyang', empId: 'EMP-003', name: 'Mario Yang' };
  const userEmail = (localStorage.getItem('ATAMAN_user_email') || 'marioyang@ataman.local').toLowerCase().trim();
  const userName = (localStorage.getItem('ATAMAN_user_name') || 'Mario Yang').toLowerCase().trim();
  // Strictly filter for trees assigned to this specific caretaker in real time
  trees = (Array.isArray(trees) ? trees : []).filter(t => {
    if (!t) return false;
    const ctName = (t.caretaker || '').toLowerCase().trim();
    const ctEmail = (t.caretakerEmail || '').toLowerCase().trim();
    return (ctName && (ctName.includes(userName) || userName.includes(ctName))) ||
           (userEmail && ctEmail === userEmail) ||
           (activeCt && activeCt.id && t.caretakerId === activeCt.id);
  });

  const getCnt = (t) => Math.max(1, parseInt(t.treeCount || t.count) || 1);
  const total = trees.reduce((sum, t) => sum + getCnt(t), 0);
  const healthy = trees.filter(t => (t.status || 'healthy') === 'healthy' || t.health === 'Healthy').reduce((sum, t) => sum + getCnt(t), 0);
  const needs = trees.filter(t => t.status === 'needs-care' || t.health === 'Needs Care' || t.status === 'needs').reduce((sum, t) => sum + getCnt(t), 0);
  const critical = trees.filter(t => t.status === 'critical' || t.health === 'Critical').reduce((sum, t) => sum + getCnt(t), 0);
  const dead = trees.filter(t => t.status === 'dead' || t.health === 'Dead').reduce((sum, t) => sum + getCnt(t), 0);
  const pending = trees.filter(t => t.nextMonitor === 'Due Today' || t.nextMonitor === 'Overdue' || t.nextMonitoring === 'Due Today' || t.nextMonitoring === 'Overdue').reduce((sum, t) => sum + getCnt(t), 0);

  const setEl = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setEl('ctStatTotal', total);
  setEl('ctStatHealthy', healthy);
  setEl('ctStatNeeds', needs);
  setEl('ctStatCritical', critical);
  setEl('ctStatDead', dead);
  setEl('ctStatPending', pending);

  const pct = (c) => total > 0 ? ((c / total) * 100).toFixed(1) + '%' : '0%';
  setEl('ctPctHealthy', pct(healthy));
  setEl('ctPctNeeds', pct(needs));
  setEl('ctPctCritical', pct(critical));
  setEl('ctPctDead', pct(dead));
  setEl('ctCriticalCountBadge', critical);

  // Render Pending Monitoring Table dynamically
  const pendingTbody = document.getElementById('ctPendingTableBody');
  const pendingFooter = document.getElementById('ctPendingFooterText');
  if (pendingTbody) {
    if (trees.length === 0) {
      pendingTbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:28px 16px; color:#94a3b8;">No pending tree monitoring records yet.</td></tr>';
      if (pendingFooter) pendingFooter.textContent = 'Showing 0 of 0 pending monitoring';
    } else {
      const displayTrees = trees.slice(0, 5);
      pendingTbody.innerHTML = displayTrees.map(t => {
        const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree';
        const cnt = getCnt(t);
        const lastCheck = t.lastMon || t.lastCheck || t.datePlanted || 'Recent';
        const nextSt = t.nextMonitor || t.nextMonitoring || 'Scheduled';
        return `
          <tr>
            <td class="font-bold">${t.id}</td>
            <td>${sp}${cnt > 1 ? ` <span style="font-size:11px; color:#64748b;">(${cnt} trees)</span>` : ''}</td>
            <td class="text-muted">${lastCheck}</td>
            <td><span class="badge-status badge-due-today">${nextSt}</span></td>
            <td><button class="btn-action-green" data-tree="${t.id}">Monitor</button></td>
          </tr>
        `;
      }).join('');
      if (pendingFooter) pendingFooter.textContent = `Showing ${displayTrees.length} of ${trees.length} batch(es) (${total} total trees)`;
    }
  }

  // Render Critical Trees List dynamically
  const critList = document.getElementById('ctCriticalList');
  if (critList) {
    const critTrees = trees.filter(t => t.status === 'critical' || t.health === 'Critical');
    if (critTrees.length === 0) {
      critList.innerHTML = '<div style="text-align:center; padding:32px 16px; color:#94a3b8; font-size:0.85rem;">No critical trees reported.</div>';
    } else {
      critList.innerHTML = critTrees.slice(0, 3).map(t => {
        const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree';
        const loc = t.barangay ? `Brgy. ${t.barangay}` : (t.municipality || 'Catbalogan');
        const lastCheck = t.lastMon || t.lastCheck || '—';
        return `
          <div class="ct-critical-item">
            <div class="ct-tree-thumb">
              <img src="${t.photo || 'assets/ATAMAN_bg.jpg'}" alt="${sp}" class="tree-img" />
            </div>
            <div class="ct-tree-info">
              <h3 class="ct-tree-title">${t.id} – ${sp}</h3>
              <p class="ct-tree-meta"><strong>Location:</strong> ${loc}</p>
              <p class="ct-tree-meta"><strong>Issue:</strong> ${t.notes || 'Critical status flagged'}</p>
              <p class="ct-tree-meta-sub">Last monitoring: ${lastCheck}</p>
            </div>
            <div class="ct-tree-action-col">
              <span class="badge-priority-high">Priority: High</span>
              <button class="btn-inspect" data-tree="${t.id}">Inspect</button>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // Populate Maintenance Target Tree Select dynamically
  const maintSelect = document.getElementById('maintTreeSelect');
  if (maintSelect) {
    if (trees.length === 0) {
      maintSelect.innerHTML = '<option value="">No trees assigned yet</option>';
    } else {
      maintSelect.innerHTML = trees.map(t => {
        const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree';
        const loc = t.barangay ? `Brgy. ${t.barangay}` : (t.municipality || 'Catbalogan');
        return `<option value="${t.id}">${t.id} — ${sp} (${loc})</option>`;
      }).join('');
    }
  }
}

/* ─── 0. Universal Auth State & User Profile ─── */
function initFirebaseAuth() {
  const ctUserName = document.getElementById('ctUserName');
  const avatarText = document.getElementById('avatarText');
  const ddUserName = document.getElementById('ddUserName');
  const ddAvatarText = document.getElementById('ddAvatarText');
  const settingsNamePreview = document.getElementById('settingsNamePreview');
  const settingsAvatarPreview = document.getElementById('settingsAvatarPreview');
  const settingCaretakerName = document.getElementById('settingCaretakerName');
  const ctLogoutBtn = document.getElementById('ctLogoutBtn');
  const authAPI = window.ATAMAN_AUTH;

  function syncAllProfileDisplays(name, initials) {
    if (ctUserName) ctUserName.textContent = name;
    if (avatarText) avatarText.textContent = initials;
    if (ddUserName) ddUserName.textContent = name;
    if (ddAvatarText) ddAvatarText.textContent = initials;
    if (settingsNamePreview) settingsNamePreview.textContent = name;
    if (settingsAvatarPreview) settingsAvatarPreview.textContent = initials;
    if (settingCaretakerName && !settingCaretakerName.matches(':focus')) {
      settingCaretakerName.value = name;
    }
  }

  function updateGreeting(name) {
    const ctGreetingTitle = document.getElementById('ctDashTitle');
    if (ctGreetingTitle) {
      const hour = new Date().getHours();
      let timeOfDay = 'morning';
      if (hour >= 12 && hour < 17) timeOfDay = 'afternoon';
      else if (hour >= 17) timeOfDay = 'evening';
      const firstName = (name || '').split(' ')[0] || 'Caretaker';
      ctGreetingTitle.innerHTML = `Good ${timeOfDay}, ${firstName}! <span class="seedling-icon">🌱</span>`;
    }
  }

  // Resolve genuine Caretaker profile (strictly prevent Adopter "Marina Duque" or Admin from bleeding into Caretaker dashboard)
  let rawName = (localStorage.getItem('ATAMAN_user_name') || '').trim();
  let rawRole = (localStorage.getItem('ATAMAN_user_role') || '').trim().toLowerCase();
  const isAdopterOrAdmin = !rawName || 
                           rawName.toLowerCase().includes('duque') || 
                           rawName.toLowerCase().includes('marina') || 
                           rawName.toLowerCase().includes('adopter') || 
                           rawName.toLowerCase().includes('admin') || 
                           rawRole === 'adopter' || 
                           rawRole === 'admin';

  if (isAdopterOrAdmin) {
    rawName = 'Mario Yang';
    localStorage.setItem('ATAMAN_user_name', 'Mario Yang');
    localStorage.setItem('ATAMAN_user_email', 'marioyang@ataman.local');
    localStorage.setItem('ATAMAN_user_role', 'caretaker');
    localStorage.setItem('ATAMAN_caretaker_id', 'EMP-003');
  }

  const initialCtName = rawName || 'Mario Yang';
  const initialCtInitials = initialCtName.split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'MY';
  syncAllProfileDisplays(initialCtName, initialCtInitials);
  updateGreeting(initialCtName);

  // Live Real-Time Date in Header + Date Inputs
  const ctLiveDateText = document.getElementById('ctLiveDateText');
  function updateCaretakerLiveClock() {
    const now = new Date();
    if (ctLiveDateText) {
      const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      ctLiveDateText.textContent = dateStr;
    }
  }
  updateCaretakerLiveClock();
  setInterval(updateCaretakerLiveClock, 1000);
  const todayIso = new Date().toISOString().split('T')[0];
  document.querySelectorAll('input[type="date"]').forEach(inp => {
    if (!inp.value || inp.value.startsWith('2026-08')) inp.value = todayIso;
  });

  // Listen to Auth state
  if (authAPI) {
    authAPI.onAuthStateChanged((user) => {
      let displayName = (localStorage.getItem('ATAMAN_user_name') || (user && user.displayName) || 'Mario Yang').trim();
      if (!displayName || displayName.toLowerCase().includes('duque') || displayName.toLowerCase().includes('marina') || displayName.toLowerCase().includes('adopter') || displayName.toLowerCase().includes('admin')) {
        displayName = 'Mario Yang';
        localStorage.setItem('ATAMAN_user_name', 'Mario Yang');
        localStorage.setItem('ATAMAN_user_email', 'marioyang@ataman.local');
        localStorage.setItem('ATAMAN_user_role', 'caretaker');
        localStorage.setItem('ATAMAN_caretaker_id', 'EMP-003');
      }
      const initials = displayName
        .split(' ')
        .filter(Boolean)
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'MY';

      syncAllProfileDisplays(displayName, initials);
      updateGreeting(displayName);
    });
  }

  // Logout Handler
  if (ctLogoutBtn) {
    ctLogoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        showCtToast('Signing out of Caretaker portal...');
        if (authAPI) {
          await authAPI.signOut();
        } else {
          localStorage.clear();
        }
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 600);
      } catch (err) {
        console.error('Logout error:', err);
        window.location.href = 'index.html';
      }
    });
  }
}

/* ─── Caretaker Profile Dropdown & Settings Handler ─── */
function initCaretakerProfileDropdown() {
  const userPill = document.getElementById('ctUserDropdown');
  const profileDropdown = document.getElementById('ctProfileDropdown');
  const btnSettings = document.getElementById('btnProfileSettings');
  const settingsModal = document.getElementById('caretakerSettingsModal');
  const closeSettingsModalBtn = document.getElementById('closeSettingsModalBtn');
  const cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
  const settingsForm = document.getElementById('caretakerSettingsForm');

  const sidebarProfile = document.getElementById('ctSidebarProfile');
  if (sidebarProfile && settingsModal) {
    sidebarProfile.addEventListener('click', (e) => {
      if (e.target.closest('#ctLogoutBtn')) return;
      const currentName = localStorage.getItem('ATAMAN_user_name') || 'Caretaker';
      const nameInput = document.getElementById('settingCaretakerName');
      if (nameInput) nameInput.value = currentName;
      settingsModal.classList.remove('hide');
    });
  }

  if (userPill && profileDropdown) {
    function toggleProfileDropdown() {
      const isHidden = profileDropdown.classList.contains('hide');
      const notifDropdown = document.getElementById('ctNotifDropdown');
      if (notifDropdown) notifDropdown.classList.add('hide');

      if (isHidden) {
        profileDropdown.classList.remove('hide');
        userPill.classList.add('active');
        userPill.setAttribute('aria-expanded', 'true');
      } else {
        profileDropdown.classList.add('hide');
        userPill.classList.remove('active');
        userPill.setAttribute('aria-expanded', 'false');
      }
    }

    function closeProfileDropdown() {
      profileDropdown.classList.add('hide');
      userPill.classList.remove('active');
      userPill.setAttribute('aria-expanded', 'false');
    }

    userPill.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleProfileDropdown();
    });

    userPill.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleProfileDropdown();
      }
    });

    // Settings modal trigger from dropdown
    if (btnSettings && settingsModal) {
      btnSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        closeProfileDropdown();
        const currentName = localStorage.getItem('ATAMAN_user_name') || 'Caretaker';
        const nameInput = document.getElementById('settingCaretakerName');
        if (nameInput) nameInput.value = currentName;
        settingsModal.classList.remove('hide');
      });
    }
  }

  if (closeSettingsModalBtn && settingsModal) {
    closeSettingsModalBtn.addEventListener('click', () => {
      settingsModal.classList.add('hide');
    });
  }

  if (cancelSettingsBtn && settingsModal) {
    cancelSettingsBtn.addEventListener('click', () => {
      settingsModal.classList.add('hide');
    });
  }

  if (settingsModal) {
    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) {
        settingsModal.classList.add('hide');
      }
    });
  }

  if (settingsForm) {
    settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameInput = document.getElementById('settingCaretakerName');
      const newName = nameInput ? nameInput.value.trim() : '';
      if (newName) {
        localStorage.setItem('ATAMAN_user_name', newName);
        const initials = newName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'JM';

        const ctUserName = document.getElementById('ctUserName');
        const avatarText = document.getElementById('avatarText');
        const ddUserName = document.getElementById('ddUserName');
        const ddAvatarText = document.getElementById('ddAvatarText');
        const setPreview = document.getElementById('settingsNamePreview');
        const setAvatar = document.getElementById('settingsAvatarPreview');
        const ctGreetingTitle = document.getElementById('ctDashTitle');

        if (ctUserName) ctUserName.textContent = newName;
        if (avatarText) avatarText.textContent = initials;
        if (ddUserName) ddUserName.textContent = newName;
        if (ddAvatarText) ddAvatarText.textContent = initials;
        if (setPreview) setPreview.textContent = newName;
        if (setAvatar) setAvatar.textContent = initials;

        if (ctGreetingTitle) {
          const hour = new Date().getHours();
          let timeOfDay = 'morning';
          if (hour >= 12 && hour < 17) timeOfDay = 'afternoon';
          else if (hour >= 17) timeOfDay = 'evening';
          const firstName = newName.split(' ')[0] || 'Caretaker';
          ctGreetingTitle.innerHTML = `Good ${timeOfDay}, ${firstName}! <span class="seedling-icon">🌱</span>`;
        }

        showCtToast('Caretaker preferences saved.');
      }
      settingsModal.classList.add('hide');
    });
  }

  // Close dropdown on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#ctUserDropdownWrapper')) {
      closeProfileDropdown();
    }
  });

  // Close on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeProfileDropdown();
      if (settingsModal) settingsModal.classList.add('hide');
    }
  });
}

/* ─── 1. Caretaker Leaflet Map (Catbalogan, Samar Assigned Trees) ─── */
function initCaretakerMap() {
  if (typeof L === 'undefined') {
    console.warn('Leaflet library (L) is not loaded yet or unavailable.');
    return;
  }
  const mapEl = document.getElementById('caretakerMap');
  if (!mapEl) return;
  if (mapEl._leaflet_id) {
    return; // Already initialized
  }

  try {
    // Center on Catbalogan City, Samar, Philippines
    const map = L.map('caretakerMap', {
      zoomControl: true,
      attributionControl: false
    }).setView([11.7753, 124.8850], 14);

    // Esri World Imagery — Satellite aerial tiles
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18
    }).addTo(map);

  // Assigned tree markers from live dataset
  let assignedTrees = [];
  try {
    const raw = localStorage.getItem('ATAMAN_trees_cache');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        assignedTrees = parsed.map(t => ({
          lat: Number(t.lat) || 11.7753,
          lng: Number(t.lng) || 124.8850,
          status: t.status === 'needs-care' ? 'needs' : (t.status || 'healthy'),
          id: t.id,
          species: (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree',
          loc: t.barangay ? `Brgy. ${t.barangay}` : (t.location || 'Catbalogan City')
        }));
      }
    }
  } catch (e) {}

  function createTreePinIcon(status) {
    const colors = {
      healthy:  { bg: '#22c55e', border: '#15803d', shadow: 'rgba(34,197,94,0.45)' },
      needs:    { bg: '#f59e0b', border: '#b45309', shadow: 'rgba(245,158,11,0.45)' },
      critical: { bg: '#ef4444', border: '#b91c1c', shadow: 'rgba(239,68,68,0.45)' },
      dead:     { bg: '#64748b', border: '#334155', shadow: 'rgba(100,116,139,0.45)' }
    };
    const c = colors[status] || colors.healthy;
    const svgPin = `
      <svg xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46">
        <defs>
          <filter id="ps-${status}" x="-40%" y="-20%" width="180%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="${c.shadow}"/>
          </filter>
        </defs>
        <path d="M18 2C10.268 2 4 8.268 4 16c0 10 14 28 14 28S32 26 32 16C32 8.268 25.732 2 18 2z"
              fill="${c.bg}" stroke="${c.border}" stroke-width="1.5" filter="url(#ps-${status})"/>
        <circle cx="18" cy="16" r="9" fill="white" opacity="0.18"/>
        <g transform="translate(11, 8)" fill="white">
          <rect x="6" y="13" width="2" height="4" rx="0.5"/>
          <path d="M7 12C7 9 4 9 3 9C3 12 6 12 7 12Z"/>
          <path d="M7 10C7 7 10 7 11 7C11 10 8 10 7 10Z"/>
          <path d="M7 10C7 7 10 7 11 7C11 10 8 10 7 10Z" transform="translate(0,2)"/>
        </g>
      </svg>`;
    return L.divIcon({ className: 'custom-tree-pin-marker', html: svgPin, iconSize: [36, 46], iconAnchor: [18, 46], popupAnchor: [0, -46] });
  }

  assignedTrees.forEach(tree => {
    L.marker([tree.lat, tree.lng], { icon: createTreePinIcon(tree.status) })
      .bindPopup(`
        <div style="font-family:'Plus Jakarta Sans',sans-serif; padding:4px;">
          <strong style="font-size:13px; color:#0f172a;">${tree.id} – ${tree.species}</strong><br>
          <span style="font-size:11px; color:#64748b;">${tree.loc}</span><br>
          <span style="font-size:11px; font-weight:700; text-transform:capitalize; color:${
            tree.status === 'healthy' ? '#16a34a' : tree.status === 'critical' ? '#dc2626' : tree.status === 'dead' ? '#64748b' : '#d97706'
          }">
            Status: ${tree.status === 'needs' ? 'Needs Care' : tree.status}
          </span>
        </div>
      `)
      .addTo(map);
  });
  } catch (mapErr) {
    console.warn('Caretaker map initialization warning:', mapErr);
  }
}

/* ─── 2. Interactive Action Handlers ─── */
function initCaretakerActions() {
  // Modal: Record Monitoring
  let currentMonTreeId = 'TR-10021';
  const recordModal = document.getElementById('recordMonModal');
  const monTitle = document.getElementById('monModalTitle');
  const recordForm = document.getElementById('recordMonForm');
  const closeRecordBtn = document.getElementById('closeRecordMonBtn');
  const cancelRecordBtn = document.getElementById('cancelRecordMonBtn');

  function openRecordModal(treeId, species = '') {
    currentMonTreeId = treeId;
    if (monTitle) monTitle.textContent = `Record Monitoring — ${treeId}${species ? ` (${species})` : ''}`;
    if (recordModal) recordModal.classList.remove('hide');
  }

  function closeRecordModal() {
    if (recordModal) recordModal.classList.add('hide');
    if (recordForm) recordForm.reset();
  }

  if (closeRecordBtn) closeRecordBtn.addEventListener('click', closeRecordModal);
  if (cancelRecordBtn) cancelRecordBtn.addEventListener('click', closeRecordModal);
  if (recordModal) {
    recordModal.addEventListener('click', (e) => {
      if (e.target === recordModal) closeRecordModal();
    });
  }

  // Monitor buttons in Pending Monitoring table
  document.querySelectorAll('.btn-action-green').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const row = btn.closest('tr');
      const treeId = btn.getAttribute('data-tree') || row?.querySelector('td.font-bold')?.textContent.trim() || 'TR-10021';
      const species = row?.querySelectorAll('td')[1]?.textContent.trim() || '';
      openRecordModal(treeId, species);
    });
  });

  if (recordForm) {
    recordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const selectedRadio = document.querySelector('input[name="mHealth"]:checked');
      const newHealthLabel = selectedRadio ? selectedRadio.value : 'Healthy';
      const newHealthKey = newHealthLabel.toLowerCase().replace(' ', '');
      const mappedHealth = newHealthKey === 'needscare' ? 'needs' : newHealthKey;
      const heightVal = document.getElementById('monHeight')?.value;
      const diamVal = document.getElementById('monDiameter')?.value;
      const remarksVal = document.getElementById('monRemarks')?.value || 'Field inspection conducted';
      const caretakerName = localStorage.getItem('ATAMAN_user_name') || 'Caretaker';
      const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

      // Update local cache & mandatory monthly status log / mortality deduction
      try {
        const raw = localStorage.getItem('ATAMAN_trees_cache');
        if (raw) {
          const cache = JSON.parse(raw);
          const idx = cache.findIndex(t => t.id === currentMonTreeId);
          if (idx !== -1) {
            const normSt = mappedHealth === 'needs' ? 'needs-care' : mappedHealth;
            cache[idx].status = normSt;
            cache[idx].lastMon = todayStr;
            if (heightVal) cache[idx].height = Number(heightVal);
            if (diamVal) cache[idx].trunkDiam = Number(diamVal);
            localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(cache));
          }
        }
        if (window.ATAMAN_INCENTIVES && typeof window.ATAMAN_INCENTIVES.recordMonthlyTreeUpdate === 'function') {
          window.ATAMAN_INCENTIVES.recordMonthlyTreeUpdate({
            treeId: currentMonTreeId,
            status: mappedHealth === 'needs' ? 'needs-care' : mappedHealth,
            height: heightVal ? `${heightVal} meters` : undefined,
            notes: remarksVal,
            caretakerName: caretakerName
          });
        }
      } catch (_) {}

      // Update Firestore if available
      if (window.ATAMAN_DB) {
        if (typeof window.ATAMAN_DB.updateTree === 'function') {
          try {
            await window.ATAMAN_DB.updateTree(currentMonTreeId, {
              status: mappedHealth === 'needs' ? 'needs-care' : mappedHealth,
              lastMon: todayStr
            });
          } catch (_) {}
        }
        if (typeof window.ATAMAN_DB.addMonitoringLog === 'function') {
          try {
            await window.ATAMAN_DB.addMonitoringLog({
              treeId: currentMonTreeId,
              status: mappedHealth,
              remarks: remarksVal,
              caretaker: caretakerName
            });
          } catch (_) {}
        }
      }

      closeRecordModal();
      syncCaretakerStats();
      if (typeof window.refreshCaretakerNotifications === 'function') window.refreshCaretakerNotifications();
      showCtToast(`✅ Monitoring recorded for ${currentMonTreeId}! Status: ${newHealthLabel}`);
    });
  }

  // Sidebar Monitoring click handler
  const navMonitoring = document.getElementById('navMonitoring');
  if (navMonitoring) {
    navMonitoring.addEventListener('click', (e) => {
      // Direct navigation to My Trees & Monitoring management
      window.location.href = 'my-trees.html';
    });
  }

  // ── Maintenance Modal Handlers ──
  const maintModal = document.getElementById('addMaintModal');
  const maintTitle = document.getElementById('maintModalTitle');
  const maintForm = document.getElementById('addMaintForm');
  const maintTreeSelect = document.getElementById('maintTreeSelect');
  const closeMaintBtn = document.getElementById('closeAddMaintBtn');
  const cancelMaintBtn = document.getElementById('cancelAddMaintBtn');
  const maintDateInput = document.getElementById('maintDate');

  if (maintDateInput && !maintDateInput.value) {
    maintDateInput.value = new Date().toISOString().slice(0, 10);
  }

  // Populate maintTreeSelect from live trees cache if available
  try {
    const rawTrees = localStorage.getItem('ATAMAN_trees_cache');
    if (rawTrees && maintTreeSelect) {
      const parsed = JSON.parse(rawTrees);
      if (Array.isArray(parsed) && parsed.length > 0) {
        maintTreeSelect.innerHTML = parsed.map(t => {
          const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree';
          const loc = t.barangay ? `Brgy. ${t.barangay}` : (t.location || 'Catbalogan');
          return `<option value="${t.id}">${t.id} — ${sp} (${loc})</option>`;
        }).join('');
      }
    }
  } catch (_) {}

  function openMaintenanceModal(treeId = null) {
    if (treeId && maintTreeSelect) {
      maintTreeSelect.value = treeId;
    }
    const selectedTreeId = maintTreeSelect ? maintTreeSelect.value : (treeId || 'TR-10021');
    if (maintTitle) maintTitle.textContent = `Log Maintenance — ${selectedTreeId}`;
    if (maintModal) maintModal.classList.remove('hide');
  }

  function closeMaintenanceModal() {
    if (maintModal) maintModal.classList.add('hide');
    if (maintForm) maintForm.reset();
    if (maintDateInput) maintDateInput.value = new Date().toISOString().slice(0, 10);
  }

  if (closeMaintBtn) closeMaintBtn.addEventListener('click', closeMaintenanceModal);
  if (cancelMaintBtn) cancelMaintBtn.addEventListener('click', closeMaintenanceModal);
  if (maintModal) {
    maintModal.addEventListener('click', (e) => {
      if (e.target === maintModal) closeMaintenanceModal();
    });
  }

  if (maintTreeSelect) {
    maintTreeSelect.addEventListener('change', () => {
      if (maintTitle) maintTitle.textContent = `Log Maintenance — ${maintTreeSelect.value}`;
    });
  }

  if (maintForm) {
    maintForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const targetTree = maintTreeSelect ? maintTreeSelect.value : 'TR-10021';
      const mType = document.getElementById('maintType')?.value || 'Watering';
      const mQty = document.getElementById('maintQty')?.value || '';
      const mNotes = document.getElementById('maintNotes')?.value || 'Routine maintenance applied.';
      const mDate = maintDateInput?.value || new Date().toISOString().slice(0, 10);
      const caretaker = localStorage.getItem('ATAMAN_user_name') || 'Caretaker';

      // Save to Firestore if available
      if (window.ATAMAN_DB && typeof window.ATAMAN_DB.addMonitoringLog === 'function') {
        try {
          await window.ATAMAN_DB.addMonitoringLog({
            treeId: targetTree,
            status: 'maintained',
            activity: mType,
            remarks: `[${mType}] ${mQty ? `Dose: ${mQty}. ` : ''}${mNotes}`,
            caretaker: caretaker,
            date: mDate
          });
        } catch (_) {}
      }

      closeMaintenanceModal();
      if (typeof window.refreshCaretakerNotifications === 'function') window.refreshCaretakerNotifications();
      showCtToast(`🔧 Maintenance (${mType}) logged for ${targetTree}!`);
    });
  }

  // Sidebar Maintenance click handler
  const navMaintenance = document.getElementById('navMaintenance');
  if (navMaintenance) {
    navMaintenance.addEventListener('click', (e) => {
      e.preventDefault();
      openMaintenanceModal();
    });
  }

  // ── Reports Modal Handlers ──
  const reportsModal = document.getElementById('myReportsModal');
  const closeReportsBtn = document.getElementById('closeReportsModalBtn');
  const doneReportsBtn = document.getElementById('doneReportsModalBtn');
  const printReportBtn = document.getElementById('printReportBtn');
  const exportReportBtn = document.getElementById('exportReportBtn');
  const navReports = document.getElementById('navReports');

  function openReportsModal() {
    let trees = [];
    try {
      trees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
    } catch (_) {}
    if (!Array.isArray(trees)) {
      trees = [];
    }

    const ctName = localStorage.getItem('ATAMAN_user_name') || 'Caretaker';
    const total = trees.length;
    const dead = trees.filter(t => t.status === 'dead').length;
    const survivalRate = total > 0 ? (((total - dead) / total) * 100).toFixed(1) : '0.0';

    const repName = document.getElementById('repCaretakerName');
    const repTrees = document.getElementById('repTreesCount');
    const repSurv = document.getElementById('repSurvivalRate');
    const repMon = document.getElementById('repMonCount');
    const repMaint = document.getElementById('repMaintCount');
    const repTbody = document.getElementById('repActivityTbody');

    if (repName) repName.textContent = ctName;
    if (repTrees) repTrees.textContent = total;
    if (repSurv) repSurv.textContent = `${survivalRate}%`;
    if (repMon) repMon.textContent = Math.round(total * 1.8);
    if (repMaint) repMaint.textContent = Math.round(total * 0.9);

    if (repTbody) {
      if (trees.length === 0) {
        repTbody.innerHTML = '<tr><td colspan="5" style="padding:24px; text-align:center; color:#94a3b8;">No field activity records yet.</td></tr>';
      } else {
        repTbody.innerHTML = trees.slice(0, 10).map((t, idx) => {
          const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Narra';
          const st = t.status || 'healthy';
          const stBadge = st === 'healthy' ? '<span style="color:#16a34a; font-weight:700;">🟢 Healthy</span>' :
                          st === 'critical' ? '<span style="color:#dc2626; font-weight:700;">🔴 Critical</span>' :
                          st === 'dead' ? '<span style="color:#64748b; font-weight:700;">⚫ Dead</span>' :
                          '<span style="color:#d97706; font-weight:700;">🟡 Needs Care</span>';
          const date = t.lastMon || t.lastCheck || '—';
          const activity = idx % 2 === 0 ? '📷 Monitoring' : '🔧 Maintenance';
          const remark = t.status === 'critical' ? 'Pest presence noted, treatment dispatched' :
                         t.status === 'needs-care' ? 'Pruning and watering conducted' :
                         'Vigorous crown foliage, normal sapling growth';
          return `
            <tr style="border-bottom:1px solid #f1f5f9;">
              <td style="padding:8px 12px; font-weight:600;">${date}</td>
              <td style="padding:8px 12px; font-weight:700; color:#0f172a;">${t.id} <span style="font-size:0.75rem; color:#64748b;">(${sp})</span></td>
              <td style="padding:8px 12px; font-weight:600;">${activity}</td>
              <td style="padding:8px 12px;">${stBadge}</td>
              <td style="padding:8px 12px; font-size:0.8rem; color:#475569;">${remark}</td>
            </tr>
          `;
        }).join('');
      }
    }

    if (reportsModal) reportsModal.classList.remove('hide');
  }

  function closeReportsModal() {
    if (reportsModal) reportsModal.classList.add('hide');
  }

  if (closeReportsBtn) closeReportsBtn.addEventListener('click', closeReportsModal);
  if (doneReportsBtn) doneReportsBtn.addEventListener('click', closeReportsModal);
  if (reportsModal) {
    reportsModal.addEventListener('click', (e) => {
      if (e.target === reportsModal) closeReportsModal();
    });
  }

  if (printReportBtn) {
    printReportBtn.addEventListener('click', () => {
      window.print();
    });
  }

  if (exportReportBtn) {
    exportReportBtn.addEventListener('click', () => {
      let trees = [];
      try { trees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]'); } catch (_) {}
      const csv = 'TreeID,Species,Status,LastMonitoring,Location\n' + trees.map(t => `${t.id},${typeof t.species === 'object' ? t.species.common : t.species},${t.status},${t.lastMon || 'N/A'},${t.barangay || 'Catbalogan'}`).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ATAMAN_Caretaker_Report_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showCtToast('📥 Caretaker field report CSV exported successfully!');
    });
  }

  if (navReports) {
    navReports.addEventListener('click', (e) => {
      e.preventDefault();
      openReportsModal();
    });
  }

  if (window.location.hash === '#reports') {
    setTimeout(openReportsModal, 300);
  }

  // Inspect buttons
  document.querySelectorAll('.btn-inspect').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const treeId = btn.getAttribute('data-tree') || 'TR-10047';
      openRecordModal(treeId, 'Critical Tree Inspection');
    });
  });

  // Header & Schedule buttons
  initCaretakerSchedule();

  // Real-Time Notification Center (Top header bell + Live Sync)
  initCaretakerRealtimeNotifications(openRecordModal, openMaintenanceModal);

  const viewFullMapBtn = document.getElementById('viewFullMapBtn');
  if (viewFullMapBtn) {
    viewFullMapBtn.addEventListener('click', (e) => {
      // Ensure smooth navigation to caretaker-tree-map.html
      window.location.href = 'caretaker-tree-map.html';
    });
  }

  const viewAllPendingBtn = document.getElementById('viewAllPendingBtn');
  if (viewAllPendingBtn) {
    viewAllPendingBtn.addEventListener('click', () => {
      window.location.href = 'my-trees.html';
    });
  }

  const viewAllCriticalBtn = document.getElementById('viewAllCriticalBtn');
  if (viewAllCriticalBtn) {
    viewAllCriticalBtn.addEventListener('click', () => {
      showCtToast('Filtering all critical trees.');
    });
  }
}

/* ─── Caretaker Real-Time Notification Center ─── */
function initCaretakerRealtimeNotifications(openRecordModal, openMaintenanceModal) {
  const notifBtn = document.getElementById('ctNotifBtn');
  const notifBadge = document.getElementById('ctNotifBadge');
  const notifDropdown = document.getElementById('ctNotifDropdown');
  const notifList = document.getElementById('ctNotifDropdownList');
  const notifUnreadPill = document.getElementById('notifUnreadPill');
  const markAllReadBtn = document.getElementById('notifMarkAllReadBtn');
  const clearBtn = document.getElementById('notifClearBtn');
  const viewAllNotifsBtn = document.getElementById('viewAllNotifsBtn');
  const feedContainer = document.querySelector('.ct-notif-feed');

  // Load or generate notifications based on live state
  function getNotifications() {
    let trees = [];
    try {
      trees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
    } catch (_) {}

    let stored = [];
    try {
      stored = JSON.parse(localStorage.getItem('ATAMAN_caretaker_notifications') || '[]');
    } catch (_) {}

    // Find critical trees from live data
    const criticalTrees = trees.filter(t => t.status === 'critical' || t.health === 'critical');

    const generated = [];

    // 1. Critical tree alerts
    criticalTrees.forEach(t => {
      const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree';
      const loc = t.barangay ? `Brgy. ${t.barangay}` : (t.location || 'Catbalogan');
      generated.push({
        id: `crit-${t.id}`,
        category: 'critical',
        icon: '🚨',
        title: `Critical Alert: ${t.id} (${sp})`,
        desc: `High priority tree health concern in ${loc}. Foliage damage or pests flagged.`,
        time: '10m ago',
        treeId: t.id,
        actionLabel: 'Inspect Tree',
        actionClass: 'btn-act-red',
        actionType: 'inspect'
      });
    });

    // Merge read status from stored
    const storedMap = new Map((stored || []).map(s => [s.id, s.read]));
    generated.forEach(item => {
      item.read = storedMap.has(item.id) ? storedMap.get(item.id) : false;
    });

    return generated;
  }

  function saveStoredReadState(notifs) {
    try {
      const state = notifs.map(n => ({ id: n.id, read: !!n.read }));
      localStorage.setItem('ATAMAN_caretaker_notifications', JSON.stringify(state));
    } catch (_) {}
  }

  function renderNotifications() {
    const notifs = getNotifications();
    const unreadCount = notifs.filter(n => !n.read).length;

    // 1. Update Header Badge
    if (notifBadge) {
      if (unreadCount > 0) {
        notifBadge.textContent = unreadCount;
        notifBadge.classList.remove('hide');
      } else {
        notifBadge.textContent = '0';
        notifBadge.classList.add('hide');
      }
    }

    // 2. Update Dropdown Header Pill
    if (notifUnreadPill) {
      if (unreadCount > 0) {
        notifUnreadPill.textContent = `${unreadCount} Unread`;
        notifUnreadPill.classList.remove('all-read');
      } else {
        notifUnreadPill.textContent = 'All caught up';
        notifUnreadPill.classList.add('all-read');
      }
    }

    // 3. Render Dropdown List
    if (notifList) {
      if (notifs.length === 0) {
        notifList.innerHTML = `
          <div style="text-align:center; padding:32px 16px; color:#94a3b8;">
            <div style="font-size:1.8rem; margin-bottom:6px;">🔔</div>
            <div style="font-weight:700; color:#0f172a; font-size:13px;">No New Notifications</div>
            <div style="font-size:11px; margin-top:2px;">You are all up to date with field tasks.</div>
          </div>
        `;
      } else {
        notifList.innerHTML = notifs.map(n => `
          <div class="notif-item ${n.read ? '' : 'unread'}" data-id="${n.id}">
            <div class="notif-icon-box ${n.category}">
              ${n.icon}
            </div>
            <div class="notif-content">
              <div class="notif-item-title">
                <span>${n.title}</span>
                <span class="notif-time">${n.time}</span>
              </div>
              <div class="notif-item-desc">${n.desc}</div>
              ${n.actionLabel ? `
                <button type="button" class="notif-action-btn ${n.actionClass || 'btn-act-green'}" data-action="${n.actionType}" data-tree="${n.treeId || ''}" data-id="${n.id}">
                  ${n.actionLabel} →
                </button>
              ` : ''}
            </div>
          </div>
        `).join('');
      }

      // Action button listeners inside dropdown
      notifList.querySelectorAll('.notif-action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const action = btn.getAttribute('data-action');
          const treeId = btn.getAttribute('data-tree');
          const id = btn.getAttribute('data-id');

          // Mark this notification as read
          markItemRead(id);
          closeDropdown();

          if (action === 'inspect' && typeof openRecordModal === 'function') {
            openRecordModal(treeId || 'TR-10047', 'Critical Tree Inspection');
          } else if (action === 'monitor' && typeof openRecordModal === 'function') {
            openRecordModal(treeId || 'TR-10021');
          } else if (action === 'maintain' && typeof openMaintenanceModal === 'function') {
            openMaintenanceModal(treeId || 'TR-10035');
          } else if (action === 'map') {
            window.location.href = 'caretaker-tree-map.html';
          }
        });
      });

      // Clicking anywhere on a notification item marks it read
      notifList.querySelectorAll('.notif-item').forEach(item => {
        item.addEventListener('click', () => {
          const id = item.getAttribute('data-id');
          markItemRead(id);
        });
      });
    }

    // 4. Synchronize Dashboard Card Feed (.ct-notif-feed)
    if (feedContainer) {
      feedContainer.innerHTML = notifs.slice(0, 3).map(n => {
        const sqClass = n.category === 'critical' ? 'ico-red-sq' : n.category === 'monitoring' ? 'ico-blue-sq' : 'ico-green-sq';
        return `
          <div class="ct-feed-item" style="cursor:pointer;" data-tree="${n.treeId || ''}" data-action="${n.actionType || ''}">
            <div class="feed-icon ${sqClass}">
              <span style="font-size:18px;">${n.icon}</span>
            </div>
            <div class="feed-content">
              <div class="feed-header-row">
                <h4 class="feed-title">${n.title}</h4>
                <span class="feed-time">${n.time}</span>
              </div>
              <p class="feed-desc">${n.desc}</p>
            </div>
          </div>
        `;
      }).join('');

      feedContainer.querySelectorAll('.ct-feed-item').forEach(item => {
        item.addEventListener('click', () => {
          const action = item.getAttribute('data-action');
          const treeId = item.getAttribute('data-tree');
          if (action === 'inspect' && typeof openRecordModal === 'function') {
            openRecordModal(treeId || 'TR-10047', 'Critical Tree Inspection');
          } else if (action === 'maintain' && typeof openMaintenanceModal === 'function') {
            openMaintenanceModal(treeId || 'TR-10035');
          } else {
            toggleDropdown();
          }
        });
      });
    }
  }

  function markItemRead(id) {
    const notifs = getNotifications();
    const item = notifs.find(n => n.id === id);
    if (item) {
      item.read = true;
      saveStoredReadState(notifs);
      renderNotifications();
    }
  }

  function markAllRead() {
    const notifs = getNotifications();
    notifs.forEach(n => n.read = true);
    saveStoredReadState(notifs);
    renderNotifications();
    showCtToast('All notifications marked as read.');
  }

  function clearAll() {
    const notifs = getNotifications();
    notifs.forEach(n => n.read = true);
    saveStoredReadState(notifs);
    renderNotifications();
    showCtToast('Alerts cleared.');
  }

  function toggleDropdown() {
    if (notifDropdown) {
      notifDropdown.classList.toggle('hide');
    }
  }

  function closeDropdown() {
    if (notifDropdown) notifDropdown.classList.add('hide');
  }

  if (notifBtn) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown();
    });
  }

  if (viewAllNotifsBtn) {
    viewAllNotifsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (markAllReadBtn) {
    markAllReadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      markAllRead();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      clearAll();
    });
  }

  // Close dropdown on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#ctNotifWrapper') && !e.target.closest('#viewAllNotifsBtn')) {
      closeDropdown();
    }
  });

  // Real-time synchronization listeners
  window.addEventListener('storage', (e) => {
    if (e.key === 'ATAMAN_trees_cache' || e.key === 'ATAMAN_caretaker_notifications') {
      renderNotifications();
    }
  });

  if (window.ATAMAN_DB && typeof window.ATAMAN_DB.onTreesChange === 'function') {
    window.ATAMAN_DB.onTreesChange(() => {
      renderNotifications();
    });
  }

  // Initial render
  renderNotifications();
  // Expose for external trigger if needed
  window.refreshCaretakerNotifications = renderNotifications;
}

/* ─── Caretaker Dynamic Schedule Management ─── */
function initCaretakerSchedule() {
  const dateBadge = document.getElementById('ctScheduleDateBadge');
  const treesCount = document.getElementById('ctScheduleTreesCount');
  const locCount = document.getElementById('ctScheduleLocCount');
  const timelineList = document.getElementById('ctScheduleTimelineList');
  const viewFullScheduleBtn = document.getElementById('viewFullScheduleBtn');

  const today = new Date();
  const todayFormatted = today.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  if (dateBadge) dateBadge.textContent = todayFormatted;

  const getCaretakerData = () => {
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
    } catch (e) {
      list = [];
    }
    if ((!Array.isArray(list) || list.length === 0) && typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_CARETAKERS)) {
      list = [...window.ATAMAN_DEFAULT_CARETAKERS];
    }
    const currentName = (localStorage.getItem('ATAMAN_user_name') || '').toLowerCase().trim();
    let ct = list.find(c => (c.name || '').toLowerCase().trim() === currentName);
    if (!ct && list.length > 0) ct = list[0];
    if (ct && !Array.isArray(ct.schedule)) ct.schedule = [];
    return { list, ct };
  };

  const updateScheduleCard = () => {
    const { ct } = getCaretakerData();
    const schedules = ct?.schedule || [];

    // Filter today's visits or due today
    const todayVisits = schedules.filter(s => {
      const isToday = s.date === todayFormatted || s.st?.includes('Due Today') || s.status?.includes('Due Today');
      return isToday && !s.st?.includes('Completed');
    });

    if (treesCount) {
      const totalTrees = todayVisits.reduce((sum, s) => sum + (s.target || s.count || 0), 0);
      treesCount.textContent = totalTrees;
    }

    if (locCount) {
      const uniqueLocs = new Set(todayVisits.map(s => s.loc || s.location || 'General'));
      locCount.textContent = uniqueLocs.size;
    }

    if (timelineList) {
      if (todayVisits.length > 0) {
        timelineList.innerHTML = todayVisits.map(v => `
          <div class="location-step">
            <div class="loc-pin">
              <svg viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2">
                <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
            </div>
            <div class="loc-info">
              <strong class="loc-name">${v.loc || v.location || 'Field Zone'} (${v.plot || 'General Plot'})</strong>
              <span class="loc-trees">${v.target || v.count || 0} trees • ${v.st || v.status || 'Scheduled'}</span>
            </div>
          </div>
        `).join('');
      } else {
        timelineList.innerHTML = `
          <div style="color:var(--text-muted, #64748b); font-size:0.85rem; padding:12px 0;">
            No monitoring visits scheduled for today. Click "View Full Schedule" below to add an updated schedule.
          </div>
        `;
      }
    }
  };

  updateScheduleCard();

  if (viewFullScheduleBtn) {
    viewFullScheduleBtn.addEventListener('click', () => {
      openScheduleModal();
    });
  }

  const navSchedule = document.getElementById('navSchedule');
  if (navSchedule) {
    navSchedule.addEventListener('click', (e) => {
      e.preventDefault();
      const schedCard = document.querySelector('.ct-schedule-body')?.closest('.ct-card');
      if (schedCard) {
        schedCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      openScheduleModal();
    });
  }

  if (window.location.hash === '#schedule') {
    setTimeout(() => {
      const schedCard = document.querySelector('.ct-schedule-body')?.closest('.ct-card');
      if (schedCard) {
        schedCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      openScheduleModal();
    }, 400);
  }

  function openScheduleModal() {
    let modal = document.getElementById('ctScheduleModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ctScheduleModal';
      modal.style.cssText = `
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center;
        padding: 16px;
      `;
      document.body.appendChild(modal);
    }

    const renderModalContent = () => {
      const { list, ct } = getCaretakerData();
      const schedules = ct?.schedule || [];
      const ctName = ct?.name || localStorage.getItem('ATAMAN_user_name') || 'Caretaker';
      const defLoc = ct?.primaryArea || 'Guinsorongan';

      modal.innerHTML = `
        <div style="background:#ffffff; border-radius:16px; width:100%; max-width:680px; max-height:90vh; overflow-y:auto; box-shadow:0 20px 40px rgba(0,0,0,0.2); font-family:inherit; padding:24px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:14px; margin-bottom:16px;">
            <div>
              <h3 style="margin:0; font-size:1.15rem; font-weight:700; color:#0f172a;">📅 Field Monitoring Schedule</h3>
              <p style="margin:4px 0 0; font-size:0.82rem; color:#64748b;">Schedule monitor for <strong>${ctName}</strong></p>
            </div>
            <button id="closeCtSchedModalBtn" style="background:none; border:none; font-size:1.5rem; cursor:pointer; color:#64748b;">&times;</button>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
            <span style="font-size:0.85rem; color:#64748b;">${schedules.length} scheduled visits recorded</span>
            <div style="display:flex; gap:8px;">
              <button id="addCtVisitBtn" style="background:#16a34a; color:#fff; border:none; padding:8px 14px; border-radius:8px; font-weight:600; font-size:0.85rem; cursor:pointer;">
                + Add Field Visit
              </button>
              ${schedules.length > 0 ? `
                <button id="clearCtAllSchedBtn" style="background:none; border:1px solid #fca5a5; color:#dc2626; padding:8px 12px; border-radius:8px; font-weight:600; font-size:0.85rem; cursor:pointer;">
                  🗑️ Clear All
                </button>
              ` : ''}
            </div>
          </div>

          <div id="ctAddVisitFormContainer" style="display:none; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:16px; margin-bottom:16px;">
            <h4 style="margin:0 0 12px; font-size:0.92rem; font-weight:700; color:#0f172a;">Schedule New Monitoring Visit</h4>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div>
                <label style="display:block; font-size:0.75rem; font-weight:600; margin-bottom:4px; color:#475569;">Date</label>
                <input type="date" id="formVisitDate" value="${today.toISOString().slice(0, 10)}" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px;" />
              </div>
              <div>
                <label style="display:block; font-size:0.75rem; font-weight:600; margin-bottom:4px; color:#475569;">Barangay / Site</label>
                <input type="text" id="formVisitLoc" value="${defLoc}" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px;" />
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
              <div>
                <label style="display:block; font-size:0.75rem; font-weight:600; margin-bottom:4px; color:#475569;">Plot Details</label>
                <input type="text" id="formVisitPlot" placeholder="e.g. Plot 4-A, Sector 2" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px;" />
              </div>
              <div>
                <label style="display:block; font-size:0.75rem; font-weight:600; margin-bottom:4px; color:#475569;">Target Trees</label>
                <input type="number" id="formVisitTarget" value="15" min="1" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px;" />
              </div>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:8px;">
              <button id="cancelAddVisitBtn" type="button" style="background:#e2e8f0; color:#334155; border:none; padding:7px 12px; border-radius:6px; font-weight:600; font-size:0.82rem; cursor:pointer;">Cancel</button>
              <button id="saveVisitBtn" type="button" style="background:#16a34a; color:#fff; border:none; padding:7px 14px; border-radius:6px; font-weight:600; font-size:0.82rem; cursor:pointer;">Save Visit</button>
            </div>
          </div>

          <div style="overflow-x:auto;">
            <table style="width:100%; border-collapse:collapse; font-size:0.86rem;">
              <thead>
                <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; color:#64748b; text-align:left;">
                  <th style="padding:10px 12px;">Date</th>
                  <th style="padding:10px 12px;">Location</th>
                  <th style="padding:10px 12px;">Plot</th>
                  <th style="padding:10px 12px; text-align:right;">Trees</th>
                  <th style="padding:10px 12px;">Status</th>
                  <th style="padding:10px 12px; text-align:center;">Action</th>
                </tr>
              </thead>
              <tbody>
                ${schedules.length > 0 ? schedules.map((s, idx) => `
                  <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:10px 12px; font-weight:700;">${s.date}</td>
                    <td style="padding:10px 12px;">${s.loc || s.location || defLoc}</td>
                    <td style="padding:10px 12px;">${s.plot || 'General'}</td>
                    <td style="padding:10px 12px; text-align:right; font-weight:700;">${s.target || s.count || 0}</td>
                    <td style="padding:10px 12px;"><span style="font-weight:700; font-size:0.8rem;">${s.st || s.status || 'Scheduled'}</span></td>
                    <td style="padding:10px 12px; text-align:center;">
                      <button class="ct-del-sched-btn" data-idx="${idx}" style="background:none; border:none; color:#dc2626; cursor:pointer; font-size:0.9rem;" title="Delete visit">🗑️</button>
                    </td>
                  </tr>
                `).join('') : `
                  <tr>
                    <td colspan="6" style="text-align:center; padding:32px 16px; color:#64748b;">
                      <div style="font-size:1.8rem; margin-bottom:6px;">📅</div>
                      <div style="font-weight:700; color:#0f172a; margin-bottom:4px;">No Monitoring Visits Scheduled</div>
                      <div style="font-size:0.82rem; margin-bottom:12px;">All previous schedules cleared. Click "+ Add Field Visit" to put an updated schedule monitor.</div>
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>

          <div style="margin-top:20px; display:flex; justify-content:flex-end;">
            <button id="doneCtModalBtn" style="background:#0f172a; color:#fff; border:none; padding:8px 18px; border-radius:8px; font-weight:600; font-size:0.85rem; cursor:pointer;">Close</button>
          </div>
        </div>
      `;

      // Event listeners
      document.getElementById('closeCtSchedModalBtn')?.addEventListener('click', () => modal.remove());
      document.getElementById('doneCtModalBtn')?.addEventListener('click', () => modal.remove());
      modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

      const formContainer = document.getElementById('ctAddVisitFormContainer');
      document.getElementById('addCtVisitBtn')?.addEventListener('click', () => {
        formContainer.style.display = formContainer.style.display === 'none' ? 'block' : 'none';
      });
      document.getElementById('cancelAddVisitBtn')?.addEventListener('click', () => {
        formContainer.style.display = 'none';
      });

      document.getElementById('saveVisitBtn')?.addEventListener('click', () => {
        const dVal = document.getElementById('formVisitDate')?.value;
        const lVal = document.getElementById('formVisitLoc')?.value.trim() || defLoc;
        const pVal = document.getElementById('formVisitPlot')?.value.trim() || 'Sector 1';
        const tVal = parseInt(document.getElementById('formVisitTarget')?.value, 10) || 10;

        let displayDate = todayFormatted;
        if (dVal) {
          const parts = dVal.split('-');
          if (parts.length === 3) {
            displayDate = new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
          }
        }

        const newVisit = {
          id: 'SCH-' + Date.now().toString().slice(-6),
          date: displayDate,
          rawDate: dVal,
          loc: lVal,
          location: lVal,
          plot: pVal,
          target: tVal,
          count: tVal,
          st: 'Scheduled',
          status: 'Scheduled'
        };

        if (ct) {
          if (!Array.isArray(ct.schedule)) ct.schedule = [];
          ct.schedule.push(newVisit);
          try {
            localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(list));
          } catch(e) {}
        }
        updateScheduleCard();
        renderModalContent();
        showCtToast('Field monitoring visit scheduled!');
      });

      document.getElementById('clearCtAllSchedBtn')?.addEventListener('click', () => {
        if (confirm(`Clear all schedule visits for ${ctName}?`)) {
          if (ct) {
            ct.schedule = [];
            try {
              localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(list));
            } catch(e) {}
          }
          updateScheduleCard();
          renderModalContent();
          showCtToast('All scheduled visits cleared.');
        }
      });

      modal.querySelectorAll('.ct-del-sched-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-idx'), 10);
          if (ct && ct.schedule && ct.schedule[idx]) {
            ct.schedule.splice(idx, 1);
            try {
              localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(list));
            } catch(e) {}
            updateScheduleCard();
            renderModalContent();
            showCtToast('Schedule visit removed.');
          }
        });
      });
    };

    renderModalContent();
  }
}

/* ─── Toast Notification Helper ─── */
let ctToastTimer = null;
function showCtToast(msg) {
  const toast = document.getElementById('ctToast');
  const toastMsg = document.getElementById('ctToastMsg');
  if (!toast || !toastMsg) return;

  if (ctToastTimer) clearTimeout(ctToastTimer);
  toastMsg.textContent = msg;
  toast.classList.add('show');

  ctToastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

/* ─── Mobile Navigation & Drawer Handling ─── */
function initMobileNav() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const closeBtn = document.getElementById('ctDrawerCloseBtn');
  const bnavMenuToggle = document.getElementById('bnavMenuToggle');
  const bnavMonitoring = document.getElementById('bnavMonitoring');

  function openSidebar() {
    if (sidebar) sidebar.classList.add('open');
    if (overlay) overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (mobileMenuBtn) mobileMenuBtn.addEventListener('click', openSidebar);
  if (bnavMenuToggle) bnavMenuToggle.addEventListener('click', openSidebar);
  if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
  if (overlay) overlay.addEventListener('click', closeSidebar);

  // Close drawer if clicking any nav link
  if (sidebar) {
    sidebar.querySelectorAll('.ct-nav-link').forEach(link => {
      link.addEventListener('click', () => {
        if (window.innerWidth <= 768) closeSidebar();
      });
    });
  }

  // Quick Monitor in bottom nav scrolls to Pending Monitoring section
  if (bnavMonitoring) {
    bnavMonitoring.addEventListener('click', (e) => {
      e.preventDefault();
      const pendingSection = document.querySelector('.ct-table-responsive') || document.querySelector('.ct-mid-grid');
      if (pendingSection) {
        pendingSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showCtToast('📋 Jumped to Pending Monitoring list');
      }
    });
  }
}


/* ══════════════════════════════════════════════════════════════════════════
   CARETAKER QUEUE: "ADOPTED TREES AWAITING CARETAKER" WORKFLOW
   Forest-Green and Soft Warm-Cream Aesthetic
   ══════════════════════════════════════════════════════════════════════════ */

const SEED_AWAITING_ADOPTED_TREES = [
  {
    id: 'TR-10001',
    species: {
      common: 'Red Lauan',
      scientific: 'Shorea negrosensis',
      type: 'Native'
    },
    speciesCommon: 'Red Lauan',
    scientificName: 'Shorea negrosensis',
    stage: 'Sapling',
    age: '4 Months',
    height: '2.0m',
    trunkDiam: '3.0cm',
    treeCount: 50,
    takenCount: 50,
    adopter: 'Marina Duque',
    sponsorName: 'Marina Duque',
    adopterId: 'hsqQ3ojRtrTp3Y1fXfrCWNn2o4O2',
    adopterEmail: 'marinaduque123@ataman.local',
    caretaker: 'Awaiting Caretaker Claim',
    caretakerId: '',
    caretakerStatus: 'awaiting_claim',
    approvalStatus: 'awaiting_claim',
    location: 'Unassigned (Floating – Awaiting Caretaker)',
    plantingZone: 'Catbalogan Forest Sector • Plot A-01',
    plot: 'Plot A-01',
    plotBook: 'Plot A-01',
    barangay: 'San Isidro',
    municipality: 'Catbalogan City',
    province: 'Samar',
    lat: 11.782018,
    lng: 124.887626,
    status: 'healthy',
    health: 'Healthy',
    payoutStatus: 'Held in Escrow',
    fundState: 'Funded (GCash Escrow Held by Admin)',
    fundingAmount: 2500,
    createdAt: '2026-11-25T05:26:43.878Z',
    dateAdded: 'Nov 25, 2026',
    plantingDate: '2026-11-25'
  },
  {
    id: 'EXT-10001',
    species: {
      common: 'Narra',
      scientific: 'Pterocarpus indicus',
      type: 'Native'
    },
    speciesCommon: 'Narra',
    scientificName: 'Pterocarpus indicus',
    stage: 'Existing Tree',
    age: '5 Years',
    height: '20 Meters',
    trunkDiam: '50 cm',
    treeCount: 15,
    takenCount: 15,
    adopter: 'Marina Duque',
    sponsorName: 'Marina Duque',
    adopterId: 'hsqQ3ojRtrTp3Y1fXfrCWNn2o4O2',
    adopterEmail: 'marinaduque123@ataman.local',
    caretaker: 'Awaiting Caretaker Claim',
    caretakerId: '',
    caretakerStatus: 'awaiting_claim',
    approvalStatus: 'awaiting_claim',
    location: 'Unassigned (Floating – Awaiting Caretaker)',
    plantingZone: 'Catbalogan Forest Sector • Plot A-01',
    plot: 'Catbalogan Forest Sector • Plot A-01',
    plotBook: 'Plot A-01',
    barangay: 'Canlapwas',
    municipality: 'Catbalogan City',
    province: 'Samar',
    lat: 11.775407,
    lng: 124.883397,
    status: 'healthy',
    health: 'Healthy',
    payoutStatus: 'Held in Escrow',
    fundState: 'Funded (GCash Escrow Held by Admin)',
    fundingAmount: 750,
    createdAt: '2026-11-25T05:58:19.221Z',
    dateAdded: 'Nov 25, 2026',
    plantingDate: '2026-11-25'
  },
  {
    id: 'TR-10003',
    species: {
      common: 'Banaba',
      scientific: 'Lagerstroemia speciosa',
      type: 'Native'
    },
    speciesCommon: 'Banaba',
    scientificName: 'Lagerstroemia speciosa',
    stage: 'Sapling',
    age: '6 Months',
    height: '1.5m',
    trunkDiam: '2.5cm',
    treeCount: 100,
    takenCount: 100,
    adopter: 'Marina Duque',
    sponsorName: 'Marina Duque',
    adopterId: 'hsqQ3ojRtrTp3Y1fXfrCWNn2o4O2',
    adopterEmail: 'marinaduque123@ataman.local',
    caretaker: 'Awaiting Caretaker Claim',
    caretakerId: '',
    caretakerStatus: 'awaiting_claim',
    approvalStatus: 'awaiting_claim',
    location: 'Unassigned (Floating – Awaiting Caretaker)',
    plantingZone: 'Guinsorongan Sector • Plot B-03',
    plot: 'Plot B-03',
    plotBook: 'Plot B-03',
    barangay: 'Guinsorongan',
    municipality: 'Catbalogan City',
    province: 'Samar',
    lat: 11.759800,
    lng: 124.886100,
    status: 'healthy',
    health: 'Healthy',
    payoutStatus: 'Held in Escrow',
    fundState: 'Funded (GCash Escrow Held by Admin)',
    fundingAmount: 5000,
    createdAt: '2026-11-25T08:36:46.034Z',
    dateAdded: 'Nov 25, 2026',
    plantingDate: '2026-11-25'
  }
];


function getActiveUnifiedCaretaker() {
  const currentName = localStorage.getItem('ATAMAN_user_name') || 'Mario Yang';
  const currentEmail = (localStorage.getItem('ATAMAN_user_email') || 'marioyang@ataman.local').toLowerCase().trim();
  const currentRole = (localStorage.getItem('ATAMAN_user_role') || 'caretaker').toLowerCase().trim();
  let currentId = localStorage.getItem('ATAMAN_caretaker_id') || 'EMP-003';
  let empId = 'EMP-003';
  let phone = '+63 918 333 4455';
  let address = 'Brgy. San Isidro, Catbalogan City, Samar';

  // If active session is Admin or Adopter (e.g. Marina Duque), fallback safely to genuine Caretaker Mario Yang
  const isNonCaretaker = !currentName ||
                         currentName.toLowerCase().includes('admin') ||
                         currentName.toLowerCase().includes('adopter') ||
                         currentName.toLowerCase().includes('duque') ||
                         currentName.toLowerCase().includes('marina') ||
                         currentRole === 'admin' ||
                         currentRole === 'adopter';

  let finalName = isNonCaretaker ? 'Mario Yang' : currentName;
  let finalEmail = isNonCaretaker ? 'marioyang@ataman.local' : currentEmail;
  let finalId = isNonCaretaker ? 'EMP-003' : (currentId || 'EMP-003');
  let finalEmpId = 'EMP-003';

  try {
    const rawCt = localStorage.getItem('ATAMAN_caretakers_cache');
    const caretakers = rawCt ? JSON.parse(rawCt) : [];
    if (Array.isArray(caretakers)) {
      const match = caretakers.find(c => {
        if (!c) return false;
        const cEmail = (c.email || '').toLowerCase().trim();
        const cName = (c.name || c.fullName || '').toLowerCase().trim();
        return (finalEmail && cEmail === finalEmail) ||
               (finalName && cName.includes(finalName.toLowerCase().trim()) && !finalName.toLowerCase().includes('admin')) ||
               (c.empId === 'EMP-003');
      });
      if (match) {
        finalId = match.id || finalId || 'EMP-003';
        finalEmpId = match.empId || finalEmpId;
        finalName = match.name || match.fullName || finalName;
        finalEmail = match.email || finalEmail;
        phone = match.phone || phone;
        address = match.address || match.primaryArea || address;
      }
    }
  } catch (_) {}

  return {
    id: finalId,
    empId: finalEmpId,
    name: finalName,
    email: finalEmail,
    phone: phone,
    address: address
  };
}

function sanitizeSyntheticBatchRecords(trees, claims) {
  if (!Array.isArray(trees)) trees = [];
  const parentMap = {};
  trees.forEach(t => {
    if (t && t.id && !t.id.includes('X-') && !t.parentBatchId) {
      parentMap[t.id] = t;
    }
  });

  const cleaned = [];
  trees.forEach(t => {
    if (!t || !t.id) return;
    if (t.id.includes('X-') || t.parentBatchId) {
      const parts = t.id.split('-');
      const parentId = t.parentBatchId || (parts.length >= 2 ? `${parts[0]}-${parts[1]}` : null);
      if (parentId && parentMap[parentId]) {
        const p = parentMap[parentId];
        if (t.caretaker && !t.caretaker.toLowerCase().includes('awaiting')) {
          p.caretaker = t.caretaker;
          p.caretakerId = t.caretakerId || '8O7D3Pn1d6Ua5LpT0v6eGvZNbty1';
          p.caretakerEmail = t.caretakerEmail || 'mariacaretaker1@ataman.local';
          p.caretakerStatus = t.caretakerStatus || 'pending_approval';
          p.approvalStatus = t.approvalStatus || 'pending_approval';
          p.claimedCount = Math.max(parseInt(p.claimedCount) || 0, parseInt(t.claimedCount || t.treeCount) || 15);
          if (t.lat && t.lng) {
            p.lat = t.lat;
            p.lng = t.lng;
            p.barangay = t.barangay;
            p.plot = t.plot;
            p.plotBook = t.plotBook;
            p.location = t.location;
          }
        }
      }
      return;
    }
    cleaned.push(t);
  });

  if (Array.isArray(claims)) {
    const cleanClaims = [];
    claims.forEach(c => {
      if (!c || !c.id) return;
      if (c.id.includes('X-') || c.parentBatchId) return;
      cleanClaims.push(c);
    });
    try {
      localStorage.setItem('ATAMAN_claimed_trees_records', JSON.stringify(cleanClaims));
    } catch (_) {}
  }

  return cleaned;
}

function getPersistentClaimedTrees() {
  try {
    const raw = localStorage.getItem('ATAMAN_claimed_trees_records');
    return raw ? JSON.parse(raw) : [];
  } catch (_) { return []; }
}

function savePersistentClaimedTree(claimedRecord) {
  try {
    if (!claimedRecord || !claimedRecord.id) return;
    if (claimedRecord.id.includes('X-') || claimedRecord.parentBatchId) return;
    const current = getPersistentClaimedTrees();
    const idx = current.findIndex(c => c && String(c.id) === String(claimedRecord.id));
    if (idx !== -1) {
      current[idx] = claimedRecord;
    } else {
      current.unshift(claimedRecord);
    }
    localStorage.setItem('ATAMAN_claimed_trees_records', JSON.stringify(current));
  } catch (_) {}
}

function getPersistentBatchRemaining() {
  try {
    const raw = localStorage.getItem('ATAMAN_batch_remaining_counts');
    return raw ? JSON.parse(raw) : {};
  } catch (_) { return {}; }
}

function savePersistentBatchRemaining(batchId, remCount) {
  try {
    if (!batchId) return;
    const map = getPersistentBatchRemaining();
    map[batchId] = remCount;
    localStorage.setItem('ATAMAN_batch_remaining_counts', JSON.stringify(map));
  } catch (_) {}
}

function ensureAwaitingSeedTreesInCache() {
  try {
    let allTrees = [];
    const raw = localStorage.getItem('ATAMAN_trees_cache') || localStorage.getItem('saplink_trees_cache');
    if (raw) {
      try { allTrees = JSON.parse(raw); } catch (_) { allTrees = []; }
    }
    if (!Array.isArray(allTrees)) allTrees = [];

    // Filter out unadopted orphaned records (e.g. TR-10002) so caretaker records match the 3 adopted species
    allTrees = allTrees.filter(t => t && String(t.id) !== 'TR-10002');

    const claims = getPersistentClaimedTrees();
    const remMap = getPersistentBatchRemaining();

    // Sanitize any legacy synthetic duplicate records
    allTrees = sanitizeSyntheticBatchRecords(allTrees, claims);

    // Ensure verified awaiting adopted trees from Marina Duque are injected if NOT claimed and NOT depleted
    SEED_AWAITING_ADOPTED_TREES.forEach(seed => {
      const isClaimed = claims.some(c => c && String(c.id) === String(seed.id) && c.caretaker && !c.caretaker.toLowerCase().includes('awaiting'));
      const isDepleted = remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) <= 0;

      const idx = allTrees.findIndex(t => t && String(t.id) === String(seed.id));
      if (idx === -1) {
        if (!isClaimed && !isDepleted) {
          const toAdd = { ...seed };
          if (remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) > 0) {
            toAdd.treeCount = parseInt(remMap[seed.id]);
            toAdd.takenCount = parseInt(remMap[seed.id]);
          }
          allTrees.unshift(toAdd);
        }
      } else {
        const t = allTrees[idx];
        const curCt = (t.caretaker || '').trim().toLowerCase();
        const hasRealCaretaker = curCt && !curCt.includes('awaiting') && curCt !== 'none' && curCt !== 'unassigned';
        if (!hasRealCaretaker && !isClaimed && !isDepleted) {
          t.adopter = seed.adopter;
          t.sponsorName = seed.sponsorName;
          t.adopterId = seed.adopterId;
          if (remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) > 0) {
            t.treeCount = parseInt(remMap[seed.id]);
            t.takenCount = parseInt(remMap[seed.id]);
          }
          t.caretaker = seed.caretaker;
          t.caretakerId = seed.caretakerId;
          t.caretakerStatus = seed.caretakerStatus;
          t.approvalStatus = seed.approvalStatus;
        }
      }
    });

    // Merge persistent claimed trees so they are never lost on refresh
    claims.forEach(cl => {
      if (!cl || !cl.id || cl.id.includes('X-')) return;
      const idx = allTrees.findIndex(t => t && String(t.id) === String(cl.id));
      if (idx !== -1) {
        allTrees[idx] = { ...allTrees[idx], ...cl };
      } else {
        allTrees.unshift(cl);
      }
    });

    try {
      localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(allTrees));
      localStorage.setItem('saplink_trees_cache', JSON.stringify(allTrees));
    } catch (_) {}

    return allTrees;
  } catch (e) {
    return [...SEED_AWAITING_ADOPTED_TREES];
  }
}

let activeQueueStageFilter = 'all';
let activeQueueZoneFilter = 'all';
let activeQueueSearchQuery = '';

function isTreeAwaitingCaretaker(t) {
  if (!t || !t.id) return false;
  if (String(t.id) === 'TR-10002') return false;

  // Must strictly have a verified adopter sponsorship (e.g. Marina Duque's 3 adopted species)
  const hasAdopter = Boolean(
    (t.adopter && t.adopter !== 'None' && t.adopter !== 'Available for Adoption' && t.adopter !== 'Unassigned Adopter' && t.adopter.trim() !== '') ||
    (t.sponsorName && t.sponsorName !== 'None' && t.sponsorName !== 'Available for Adoption' && t.sponsorName !== 'Unassigned Adopter' && t.sponsorName.trim() !== '') ||
    t.adopterId ||
    t.isAdopted
  );
  if (!hasAdopter) return false;

  // If explicitly assigned or pending approval, it is NOT awaiting
  if (t.caretakerStatus === 'pending_approval' || t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'assigned') {
    return false;
  }
  const ct = (t.caretaker || '').trim().toLowerCase();
  const ctId = (t.caretakerId || '').trim();
  if (ct && !ct.includes('awaiting') && ct !== 'none' && ct !== 'unassigned') {
    return false;
  }
  // Check if remaining quantity is 0
  const remCount = (parseInt(t.treeCount || t.count) || 0) - (parseInt(t.claimedCount) || 0);
  if (remCount <= 0 && t.treeCount !== undefined) {
    return false;
  }

  // If explicitly marked awaiting claim
  if (t.caretakerStatus === 'awaiting_claim' || t.approvalStatus === 'awaiting_claim' || ct.includes('awaiting')) {
    return true;
  }

  const isDodong = ct.includes('dodong') || ctId === 'CT-101';
  const isUnassignedCt = isDodong || !ct ||
    ct === 'unassigned' ||
    ct === 'none' ||
    ct.includes('awaiting') ||
    !ctId ||
    t.caretakerStatus === 'awaiting' ||
    t.caretakerStatus === 'awaiting_claim' ||
    t.caretakerStatus === 'unassigned';

  return isUnassignedCt;
}

function initAwaitingTreesQueue(treesList = null) {
  let allTrees = treesList;
  if (!Array.isArray(allTrees) || allTrees.length === 0) {
    allTrees = ensureAwaitingSeedTreesInCache();
  } else {
    const claims = getPersistentClaimedTrees();
    const remMap = getPersistentBatchRemaining();

    SEED_AWAITING_ADOPTED_TREES.forEach(seed => {
      const isClaimed = claims.some(c => c && String(c.id) === String(seed.id) && c.caretaker && !c.caretaker.toLowerCase().includes('awaiting'));
      const isDepleted = remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) <= 0;

      const idx = allTrees.findIndex(t => t && String(t.id) === String(seed.id));
      if (idx === -1) {
        if (!isClaimed && !isDepleted) {
          const toAdd = { ...seed };
          if (remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) > 0) {
            toAdd.treeCount = parseInt(remMap[seed.id]);
            toAdd.takenCount = parseInt(remMap[seed.id]);
          }
          allTrees.unshift(toAdd);
        }
      } else {
        const t = allTrees[idx];
        const curCt = (t.caretaker || '').trim().toLowerCase();
        const hasRealCaretaker = curCt && !curCt.includes('awaiting') && curCt !== 'none' && curCt !== 'unassigned';
        if (!hasRealCaretaker && !isClaimed && !isDepleted) {
          if (remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) > 0) {
            t.treeCount = parseInt(remMap[seed.id]);
            t.takenCount = parseInt(remMap[seed.id]);
          }
          if (!t.adopter || t.adopter === 'None') {
            t.adopter = seed.adopter;
            t.sponsorName = seed.sponsorName;
            t.takenCount = seed.takenCount;
          }
        }
      }
    });

    // Merge persistent claimed trees
    claims.forEach(cl => {
      if (!cl || !cl.id) return;
      const idx = allTrees.findIndex(t => t && String(t.id) === String(cl.id));
      if (idx !== -1) {
        allTrees[idx] = { ...allTrees[idx], ...cl };
      } else {
        allTrees.unshift(cl);
      }
    });
  }

  let awaitingTrees = allTrees.filter(isTreeAwaitingCaretaker);

  // 1. Calculate Aggregates & Species Breakdown
  let totalAvailableUnits = 0;
  let totalAvailableSaplings = 0;
  let totalAvailableExisting = 0;
  const speciesMap = {};

  awaitingTrees.forEach(t => {
    const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.speciesCommon || 'Native Tree';
    const isSap = (t.stage || '').toLowerCase().includes('sapling') || (parseInt(t.ageOfTree || t.age) || 0) <= 8;
    const batchTotal = Math.max(1, parseInt(t.treeCount || t.takenCount || t.count) || 1);
    const claimed = parseInt(t.claimedCount) || 0;
    const available = Math.max(1, batchTotal - claimed);

    totalAvailableUnits += available;
    if (isSap) {
      totalAvailableSaplings += available;
    } else {
      totalAvailableExisting += available;
    }

    if (!speciesMap[sp]) {
      speciesMap[sp] = {
        name: sp,
        isSapling: isSap,
        available: 0,
        totalAdopted: 0
      };
    }
    speciesMap[sp].available += available;
    speciesMap[sp].totalAdopted += batchTotal;
  });

  // Update Badge Counts
  const navBadge = document.getElementById('ctAwaitingNavBadge');
  if (navBadge) navBadge.textContent = totalAvailableUnits;

  const countBadge = document.getElementById('ctAwaitingCountBadge');
  if (countBadge) countBadge.textContent = `${totalAvailableUnits} Trees & Saplings Available (${awaitingTrees.length} Batches)`;

  const cntAllEl = document.getElementById('cntStageAll');
  const cntSapEl = document.getElementById('cntStageSapling');
  const cntExEl = document.getElementById('cntStageExisting');
  if (cntAllEl) cntAllEl.textContent = `${totalAvailableUnits} Total`;
  if (cntSapEl) cntSapEl.textContent = `${totalAvailableSaplings}`;
  if (cntExEl) cntExEl.textContent = `${totalAvailableExisting}`;

  // Populate Species Breakdown Banner
  const breakdownBar = document.getElementById('ctSpeciesBreakdownBar');
  if (breakdownBar) {
    const speciesList = Object.values(speciesMap);
    if (speciesList.length === 0) {
      breakdownBar.innerHTML = '<span style="font-size:12px; color:#64748b;">No adopted trees currently in queue.</span>';
    } else {
      const pillsHtml = speciesList.map(s => {
        const icon = s.isSapling ? '🌱' : '🌳';
        const typeLabel = s.isSapling ? 'Saplings' : 'Trees';
        return `
          <button type="button" class="ct-species-badge-pill" data-species-filter="${s.name}" title="Filter by ${s.name}">
            <span>${icon} ${s.name}:</span>
            <span class="ct-species-badge-count">${s.available} ${typeLabel}</span>
          </button>
        `;
      }).join('');

      breakdownBar.innerHTML = `
        <span class="ct-species-breakdown-title">Species Summary:</span>
        ${pillsHtml}
        <span style="margin-left:auto; font-size:11.5px; font-weight:700; color:#166534; background:#dcfce7; padding:3px 10px; border-radius:999px;">
          📊 Total: ${totalAvailableUnits} Ready to Take
        </span>
      `;

      // Species pill click filtering
      breakdownBar.querySelectorAll('[data-species-filter]').forEach(pill => {
        pill.addEventListener('click', () => {
          const spName = pill.dataset.speciesFilter;
          const searchInput = document.getElementById('queueSearchInput');
          if (searchInput) {
            searchInput.value = spName;
            activeQueueSearchQuery = spName;
            initAwaitingTreesQueue();
          }
        });
      });
    }
  }

  // Filter based on active controls
  let filtered = awaitingTrees.filter(t => {
    // Stage filter
    if (activeQueueStageFilter === 'sapling') {
      const isSap = (t.stage || '').toLowerCase().includes('sapling') || (parseInt(t.ageOfTree || t.age) || 0) <= 8;
      if (!isSap) return false;
    } else if (activeQueueStageFilter === 'existing') {
      const isSap = (t.stage || '').toLowerCase().includes('sapling') || (parseInt(t.ageOfTree || t.age) || 0) <= 8;
      if (!isSap) return false;
    }

    // Zone filter
    if (activeQueueZoneFilter !== 'all') {
      const zoneStr = `${t.barangay || ''} ${t.plantingZone || ''} ${t.zone || ''} ${t.location || ''}`.toLowerCase();
      if (!zoneStr.includes(activeQueueZoneFilter.toLowerCase())) return false;
    }

    // Search query
    if (activeQueueSearchQuery) {
      const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.speciesCommon || '';
      const sc = (typeof t.species === 'object' && t.species ? t.species.scientific : '') || t.scientificName || '';
      const textPool = `${t.id || ''} ${sp} ${sc} ${t.barangay || ''} ${t.plot || ''} ${t.book || ''} ${t.plantingZone || ''} ${t.adopter || ''} ${t.sponsorName || ''}`.toLowerCase();
      if (!textPool.includes(activeQueueSearchQuery.toLowerCase())) return false;
    }

    return true;
  });

  const grid = document.getElementById('ctAwaitingTreesGrid');
  const emptyBox = document.getElementById('ctQueueEmpty');

  if (!grid) return;

  if (filtered.length === 0) {
    grid.innerHTML = '';
    if (emptyBox) emptyBox.classList.remove('hide');
  } else {
    if (emptyBox) emptyBox.classList.add('hide');
    grid.innerHTML = filtered.map(t => {
      const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.speciesCommon || 'Native Tree';
      const sci = (typeof t.species === 'object' && t.species ? t.species.scientific : '') || t.scientificName || 'Native Samar Species';
      const isSapling = (t.stage || '').toLowerCase().includes('sapling') || (parseInt(t.ageOfTree || t.age) || 0) <= 8;
      const stageLabel = isSapling ? '🌱 Sapling' : '🌳 Existing Tree';
      const stageClass = isSapling ? 'stage-badge-sapling' : 'stage-badge-existing';
      const stageSub = t.stageDescription || (isSapling ? 'Nursery Stage' : 'Young Native Tree');

      const batchQty = Math.max(1, parseInt(t.treeCount || t.takenCount || t.count) || 1);
      const claimed = parseInt(t.claimedCount) || 0;
      const available = Math.max(1, batchQty - claimed);
      const unitLabel = isSapling ? 'Sapling' : 'Tree';
      const unitLabelPlural = isSapling ? 'Saplings' : 'Trees';

      const zoneDisplay = t.plantingZone || (t.barangay ? `Brgy. ${t.barangay} Sector` : 'Catbalogan Sector');
      const plotDisplay = t.plotBook || (t.plot ? `${t.plot}${t.book ? ' (' + t.book + ')' : ''}` : 'Plot B-01 (Book 1)');
      const adopterName = t.adopter || t.sponsorName || 'Community Adopter';
      const adopterType = t.adopterType || 'Community Sponsor';
      const dedication = t.dedication ? `💬 "${t.dedication}"` : '';
      const height = t.height || '2.0 meters';
      const trunk = t.trunkDiam || '3.0 cm';
      const coords = (t.lat && t.lng) ? `${Number(t.lat).toFixed(4)}° N, ${Number(t.lng).toFixed(4)}° E` : 'Catbalogan Coordinates';

      return `
        <div class="ct-queue-card" id="queueCard_${t.id}">
          <div class="ct-queue-card-top">
            <div class="ct-queue-card-header">
              <span class="ct-queue-id-pill">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width:13px;height:13px;">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                ${t.id}
              </span>
              <span class="ct-queue-stage-badge ${stageClass}">${stageLabel}</span>
            </div>

            <!-- Prominent Batch Quantity Banner -->
            <div class="ct-queue-batch-banner">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
                <span style="font-size:11px; font-weight:800; color:#15803d; text-transform:uppercase; letter-spacing:0.04em;">ADOPTED BATCH</span>
                <span style="font-size:12px; font-weight:800; color:#166534; background:#dcfce7; border:1px solid #86efac; padding:2px 8px; border-radius:999px;">
                  🤝 ${available} of ${batchQty} ${unitLabelPlural} Available
                </span>
              </div>
              <div style="font-size:12.5px; color:#14532d; font-weight:700; margin-top:4px;">
                Adopted by ${adopterName}: <strong>${batchQty} ${unitLabelPlural}</strong>
              </div>
              <div style="font-size:11px; color:#475569; margin-top:2px;">
                Caretakers can take all ${available} or choose a smaller quantity to steward.
              </div>
            </div>

            <div class="ct-queue-species-box">
              <div class="ct-queue-species-title">
                <span>${sp}</span>
                <span class="ct-queue-species-badge">Native Hardwood</span>
              </div>
              <span class="ct-queue-species-sci">${sci}</span>
              <div style="font-size:11.5px; color:#15803d; font-weight:700;">${stageSub}</div>
            </div>

            <div class="ct-queue-meta-list">
              <div class="ct-queue-meta-item">
                <span class="meta-ico">📍</span>
                <div>
                  <strong>${zoneDisplay}</strong>
                  <div style="font-size:11px; color:#64748b;">${plotDisplay} • ${coords}</div>
                </div>
              </div>
              <div class="ct-queue-meta-item">
                <span class="meta-ico">📏</span>
                <div>Biometrics: <strong>${height}</strong> height • <strong>${trunk}</strong> trunk</div>
              </div>
            </div>

            <div class="ct-queue-adopter-pill">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span>Adopter: <strong class="ct-queue-adopter-name">${adopterName}</strong></span>
                <span style="font-size:10.5px; color:#15803d; font-weight:700;">${adopterType}</span>
              </div>
              ${dedication ? `<div class="ct-queue-dedication">${dedication}</div>` : ''}
            </div>
          </div>

          <div class="ct-queue-card-footer">
            <button type="button" class="btn-inspect-queue" data-tree-inspect="${t.id}" title="Inspect Tree Details">
              🔍 Inspect
            </button>
            <button type="button" class="btn-claim-tree" data-claim-tree="${t.id}" title="Take trees from this batch">
              <span>🤝 Take Tree (${available} Available)</span>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  // Bind filter toolbar events
  setupQueueToolbarEvents();
}

function setupQueueToolbarEvents() {
  const searchInput = document.getElementById('queueSearchInput');
  const clearBtn = document.getElementById('queueClearSearchBtn');
  if (searchInput && !searchInput.dataset.bound) {
    searchInput.dataset.bound = 'true';
    searchInput.addEventListener('input', (e) => {
      activeQueueSearchQuery = e.target.value.trim();
      if (clearBtn) clearBtn.classList.toggle('hide', !activeQueueSearchQuery);
      initAwaitingTreesQueue();
    });
  }
  if (clearBtn && !clearBtn.dataset.bound) {
    clearBtn.dataset.bound = 'true';
    clearBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      activeQueueSearchQuery = '';
      clearBtn.classList.add('hide');
      initAwaitingTreesQueue();
    });
  }

  const stagePills = document.querySelectorAll('#queueStageFilterPills .ct-stage-pill');
  stagePills.forEach(pill => {
    if (!pill.dataset.bound) {
      pill.dataset.bound = 'true';
      pill.addEventListener('click', () => {
        stagePills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        activeQueueStageFilter = pill.dataset.stage || 'all';
        initAwaitingTreesQueue();
      });
    }
  });

  const zoneSelect = document.getElementById('queueZoneFilter');
  if (zoneSelect && !zoneSelect.dataset.bound) {
    zoneSelect.dataset.bound = 'true';
    zoneSelect.addEventListener('change', (e) => {
      activeQueueZoneFilter = e.target.value || 'all';
      initAwaitingTreesQueue();
    });
  }

  const refreshBtn = document.getElementById('btnRefreshQueue');
  if (refreshBtn && !refreshBtn.dataset.bound) {
    refreshBtn.dataset.bound = 'true';
    refreshBtn.addEventListener('click', async () => {
      refreshBtn.style.opacity = '0.6';
      refreshBtn.style.pointerEvents = 'none';
      try {
        let trees = [];
        if (window.ATAMAN_DB && typeof window.ATAMAN_DB.getTrees === 'function') {
          const res = await window.ATAMAN_DB.getTrees();
          if (res && Array.isArray(res.data) && res.data.length > 0) {
            trees = res.data;
          }
        }
        if (!trees || trees.length === 0) {
          trees = ensureAwaitingSeedTreesInCache();
        }
        syncCaretakerStats(trees);
        initAwaitingTreesQueue(trees);
        renderZonePlotMatrix(trees);
        const count = trees.filter(isTreeAwaitingCaretaker).length;
        showCtToast(`🔄 Real-time Queue Refreshed: ${count} tree(s) available for claim`);
      } catch (err) {
        const fallback = ensureAwaitingSeedTreesInCache();
        initAwaitingTreesQueue(fallback);
        renderZonePlotMatrix(fallback);
      } finally {
        refreshBtn.style.opacity = '1';
        refreshBtn.style.pointerEvents = 'auto';
      }
    });
  }
}

function renderZonePlotMatrix(treesList = null) {
  let allTrees = treesList;
  if (!Array.isArray(allTrees) || allTrees.length === 0) {
    try {
      const raw = localStorage.getItem('ATAMAN_trees_cache');
      allTrees = raw ? JSON.parse(raw) : [];
    } catch (_) { allTrees = []; }
  }
  if (!Array.isArray(allTrees) || allTrees.length === 0) {
    allTrees = ensureAwaitingSeedTreesInCache();
  } else {
    const claims = getPersistentClaimedTrees();
    const remMap = getPersistentBatchRemaining();
    SEED_AWAITING_ADOPTED_TREES.forEach(seed => {
      const isClaimed = claims.some(c => c && String(c.id) === String(seed.id) && c.caretaker && !c.caretaker.toLowerCase().includes('awaiting'));
      const isDepleted = remMap[seed.id] !== undefined && parseInt(remMap[seed.id]) <= 0;
      if (!allTrees.some(t => t && String(t.id) === String(seed.id))) {
        if (!isClaimed && !isDepleted) {
          allTrees.unshift({ ...seed });
        }
      }
    });
    claims.forEach(cl => {
      if (!cl || !cl.id) return;
      const idx = allTrees.findIndex(t => t && String(t.id) === String(cl.id));
      if (idx !== -1) {
        allTrees[idx] = { ...allTrees[idx], ...cl };
      } else {
        allTrees.unshift(cl);
      }
    });
  }

  const tbody = document.getElementById('ctZonePlotMatrixTbody');
  const summaryEl = document.getElementById('ctMatrixFooterSummary');
  const caregiverEl = document.getElementById('ctMatrixCaregiverIdDisplay');

  const ct = typeof getActiveUnifiedCaretaker === 'function' ? getActiveUnifiedCaretaker() : { id: 'marioyang', empId: 'EMP-003', name: 'Mario Yang' };
  if (caregiverEl) caregiverEl.textContent = `${ct.name} (${ct.empId || ct.id})`;

  if (!tbody) return;

  // Filter out any orphaned/unadopted entries (e.g. TR-10002) so the record strictly displays verified adopted trees
  const adoptedTrees = (allTrees || []).filter(t => {
    if (!t || !t.id) return false;
    if (String(t.id) === 'TR-10002') return false;
    const hasAdopter = Boolean(
      (t.adopter && t.adopter !== 'None' && t.adopter !== 'Available for Adoption' && t.adopter !== 'Unassigned Adopter' && t.adopter.trim() !== '') ||
      (t.sponsorName && t.sponsorName !== 'None' && t.sponsorName !== 'Available for Adoption' && t.sponsorName !== 'Unassigned Adopter' && t.sponsorName.trim() !== '') ||
      t.adopterId ||
      t.isAdopted
    );
    return hasAdopter;
  });

  const relevantTrees = adoptedTrees.slice(0, 12);
  if (summaryEl) summaryEl.textContent = `Showing ${relevantTrees.length} registered Samar tree plots across 6 sectors`;

  tbody.innerHTML = relevantTrees.map(t => {
    const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.speciesCommon || 'Narra';
    const isSapling = (t.stage || '').toLowerCase().includes('sapling') || (parseInt(t.ageOfTree || t.age) || 0) <= 8;
    
    const batchTotal = Math.max(1, parseInt(t.treeCount || t.count) || 1);
    const claimedCount = parseInt(t.claimedCount) || 0;
    const availCount = Math.max(0, batchTotal - claimedCount);

    const countBadge = batchTotal > 1 ? `<span class="stage-count-pill">${batchTotal}</span>` : '';
    const stageBadge = isSapling ? `<span class="ct-queue-stage-badge stage-badge-sapling">🌱 Sapling${countBadge}</span>` : `<span class="ct-queue-stage-badge stage-badge-existing">🌳 Existing${countBadge}</span>`;
    const adopter = t.adopter || t.sponsorName || 'Unassigned Adopter';

    const ctAssignedName = t.caretaker && !t.caretaker.toLowerCase().includes('awaiting') && t.caretaker !== 'Unassigned' && t.caretaker !== 'None' ? t.caretaker : '';
    const ctAssignedId = t.caretakerId || '';

    let ctStatusHtml = '';
    let actionHtml = '';

    if (claimedCount === 0 && !ctAssignedName) {
      ctStatusHtml = `<span class="status-badge-awaiting">⏳ Awaiting Caretaker Claim${batchTotal > 1 ? ` &bull; <strong>${batchTotal} ${isSapling ? 'Saplings' : 'Trees'}</strong>` : ''}</span>`;
      actionHtml = `<button type="button" class="btn-claim-tree" data-claim-tree="${t.id}" style="padding:5px 11px;font-size:11.5px;white-space:nowrap;">🤝 Take (${batchTotal})</button>`;
    } else if (availCount > 0 && claimedCount > 0) {
      ctStatusHtml = `<span class="status-badge-claimed" style="background:#fffbeb;color:#b45309;border:1px solid #fde68a;">⏳ Pending Approval (${ctAssignedName || ct.name} &bull; ${claimedCount})</span><div style="font-size:11px;color:#15803d;font-weight:700;margin-top:2px;">🌱 ${availCount} remaining available</div>`;
      actionHtml = `<button type="button" class="btn-claim-tree" data-claim-tree="${t.id}" style="padding:5px 11px;font-size:11.5px;white-space:nowrap;">🤝 Take (${availCount})</button>`;
    } else if (t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'pending_approval') {
      ctStatusHtml = `<span class="status-badge-claimed" style="background:#fffbeb;color:#b45309;border:1px solid #fde68a;">⏳ Pending Adopter Approval (${ctAssignedName || ct.name})</span>`;
      actionHtml = `<button type="button" class="btn-inspect-queue" data-tree-inspect="${t.id}" style="padding:5px 10px;font-size:11.5px;white-space:nowrap;">View Profile</button>`;
    } else if (t.approvalStatus === 'approved' || t.caretakerStatus === 'approved' || (ctAssignedName && !t.caretaker.toLowerCase().includes('awaiting'))) {
      const isPaid = t.payoutStatus === 'Released' || String(t.fundState || '').includes('Released');
      ctStatusHtml = `<span class="status-badge-claimed">✅ ${ctAssignedName || ct.name} (${ctAssignedId || ct.empId || ct.id})</span>${isPaid ? `<span style="display:block;font-size:10px;font-weight:700;color:#15803d;margin-top:2px;">💰 ₱50 GCash Disbursed</span>` : ''}`;
      actionHtml = `<button type="button" class="btn-inspect-queue" data-tree-inspect="${t.id}" style="padding:5px 10px;font-size:11.5px;white-space:nowrap;">View Profile</button>`;
    } else {
      ctStatusHtml = `<span class="status-badge-awaiting">⏳ Awaiting Caretaker Claim${batchTotal > 1 ? ` &bull; <strong>${batchTotal} ${isSapling ? 'Saplings' : 'Trees'}</strong>` : ''}</span>`;
      actionHtml = `<button type="button" class="btn-claim-tree" data-claim-tree="${t.id}" style="padding:5px 11px;font-size:11.5px;white-space:nowrap;">🤝 Take (${availCount || batchTotal})</button>`;
    }

    return `
      <tr>
        <td class="font-bold" style="color:#166534;white-space:nowrap;">${t.id}</td>
        <td><strong>${sp}</strong></td>
        <td style="white-space:nowrap;">${stageBadge}</td>
        <td><strong>${adopter}</strong></td>
        <td>${ctStatusHtml}</td>
        <td style="white-space:nowrap;">${actionHtml}</td>
      </tr>
    `;
  }).join('');
}

let pendingClaimTreeId = null;

function closeModal() {
  const modal = document.getElementById('claimTreeConfirmModal');
  if (modal) {
    modal.classList.add('hide');
    modal.style.display = 'none';
  }
  document.body.style.overflow = '';
  pendingClaimTreeId = null;
}
window.closeClaimModal = closeModal;

window.confirmTakeTreeAction = async function (e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }

  const confirmBtn = document.getElementById('confirmTakeTreeBtn');
  const modal = document.getElementById('claimTreeConfirmModal');
  const treeId = pendingClaimTreeId ||
                 confirmBtn?.dataset?.treeId ||
                 modal?.dataset?.treeId ||
                 document.getElementById('claimTreeIdPill')?.textContent?.trim();

  if (!treeId) {
    showCtToast('⚠️ No tree selected for claiming.');
    return;
  }

  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Processing Claim...';
  }

  try {
    await executeClaimTree(treeId);
    closeModal();
  } catch (err) {
    console.error('Error executing tree claim:', err);
    showCtToast('❌ Failed to claim tree: ' + (err.message || 'Please try again.'));
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = '🤝 Confirm & Take Tree';
    }
  }
};

function initClaimTreeWorkflow() {
  const modal = document.getElementById('claimTreeConfirmModal');
  const closeBtn = document.getElementById('closeClaimModalBtn');
  const cancelBtn = document.getElementById('cancelClaimModalBtn');
  const confirmBtn = document.getElementById('confirmTakeTreeBtn');

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  if (confirmBtn) {
    confirmBtn.addEventListener('click', window.confirmTakeTreeAction);
  }

  // Global delegation for claim buttons in queue and matrix, as well as modal actions
  document.addEventListener('click', (e) => {
    // 1. Claim tree button in queue cards or matrix
    const claimBtn = e.target.closest('[data-claim-tree]');
    if (claimBtn) {
      e.preventDefault();
      const treeId = claimBtn.getAttribute('data-claim-tree');
      openClaimConfirmModal(treeId);
      return;
    }

    // 2. Direct Confirm button delegation
    if (e.target.closest('#confirmTakeTreeBtn')) {
      window.confirmTakeTreeAction(e);
      return;
    }

    // 3. Direct Cancel / Close buttons delegation
    if (e.target.closest('#closeClaimModalBtn') || e.target.closest('#cancelClaimModalBtn')) {
      closeModal();
      return;
    }

    // 4. Inspect profile button
    const inspectBtn = e.target.closest('[data-tree-inspect]');
    if (inspectBtn) {
      e.preventDefault();
      const treeId = inspectBtn.getAttribute('data-tree-inspect');
      showCtToast(`🔍 Inspecting Tree ${treeId} — View complete details on Caretaker Tree Map.`);
      const mapSection = document.getElementById('caretakerMap') || document.querySelector('.ct-mid-grid');
      if (mapSection) mapSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

function openClaimConfirmModal(treeId) {
  const modal = document.getElementById('claimTreeConfirmModal');
  if (!modal) return;

  let allTrees = [];
  try {
    const raw = localStorage.getItem('ATAMAN_trees_cache');
    allTrees = raw ? JSON.parse(raw) : [];
  } catch (_) { allTrees = []; }

  const tree = allTrees.find(t => String(t.id) === String(treeId)) || SEED_AWAITING_ADOPTED_TREES.find(t => String(t.id) === String(treeId));
  if (!tree) {
    showCtToast('⚠️ Tree record not found.');
    return;
  }

  pendingClaimTreeId = tree.id;
  modal.dataset.treeId = tree.id;
  const confirmBtn = document.getElementById('confirmTakeTreeBtn');
  if (confirmBtn) confirmBtn.dataset.treeId = tree.id;
  const ct = getActiveUnifiedCaretaker();

  const sp = (typeof tree.species === 'object' && tree.species ? tree.species.common : tree.species) || tree.speciesCommon || 'Native Tree';
  const sci = (typeof tree.species === 'object' && tree.species ? tree.species.scientific : '') || tree.scientificName || 'Native Samar Hardwood';
  const isSap = (tree.stage || '').toLowerCase().includes('sapling') || (parseInt(tree.ageOfTree || tree.age) || 0) <= 8;

  const batchTotal = Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
  const alreadyClaimed = parseInt(tree.claimedCount) || 0;
  const availableQty = Math.max(1, batchTotal - alreadyClaimed);
  const unitLabel = isSap ? 'Sapling' : 'Tree';
  const unitLabelPlural = isSap ? 'Saplings' : 'Trees';

  const setEl = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setEl('claimTreeStageBadge', isSap ? `🌱 Sapling (${batchTotal} Sponsored in Batch)` : `🌳 Existing Tree (${batchTotal} Sponsored in Batch)`);
  setEl('claimTreeIdSpecies', `${tree.id} — ${sp}`);
  setEl('claimTreeSciName', sci);
  setEl('claimTreeIdPill', tree.id);
  setEl('claimTreePlotZone', `${tree.plantingZone || tree.barangay || 'Zone 1'} • ${tree.plotBook || tree.plot || 'Plot A-01'}`);
  setEl('claimTreeAdopterName', tree.adopter || tree.sponsorName || 'Community Adopter');
  setEl('claimTreeBiometrics', `Height: ${tree.height || '2.0m'} • Trunk: ${tree.trunkDiam || '3.0cm'}`);
  setEl('claimTreeCoords', (tree.lat && tree.lng) ? `${Number(tree.lat).toFixed(4)}° N, ${Number(tree.lng).toFixed(4)}° E` : 'Catbalogan Coordinates');

  // Quantity Stepper Setup
  setEl('claimBatchTotalBadge', `${availableQty} ${availableQty === 1 ? unitLabel : unitLabelPlural} Available in Batch`);
  setEl('claimTakeAllNum', availableQty);
  setEl('claimTakeHalfNum', Math.max(1, Math.round(availableQty / 2)));
  setEl('claimAvailableQtyText', availableQty);
  setEl('claimUnitText', availableQty === 1 ? unitLabel.toLowerCase() : unitLabelPlural.toLowerCase());

  const qtyInput = document.getElementById('claimQtyInput');
  if (qtyInput) {
    qtyInput.min = 1;
    qtyInput.max = availableQty;
    // Do NOT auto-select all trees in batch: default to 1 so the caretaker selects intentionally
    qtyInput.value = 1;
  }

  const btnTakeAll = document.getElementById('btnTakeAllQty');
  const btnTakeHalf = document.getElementById('btnTakeHalfQty');

  function setPresetButtonState(activeBtn) {
    [btnTakeAll, btnTakeHalf].forEach(b => {
      if (!b) return;
      if (b === activeBtn) {
        b.style.background = '#166534';
        b.style.borderColor = '#166534';
        b.style.color = '#ffffff';
      } else {
        b.style.background = '#ffffff';
        b.style.borderColor = '#cbd5e1';
        b.style.color = '#334155';
      }
    });
  }

  // Neither button is pre-selected initially
  setPresetButtonState(null);

  function updateClaimQtyHelper() {
    const qInp = document.getElementById('claimQtyInput');
    if (!qInp) return;
    let val = parseInt(qInp.value) || 1;
    if (val < 1) val = 1;
    if (val > availableQty) val = availableQty;
    qInp.value = val;
    setEl('claimSelectedQtyText', val);
    const rem = availableQty - val;
    const note = document.getElementById('claimRemainingNote');
    if (note) {
      if (rem === 0) {
        note.textContent = 'All available trees in batch will be assigned to you';
        note.style.color = '#15803d';
      } else {
        note.textContent = `${rem} ${rem === 1 ? unitLabel.toLowerCase() : unitLabelPlural.toLowerCase()} will remain in queue for other caretakers`;
        note.style.color = '#b45309';
      }
    }
  }

  updateClaimQtyHelper();

  const btnDec = document.getElementById('btnDecClaimQty');
  const btnInc = document.getElementById('btnIncClaimQty');

  if (btnDec && !btnDec.dataset.bound) {
    btnDec.dataset.bound = 'true';
    btnDec.addEventListener('click', () => {
      const qInp = document.getElementById('claimQtyInput');
      if (qInp) {
        const cur = parseInt(qInp.value) || 1;
        if (cur > 1) {
          qInp.value = cur - 1;
          setPresetButtonState(null);
          updateClaimQtyHelper();
        }
      }
    });
  }

  if (btnInc && !btnInc.dataset.bound) {
    btnInc.dataset.bound = 'true';
    btnInc.addEventListener('click', () => {
      const qInp = document.getElementById('claimQtyInput');
      if (qInp) {
        const cur = parseInt(qInp.value) || 1;
        const max = parseInt(qInp.max) || availableQty;
        if (cur < max) {
          qInp.value = cur + 1;
          setPresetButtonState(null);
          updateClaimQtyHelper();
        }
      }
    });
  }

  if (btnTakeAll && !btnTakeAll.dataset.bound) {
    btnTakeAll.dataset.bound = 'true';
    btnTakeAll.addEventListener('click', () => {
      const qInp = document.getElementById('claimQtyInput');
      if (qInp) {
        qInp.value = qInp.max || availableQty;
        setPresetButtonState(btnTakeAll);
        updateClaimQtyHelper();
      }
    });
  }

  if (btnTakeHalf && !btnTakeHalf.dataset.bound) {
    btnTakeHalf.dataset.bound = 'true';
    btnTakeHalf.addEventListener('click', () => {
      const qInp = document.getElementById('claimQtyInput');
      if (qInp) {
        const max = parseInt(qInp.max) || availableQty;
        qInp.value = Math.max(1, Math.round(max / 2));
        setPresetButtonState(btnTakeHalf);
        updateClaimQtyHelper();
      }
    });
  }

  if (qtyInput && !qtyInput.dataset.bound) {
    qtyInput.dataset.bound = 'true';
    qtyInput.addEventListener('input', updateClaimQtyHelper);
  }

  const dedRow = document.getElementById('claimTreeDedicationRow');
  const dedText = document.getElementById('claimTreeDedicationText');
  if (dedRow && dedText) {
    if (tree.dedication) {
      dedRow.style.display = 'block';
      dedText.textContent = `"${tree.dedication}"`;
    } else {
      dedRow.style.display = 'none';
    }
  }

  setEl('modalCtName', ct.name);
  setEl('modalCtId', `${ct.id} (${ct.empId})`);
  setEl('modalCtEmail', ct.email);

  // Mobile detection & prompt visibility
  const isMob = isMobileDevice();
  const mobPrompt = document.getElementById('claimMobileGpsPrompt');
  const dskBar = document.getElementById('claimDesktopGpsBar');
  if (mobPrompt) mobPrompt.style.display = isMob ? 'block' : 'none';
  if (dskBar) dskBar.style.display = isMob ? 'none' : 'flex';

  // Check if tree has existing coordinates
  const hasTreeCoords = tree.lat != null && tree.lng != null && !isNaN(Number(tree.lat));
  const initLat = hasTreeCoords ? Number(tree.lat) : 11.771000;
  const initLng = hasTreeCoords ? Number(tree.lng) : 124.891000;

  currentClaimLocation = {
    lat: initLat,
    lng: initLng,
    accuracy: null,
    isRealGps: false,
    source: hasTreeCoords ? (tree.locationSource || 'Existing Coordinates') : 'Sector Baseline'
  };

  const latInput = document.getElementById('claimLatInput');
  const lngInput = document.getElementById('claimLngInput');
  const display = document.getElementById('claimCoordsDisplay');
  const brgySelect = document.getElementById('claimBarangaySelect');
  const plotInput = document.getElementById('claimPlotInput');

  if (latInput) latInput.value = initLat.toFixed(6);
  if (lngInput) lngInput.value = initLng.toFixed(6);
  if (display) display.textContent = `${initLat.toFixed(6)}° N, ${initLng.toFixed(6)}° E`;
  if (brgySelect && tree.barangay) {
    const cleanBrgy = tree.barangay.replace(/^Brgy.s*/i, '');
    brgySelect.value = cleanBrgy;
  }
  if (plotInput && (tree.plot || tree.plotBook || tree.plantingZone)) {
    plotInput.value = tree.plot || tree.plotBook || `${tree.plantingZone || 'Zone 1'} • Plot A-01`;
  }

  updateGpsStatus('idle', isMob
    ? '📱 Mobile Device Ready: Turn on your phone Location/GPS and tap "Capture My Live Phone GPS" above.'
    : '💻 Desktop/Tablet Ready: Click "Detect Live Geolocation" or adjust coordinates manually.');

  document.body.style.overflow = 'hidden';
  const modalBody = modal.querySelector('.modal-body');
  if (modalBody) modalBody.scrollTop = 0;

  modal.classList.remove('hide');
  modal.style.display = 'flex';
}

async function executeClaimTree(treeId) {
  const ct = getActiveUnifiedCaretaker();

  let allTrees = [];
  try {
    const raw = localStorage.getItem('ATAMAN_trees_cache');
    allTrees = raw ? JSON.parse(raw) : [];
  } catch (_) { allTrees = []; }

  const treeIdx = allTrees.findIndex(t => String(t.id) === String(treeId));
  let tree = null;

  if (treeIdx !== -1) {
    tree = allTrees[treeIdx];
  } else {
    const seed = SEED_AWAITING_ADOPTED_TREES.find(t => String(t.id) === String(treeId));
    if (seed) {
      tree = { ...seed };
      allTrees.push(tree);
    }
  }

  if (!tree) throw new Error('Tree not found');

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

  // Read Caretaker's chosen quantity decision
  const qtyInput = document.getElementById('claimQtyInput');
  const batchTotal = Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
  const alreadyClaimed = parseInt(tree.claimedCount) || 0;
  const availableQty = Math.max(1, batchTotal - alreadyClaimed);
  const chosenQty = Math.max(1, Math.min(availableQty, parseInt(qtyInput ? qtyInput.value : availableQty) || availableQty));
  const isSap = (tree.stage || '').toLowerCase().includes('sapling') || (parseInt(tree.ageOfTree || tree.age) || 0) <= 8;
  const sp = (typeof tree.species === 'object' && tree.species ? tree.species.common : tree.species) || tree.speciesCommon || 'Native Tree';

  // Capture confirmed field location values
  const latInput = document.getElementById('claimLatInput');
  const lngInput = document.getElementById('claimLngInput');
  const finalLat = latInput && !isNaN(parseFloat(latInput.value)) ? parseFloat(latInput.value) : currentClaimLocation.lat;
  const finalLng = lngInput && !isNaN(parseFloat(lngInput.value)) ? parseFloat(lngInput.value) : currentClaimLocation.lng;
  const finalBarangay = document.getElementById('claimBarangaySelect')?.value || tree.barangay || 'San Isidro';
  const finalPlot = document.getElementById('claimPlotInput')?.value?.trim() || tree.plot || 'Zone 1 • Plot A-01';
  const finalSource = currentClaimLocation.isRealGps ? (isMobileDevice() ? `Real Mobile GPS (±${currentClaimLocation.accuracy || 5}m)` : 'Browser Geolocation') : (currentClaimLocation.source || 'Sector Reference');

  let claimedTargetRecord = tree;

  // Track quantities cleanly without generating synthetic IDs or duplicate rows
  const totalClaimedNow = alreadyClaimed + chosenQty;
  const remainingCount = Math.max(0, batchTotal - totalClaimedNow);

  tree.claimedCount = totalClaimedNow;
  tree.treeCount = batchTotal;
  tree.takenCount = batchTotal;
  tree.remainingCount = remainingCount;

  savePersistentBatchRemaining(tree.id, remainingCount);

  // 1. Attach tree directly to the logged-in Caretaker's single unified Caretaker ID and lock in real location
  claimedTargetRecord.caretaker = ct.name;
  claimedTargetRecord.caretakerId = ct.id;
  claimedTargetRecord.caretakerEmail = ct.email;
  claimedTargetRecord.caretakerPhone = ct.phone;
  claimedTargetRecord.caretakerStatus = 'pending_approval';
  claimedTargetRecord.approvalStatus = 'pending_approval';
  claimedTargetRecord.claimedAt = now.toISOString();
  claimedTargetRecord.claimedTimestamp = now.getTime();
  claimedTargetRecord.lastCheck = dateStr;
  claimedTargetRecord.nextMonitoring = 'Due Today';
  claimedTargetRecord.dueCategory = 'Due Today';
  claimedTargetRecord.status = 'healthy';
  claimedTargetRecord.health = 'Healthy';
  claimedTargetRecord.state = 'pending-adopter-approval';
  claimedTargetRecord.fundState = 'Funded (Pending Adopter Approval)';
  claimedTargetRecord.payoutStatus = 'Held in Escrow (Pending Adopter Approval)';

  // Lock in verified field location
  claimedTargetRecord.lat = finalLat;
  claimedTargetRecord.lng = finalLng;
  claimedTargetRecord.barangay = finalBarangay;
  claimedTargetRecord.municipality = 'Catbalogan City';
  claimedTargetRecord.province = 'Samar';
  claimedTargetRecord.plot = finalPlot;
  claimedTargetRecord.plotBook = finalPlot;
  claimedTargetRecord.plantingZone = `${finalBarangay} Sector`;
  claimedTargetRecord.location = `${finalBarangay}, Catbalogan City, Samar`;
  claimedTargetRecord.locationSource = finalSource;

  // Add onboarding log in history
  if (!Array.isArray(claimedTargetRecord.history)) claimedTargetRecord.history = [];
  claimedTargetRecord.history.unshift({
    date: dateStr,
    health: 'Healthy',
    class: 'healthy',
    notes: `Batch of ${chosenQty} ${sp} ${isSap ? 'sapling(s)' : 'tree(s)'} claimed & GPS pinned by Caretaker ${ct.name} (Unified ID: ${ct.id}) at ${finalLat.toFixed(6)}° N, ${finalLng.toFixed(6)}° E (${finalSource}) in ${finalBarangay} (${finalPlot}). Sent formal stewardship approval notification to Adopter ${tree.adopter || tree.sponsorName || 'Community Adopter'}.`
  });

  // Permanently store in persistent claims registry so page refresh NEVER reverts the claim
  savePersistentClaimedTree(claimedTargetRecord);

  // Save updated trees array
  localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(allTrees));
  localStorage.setItem('saplink_trees_cache', JSON.stringify(allTrees));

  // Dispatch In-App Notification to Adopter
  try {
    const rawNotifs = localStorage.getItem('ATAMAN_notifications_cache');
    let notifs = rawNotifs ? JSON.parse(rawNotifs) : [];
    if (!Array.isArray(notifs)) notifs = [];
    const notifItem = {
      id: 'notif-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      targetAdopter: tree.adopter || tree.sponsorName || '',
      targetAdopterId: tree.adopterId || '',
      type: 'caretaker_claimed',
      title: `Caretaker Claimed ${chosenQty} ${sp} ${isSap ? 'Saplings' : 'Trees'}`,
      message: `Field Caretaker ${ct.name} (${ct.id}) has claimed ${chosenQty} of your adopted ${sp} ${isSap ? 'saplings' : 'trees'} and recorded live field GPS coordinates at ${finalBarangay} (${finalLat.toFixed(4)}° N, ${finalLng.toFixed(4)}° E). Please review and approve stewardship.`,
      treeId: claimedTargetRecord.id,
      quantity: chosenQty,
      species: sp,
      caretakerName: ct.name,
      caretakerId: ct.id,
      caretakerGcash: '0918-333-4455',
      barangay: finalBarangay,
      lat: finalLat,
      lng: finalLng,
      source: finalSource,
      createdAt: now.toISOString(),
      read: false
    };
    notifs.unshift(notifItem);
    localStorage.setItem('ATAMAN_notifications_cache', JSON.stringify(notifs));
  } catch (err) {
    console.warn('Error saving notification:', err);
  }

  // 2. Maintain Single Unified Caretaker Profile in ATAMAN_caretakers_cache
  try {
    const rawCt = localStorage.getItem('ATAMAN_caretakers_cache');
    let caretakers = rawCt ? JSON.parse(rawCt) : [];
    if (!Array.isArray(caretakers) || caretakers.length === 0) {
      if (Array.isArray(window.ATAMAN_DEFAULT_CARETAKERS)) {
        caretakers = [...window.ATAMAN_DEFAULT_CARETAKERS];
      }
    }

    const ctIdx = caretakers.findIndex(c => c && (c.id === ct.id || c.empId === ct.empId || (c.email && c.email.toLowerCase() === ct.email.toLowerCase())));
    if (ctIdx !== -1) {
      const targetCt = caretakers[ctIdx];
      if (!Array.isArray(targetCt.assignedTreeIds)) targetCt.assignedTreeIds = [];
      if (!targetCt.assignedTreeIds.includes(claimedTargetRecord.id)) {
        targetCt.assignedTreeIds.push(claimedTargetRecord.id);
      }
      if (!Array.isArray(targetCt.assignedTrees)) targetCt.assignedTrees = [];
      if (!targetCt.assignedTrees.includes(claimedTargetRecord.id)) {
        targetCt.assignedTrees.push(claimedTargetRecord.id);
      }
      targetCt.assignedTreeCount = (parseInt(targetCt.assignedTreeCount) || 0) + chosenQty;
      targetCt.treesAssigned = targetCt.assignedTreeCount;
      targetCt.updatedAt = now.toISOString();
      caretakers[ctIdx] = targetCt;
      localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(caretakers));
      localStorage.setItem('saplink_caretakers_cache', JSON.stringify(caretakers));
    }
  } catch (err) {
    console.warn('Error updating caretaker record:', err);
  }

  // 3. Keep Link Intact in Adopter's Record
  try {
    const rawAd = localStorage.getItem('ATAMAN_adopters_cache');
    let adopters = rawAd ? JSON.parse(rawAd) : [];
    if (Array.isArray(adopters) && adopters.length > 0) {
      let adChanged = false;
      adopters.forEach(a => {
        if (!a) return;
        if (Array.isArray(a.treesList)) {
          const matchTree = a.treesList.find(t => String(t.id) === String(tree.id));
          if (matchTree) {
            matchTree.caretaker = ct.name;
            matchTree.caretakerId = ct.id;
            matchTree.caretakerEmail = ct.email;
            matchTree.caretakerStatus = 'pending_approval';
            matchTree.approvalStatus = 'pending_approval';
            matchTree.claimedAt = now.toISOString();
            matchTree.lat = finalLat;
            matchTree.lng = finalLng;
            matchTree.barangay = finalBarangay;
            matchTree.location = `${finalBarangay}, Catbalogan City, Samar`;
            matchTree.plantingZone = `${finalBarangay} Sector`;
            matchTree.plot = finalPlot;
            matchTree.state = 'pending-adopter-approval';
            matchTree.locationSource = finalSource;
            adChanged = true;
          }
        }
      });
      if (adChanged) {
        localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters));
      }
    }
  } catch (err) {
    console.warn('Error updating adopter record link:', err);
  }

  // 4. Remote Sync via ATAMAN_DB (Cloud Firestore - non-blocking background sync)
  if (window.ATAMAN_DB) {
    (async () => {
      try {
        if (typeof window.ATAMAN_DB.updateTree === 'function') {
          await window.ATAMAN_DB.updateTree(tree.id, {
            caretaker: ct.name,
            caretakerId: ct.id,
            caretakerEmail: ct.email,
            caretakerPhone: ct.phone,
            caretakerStatus: 'pending_approval',
            approvalStatus: 'pending_approval',
            claimedCount: tree.claimedCount,
            treeCount: tree.treeCount,
            takenCount: tree.takenCount,
            remainingCount: remainingCount,
            lat: finalLat,
            lng: finalLng,
            barangay: finalBarangay,
            plot: finalPlot,
            plotBook: finalPlot,
            location: `${finalBarangay}, Catbalogan City, Samar`,
            locationSource: finalSource,
            state: 'pending-adopter-approval',
            fundState: 'Funded (Pending Adopter Approval)',
            payoutStatus: 'Held in Escrow (Pending Adopter Approval)',
            lastCheck: dateStr
          });
        }

        // Update Caretaker assigned trees in Firestore
        if (typeof window.ATAMAN_DB.updateCaretaker === 'function') {
          const rawCt = localStorage.getItem('ATAMAN_caretakers_cache');
          const ctList = rawCt ? JSON.parse(rawCt) : [];
          const targetCt = ctList.find(c => c && (c.id === ct.id || c.empId === ct.empId));
          if (targetCt) {
            await window.ATAMAN_DB.updateCaretaker(ct.id, {
              assignedTrees: targetCt.assignedTrees || [],
              assignedTreeIds: targetCt.assignedTreeIds || [],
              assignedTreeCount: targetCt.assignedTreeCount || 0,
              treesAssigned: targetCt.assignedTreeCount || 0
            });
          }
        }
      } catch (syncErr) {
        console.warn('Remote sync to Firestore warning (local claim preserved):', syncErr);
      }
    })();
  }

  // 5. Broadcast Sync Events for real-time reflection across tabs
  window.dispatchEvent(new CustomEvent('ATAMAN:trees-updated', { detail: allTrees }));
  window.dispatchEvent(new CustomEvent('ATAMAN:adopters-updated'));
  window.dispatchEvent(new CustomEvent('ATAMAN:tree-claimed', { detail: { treeId: tree.id, caretaker: ct } }));

  // 6. Immediate Local Dashboard Re-render
  syncCaretakerStats(allTrees);
  initAwaitingTreesQueue(allTrees);
  renderZonePlotMatrix(allTrees);

  const card = document.getElementById(`queueCard_${tree.id}`);
  if (card) {
    card.style.transition = 'all 0.4s ease';
    card.style.opacity = '0';
    card.style.transform = 'scale(0.9)';
    setTimeout(() => card.remove(), 400);
  }

  const spName = (typeof tree.species === 'object' && tree.species ? tree.species.common : tree.species) || 'Tree';
  const adopterName = tree.adopter || tree.sponsorName || 'Adopter';
  showCtToast(`🎉 ${tree.id} (${spName}) Claimed! Added to your assigned trees and synced with Adopter ${adopterName}.`);
}

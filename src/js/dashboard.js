/**
 * ATAMAN Admin Dashboard Logic
 * Universal Authentication, Real-Time Firestore & Local Cache Sync, Dynamic Leaflet GIS Map,
 * Interactive Health Donut Chart, and Real-Time Operational Analytics.
 */

'use strict';

// Proactive RBAC Guard: Immediately redirect Adopter and Caretaker users to their dedicated portals
(function () {
  try {
    const rawRole = (localStorage.getItem('ATAMAN_user_role') || '').toLowerCase().trim();
    if (rawRole === 'adopter' || rawRole.includes('adopt')) {
      window.location.replace('/pages/adopter/adopter-dashboard.html');
      return;
    }
    if (rawRole === 'caretaker' || rawRole.includes('care')) {
      window.location.replace('/pages/caretaker/caretaker-dashboard.html');
      return;
    }
  } catch (_) { }
})();

/* ─── Global State ─── */
let healthDonutChart = null;
let leafletMap = null;
let mapMarkerLayers = [];
let currentTrees = [];
let currentAdopters = [];
let currentCaretakers = [];
let currentUsers = [];
let currentMonitoringLogs = [];

document.addEventListener('DOMContentLoaded', () => {
  initFirebaseAuth();
  initSidebarToggles();
  initQuickActions();
  initLeafletMap();
  initDonutChart([0, 0, 0, 0]);

  // Initial Load from LocalStorage and Firestore
  loadDashboardData();

  // Attach Real-Time Listeners
  initRealtimeSync();
});

/* ─── 0. Universal Auth State & User Profile ─── */
function initFirebaseAuth() {
  const sbUserName = document.getElementById('sbUserName');
  const sbUserRole = document.getElementById('sbUserRole');
  const sbUserAvatar = document.getElementById('sbAvatar') || document.getElementById('sbUserAvatar');
  const logoutBtn = document.getElementById('logoutBtn');
  const authAPI = window.ATAMAN_AUTH;

  const savedRole = localStorage.getItem('ATAMAN_user_role') || 'admin';
  const roleDisplayNames = {
    admin: 'Super Administrator',
    caretaker: 'Field Caretaker',
    adopter: 'Tree Adopter'
  };

  if (sbUserRole) {
    sbUserRole.textContent = roleDisplayNames[savedRole] || 'Super Administrator';
  }

  if (authAPI && typeof authAPI.onAuthStateChanged === 'function') {
    authAPI.onAuthStateChanged((user) => {
      if (user) {
        const displayName = user.displayName || localStorage.getItem('ATAMAN_user_name') || 'ATAMAN Administrator';
        const initials = displayName
          .split(' ')
          .map(n => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2) || 'AA';

        if (sbUserName) sbUserName.textContent = displayName;
        if (sbUserAvatar) sbUserAvatar.textContent = initials;
        // Re-sync live Firestore data now that Firebase Auth is confirmed ready
        try { loadDashboardData(); } catch (_) {}
      }
    });
  } else {
    const displayName = localStorage.getItem('ATAMAN_user_name') || 'ATAMAN Administrator';
    if (sbUserName) sbUserName.textContent = displayName;
    if (sbUserAvatar) sbUserAvatar.textContent = 'AA';
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        showDashToast('Signing out of ATAMAN...');
        if (authAPI && typeof authAPI.signOut === 'function') {
          await authAPI.signOut();
        } else {
          localStorage.clear();
        }
        setTimeout(() => {
          window.location.href = '/index.html';
        }, 600);
      } catch (err) {
        console.error('Logout error:', err);
        window.location.href = '/index.html';
      }
    });
  }
}

/* ─── 1. Data Loader & State Engine ─── */
function loadDashboardData() {
  // 1. Load Trees
  try {
    const cachedTrees = localStorage.getItem('ATAMAN_trees_cache');
    let parsed = null;
    if (cachedTrees) {
      try { parsed = JSON.parse(cachedTrees); } catch (_) { }
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      if (Array.isArray(window.ATAMAN_DEFAULT_TREES) && window.ATAMAN_DEFAULT_TREES.length > 0) {
        parsed = [...window.ATAMAN_DEFAULT_TREES];
        try { localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(parsed)); } catch (_) { }
      } else {
        parsed = [];
      }
    }
    if (Array.isArray(parsed)) {
      let treesChanged = false;
      parsed.forEach(t => {
        if (t && !t.customFunding && (t.fundingAmount === 50 || t.totalFunding)) {
          t.fundingAmount = 0;
          t.totalFunding = 0;
          treesChanged = true;
        }
      });
      if (treesChanged) {
        localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(parsed));
      }
      currentTrees = parsed;
    }
  } catch (e) {
    console.warn('Error reading ATAMAN_trees_cache:', e);
  }

  // 2. Load Adopters (and deduplicate any split registration/adoption records for the same account)
  try {
    const cachedAdopters = localStorage.getItem('ATAMAN_adopters_cache');
    let parsed = null;
    if (cachedAdopters) {
      try { parsed = JSON.parse(cachedAdopters); } catch (_) { }
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      if (typeof window.ATAMAN_DEFAULT_ADOPTERS !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_ADOPTERS)) {
        parsed = [...window.ATAMAN_DEFAULT_ADOPTERS];
        try { localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(parsed)); } catch (_) { }
      }
    }
    if (Array.isArray(parsed)) {
      let adsChanged = false;
      const initialLen = parsed.length;
      parsed = parsed.filter(a => {
        if (!a) return false;
        const em = (a.email || '').toLowerCase().trim();
        const nm = (a.name || a.fullName || a.displayName || '').toLowerCase().trim();
        const id = String(a.id || a.uid || '').trim();
        return em !== 'nikkimaga24@gmail.com' && !nm.includes('nikki maga') && nm !== 'john sho' && nm !== 'century catbalogan';
      });
      if (parsed.length !== initialLen) adsChanged = true;
      parsed.forEach(a => {
        if (!a) return;
        const cnt = Number(a.treesCount ?? (Array.isArray(a.treesList) ? a.treesList.length : (a.treesAdopted || 0))) || 0;
        if (cnt > 0 && Number(a.funding || a.fundingPaid) > 0 && a.customFunding === undefined) {
          a.customFunding = true;
        }
        if (!a.customFunding && (a.funding || a.fundingPaid)) {
          a.funding = 0;
          a.fundingPaid = 0;
          adsChanged = true;
        }
      });
      for (let i = 0; i < parsed.length; i++) {
        const a = parsed[i];
        if (!a) continue;
        for (let j = i + 1; j < parsed.length; j++) {
          const b = parsed[j];
          if (!b) continue;
          const emailA = (a.email || '').toLowerCase().trim();
          const emailB = (b.email || '').toLowerCase().trim();
          const nameA = (a.name || '').toLowerCase().trim();
          const nameB = (b.name || '').toLowerCase().trim();
          const contactA = (a.contactPerson || a.contact || '').toLowerCase().trim();
          const contactB = (b.contactPerson || b.contact || '').toLowerCase().trim();
          if ((emailA && emailB && emailA === emailB) ||
            (nameA && contactB && nameA === contactB) ||
            (nameB && contactA && nameB === contactA) ||
            (nameA && nameB && nameA === nameB)) {
            const scoreA = (Number(a.treesCount) || 0) * 100 + (Array.isArray(a.treesList) ? a.treesList.length * 10 : 0);
            const scoreB = (Number(b.treesCount) || 0) * 100 + (Array.isArray(b.treesList) ? b.treesList.length * 10 : 0);
            const primary = scoreB > scoreA ? b : a;
            const secondary = scoreB > scoreA ? a : b;
            if (!primary.email && secondary.email) primary.email = secondary.email;
            if ((!primary.contactPerson || primary.contactPerson === primary.email) && secondary.name) primary.contactPerson = secondary.name;
            parsed[i] = primary;
            parsed.splice(j, 1);
            j--;
            adsChanged = true;
          }
        }
      }
      if (adsChanged) {
        localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(parsed));
      }
      currentAdopters = parsed;
    }
  } catch (e) {
    console.warn('Error reading ATAMAN_adopters_cache:', e);
  }

  // 3. Load Caretakers
  try {
    const cachedCaretakers = localStorage.getItem('ATAMAN_caretakers_cache');
    let parsed = null;
    if (cachedCaretakers) {
      try { parsed = JSON.parse(cachedCaretakers); } catch (_) { }
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      if (typeof window.ATAMAN_DEFAULT_CARETAKERS !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_CARETAKERS)) {
        parsed = [...window.ATAMAN_DEFAULT_CARETAKERS];
        try { localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(parsed)); } catch (_) { }
      }
    }
    if (Array.isArray(parsed)) currentCaretakers = parsed;
  } catch (e) {
    console.warn('Error reading ATAMAN_caretakers_cache:', e);
  }

  // 4. Load Users
  try {
    const cachedUsers = localStorage.getItem('ATAMAN_registered_users') || localStorage.getItem('ATAMAN_users_cache');
    let parsed = null;
    if (cachedUsers) {
      try { parsed = JSON.parse(cachedUsers); } catch (_) { }
    }
    if (!Array.isArray(parsed) || parsed.length <= 1) {
      if (typeof window.ATAMAN_DEFAULT_USERS !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_USERS)) {
        parsed = [...window.ATAMAN_DEFAULT_USERS];
        try {
          localStorage.setItem('ATAMAN_registered_users', JSON.stringify(parsed));
          localStorage.setItem('ATAMAN_users_cache', JSON.stringify(parsed));
        } catch (_) { }
      }
    }
    if (Array.isArray(parsed)) currentUsers = parsed;
  } catch (e) {
    console.warn('Error reading ATAMAN_registered_users:', e);
  }

  // Render everything immediately from cached data
  renderAllDashboardMetrics();

  // Also query Firestore if online
  if (window.ATAMAN_DB) {
    if (typeof window.ATAMAN_DB.getTrees === 'function') {
      window.ATAMAN_DB.getTrees().then(res => {
        if (res && Array.isArray(res.data) && res.data.length > 0) {
          currentTrees = res.data;
          renderAllDashboardMetrics();
        }
      }).catch(() => { });
    }

    if (typeof window.ATAMAN_DB.getAdopters === 'function') {
      window.ATAMAN_DB.getAdopters().then(res => {
        let list = (Array.isArray(res) ? res : []).filter(a => {
          if (!a) return false;
          const em = (a.email || '').toLowerCase().trim();
          const nm = (a.name || a.fullName || a.displayName || '').toLowerCase().trim();
          return em !== 'nikkimaga24@gmail.com' && !nm.includes('nikki maga') && nm !== 'john sho' && nm !== 'century catbalogan';
        });
        if (typeof window.ATAMAN_DB.dedupeAdopters === 'function') {
          list = window.ATAMAN_DB.dedupeAdopters(list);
        }
        currentAdopters = list;
        try { localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(list)); } catch (_) { }
        renderAllDashboardMetrics();
      }).catch(() => { });
    }

    if (typeof window.ATAMAN_DB.getCaretakers === 'function') {
      window.ATAMAN_DB.getCaretakers().then(res => {
        if (Array.isArray(res) && res.length > 0) {
          currentCaretakers = res;
          renderAllDashboardMetrics();
        }
      }).catch(() => { });
    }
  }
}

/* ─── 2. Full Dashboard Render Pipeline ─── */
function renderAllDashboardMetrics() {
  updateTopKpis();
  updateHealthDonut();
  updateMapMarkers();
  updateRecentAdoptions();
  updateRecentActivities();
  updateAdoptionsOverview();
  updateTopSpeciesTable();
  updateSystemSummary();
}

/* ─── 2.1 Top KPI Cards ─── */
function updateTopKpis() {
  let totalTrees = 0;
  let healthy = 0;
  let needs = 0;
  let critical = 0;
  let dead = 0;

  // Shared registry rules (js/ataman-stats.js): every planted tree, health from the health field
  const sum = window.ATAMAN_STATS.registry(currentTrees);
  totalTrees = sum.total;
  healthy = sum.healthy;
  needs = sum['needs-care'];
  critical = sum.critical;
  dead = sum.dead;

  const totalEl = document.getElementById('dashTotalPlanted');
  if (totalEl) totalEl.textContent = totalTrees.toLocaleString();

  const plantedDeltaEl = document.getElementById('dashPlantedDelta');
  if (plantedDeltaEl) {
    plantedDeltaEl.textContent = totalTrees > 0 ? `${currentTrees.length} registered batch${currentTrees.length === 1 ? '' : 'es'}` : '—';
  }

  const healthyEl = document.getElementById('dashHealthy');
  if (healthyEl) healthyEl.textContent = healthy.toLocaleString();
  const healthyPctEl = document.getElementById('dashHealthyPct');
  if (healthyPctEl) healthyPctEl.textContent = totalTrees > 0 ? `${((healthy / totalTrees) * 100).toFixed(1)}% of total` : '0% of total';

  const needsEl = document.getElementById('dashNeedsCare');
  if (needsEl) needsEl.textContent = needs.toLocaleString();
  const needsPctEl = document.getElementById('dashNeedsCarePct');
  if (needsPctEl) needsPctEl.textContent = totalTrees > 0 ? `${((needs / totalTrees) * 100).toFixed(1)}% of total` : '0% of total';

  const critEl = document.getElementById('dashCritical');
  if (critEl) critEl.textContent = critical.toLocaleString();
  const critPctEl = document.getElementById('dashCriticalPct');
  if (critPctEl) critPctEl.textContent = totalTrees > 0 ? `${((critical / totalTrees) * 100).toFixed(1)}% of total` : '0% of total';

  const deadEl = document.getElementById('dashDead');
  if (deadEl) deadEl.textContent = dead.toLocaleString();
  const deadPctEl = document.getElementById('dashDeadPct');
  if (deadPctEl) deadPctEl.textContent = totalTrees > 0 ? `${((dead / totalTrees) * 100).toFixed(1)}% of total` : '0% of total';

  // Total Adopters Card
  const adoptersEl = document.getElementById('dashTotalAdopters');
  if (adoptersEl) adoptersEl.textContent = currentAdopters.length.toLocaleString();

  const adoptersDeltaEl = document.getElementById('dashAdoptersDelta');
  if (adoptersDeltaEl) {
    const activeCount = currentAdopters.filter(a => (a.status || 'Active').toLowerCase() === 'active').length;
    adoptersDeltaEl.textContent = currentAdopters.length > 0 ? `${activeCount} active adopter${activeCount === 1 ? '' : 's'}` : '—';
  }
}

/* ─── 2.2 Tree Health Donut Chart ─── */
function initDonutChart(counts) {
  const ctx = document.getElementById('healthChart');
  if (!ctx) return;
  if (typeof Chart === 'undefined') {
    if (!document.getElementById('chartCorsJs')) {
      const script = document.createElement('script');
      script.id = 'chartCorsJs';
      script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        updateHealthDonut();
      };
      document.head.appendChild(script);
    }
    return;
  }

  const dataCounts = counts || [0, 0, 0, 0];
  const total = dataCounts.reduce((a, b) => a + b, 0);

  if (healthDonutChart) {
    healthDonutChart.data.datasets[0].data = dataCounts;
    healthDonutChart.update();
    return;
  }

  healthDonutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Healthy', 'Needs Care', 'Critical', 'Dead'],
      datasets: [{
        data: dataCounts,
        backgroundColor: [
          '#22c55e', // Green
          '#f59e0b', // Amber
          '#ef4444', // Red
          '#94a3b8'  // Gray
        ],
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (context) {
              const label = context.label || '';
              const value = context.raw || 0;
              const pct = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
              return ` ${label}: ${value.toLocaleString()} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

function updateHealthDonut() {
  let totalTrees = 0;
  let healthy = 0, needs = 0, critical = 0, dead = 0;

  // Shared registry rules (js/ataman-stats.js): every planted tree, health from the health field
  const sum = window.ATAMAN_STATS.registry(currentTrees);
  totalTrees = sum.total;
  healthy = sum.healthy;
  needs = sum['needs-care'];
  critical = sum.critical;
  dead = sum.dead;

  const donutVal = document.querySelector('.donut-val');
  if (donutVal) donutVal.textContent = totalTrees.toLocaleString();

  // Legend
  const calcPct = (val) => totalTrees > 0 ? `${((val / totalTrees) * 100).toFixed(1)}%` : '0%';

  const hlHealthyCnt = document.getElementById('hlHealthyCnt');
  if (hlHealthyCnt) hlHealthyCnt.textContent = healthy.toLocaleString();
  const hlHealthyPct = document.getElementById('hlHealthyPct');
  if (hlHealthyPct) hlHealthyPct.textContent = calcPct(healthy);

  const hlNeedsCnt = document.getElementById('hlNeedsCnt');
  if (hlNeedsCnt) hlNeedsCnt.textContent = needs.toLocaleString();
  const hlNeedsPct = document.getElementById('hlNeedsPct');
  if (hlNeedsPct) hlNeedsPct.textContent = calcPct(needs);

  const hlCritCnt = document.getElementById('hlCritCnt');
  if (hlCritCnt) hlCritCnt.textContent = critical.toLocaleString();
  const hlCritPct = document.getElementById('hlCritPct');
  if (hlCritPct) hlCritPct.textContent = calcPct(critical);

  const hlDeadCnt = document.getElementById('hlDeadCnt');
  if (hlDeadCnt) hlDeadCnt.textContent = dead.toLocaleString();
  const hlDeadPct = document.getElementById('hlDeadPct');
  if (hlDeadPct) hlDeadPct.textContent = calcPct(dead);

  initDonutChart([healthy, needs, critical, dead]);
}

/* ─── 2.3 Interactive Leaflet Map ─── */
function initLeafletMap() {
  const mapElement = document.getElementById('leafletMap');
  if (!mapElement) return;
  if (typeof L === 'undefined') {
    // Self-heal: dynamically load Leaflet with CORS if blocked or delayed
    if (!document.getElementById('leafletCorsCss')) {
      const link = document.createElement('link');
      link.id = 'leafletCorsCss';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
    if (!document.getElementById('leafletCorsJs')) {
      const script = document.createElement('script');
      script.id = 'leafletCorsJs';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        initLeafletMap();
        updateMapMarkers();
      };
      document.head.appendChild(script);
    }
    return;
  }
  if (leafletMap) {
    setTimeout(() => { try { leafletMap.invalidateSize(); } catch (_) { } }, 150);
    return;
  }

  try {
    leafletMap = L.map('leafletMap', {
      zoomControl: true,
      attributionControl: false
    }).setView([11.78, 124.89], 12);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 17
    }).addTo(leafletMap);

    setTimeout(() => {
      try {
        leafletMap.invalidateSize();
        updateMapMarkers();
      } catch (_) { }
    }, 200);
    window.addEventListener('resize', () => {
      try { if (leafletMap) leafletMap.invalidateSize(); } catch (_) { }
    });
  } catch (err) {
    console.warn('Leaflet initialization note:', err);
  }

  const speciesFilter = document.getElementById('speciesFilter');
  if (speciesFilter) {
    speciesFilter.addEventListener('change', (e) => {
      renderMapMarkers(e.target.value);
    });
  }
}

function createCustomIcon(status) {
  const colors = {
    healthy: { bg: '#22c55e', border: '#15803d', shadow: 'rgba(34,197,94,0.45)' },
    'needs-care': { bg: '#f59e0b', border: '#b45309', shadow: 'rgba(245,158,11,0.45)' },
    needs: { bg: '#f59e0b', border: '#b45309', shadow: 'rgba(245,158,11,0.45)' },
    critical: { bg: '#ef4444', border: '#b91c1c', shadow: 'rgba(239,68,68,0.45)' },
    dead: { bg: '#64748b', border: '#334155', shadow: 'rgba(100,116,139,0.45)' }
  };
  const c = colors[status] || colors.healthy;
  const svgPin = `
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 36 46">
      <defs>
        <filter id="pd-${status}" x="-40%" y="-20%" width="180%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="${c.shadow}"/>
        </filter>
      </defs>
      <path d="M18 2C10.268 2 4 8.268 4 16c0 10 14 28 14 28S32 26 32 16C32 8.268 25.732 2 18 2z"
            fill="${c.bg}" stroke="${c.border}" stroke-width="1.5" filter="url(#pd-${status})"/>
      <circle cx="18" cy="16" r="9" fill="white" opacity="0.18"/>
      <g transform="translate(11, 8)" fill="white">
        <rect x="6" y="13" width="2" height="4" rx="0.5"/>
        <path d="M7 12C7 9 4 9 3 9C3 12 6 12 7 12Z"/>
        <path d="M7 10C7 7 10 7 11 7C11 10 8 10 7 10Z"/>
        <path d="M7 10C7 7 10 7 11 7C11 10 8 10 7 10Z" transform="translate(0,2)"/>
      </g>
    </svg>`;
  return L.divIcon({ className: 'custom-tree-pin-marker', html: svgPin, iconSize: [34, 44], iconAnchor: [17, 44], popupAnchor: [0, -44] });
}

function updateMapMarkers() {
  // Update species filter options dynamically
  const speciesFilter = document.getElementById('speciesFilter');
  if (speciesFilter) {
    const currentVal = speciesFilter.value || 'All Species';
    const distinctSpecies = new Set();
    currentTrees.forEach(t => {
      const spName = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || '';
      if (spName) distinctSpecies.add(spName);
    });

    let optionsHtml = '<option value="All Species">All Species</option>';
    Array.from(distinctSpecies).sort().forEach(sp => {
      optionsHtml += `<option value="${sp}" ${sp === currentVal ? 'selected' : ''}>${sp}</option>`;
    });
    speciesFilter.innerHTML = optionsHtml;
  }

  renderMapMarkers(speciesFilter ? speciesFilter.value : 'All Species');
}

const SAMAR_BARANGAY_LAND_COORDS = {
  'canlapwas': { lat: 11.7820, lng: 124.8875, barangay: 'Canlapwas' },
  'san isidro': { lat: 11.7710, lng: 124.8910, barangay: 'San Isidro' },
  'guinsorongan': { lat: 11.7598, lng: 124.8861, barangay: 'Guinsorongan' },
  'darahuway daco': { lat: 11.7450, lng: 124.8761, barangay: 'Darahuway Daco' },
  'darahuway': { lat: 11.7450, lng: 124.8761, barangay: 'Darahuway Daco' },
  'santiago': { lat: 11.7820, lng: 124.8820, barangay: 'Santiago' },
  'payao': { lat: 11.7620, lng: 124.8730, barangay: 'Payao' },
  'mabini': { lat: 11.7910, lng: 124.8750, barangay: 'Mabini' },
  'bunuanan': { lat: 11.7910, lng: 124.8790, barangay: 'Bunuanan' },
  'mercedes': { lat: 11.7680, lng: 124.8830, barangay: 'Mercedes' },
  'iguid': { lat: 11.8020, lng: 124.8720, barangay: 'Iguid' },
  'maulong': { lat: 11.7915, lng: 124.8750, barangay: 'Maulong' },
  'silanga': { lat: 11.8210, lng: 124.8550, barangay: 'Silanga' },
  'pangdan': { lat: 11.7580, lng: 124.8850, barangay: 'Pangdan' },
  'poblacion': { lat: 11.7774, lng: 124.8876, barangay: 'Poblacion' },
  'central hub': { lat: 11.7753, lng: 124.8860, barangay: 'Central Hub' }
};

function isCoordinateInWater(lat, lng) {
  // Only reject coordinates that cannot be a Samar tree (missing, 0,0, far away).
  // Real GPS pins on the island barangays (Basiao, Buri, Darahuway…) are kept as recorded.
  if (window.ATAMAN_GEO) return !window.ATAMAN_GEO.isPlausible(lat, lng);
  const a = Number(lat), b = Number(lng);
  return !isFinite(a) || !isFinite(b) || (a === 0 && b === 0);
}

function resolveDashboardTreeCoords(t, idx) {
  let lat = typeof t.lat === 'number' ? t.lat : parseFloat(t.lat);
  let lng = typeof t.lng === 'number' ? t.lng : parseFloat(t.lng);

  if (!isNaN(lat) && !isNaN(lng) && !isCoordinateInWater(lat, lng)) {
    return { lat, lng };
  }

  // Lookup barangay or location string
  const locStr = String(t.barangay || t.location || t.plantingZone || '').toLowerCase().replace(/^(brgy\.?|barangay)\s*/i, '').trim();
  let baseCoords = null;
  if (locStr) {
    for (const [key, val] of Object.entries(SAMAR_BARANGAY_LAND_COORDS)) {
      if (locStr.includes(key) || key.includes(locStr)) {
        baseCoords = val;
        break;
      }
    }
  }

  // Check caretaker name
  if (!baseCoords && t.caretaker) {
    const ct = String(t.caretaker).toLowerCase();
    if (ct.includes('yang')) baseCoords = SAMAR_BARANGAY_LAND_COORDS['guinsorongan'];
    else if (ct.includes('juan') || ct.includes('cruz')) baseCoords = SAMAR_BARANGAY_LAND_COORDS['san isidro'];
    else if (ct.includes('luna')) baseCoords = SAMAR_BARANGAY_LAND_COORDS['darahuway daco'];
  }

  // Default to inland Catbalogan Reserve (strictly on land)
  if (!baseCoords) {
    baseCoords = SAMAR_BARANGAY_LAND_COORDS['canlapwas'];
  }

  // Micro-jitter to prevent stacking, strictly bounded eastward on land
  const seed = (String(t.id || idx).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) + idx * 17) % 100;
  const jitterLat = ((seed - 50) / 50) * 0.00035;
  const jitterLng = ((((seed * 7) % 100) - 50) / 50) * 0.00035;

  return {
    lat: Number((baseCoords.lat + jitterLat).toFixed(6)),
    lng: Number((baseCoords.lng + jitterLng).toFixed(6))
  };
}

function renderMapMarkers(filterSpecies = 'All Species') {
  if (!leafletMap) return;

  mapMarkerLayers.forEach(m => leafletMap.removeLayer(m));
  mapMarkerLayers = [];

  const markersBounds = [];

  const mappedTrees = currentTrees.filter(t => {
    if (!t) return false;
    const hasAdopter = Boolean((t.adopter && t.adopter !== 'None' && t.adopter !== 'Not yet adopted' && t.adopter !== 'Available for Adoption') || (t.sponsorName && t.sponsorName !== 'None' && t.sponsorName !== 'Available for Adoption') || (parseInt(t.takenCount) || 0) > 0);
    const hasCaretaker = Boolean(t.caretaker && t.caretaker !== 'Unassigned' && t.caretaker !== 'None');
    const hasExplicitLocation = Boolean(t.barangay || (t.customGps && t.lat != null && t.lng != null));
    return hasAdopter || hasCaretaker || hasExplicitLocation;
  });

  mappedTrees.slice(0, 50).forEach((t, idx) => {
    const spName = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Tree Batch';
    if (filterSpecies !== 'All Species' && spName !== filterSpecies) return;

    // Use verified on-land GPS or accurate barangay coordinates
    const coords = resolveDashboardTreeCoords(t, idx);
    const lat = coords.lat;
    const lng = coords.lng;

    const st = window.ATAMAN_STATS.health(t);
    const statusColor = st === 'healthy' ? '#16a34a' : st === 'critical' ? '#dc2626' : '#d97706';
    const count = window.ATAMAN_STATS.count(t);
    const location = [t.barangay, t.municipality].filter(Boolean).join(', ') || 'Samar Province';

    try {
      const marker = L.marker([lat, lng], { icon: createCustomIcon(st) })
        .bindPopup(`
          <div style="font-family:'Plus Jakarta Sans',sans-serif; padding:4px; min-width:160px;">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px;">
              <strong style="font-size:13px; color:#0f172a;">${spName}</strong>
              <span style="font-size:10px; font-weight:700; background:#f1f5f9; padding:2px 6px; border-radius:4px; color:#475569;">${t.id || 'TR-#'}</span>
            </div>
            <div style="font-size:11px; margin-bottom:2px; color:#334155;">
              Quantity: <strong>${count} tree${count === 1 ? '' : 's'}</strong>
            </div>
            <div style="font-size:11px; text-transform:capitalize; color:${statusColor}; font-weight:600; margin-bottom:2px;">
              ● Health: ${st === 'needs-care' ? 'Needs Care' : st}
            </div>
            <div style="font-size:10.5px; color:#64748b;">
              📍 ${location}
            </div>
            ${t.sponsorName || t.adopter ? `<div style="font-size:10.5px; color:#166534; margin-top:3px; font-weight:600;">🤝 Adopted by ${t.sponsorName || t.adopter}</div>` : ''}
          </div>
        `)
        .addTo(leafletMap);

      mapMarkerLayers.push(marker);
      markersBounds.push([lat, lng]);
    } catch (e) { }
  });

  if (markersBounds.length > 0 && leafletMap) {
    try {
      leafletMap.fitBounds(markersBounds, { padding: [20, 20], maxZoom: 13 });
    } catch (e) { }
  }
}

/* ─── 2.4 Recent Adoptions List ─── */
function updateRecentAdoptions() {
  const listEl = document.getElementById('dashAdoptionList');
  if (!listEl) return;

  const activeAdoptions = currentAdopters.filter(ad => {
    const count = parseInt(ad.treesCount, 10) || (Array.isArray(ad.treesList) ? ad.treesList.length : (parseInt(ad.treesAdopted, 10) || 0));
    return count > 0;
  });

  if (activeAdoptions.length === 0) {
    listEl.innerHTML = `
      <div style="padding:32px 16px; text-align:center; color:#94a3b8; font-weight:600; font-size:13px;">
        🌱 No tree adoptions recorded yet.<br>New adoptions will automatically appear here.
      </div>
    `;
    return;
  }

  const avatarClasses = ['av-green', 'av-blue', 'av-emerald', 'av-purple', 'av-teal'];
  const sorted = [...activeAdoptions].slice(0, 5);

  let html = '';
  sorted.forEach((ad, idx) => {
    const name = ad.name || ad.adopterName || ad.displayName || 'Tree Adopter';
    const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'AD';
    const avClass = avatarClasses[idx % avatarClasses.length];
    const count = parseInt(ad.treesCount, 10) || (Array.isArray(ad.treesList) ? ad.treesList.length : (parseInt(ad.treesAdopted, 10) || 0));
    const treeDetail = `${count} Tree${count === 1 ? '' : 's'} Adopted`;

    const st = (ad.status || 'Active').toLowerCase();
    const isDone = st === 'active' || st === 'completed';
    const badgeText = isDone ? 'Active' : (ad.status || 'Pending');
    const badgeClass = isDone ? 'b-done' : 'b-pend';

    let dateStr = 'Recent';
    if (ad.joinedDate || ad.createdAt || ad.date) {
      try {
        const d = new Date(ad.joinedDate || ad.createdAt || ad.date);
        dateStr = d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
      } catch (e) { }
    }

    html += `
      <div class="adp-item">
        <div class="adp-av ${avClass}">${initials}</div>
        <div class="adp-info">
          <p class="adp-name" title="${name}">${name}</p>
          <p class="adp-tree">${treeDetail}</p>
        </div>
        <div class="adp-meta">
          <span class="adp-date">${dateStr}</span>
          <span class="adp-badge ${badgeClass}">${badgeText}</span>
        </div>
      </div>
    `;
  });

  listEl.innerHTML = html;
}

/* ─── 2.5 Recent Activities Feed ─── */
function updateRecentActivities() {
  const actListEl = document.getElementById('dashActList');
  if (!actListEl) return;

  const activities = [];
  const seenKeys = new Set();

  // Helper to format clean relative / date time
  const formatTimeAgo = (ts) => {
    if (!ts) return 'Recent';
    const diff = Date.now() - Number(ts);
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return new Date(ts).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
  };

  // 1. Explicit verified transaction logs from localStorage (ATAMAN_tree_activities)
  try {
    const rawActs = JSON.parse(localStorage.getItem('ATAMAN_tree_activities') || '[]');
    if (Array.isArray(rawActs)) {
      const sanitizedActs = [];
      rawActs.forEach(act => {
        if (!act || !act.desc) return;
        const rawDesc = String(act.desc);
        const rawActor = String(act.actor || '');

        // Discard fabricated allocation / awaiting caretaker loops
        if (rawDesc.includes('Allocated') && (rawActor.includes('Awaiting Caretaker') || rawDesc.includes('in Samar'))) return;
        if (rawActor.includes('By Caretaker Awaiting Caretaker Claim')) return;

        // Clean up messy raw location strings from legacy entries
        let cleanDesc = rawDesc
          .replace(/\s*in Unassigned\s*\([^\)]*\)\s*\([^\)]*\)/gi, '')
          .replace(/\s*\(Caretaker:\s*Dodong Zeta\)/gi, '')
          .replace(/\s*in Unassigned\s*\([^\)]*\)/gi, '')
          .trim();

        let cleanActor = rawActor;
        if (cleanActor.includes('Dodong Zeta') && cleanDesc.includes('adopted')) {
          cleanActor = cleanActor.replace(/\s*\(Caretaker:.*?\)/gi, '').trim();
        }
        if (!cleanActor || cleanActor === 'ATAMAN Portal') {
          cleanActor = 'Tree Adoption Portal';
        }

        // Deduplication key
        const textKey = cleanDesc.replace(/<[^>]+>/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (seenKeys.has(textKey)) return;
        seenKeys.add(textKey);

        const ts = Number(act.timestamp) || Date.now();
        const cleanItem = {
          iconClass: act.iconClass || 'ai-green',
          iconSvg: act.iconSvg || '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
          desc: cleanDesc,
          actor: cleanActor,
          time: act.time === 'Just now' && (Date.now() - ts > 120000) ? formatTimeAgo(ts) : (act.time || formatTimeAgo(ts)),
          ts: ts
        };

        sanitizedActs.push(cleanItem);
        activities.push(cleanItem);
      });

      // Persist the sanitized clean list back to localStorage to clear any corrupted data
      try {
        localStorage.setItem('ATAMAN_tree_activities', JSON.stringify(sanitizedActs.slice(0, 30)));
      } catch (_) { }
    }
  } catch (_) { }

  // 2. Real adoption transactions directly from adopter user accounts (currentAdopters)
  if (Array.isArray(currentAdopters)) {
    currentAdopters.forEach(ad => {
      if (!ad) return;
      const adopterName = (ad.name || ad.fullName || 'Adopter').trim();
      const userTrees = Array.isArray(ad.treesList) ? ad.treesList : [];

      if (userTrees.length > 0) {
        userTrees.forEach(tItem => {
          if (!tItem) return;
          const tId = String(tItem.id || '').trim();
          const count = Math.max(1, parseInt(tItem.treeCount, 10) || 1);
          const rawSp = tItem.species || tItem.speciesObj || 'Native Tree';
          const sp = (typeof rawSp === 'object' && rawSp ? (rawSp.common || rawSp.name) : rawSp) || 'Native Tree';
          const funding = count * 50;

          const isFloating = !tItem.caretaker || tItem.caretaker.includes('Awaiting') || tItem.caretaker === 'Unassigned';
          const statusSubtitle = isFloating ? 'Floating State (Awaiting Claim)' : `Caretaker: ${tItem.caretaker}`;

          const textKey = `${adopterName} adopted ${count}x ${sp} ${tId}`.toLowerCase().replace(/\s+/g, ' ').trim();
          if (seenKeys.has(textKey)) return;
          seenKeys.add(textKey);

          let ts = Date.parse(ad.adoptedAt || ad.createdAt || ad.joinedDate || '2026-12-01T00:00:00Z') || Date.parse('2026-12-01T00:00:00Z');
          if (tItem.adoptedAt) {
            const parsed = new Date(tItem.adoptedAt).getTime();
            if (!isNaN(parsed)) ts = parsed;
          }

          activities.push({
            iconClass: 'ai-green',
            iconSvg: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
            desc: `<strong>${adopterName}</strong> adopted <strong>${count}x ${sp}</strong>${tId ? ` (${tId})` : ''}`,
            actor: `${adopterName} (Adopter) • ₱${funding.toLocaleString()} PHP • ${statusSubtitle}`,
            time: formatTimeAgo(ts),
            ts: ts
          });
        });
      } else {
        // Fallback for summary adopters without an itemized treesList
        const totalCount = parseInt(ad.treesCount, 10) || (parseInt(ad.treesAdopted, 10) || 0);
        if (totalCount <= 0) return;

        const textKey = `${adopterName} adopted ${totalCount} trees`.toLowerCase().replace(/\s+/g, ' ').trim();
        if (seenKeys.has(textKey)) return;
        seenKeys.add(textKey);

        let ts = Date.parse('2026-12-01T00:00:00Z');
        if (ad.adoptedAt || ad.createdAt || ad.joinedDate) {
          const parsed = new Date(ad.adoptedAt || ad.createdAt || ad.joinedDate).getTime();
          if (!isNaN(parsed)) ts = parsed;
        }

        activities.push({
          iconClass: 'ai-blue',
          iconSvg: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
          desc: `<strong>${adopterName}</strong> adopted <strong>${totalCount} tree${totalCount === 1 ? '' : 's'}</strong>`,
          actor: `${adopterName} (Adopter) • Verified Contribution`,
          time: formatTimeAgo(ts),
          ts: ts
        });
      }
    });
  }

  // 3. Real Caretaker Field Monitoring Logs (from Firestore monitoring_logs + cached logs + tree.history)
  try {
    let rawMon = Array.isArray(currentMonitoringLogs) && currentMonitoringLogs.length > 0 ? currentMonitoringLogs.slice() : [];
    try {
      const cachedMon = JSON.parse(localStorage.getItem('ATAMAN_monitoring_logs') || '[]');
      if (Array.isArray(cachedMon)) rawMon = rawMon.concat(cachedMon);
    } catch (_) {}

    // Also include latest history entries directly from live currentTrees
    (currentTrees || []).forEach(t => {
      if (!t || !Array.isArray(t.history) || t.history.length === 0) return;
      const sp = (typeof t.species === 'object' && t.species) ? (t.species.common || 'Native Tree') : (t.species || t.commonName || 'Native Tree');
      const brgy = t.barangay || t.location || 'Catbalogan';
      t.history.slice(0, 2).forEach(h => {
        if (!h) return;
        rawMon.push({
          treeId: t.id,
          species: sp,
          barangay: brgy,
          treeCount: Number(t.takenCount || t.treeCount || 1),
          caretaker: h.caretaker || t.caretaker || 'Caretaker',
          health: h.health || t.health || 'Healthy',
          status: h.class || t.status || 'healthy',
          remarks: h.notes || t.latestRemarks || '',
          timestamp: h.timestamp || h.date || t.updatedAt
        });
      });
    });

    rawMon.forEach(m => {
      if (!m) return;
      const inspector = m.caretaker || m.inspector || m.author;
      if (!inspector || inspector.includes('Awaiting') || inspector === 'Unassigned') return;
      const matchedT = (currentTrees || []).find(t => t && String(t.id) === String(m.treeId));
      const sp = m.species
        || (matchedT && typeof matchedT.species === 'object' ? matchedT.species.common : matchedT?.species)
        || matchedT?.commonName || 'Native Tree';
      const count = m.treeCount || (matchedT ? Number(matchedT.takenCount || matchedT.treeCount || 1) : 1);
      const loc = m.barangay || m.location || matchedT?.barangay || matchedT?.location || 'Catbalogan';
      const healthTxt = m.health || (String(m.status || '').includes('need') ? 'Needs Care' : (String(m.status || '').includes('crit') ? 'Critical' : (String(m.status || '').includes('dead') ? 'Dead' : 'Healthy')));
      const hl = healthTxt.toLowerCase();
      const iconCls = (hl.includes('crit') || hl.includes('dead')) ? 'ai-red' : (hl.includes('need') ? 'ai-amber' : 'ai-green');

      const ts = Number(m.timestampMs) || Date.parse(m.timestamp || m.date || 0) || Date.now();
      const textKey = `mon_${m.treeId || ''}_${inspector}_${healthTxt}_${Math.floor(ts / 60000)}`.toLowerCase();
      if (seenKeys.has(textKey)) return;
      seenKeys.add(textKey);

      activities.push({
        iconClass: iconCls,
        iconSvg: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
        desc: `Field Monitoring (${m.treeId || 'Tree'}): <strong>${count}x ${sp}</strong> in ${loc} — <strong>${healthTxt}</strong>`,
        actor: `Caretaker: ${inspector}${m.remarks ? ' • ' + String(m.remarks).slice(0, 70) : ''}`,
        time: formatTimeAgo(ts),
        ts: ts
      });
    });
  } catch (_) { }

  if (activities.length === 0) {
    actListEl.innerHTML = `
      <div style="padding:32px 16px; text-align:center; color:#94a3b8; font-weight:600; font-size:13px;">
        📋 No recent activities.<br>Actions taken across ATAMAN will be logged here.
      </div>
    `;
    return;
  }

  activities.sort((a, b) => b.ts - a.ts);

  let html = '';
  activities.slice(0, 10).forEach(item => {
    html += `
      <div class="act-item">
        <div class="act-ico ${item.iconClass}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            ${item.iconSvg}
          </svg>
        </div>
        <div class="act-info">
          <p class="act-desc">${item.desc}</p>
          <p class="act-by">${item.actor}</p>
        </div>
        <span class="act-time">${item.time}</span>
      </div>
    `;
  });

  actListEl.innerHTML = html;
}

/* ─── 2.6 Adoptions Overview 2x2 ─── */
function updateAdoptionsOverview() {
  let totalAdoptionsCount = 0;
  let activeAdoptersCount = 0;
  let pendingAdoptersCount = 0;
  let totalFunded = 0;

  currentAdopters.forEach(ad => {
    const st = String(ad.status || 'Active').toLowerCase();
    if (st === 'active' || st === 'completed') activeAdoptersCount++;
    else if (st === 'pending') pendingAdoptersCount++;
    else activeAdoptersCount++;

    const count = parseInt(ad.treesCount, 10) || (Array.isArray(ad.treesList) ? ad.treesList.length : (parseInt(ad.treesAdopted, 10) || 0));
    totalAdoptionsCount += count;

    const funding = ad.customFunding ? (parseFloat(ad.funding || ad.fundingPaid || ad.amount || 0) || 0) : 0;
    totalFunded += funding;
  });

  // Adopted trees always come from the tree registry so every page agrees
  // (adopter records only hold a partial copy).
  const reg = window.ATAMAN_STATS.registry(currentTrees);
  totalAdoptionsCount = reg.adopted;
  totalFunded = reg.adopted * window.ATAMAN_STATS.RATE_PER_TREE;
  if (currentAdopters.length === 0 && reg.adopted > 0) activeAdoptersCount = 1;

  const ovTotalAdoptions = document.getElementById('ovTotalAdoptions');
  if (ovTotalAdoptions) ovTotalAdoptions.textContent = totalAdoptionsCount.toLocaleString();

  const ovTotalAdoptionsDelta = document.getElementById('ovTotalAdoptionsDelta');
  if (ovTotalAdoptionsDelta) ovTotalAdoptionsDelta.textContent = totalAdoptionsCount > 0 ? 'Trees adopted' : '—';

  const ovActiveAdopters = document.getElementById('ovActiveAdopters');
  if (ovActiveAdopters) ovActiveAdopters.textContent = activeAdoptersCount.toLocaleString();

  const ovActiveAdoptersDelta = document.getElementById('ovActiveAdoptersDelta');
  if (ovActiveAdoptersDelta) ovActiveAdoptersDelta.textContent = activeAdoptersCount > 0 ? 'Active accounts' : '—';

  const ovTotalFunded = document.getElementById('ovTotalFunded');
  if (ovTotalFunded) ovTotalFunded.textContent = '₱' + Math.round(totalFunded).toLocaleString();

  const ovTotalFundedDelta = document.getElementById('ovTotalFundedDelta');
  if (ovTotalFundedDelta) ovTotalFundedDelta.textContent = totalFunded > 0 ? 'Pledged & paid' : '—';

  const ovPendingAdoptions = document.getElementById('ovPendingAdoptions');
  if (ovPendingAdoptions) ovPendingAdoptions.textContent = pendingAdoptersCount.toLocaleString();

  const ovPendingAdoptionsDelta = document.getElementById('ovPendingAdoptionsDelta');
  if (ovPendingAdoptionsDelta) ovPendingAdoptionsDelta.textContent = pendingAdoptersCount > 0 ? 'Needs confirmation' : '0 pending';
}

/* ─── 2.7 Top Tree Species Table ─── */
function updateTopSpeciesTable() {
  const tbody = document.getElementById('dashSpeciesTableBody');
  if (!tbody) return;

  const speciesCounts = {};
  let totalTreesSum = 0;

  currentTrees.forEach(t => {
    const sp = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || 'Narra';
    const count = window.ATAMAN_STATS.count(t);
    speciesCounts[sp] = (speciesCounts[sp] || 0) + count;
    totalTreesSum += count;
  });

  const sortedSpecies = Object.entries(speciesCounts).sort((a, b) => b[1] - a[1]);

  if (sortedSpecies.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align:center; padding:28px 12px; color:#94a3b8; font-weight:600; font-size:13px;">
          🍃 No species data recorded yet.<br>Plant trees in the Trees Registry to populate species analytics.
        </td>
      </tr>
    `;
    return;
  }

  const dotColors = ['#22c55e', '#16a34a', '#3b82f6', '#f59e0b', '#8b5cf6', '#06b6d4'];

  let rowsHtml = '';
  sortedSpecies.slice(0, 5).forEach(([sp, count], idx) => {
    const pct = totalTreesSum > 0 ? ((count / totalTreesSum) * 100).toFixed(1) : 0;
    const color = dotColors[idx % dotColors.length];

    rowsHtml += `
      <tr>
        <td>
          <div class="sp-name">
            <span class="sp-dot" style="background:${color}"></span>
            <span>${sp}</span>
          </div>
        </td>
        <td class="bar-col">
          <div class="sp-bar-bg">
            <div class="sp-bar" style="width:${pct}%; background:${color}"></div>
          </div>
        </td>
        <td class="sp-count">${count.toLocaleString()}</td>
        <td class="sp-pct">${pct}%</td>
      </tr>
    `;
  });

  tbody.innerHTML = rowsHtml;
}

/* ─── 2.8 System Summary ─── */
function updateSystemSummary() {
  // Total Users: registered users + adopters + caretakers
  const userSet = new Set();
  currentUsers.forEach(u => userSet.add(u.email || u.id || u.uid));
  currentAdopters.forEach(a => userSet.add(a.email || a.name || a.id));
  currentCaretakers.forEach(c => userSet.add(c.email || c.name || c.id));

  const totalUserCount = userSet.size;

  const sumUsersEl = document.getElementById('dashSumUsers');
  if (sumUsersEl) sumUsersEl.textContent = totalUserCount.toLocaleString();

  const sumUsersTag = document.getElementById('dashSumUsersTag');
  if (sumUsersTag) sumUsersTag.textContent = `${currentAdopters.length} adopters`;

  // Caretakers
  const caretakerCount = currentCaretakers.length;
  const sumCtEl = document.getElementById('dashSumCaretakers');
  if (sumCtEl) sumCtEl.textContent = caretakerCount.toLocaleString();

  // Locations: distinct barangays & municipalities
  const locationSet = new Set();
  currentTrees.forEach(t => {
    if (t.barangay) locationSet.add(t.barangay);
    if (t.municipality) locationSet.add(t.municipality);
  });
  const locationCount = locationSet.size;
  const sumLocEl = document.getElementById('dashSumLocations');
  if (sumLocEl) sumLocEl.textContent = locationCount.toLocaleString();

  // Reports Logged
  const sumReportsEl = document.getElementById('dashSumReports');
  if (sumReportsEl) {
    const reportCount = currentTrees.length + currentAdopters.length;
    sumReportsEl.textContent = reportCount.toLocaleString();
  }
}

/* ─── 3. Real-Time Multi-Tab & Database Sync Engine ─── */
function initRealtimeSync() {
  // 1. Cross-Tab storage events — refresh when any ATAMAN cache changes in another tab
  window.addEventListener('storage', (e) => {
    const watchedKeys = [
      'ATAMAN_trees_cache', 'ATAMAN_adopters_cache',
      'ATAMAN_caretakers_cache', 'ATAMAN_registered_users',
      'ATAMAN_users_cache', 'ATAMAN_notifications_cache'
    ];
    if (watchedKeys.includes(e.key)) loadDashboardData();
  });

  // 2. Custom ATAMAN_SYNC events (dispatched by realtime-admin.js BroadcastChannel)
  window.addEventListener('ATAMAN:trees-updated', (e) => {
    if (e.detail && Array.isArray(e.detail)) { currentTrees = e.detail; renderAllDashboardMetrics(); }
    else loadDashboardData();
  });
  window.addEventListener('ATAMAN:adopters-updated', (e) => {
    if (e.detail && Array.isArray(e.detail)) { currentAdopters = e.detail; renderAllDashboardMetrics(); }
    else loadDashboardData();
  });
  window.addEventListener('ATAMAN:caretakers-updated', (e) => {
    if (e.detail && Array.isArray(e.detail)) { currentCaretakers = e.detail; renderAllDashboardMetrics(); }
    else loadDashboardData();
  });
  window.addEventListener('ATAMAN:users-updated', () => { loadDashboardData(); });

  // 3. Cloud Firestore real-time snapshot streams
  if (window.ATAMAN_DB) {
    if (typeof window.ATAMAN_DB.onTreesChange === 'function') {
      window.ATAMAN_DB.onTreesChange((trees) => {
        if (trees && Array.isArray(trees)) {
          if (trees.length > 0) {
            currentTrees = trees;
          }
          renderAllDashboardMetrics();
        }
      });
    }
    if (typeof window.ATAMAN_DB.onMonitoringLogsChange === 'function') {
      window.ATAMAN_DB.onMonitoringLogsChange((logs) => {
        if (Array.isArray(logs)) {
          currentMonitoringLogs = logs;
          updateRecentActivities();
        }
      });
    }
    if (typeof window.ATAMAN_DB.onAdoptersChange === 'function') {
      window.ATAMAN_DB.onAdoptersChange((adopters) => {
        if (adopters && Array.isArray(adopters)) {
          let list = adopters.filter(a => {
            if (!a) return false;
            const em = (a.email || '').toLowerCase().trim();
            const nm = (a.name || a.fullName || a.displayName || '').toLowerCase().trim();
            const id = String(a.id || a.uid || '').trim();
            return em !== 'nikkimaga24@gmail.com' && !nm.includes('nikki maga') && nm !== 'john sho' && nm !== 'century catbalogan';
          });
          currentAdopters = list;
          renderAllDashboardMetrics();
        }
      });
    }
    if (typeof window.ATAMAN_DB.onCaretakersChange === 'function') {
      window.ATAMAN_DB.onCaretakersChange((caretakers) => {
        if (caretakers && Array.isArray(caretakers)) { currentCaretakers = caretakers; renderAllDashboardMetrics(); }
      });
    }
  }

  // 4. Sync All Data Button — pulls every data source, rebroadcasts, re-renders
  const syncBtn = document.getElementById('btnSyncAllDash');
  if (!syncBtn) return;

  syncBtn.addEventListener('click', async () => {
    if (syncBtn.disabled) return;
    const spanEl = syncBtn.querySelector('span');

    // Start visual feedback
    syncBtn.classList.add('syncing');
    syncBtn.disabled = true;
    if (spanEl) spanEl.textContent = 'Syncing\u2026';
    showDashToast('\uD83D\uDD04 Syncing all ATAMAN data across dashboards\u2026');

    try {
      const now = new Date();
      const syncLabel = `[${now.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}]`;
      let source = 'local';

      // Step 1: Fetch fresh data from Cloud Firestore (if online)
      if (window.ATAMAN_DB) {
        const tasks = [];

        if (typeof window.ATAMAN_DB.getTrees === 'function') {
          tasks.push(window.ATAMAN_DB.getTrees().then(res => {
            const d = res && Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : null);
            if (d && d.length > 0) {
              currentTrees = d;
              localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(d));
              source = 'firestore';
            }
          }).catch(() => { }));
        }
        if (typeof window.ATAMAN_DB.getAdopters === 'function') {
          tasks.push(window.ATAMAN_DB.getAdopters().then(res => {
            const raw = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : null);
            if (raw) {
              let d = raw.filter(a => {
                if (!a) return false;
                const em = (a.email || '').toLowerCase().trim();
                const nm = (a.name || a.fullName || a.displayName || '').toLowerCase().trim();
                return em !== 'nikkimaga24@gmail.com' && !nm.includes('nikki maga') && nm !== 'john sho' && nm !== 'century catbalogan';
              });
              if (typeof window.ATAMAN_DB.dedupeAdopters === 'function') {
                d = window.ATAMAN_DB.dedupeAdopters(d);
              }
              currentAdopters = d;
              localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(d));
              source = 'firestore';
            }
          }).catch(() => { }));
        }
        if (typeof window.ATAMAN_DB.getCaretakers === 'function') {
          tasks.push(window.ATAMAN_DB.getCaretakers().then(res => {
            const d = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : null);
            if (d && d.length > 0) {
              currentCaretakers = d;
              localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(d));
              source = 'firestore';
            }
          }).catch(() => { }));
        }
        if (typeof window.ATAMAN_DB.getUsers === 'function') {
          tasks.push(window.ATAMAN_DB.getUsers().then(res => {
            const d = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : null);
            if (d && d.length > 0) {
              currentUsers = d;
              localStorage.setItem('ATAMAN_users_cache', JSON.stringify(d));
              source = 'firestore';
            }
          }).catch(() => { }));
        }

        await Promise.allSettled(tasks);
      }

      // Step 2: Re-read every localStorage cache (catches local-only changes)
      loadDashboardData();

      // Step 3: Broadcast to ALL other open ATAMAN tabs/windows via BroadcastChannel
      if (window.ATAMAN_SYNC) {
        if (currentTrees.length > 0) window.ATAMAN_SYNC.notifyTrees(currentTrees);
        if (currentAdopters.length > 0) window.ATAMAN_SYNC.notifyAdopters(currentAdopters);
        if (currentCaretakers.length > 0) window.ATAMAN_SYNC.notifyCaretakers(currentCaretakers);
        if (currentUsers.length > 0) window.ATAMAN_SYNC.notifyUsers(currentUsers);
      }

      // Step 4: Write audit log entry
      try {
        const existingLogs = JSON.parse(localStorage.getItem('ATAMAN_system_logs') || '[]');
        existingLogs.unshift({
          id: `LOG-SYNC-${Date.now()}`,
          timestamp: now.toISOString(),
          type: 'sync',
          level: 'info',
          message: `${syncLabel} Manual full sync completed. Trees: ${currentTrees.length}, Adopters: ${currentAdopters.length}, Caretakers: ${currentCaretakers.length}, Users: ${currentUsers.length}. Source: ${source === 'firestore' ? '\u2601 Cloud Firestore' : '\uD83D\uDCBE Local Cache'}.`,
          user: localStorage.getItem('ATAMAN_user_name') || 'Admin',
          source
        });
        localStorage.setItem('ATAMAN_system_logs', JSON.stringify(existingLogs.slice(0, 200)));
      } catch (_) { }

      // Step 5: Update last-sync timestamps
      localStorage.setItem('ATAMAN_last_full_sync', now.toISOString());

      // Step 6: Success toast
      const srcLabel = source === 'firestore' ? '\u2601 Cloud Firestore' : '\uD83D\uDCBE Local Cache';
      showDashToast(`\u2705 Sync complete ${syncLabel} \u2014 ${currentTrees.length} trees, ${currentAdopters.length} adopters, ${currentCaretakers.length} caretakers synced from ${srcLabel}.`);

    } catch (err) {
      console.error('[ATAMAN] Sync error:', err);
      showDashToast('\u26A0\uFE0F Sync encountered an error. Local data has been refreshed.');
      loadDashboardData();
    } finally {
      setTimeout(() => {
        syncBtn.classList.remove('syncing');
        syncBtn.disabled = false;
        if (spanEl) spanEl.textContent = 'Sync All Data';
      }, 1800);
    }
  });
}

/* ─── 4. Quick Actions & Navigation ─── */
function initQuickActions() {
  const qaAddTree = document.getElementById('qaAddTree');
  if (qaAddTree) {
    qaAddTree.addEventListener('click', () => {
      window.location.href = '/pages/admin/admin-trees.html';
    });
  }

  const qaAddUser = document.getElementById('qaAddUser');
  if (qaAddUser) {
    qaAddUser.addEventListener('click', () => {
      window.location.href = '/pages/admin/admin-users.html';
    });
  }

  const qaReport = document.getElementById('qaReport');
  if (qaReport) {
    qaReport.addEventListener('click', () => {
      window.location.href = '/pages/admin/admin-reports.html?action=generate';
    });
  }

  const qaAnnounce = document.getElementById('qaAnnounce');
  if (qaAnnounce) {
    qaAnnounce.addEventListener('click', () => {
      window.location.href = '/pages/admin/admin-notifications.html';
    });
  }
}

/* ─── 5. Sidebar Navigation Submenu Accordion ─── */
function initSidebarToggles() {
  const toggles = document.querySelectorAll('.nav-toggle');
  toggles.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const parent = btn.closest('.has-children');
      if (parent) {
        parent.classList.toggle('open');
      }
    });
  });
}

/* ─── 7. Toast Notification Helper ─── */
let toastTimer = null;
function showDashToast(msg) {
  const toast = document.getElementById('dashToast');
  const toastMsg = document.getElementById('dashToastMsg');
  if (!toast || !toastMsg) return;

  if (toastTimer) clearTimeout(toastTimer);
  toastMsg.textContent = msg;
  toast.classList.add('show');

  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

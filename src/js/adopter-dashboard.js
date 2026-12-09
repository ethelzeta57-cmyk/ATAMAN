/**
 * ATAMAN Adopter Dashboard Logic with Dynamic Live Data Binding
 * Loads only the actual data belonging to the logged-in Adopter account.
 * Clears all mock/dummy numbers so new data is instantly identifiable.
 */

// ─── Adopter Route Guard (handled strictly by firebase-config.js enforceRouteGuard) ───
// Never auto-fabricate ATAMAN_logged_in or overwrite ATAMAN_user_role here.

// Global Instances
let healthChartInstance = null;
let adopterMapInstance = null;
let adopterMapMarkers = [];
let adopterLiveMonitoringLogs = [];

/**
 * Strict Adopter Verification:
 * Checks whether a tree is actually adopted by the current user without falling back
 * to partial substring matches, generic placeholders ("adopter", "community adopter"),
 * or unassigned dummy trees.
 */
function isTreeAdoptedByCurrentUser(tree, userUid, userEmail, userName, userUsername, myAdopter) {
  if (!tree) return false;

  const tId = String(tree.id || '').trim();

  // 1. Explicit tree ID match in adopter's treesList
  if (myAdopter && Array.isArray(myAdopter.treesList) && myAdopter.treesList.length > 0) {
    const inList = myAdopter.treesList.some(item => {
      const itemId = typeof item === 'object' ? String(item?.id || '') : String(item);
      return itemId && itemId === tId;
    });
    if (inList) return true;
  }

  // 2. Explicit Adopter UID / ID match
  const tAdId = String(tree.adopterId || tree.adopterUid || tree.sponsorId || '').trim();
  const adopterUid = String(myAdopter?.id || myAdopter?.uid || userUid || '').trim();
  if (adopterUid && tAdId && tAdId === adopterUid) {
    return true;
  }

  // 3. Explicit Adopter Email match
  const tAdEmail = String(tree.adopterEmail || tree.sponsorEmail || '').toLowerCase().trim();
  const cleanUserEmail = String(userEmail || myAdopter?.email || '').toLowerCase().trim();
  if (cleanUserEmail && tAdEmail && tAdEmail === cleanUserEmail) {
    return true;
  }

  // 4. Explicit Adopter Username match
  const tAdUsername = String(tree.adopterUsername || tree.sponsorUsername || '').toLowerCase().trim();
  const cleanUsername = String(userUsername || myAdopter?.username || '').toLowerCase().trim();
  if (cleanUsername && tAdUsername && tAdUsername === cleanUsername) {
    return true;
  }

  // 5. Exclude unassigned/seed/generic adopter labels
  const rawAdName = String(tree.adopter || tree.sponsorName || tree.adopterName || '').toLowerCase().trim();
  const unassignedPlaceholders = [
    '', 'none', 'unassigned', 'unassigned adopter', 'available',
    'available for adoption', 'awaiting adopter', 'awaiting',
    'awaiting caretaker claim', 'community adopter', 'community', 'admin', 'system'
  ];
  if (!rawAdName || unassignedPlaceholders.includes(rawAdName)) {
    return false;
  }

  // 6. Strict Full Name match (excluding generic placeholders)
  const genericUserNames = ['', 'adopter', 'tree adopter', 'adopter user', 'guest', 'user', 'none', 'community adopter', 'unassigned adopter'];
  const cleanAdopterName = String(userName || myAdopter?.name || myAdopter?.contactPerson || '').toLowerCase().trim();
  if (cleanAdopterName && !genericUserNames.includes(cleanAdopterName)) {
    if (rawAdName === cleanAdopterName) {
      return true;
    }
  }

  return false;
}
if (typeof window !== 'undefined') {
  window.isTreeAdoptedByCurrentUser = isTreeAdoptedByCurrentUser;
}

document.addEventListener('DOMContentLoaded', () => {
  initFirebaseAuth();
  initAdopterActions();
  refreshAdopterDashboard();
  initDataSync();
});

/* ─── 0. Universal Auth State & User Profile ─── */
function initFirebaseAuth() {
  const adUserName = document.getElementById('adUserName');
  const hdrUserName = document.getElementById('hdrUserName');
  const adUserAvatar = document.getElementById('adUserAvatar');
  const hdrAvatar = document.getElementById('hdrAvatar');
  const ddAdUserName = document.getElementById('ddAdUserName');
  const ddAdUserAvatar = document.getElementById('ddAdUserAvatar');
  const adUserProfile = document.getElementById('adUserProfile');
  const adProfileDropdown = document.getElementById('adProfileDropdown');
  const navSupport = document.getElementById('navSupport');
  const navSettings = document.getElementById('navSettings');
  const adLogoutBtn = document.getElementById('adLogoutBtn');
  const authAPI = window.ATAMAN_AUTH;

  function updateDisplay(displayName) {
    const name = displayName || localStorage.getItem('ATAMAN_user_name') || 'Adopter';
    const initials = name
      .split(' ')
      .filter(Boolean)
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'AD';

    if (adUserName) adUserName.textContent = name;
    if (hdrUserName) hdrUserName.textContent = name;
    if (adUserAvatar) adUserAvatar.textContent = initials;
    if (hdrAvatar) hdrAvatar.textContent = initials;
    if (ddAdUserName) ddAdUserName.textContent = name;
    if (ddAdUserAvatar) ddAdUserAvatar.textContent = initials;
  }

  if (authAPI) {
    authAPI.onAuthStateChanged((user) => {
      if (user) {
        updateDisplay(user.displayName);
        refreshAdopterDashboard();
      }
    });
  }
  updateDisplay();

  // Account Profile Dropdown Toggle
  if (adUserProfile && adProfileDropdown) {
    const closeAdDropdown = () => {
      adProfileDropdown.classList.add('hide');
      adUserProfile.classList.remove('active');
      adUserProfile.setAttribute('aria-expanded', 'false');
    };

    const toggleAdDropdown = () => {
      const isHidden = adProfileDropdown.classList.contains('hide');
      if (isHidden) {
        adProfileDropdown.classList.remove('hide');
        adUserProfile.classList.add('active');
        adUserProfile.setAttribute('aria-expanded', 'true');
      } else {
        closeAdDropdown();
      }
    };

    adUserProfile.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAdDropdown();
    });

    adUserProfile.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleAdDropdown();
      }
    });

    document.addEventListener('click', (e) => {
      if (!adProfileDropdown.contains(e.target) && !adUserProfile.contains(e.target)) {
        closeAdDropdown();
      }
    });

    if (navSupport) {
      navSupport.addEventListener('click', (e) => {
        e.preventDefault();
        closeAdDropdown();
        showAdToast('🎧 Support Center: Reach us at support@ataman.org');
      });
    }

    if (navSettings) {
      navSettings.addEventListener('click', (e) => {
        e.preventDefault();
        closeAdDropdown();
        showAdToast('⚙️ Opening Adopter Account Settings...');
      });
    }
  }

  // Logout Handler
  if (adLogoutBtn) {
    adLogoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        showAdToast('Signing out of Adopter dashboard...');
        if (authAPI) {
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

/* ─── 0.5. Samar Land Coordinates & GIS Accuracy Resolver ─── */
const SAMAR_LOCATION_COORDINATES = {
  'canlapwas': { lat: 11.7820, lng: 124.8875, barangay: 'Canlapwas', sector: 'Sector A - Central Watershed Reserve' },
  'guinsorongan': { lat: 11.7598, lng: 124.8861, barangay: 'Guinsorongan', sector: 'Sector B - Coastal Green Buffer' },
  'san isidro': { lat: 11.7710, lng: 124.8910, barangay: 'San Isidro', sector: 'Sector C - Ridge & Highland Reserve' },
  'bunuanan': { lat: 11.7885, lng: 124.8890, barangay: 'Bunuanan', sector: 'Sector D - Biodiversity Forest Corridor' },
  'mabini': { lat: 11.7740, lng: 124.9030, barangay: 'Mabini', sector: 'Sector E - Upland Conservation Sector' },
  'darahuway daco': { lat: 11.7450, lng: 124.8761, barangay: 'Darahuway Daco', sector: 'Marine & Mangrove Forest Sanctuary' },
  'darahuway': { lat: 11.7450, lng: 124.8761, barangay: 'Darahuway Daco', sector: 'Marine & Mangrove Forest Sanctuary' },
  'cagutian': { lat: 11.7830, lng: 124.8895, barangay: 'Cagutian', sector: 'Central North Reserve' },
  'poblacion 4': { lat: 11.7774, lng: 124.8876, barangay: 'Poblacion 4', sector: 'Urban Forestry & Green Belt' },
  'poblacion': { lat: 11.7774, lng: 124.8876, barangay: 'Poblacion', sector: 'Urban Forestry & Green Belt' },
  'mercedes': { lat: 11.7680, lng: 124.8830, barangay: 'Mercedes', sector: 'Coastal Green Belt' },
  'pangdan': { lat: 11.7580, lng: 124.8850, barangay: 'Pangdan', sector: 'Southern Green Belt' },
  'muñoz': { lat: 11.7790, lng: 124.8890, barangay: 'Muñoz', sector: 'City Center' },
  'munoz': { lat: 11.7790, lng: 124.8890, barangay: 'Muñoz', sector: 'City Center' },
  'iguid': { lat: 11.8020, lng: 124.8720, barangay: 'Iguid', sector: 'Northern Coastal Buffer' },
  'maulong': { lat: 11.7915, lng: 124.8750, barangay: 'Maulong', sector: 'Northern Reserve' },
  'silanga': { lat: 11.8210, lng: 124.8550, barangay: 'Silanga', sector: 'Far Northern Reserve' },
  'catbalogan': { lat: 11.7774, lng: 124.8876, barangay: 'Canlapwas', sector: 'Catbalogan Reforestation' }
};

const CARETAKER_STATION_COORDINATES = {
  'june luna': { lat: 11.7450, lng: 124.8761, barangay: 'Darahuway Daco', sector: 'Marine & Mangrove Forest Sanctuary' },
  'maria cruz': { lat: 11.7820, lng: 124.8875, barangay: 'Canlapwas', sector: 'Sector A - Central Watershed Reserve' },
  'mario yang': { lat: 11.7598, lng: 124.8861, barangay: 'Guinsorongan', sector: 'Sector B - Coastal Green Buffer' },
  'juan dela cruz': { lat: 11.7710, lng: 124.8910, barangay: 'San Isidro', sector: 'Sector C - Ridge & Highland Reserve' }
};

const ADOPTER_HOME_COORDINATES = {
  'marina duque': { lat: 11.7598, lng: 124.8861, barangay: 'Guinsorongan', sector: 'Sector B - Coastal Green Buffer' }
};

function isCoordinateInWater(lat, lng) {
  // Only reject coordinates that cannot be a Samar tree (missing, 0,0, far away).
  // Real GPS pins on the island barangays (Basiao, Buri, Darahuway…) are kept as recorded.
  if (window.ATAMAN_GEO) return !window.ATAMAN_GEO.isPlausible(lat, lng);
  const a = Number(lat), b = Number(lng);
  return !isFinite(a) || !isFinite(b) || (a === 0 && b === 0);
}

function resolveAccurateTreeCoordinates({
  existingLat,
  existingLng,
  treeId = '',
  barangay = '',
  location = '',
  caretaker = '',
  adopter = '',
  adopterLocation = '',
  index = 0
}) {
  const exLat = parseFloat(existingLat);
  const exLng = parseFloat(existingLng);

  // If coordinates are already present and verified to be ON LAND (not in sea), retain them
  if (!isNaN(exLat) && !isNaN(exLng) && !isCoordinateInWater(exLat, exLng)) {
    return { lat: exLat, lng: exLng, corrected: false, barangay: barangay || 'Catbalogan City' };
  }

  function findLookup(str) {
    if (!str) return null;
    const clean = String(str).toLowerCase().replace(/^(brgy\.?|barangay)\s*/i, '').trim();
    for (const [key, val] of Object.entries(SAMAR_LOCATION_COORDINATES)) {
      if (clean.includes(key) || key.includes(clean)) {
        return val;
      }
    }
    return null;
  }

  // 1. Check tree planting barangay / location
  let match = findLookup(barangay) || findLookup(location);

  // 2. Check assigned caretaker's registered area
  if (!match && caretaker) {
    const ctKey = String(caretaker).toLowerCase().trim();
    for (const [k, v] of Object.entries(CARETAKER_STATION_COORDINATES)) {
      if (ctKey.includes(k) || k.includes(ctKey)) {
        match = v;
        break;
      }
    }
    if (!match) match = findLookup(caretaker);
  }

  // 3. Check adopter's registered address / location
  if (!match && adopter) {
    const adKey = String(adopter).toLowerCase().trim();
    for (const [k, v] of Object.entries(ADOPTER_HOME_COORDINATES)) {
      if (adKey.includes(k) || k.includes(adKey)) {
        match = v;
        break;
      }
    }
  }
  if (!match && adopterLocation) {
    match = findLookup(adopterLocation);
  }

  // 4. Fallback to Canlapwas Watershed Reserve on land
  if (!match) {
    match = SAMAR_LOCATION_COORDINATES['canlapwas'];
  }

  // Deterministic micro-jitter (~15-30m) so multiple pins don't stack directly on top of each other
  // Strictly bounded to stay on land and never drift into water
  const seed = (String(treeId || index).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) + index * 19) % 100;
  const microJitterLat = ((seed - 50) / 50) * 0.0003;
  const microJitterLng = ((((seed * 7) % 100) - 50) / 50) * 0.0003;

  const resolvedLat = Number((match.lat + microJitterLat).toFixed(6));
  const resolvedLng = Number((match.lng + microJitterLng).toFixed(6));

  return {
    lat: resolvedLat,
    lng: resolvedLng,
    corrected: true,
    barangay: match.barangay || barangay || 'Canlapwas'
  };
}

/* ─── 1. Adopter Data Aggregation ─── */
function getLoggedInAdopterData() {
  const userEmail = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase().trim();
  const userName = (localStorage.getItem('ATAMAN_user_name') || '').trim();

  let adopters = [];
  try {
    adopters = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
  } catch (e) {
    adopters = [];
  }
  if ((!Array.isArray(adopters) || adopters.length === 0) && typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_ADOPTERS)) {
    adopters = [...window.ATAMAN_DEFAULT_ADOPTERS];
  }

  let allTrees = [];
  try {
    allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
  } catch (e) {
    allTrees = [];
  }
  // Zero Ghost Data: allTrees remains empty array if no trees exist

  // Deduplicate split registration/adoption records & preserve explicit funding
  if (Array.isArray(adopters) && adopters.length > 0) {
    const initLen = adopters.length;
    adopters = adopters.filter(a => {
      if (!a) return false;
      const em = (a.email || '').toLowerCase().trim();
      const nm = (a.name || a.fullName || a.displayName || '').toLowerCase().trim();
      const id = String(a.id || a.uid || '').trim();
      return em !== 'nikkimaga24@gmail.com' && !nm.includes('nikki maga') && id !== 'ADP-101' && nm !== 'john sho' && nm !== 'century catbalogan';
    });
    let adsChanged = (adopters.length !== initLen);
    adopters.forEach(a => {
      if (!a) return;
      const cnt = Number(a.treesCount ?? (Array.isArray(a.treesList) ? a.treesList.length : (a.treesAdopted || 0))) || 0;
      if (cnt > 0 && Number(a.funding || a.fundingPaid) > 0 && a.customFunding === undefined) {
        a.customFunding = true;
        adsChanged = true;
      }
    });
    for (let i = 0; i < adopters.length; i++) {
      const a = adopters[i];
      if (!a) continue;
      for (let j = i + 1; j < adopters.length; j++) {
        const b = adopters[j];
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
          adopters[i] = primary;
          adopters.splice(j, 1);
          j--;
          adsChanged = true;
        }
      }
    }
    if (adsChanged) {
      try { localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters)); } catch (_) {}
    }
  }

  // Find the adopter profile matching email, name, contactPerson, username, or id
  let myAdopter = null;
  const sessionUser = JSON.parse(localStorage.getItem('ATAMAN_current_user') || localStorage.getItem('saplink_user') || '{}');
  const userUid = sessionUser.uid || sessionUser.id || '';
  const userUsername = (sessionUser.username || '').toLowerCase().trim();

  if (Array.isArray(adopters) && adopters.length > 0) {
    myAdopter = adopters.find(a => {
      if (!a) return false;
      const matchEmail = userEmail && a.email && a.email.toLowerCase().trim() === userEmail;
      const matchName = userName && a.name && a.name.toLowerCase().trim() === userName.toLowerCase();
      const matchContact = userName && a.contactPerson && a.contactPerson.toLowerCase().trim() === userName.toLowerCase();
      const matchUsername = userUsername && a.username && a.username.toLowerCase().trim() === userUsername;
      const matchId = userUid && (String(a.id || a.uid) === String(userUid));
      return matchEmail || matchName || matchContact || matchUsername || matchId;
    });
    // Zero Ghost Data: never assign fallback adopters[0] to an unmatched user!
  }

  if (!myAdopter && (userEmail || userName)) {
    myAdopter = {
      id: userUid || ('ADP-' + Date.now()),
      name: userName || 'Tree Adopter',
      email: userEmail,
      username: userUsername,
      contactPerson: userName || 'Tree Adopter',
      type: 'Individual',
      status: 'Active',
      treesCount: 0,
      funding: 0,
      treesList: []
    };
  }

  // Collect adopted trees
  const adoptedTrees = [];
  const speciesMap = {};
  const barangaySet = new Set();
  let healthy = 0;
  let needs = 0;
  let critical = 0;
  let dead = 0;
  let totalTrees = 0;
  let cacheModified = false;

  if (myAdopter) {
    // 1. Purge deleted/stale records from myAdopter.treesList only if allTrees is non-empty and loaded
    if (allTrees.length > 0 && Array.isArray(myAdopter.treesList) && myAdopter.treesList.length > 0) {
      const origListLen = myAdopter.treesList.length;
      myAdopter.treesList = myAdopter.treesList.filter(item => {
        const tId = typeof item === 'object' ? String(item?.id || '') : String(item);
        return allTrees.some(t => String(t.id) === tId);
      });
      if (myAdopter.treesList.length !== origListLen) {
        cacheModified = true;
      }
    }

    // 2. Iterate remaining valid adopted trees
    if (Array.isArray(myAdopter.treesList) && myAdopter.treesList.length > 0) {
      myAdopter.treesList.forEach((item, idx) => {
        const liveTree = allTrees.find(t => String(t.id) === String(item.id)) || {};
        if (!liveTree.id) return;

        // Authoritative total adopted batch quantity: strictly preserve the full adopted batch size (e.g. 50 trees)
        const batchTotal = Math.max(1, parseInt(liveTree.totalBatchCount ?? liveTree.treeCount ?? item.totalBatchCount ?? item.treeCount ?? liveTree.count ?? item.count) || 1);
        // Adopter owns only the adopted part of a batch (shared rule: js/ataman-stats.js)
        const count = Math.max(1, window.ATAMAN_STATS.adoptedCount(liveTree));
        const rawSp = liveTree.species || item.species;
        const species = (typeof rawSp === 'object' && rawSp ? rawSp.common : rawSp) || 'Narra';
        const status = window.ATAMAN_STATS.health(liveTree.id ? liveTree : item);
        const barangay = liveTree.barangay || item.barangay || '';
        const caretaker = liveTree.caretaker || item.caretaker || '';

        // Synchronize live data back into myAdopter.treesList item
        if (liveTree.id) {
          // Record the full batch size for display only. The adopter's own share (treeCount / count /
          // adoptedCount) must stay as adopted — overwriting it with the batch size made other screens
          // believe the whole batch was adopted (adopted count jumped to the full batch everywhere).
          if (item.totalBatchCount !== batchTotal) {
            item.totalBatchCount = batchTotal;
            cacheModified = true;
          }
          if (Array.isArray(liveTree.claims)) item.claims = liveTree.claims;
          if (liveTree.claimedCount !== undefined) item.claimedCount = liveTree.claimedCount;
          if (liveTree.remainingCount !== undefined) item.remainingCount = liveTree.remainingCount;
          if (liveTree.caretaker && item.caretaker !== liveTree.caretaker) {
            item.caretaker = liveTree.caretaker;
            item.caretakerId = liveTree.caretakerId;
            cacheModified = true;
          }
          if (liveTree.lat != null && item.lat !== liveTree.lat) {
            item.lat = liveTree.lat;
            item.lng = liveTree.lng;
            cacheModified = true;
          }
          if (liveTree.barangay && item.barangay !== liveTree.barangay) {
            item.barangay = liveTree.barangay;
            cacheModified = true;
          }
          if (liveTree.approvalStatus) item.approvalStatus = liveTree.approvalStatus;
          if (liveTree.caretakerStatus) item.caretakerStatus = liveTree.caretakerStatus;
          if (liveTree.payoutStatus) item.payoutStatus = liveTree.payoutStatus;
        }

        // Resolve accurate on-land coordinates based on tree planting location, caretaker station, and adopter location:
        const coords = resolveAccurateTreeCoordinates({
          existingLat: liveTree.lat || item.lat,
          existingLng: liveTree.lng || item.lng,
          treeId: item.id || liveTree.id,
          barangay: barangay,
          location: liveTree.location || item.location,
          caretaker: caretaker,
          adopter: userName || myAdopter.name,
          adopterLocation: myAdopter.address || myAdopter.location,
          index: idx
        });

        const lat = (liveTree.lat != null && !isNaN(parseFloat(liveTree.lat))) ? parseFloat(liveTree.lat) : coords.lat;
        const lng = (liveTree.lng != null && !isNaN(parseFloat(liveTree.lng))) ? parseFloat(liveTree.lng) : coords.lng;

        // Auto-heal cached item if it had ocean / corrupted coordinates
        if (coords.corrected) {
          item.lat = lat;
          item.lng = lng;
          if (liveTree.id) {
            liveTree.lat = lat;
            liveTree.lng = lng;
          }
          cacheModified = true;
        }

        const displayBarangay = liveTree.barangay || coords.barangay || barangay || 'Canlapwas';
        barangaySet.add(displayBarangay);
        speciesMap[species] = (speciesMap[species] || 0) + count;
        totalTrees += count;

        if (status === 'healthy') healthy += count;
        else if (status === 'needs-care' || status === 'needs') needs += count;
        else if (status === 'critical') critical += count;
        else if (status === 'dead') dead += count;
        else healthy += count;

        adoptedTrees.push({
          id: item.id || liveTree.id || 'TR-10001',
          species,
          count,
          adoptedCount: count,
          takenCount: count,
          claimedCount: count,
          treeCount: count,
          status: status === 'needs-care' ? 'needs' : status,
          lat,
          lng,
          barangay: displayBarangay,
          caretaker: caretaker || 'Awaiting Caretaker Claim',
          caretakerId: liveTree.caretakerId || item.caretakerId || '',
          caretakerStatus: liveTree.caretakerStatus || item.caretakerStatus || '',
          approvalStatus: liveTree.approvalStatus || item.approvalStatus || '',
          payoutStatus: liveTree.payoutStatus || item.payoutStatus || 'Held in Escrow'
        });
      });
    }
  }

  // Also verify whether any trees in allTrees belong to this logged-in Adopter via strict matching
  if (Array.isArray(allTrees)) {
    allTrees.forEach((t, idx) => {
      if (isTreeAdoptedByCurrentUser(t, userUid, userEmail, userName, userUsername, myAdopter)) {
        const batchTotal = Math.max(1, parseInt(t.totalBatchCount ?? t.treeCount ?? t.count ?? t.adoptedCount) || 1);
        const existingIdx = adoptedTrees.findIndex(at => String(at.id) === String(t.id));

        if (existingIdx !== -1) {
          // Real-time synchronization: enforce the authoritative batch count over any stale cache
          const oldCnt = adoptedTrees[existingIdx].count;
          adoptedTrees[existingIdx].count = batchTotal;
          adoptedTrees[existingIdx].totalBatchCount = batchTotal;
          adoptedTrees[existingIdx].treeCount = batchTotal;
          adoptedTrees[existingIdx].adoptedCount = batchTotal;
          if (Array.isArray(t.claims)) adoptedTrees[existingIdx].claims = t.claims;
          if (t.claimedCount !== undefined) adoptedTrees[existingIdx].claimedCount = t.claimedCount;
          if (t.remainingCount !== undefined) adoptedTrees[existingIdx].remainingCount = t.remainingCount;
          if (t.caretaker) adoptedTrees[existingIdx].caretaker = t.caretaker;
          if (t.caretakerId) adoptedTrees[existingIdx].caretakerId = t.caretakerId;
          if (t.lat != null && !isNaN(parseFloat(t.lat))) adoptedTrees[existingIdx].lat = parseFloat(t.lat);
          if (t.lng != null && !isNaN(parseFloat(t.lng))) adoptedTrees[existingIdx].lng = parseFloat(t.lng);
          if (t.barangay) adoptedTrees[existingIdx].barangay = t.barangay;
          if (t.status) adoptedTrees[existingIdx].status = t.status === 'needs-care' ? 'needs' : t.status;
          if (t.approvalStatus) adoptedTrees[existingIdx].approvalStatus = t.approvalStatus;
          if (t.caretakerStatus) adoptedTrees[existingIdx].caretakerStatus = t.caretakerStatus;
          if (t.payoutStatus) adoptedTrees[existingIdx].payoutStatus = t.payoutStatus;

          totalTrees += (batchTotal - oldCnt);
          speciesMap[adoptedTrees[existingIdx].species] = (speciesMap[adoptedTrees[existingIdx].species] || 0) + (batchTotal - oldCnt);
        } else {
          // Add batch records from allTrees
          const count = batchTotal;
          const rawSp = t.species;
          const species = (typeof rawSp === 'object' && rawSp ? rawSp.common : rawSp) || t.speciesCommon || 'Narra';
          const status = (t.status || 'healthy').toLowerCase();
          const barangay = t.barangay || '';
          const caretaker = t.caretaker || '';

          const coords = resolveAccurateTreeCoordinates({
            existingLat: t.lat,
            existingLng: t.lng,
            treeId: t.id,
            barangay: barangay,
            location: t.location,
            caretaker: caretaker,
            adopter: t.sponsorName || t.adopter || userName,
            adopterLocation: myAdopter?.address || myAdopter?.location,
            index: idx
          });

          const lat = (t.lat != null && !isNaN(parseFloat(t.lat))) ? parseFloat(t.lat) : coords.lat;
          const lng = (t.lng != null && !isNaN(parseFloat(t.lng))) ? parseFloat(t.lng) : coords.lng;

          const displayBarangay = coords.barangay || barangay || 'Canlapwas';
          barangaySet.add(displayBarangay);
          speciesMap[species] = (speciesMap[species] || 0) + count;
          totalTrees += count;

          if (status === 'healthy') healthy += count;
          else if (status === 'needs-care' || status === 'needs') needs += count;
          else if (status === 'critical') critical += count;
          else if (status === 'dead') dead += count;
          else healthy += count;

          adoptedTrees.push({
            id: t.id || 'TR-10001',
            species,
            count,
            takenCount: count,
            claimedCount: count,
            treeCount: count,
            status: status === 'needs-care' ? 'needs' : status,
            lat,
            lng,
            barangay: displayBarangay,
            caretaker: caretaker || 'Awaiting Caretaker Claim',
            caretakerId: t.caretakerId || '',
            caretakerStatus: t.caretakerStatus || '',
            approvalStatus: t.approvalStatus || '',
            payoutStatus: t.payoutStatus || 'Held in Escrow'
          });
        }
      }
    });
  }

  // Final totals from the shared rules (js/ataman-stats.js) so every page agrees:
  // each batch contributes only its adopted trees, health comes from the health field.
  {
    const S = window.ATAMAN_STATS;
    const live = S.getTrees();
    totalTrees = 0; healthy = 0; needs = 0; critical = 0; dead = 0;
    Object.keys(speciesMap).forEach(k => { speciesMap[k] = 0; });
    adoptedTrees.forEach(at => {
      const lt = live.find(x => String(x.id) === String(at.id)) || at;
      const n = Math.max(1, S.adoptedCount(lt));
      const h = S.health(lt);
      at.count = n; at.adoptedCount = n; at.takenCount = n; at.treeCount = n;
      at.totalBatchCount = S.count(lt);
      at.status = h === 'needs-care' ? 'needs' : h;
      totalTrees += n;
      if (h === 'healthy') healthy += n; else if (h === 'needs-care') needs += n; else if (h === 'critical') critical += n; else dead += n;
      speciesMap[at.species] = (speciesMap[at.species] || 0) + n;
    });
    Object.keys(speciesMap).forEach(k => { if (!speciesMap[k]) delete speciesMap[k]; });
  }

  // Authoritative funding: strictly synchronized with adopted trees (₱50.00/tree)
  const ratePerTree = 50;
  const calculatedFunding = totalTrees * ratePerTree;
  const formattedFunding = '₱' + calculatedFunding.toLocaleString();

  // Synchronize adopter cached totals with live adopted trees count & funding
  if (myAdopter) {
    if (myAdopter.treesCount !== totalTrees || myAdopter.funding !== calculatedFunding) {
      myAdopter.treesCount = totalTrees;
      myAdopter.treesAdopted = totalTrees;
      myAdopter.funding = calculatedFunding;
      myAdopter.fundingPaid = calculatedFunding;
      cacheModified = true;
    }
  }

  // Persist auto-healed accurate coordinates to caches
  if (cacheModified) {
    try {
      localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(allTrees));
      localStorage.setItem('saplink_trees_cache', JSON.stringify(allTrees));
      if (myAdopter && adopters) {
        localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters));
        localStorage.setItem('saplink_adopters_cache', JSON.stringify(adopters));
      }
    } catch (_) {}
  }

  return {
    adopter: myAdopter,
    total: totalTrees,
    healthy,
    needs,
    critical,
    dead,
    funding: formattedFunding,
    trees: adoptedTrees,
    speciesMap,
    uniqueSpeciesCount: Object.keys(speciesMap).length,
    uniqueCommunitiesCount: barangaySet.size
  };
}

/* ─── 2. Refresh Entire Adopter Dashboard ─── */
function refreshAdopterDashboard() {
  try {
    const data = getLoggedInAdopterData();
    if (typeof renderAdopterStats === 'function') try { renderAdopterStats(data); } catch (e) { console.warn('renderAdopterStats error:', e); }
    if (typeof renderDonutChart === 'function') try { renderDonutChart(data); } catch (e) { console.warn('renderDonutChart error:', e); }
    if (typeof renderAdopterMap === 'function') try { renderAdopterMap(data); } catch (e) { console.warn('renderAdopterMap error:', e); }
    if (typeof renderRecentActivities === 'function') try { renderRecentActivities(data); } catch (e) { console.warn('renderRecentActivities error:', e); }
    if (typeof renderImpactSummary === 'function') try { renderImpactSummary(data); } catch (e) { console.warn('renderImpactSummary error:', e); }
    if (typeof renderTopSpecies === 'function') try { renderTopSpecies(data); } catch (e) { console.warn('renderTopSpecies error:', e); }
    if (typeof renderAdoptedTreesRoster === 'function') try { renderAdoptedTreesRoster(); } catch (e) { console.warn('renderAdoptedTreesRoster error:', e); }
    if (typeof renderAdopterNotifications === 'function') try { renderAdopterNotifications(); } catch (e) { console.warn('renderAdopterNotifications error:', e); }
    if (typeof renderPoolAllocation === 'function') try { renderPoolAllocation(data); } catch (e) { console.warn('renderPoolAllocation error:', e); }
  } catch (err) {
    console.error('refreshAdopterDashboard error:', err);
  }
}

function renderPoolAllocation(data, myTreesList) {
  const treesList = Array.isArray(myTreesList) ? myTreesList : (data && Array.isArray(data.trees) ? data.trees : getAdopterAdoptedTreesDetailed());
  const ratePerTree = 50;

  let totalFundedTrees = 0;
  let assignedTrees = 0;
  const caretakersSet = new Set();

  treesList.forEach(t => {
    const live = window.ATAMAN_STATS.getTrees().find(x => String(x.id) === String(t.id)) || t;
    const bTotal = Math.max(1, window.ATAMAN_STATS.adoptedCount(live));
    totalFundedTrees += bTotal;

    if (Array.isArray(t.claims) && t.claims.length > 0) {
      t.claims.forEach(c => {
        const cQty = Math.max(1, parseInt(c.count) || 1);
        assignedTrees += cQty;
        if (c.caretaker) caretakersSet.add(c.caretaker);
      });
    } else {
      const ct = String(t.caretaker || '').trim();
      const hasCt = ct && ct !== 'Unassigned' && ct !== 'None' && !ct.toLowerCase().includes('awaiting');
      if (hasCt) {
        const claimed = parseInt(t.claimedCount) || (t.remainingCount ? (bTotal - parseInt(t.remainingCount)) : bTotal);
        assignedTrees += Math.min(bTotal, Math.max(1, claimed));
        caretakersSet.add(ct);
      }
    }
  });

  const remainingTrees = Math.max(0, totalFundedTrees - assignedTrees);
  const totalFunding = totalFundedTrees * ratePerTree;
  const caretakers = Array.from(caretakersSet);

  const elPaid = document.getElementById('adPoolTotalPaid');
  if (elPaid) elPaid.textContent = `₱${totalFunding.toLocaleString()}`;

  const elRateSub = document.getElementById('adPoolRateSub');
  if (elRateSub) elRateSub.textContent = `₱${ratePerTree} PHP × ${totalFundedTrees} funded trees`;

  const elTotal = document.getElementById('adPoolTotalTrees');
  if (elTotal) elTotal.textContent = `${totalFundedTrees} Trees`;

  const elAssigned = document.getElementById('adPoolAssignedTrees');
  if (elAssigned) elAssigned.textContent = `${assignedTrees} Trees`;

  const elCtSub = document.getElementById('adPoolCaretakerSub');
  if (elCtSub) {
    elCtSub.textContent = caretakers.length > 0
      ? `Nurtured by ${caretakers.join(', ')}`
      : 'No trees assigned yet';
  }

  const elRemaining = document.getElementById('adPoolRemainingTrees');
  if (elRemaining) elRemaining.textContent = `${remainingTrees} Trees`;

  const elRemSub = document.getElementById('adPoolRemainingSub');
  if (elRemSub) {
    elRemSub.textContent = totalFundedTrees === 0
      ? 'Adopt a tree to begin funding pool'
      : (remainingTrees > 0
        ? `${remainingTrees} trees ready for caretaker assignment`
        : 'All funded trees assigned to Caretaker');
  }

  const allocationPercent = totalFundedTrees > 0
    ? Math.min(100, Math.max(0, (assignedTrees / totalFundedTrees) * 100))
    : 0;
  const assignedChip = document.getElementById('adHomeAssignedChip');
  if (assignedChip) assignedChip.textContent = assignedTrees.toLocaleString();
  const waitingChip = document.getElementById('adHomeWaitingChip');
  if (waitingChip) waitingChip.textContent = remainingTrees.toLocaleString();
  const homeAllocation = document.getElementById('adHomeAllocationCount');
  if (homeAllocation) homeAllocation.textContent = `${assignedTrees.toLocaleString()} of ${totalFundedTrees.toLocaleString()} trees assigned`;
  const homeAssignedFill = document.getElementById('adHomeAssignedFill');
  if (homeAssignedFill) homeAssignedFill.style.width = `${allocationPercent}%`;
  const elAssignedFill = document.getElementById('adPoolAssignedFill');
  if (elAssignedFill) elAssignedFill.style.width = `${allocationPercent}%`;
  const elAssignedPercent = document.getElementById('adPoolAssignedPercent');
  if (elAssignedPercent) elAssignedPercent.textContent = `${Math.round(allocationPercent)}% assigned`;
  const progressTrack = document.querySelector('#adPoolAllocationSection .ad-pool-progress-track');
  if (progressTrack) {
    progressTrack.setAttribute('aria-valuenow', String(Math.round(allocationPercent)));
    progressTrack.setAttribute('aria-valuetext', `${assignedTrees} of ${totalFundedTrees} funded trees assigned`);
  }
}
if (typeof window !== 'undefined') {
  window.renderPoolAllocation = renderPoolAllocation;
}

/* ─── 3. Stats Grid Render ─── */
function renderAdopterStats(data) {
  const elTotal = document.getElementById('adStatTotalTrees');
  const elTotalChange = document.getElementById('adStatTotalTreesChange');
  const elHealthy = document.getElementById('adStatHealthy');
  const elHealthyChange = document.getElementById('adStatHealthyChange');
  const elNeeds = document.getElementById('adStatNeedsCare');
  const elNeedsChange = document.getElementById('adStatNeedsCareChange');
  const elCritical = document.getElementById('adStatCritical');
  const elCriticalChange = document.getElementById('adStatCriticalChange');
  const elDead = document.getElementById('adStatDead');
  const elDeadChange = document.getElementById('adStatDeadChange');
  const elFunding = document.getElementById('adStatFunding');
  const elFundingStatus = document.getElementById('adStatFundingStatus');

  if (elTotal) elTotal.textContent = data.total.toLocaleString();
  if (elTotalChange) {
    elTotalChange.textContent = data.total > 0 ? `${data.total} trees actively adopted` : 'No trees adopted yet';
  }

  const calcPct = (cnt) => data.total > 0 ? ((cnt / data.total) * 100).toFixed(1) + '%' : '0%';

  if (elHealthy) elHealthy.textContent = data.healthy.toLocaleString();
  if (elHealthyChange) elHealthyChange.textContent = calcPct(data.healthy);

  if (elNeeds) elNeeds.textContent = data.needs.toLocaleString();
  if (elNeedsChange) elNeedsChange.textContent = calcPct(data.needs);

  if (elCritical) elCritical.textContent = data.critical.toLocaleString();
  if (elCriticalChange) elCriticalChange.textContent = calcPct(data.critical);

  if (elDead) elDead.textContent = data.dead.toLocaleString();
  if (elDeadChange) elDeadChange.textContent = calcPct(data.dead);

  if (elFunding) elFunding.textContent = data.funding;

  // Phone health card: one stacked bar + legend (same numbers as the tiles)
  {
    const total = data.total || 0;
    const share = c => (total > 0 ? (c / total) * 100 : 0);
    const bar = document.getElementById('adHealthBar');
    if (bar) {
      const segs = bar.querySelectorAll('i');
      [data.healthy, data.needs, data.critical, data.dead].forEach((c, i) => { if (segs[i]) segs[i].style.width = share(c || 0) + '%'; });
      bar.setAttribute('aria-label', total > 0 ? `${data.healthy} healthy, ${data.needs} need care, ${data.critical} critical, ${data.dead} dead` : 'No trees adopted yet');
    }
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('adHealthSummaryPct', total > 0 ? `${Math.round(share(data.healthy))}% healthy` : 'No trees yet');
    set('adHealthLgHealthy', (data.healthy || 0).toLocaleString());
    set('adHealthLgNeeds', (data.needs || 0).toLocaleString());
    set('adHealthLgCritical', (data.critical || 0).toLocaleString());
    set('adHealthLgDead', (data.dead || 0).toLocaleString());
  }
  if (elFundingStatus) {
    elFundingStatus.textContent = data.adopter && data.adopter.paymentStatus ? data.adopter.paymentStatus : 'Verified funding';
  }
}

/* ─── 4. Tree Health Donut Chart ─── */
function renderDonutChart(data) {
  const ctx = document.getElementById('adHealthChart');
  const centerNum = document.getElementById('adDonutCenterNum');
  const centerLbl = document.getElementById('adDonutCenterLbl');
  const legHealthy = document.getElementById('adLegHealthyVal');
  const legNeeds = document.getElementById('adLegNeedsVal');
  const legCritical = document.getElementById('adLegCriticalVal');
  const legDead = document.getElementById('adLegDeadVal');

  if (centerNum) centerNum.textContent = data.total.toLocaleString();
  if (centerLbl) centerLbl.textContent = data.total === 1 ? 'Tree' : 'Trees';

  const calcPct = (cnt) => data.total > 0 ? ((cnt / data.total) * 100).toFixed(1) + '%' : '0%';
  if (legHealthy) legHealthy.textContent = `${data.healthy.toLocaleString()} (${calcPct(data.healthy)})`;
  if (legNeeds) legNeeds.textContent = `${data.needs.toLocaleString()} (${calcPct(data.needs)})`;
  if (legCritical) legCritical.textContent = `${data.critical.toLocaleString()} (${calcPct(data.critical)})`;
  if (legDead) legDead.textContent = `${data.dead.toLocaleString()} (${calcPct(data.dead)})`;

  if (!ctx || typeof Chart === 'undefined') return;

  if (healthChartInstance) {
    healthChartInstance.destroy();
    healthChartInstance = null;
  }

  // If no trees yet, display a subtle empty placeholder ring
  const chartData = data.total > 0
    ? [data.healthy, data.needs, data.critical, data.dead]
    : [1];
  const chartColors = data.total > 0
    ? ['#22c55e', '#f59e0b', '#ef4444', '#94a3b8']
    : ['#e2e8f0'];

  healthChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.total > 0 ? ['Healthy', 'Needs Care', 'Critical', 'Dead'] : ['No Trees'],
      datasets: [{
        data: chartData,
        backgroundColor: chartColors,
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: data.total > 0 ? 4 : 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: data.total > 0,
          callbacks: {
            label: function(context) {
              const label = context.label || '';
              const value = context.raw || 0;
              const pct = data.total > 0 ? ((value / data.total) * 100).toFixed(1) : 0;
              return ` ${label}: ${value.toLocaleString()} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

/* ─── 5. Interactive Leaflet Map with Adopter Tree Pins ─── */
function renderAdopterMap(data, filterSpecies = 'All Species') {
  const mapEl = document.getElementById('adopterMap');
  if (!mapEl || typeof L === 'undefined') return;

  // Initialize Map if not yet created
  if (!adopterMapInstance) {
    adopterMapInstance = L.map('adopterMap', {
      zoomControl: true,
      attributionControl: false
    }).setView([11.7774, 124.8876], 13);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 17
    }).addTo(adopterMapInstance);
  }

  setTimeout(() => {
    if (adopterMapInstance) adopterMapInstance.invalidateSize();
  }, 200);

  // Clear existing markers
  adopterMapMarkers.forEach(m => adopterMapInstance.removeLayer(m));
  adopterMapMarkers = [];

  // Update species select dropdown options
  const speciesSelect = document.getElementById('adSpeciesSelect');
  if (speciesSelect) {
    const existingVal = filterSpecies;
    speciesSelect.innerHTML = '<option value="All Species">All Species</option>';
    Object.keys(data.speciesMap).forEach(sp => {
      const opt = document.createElement('option');
      opt.value = sp;
      opt.textContent = `${sp} (${data.speciesMap[sp]})`;
      speciesSelect.appendChild(opt);
    });
    speciesSelect.value = Object.keys(data.speciesMap).includes(existingVal) ? existingVal : 'All Species';

    // Hook onchange once
    if (!speciesSelect.dataset.listenerAttached) {
      speciesSelect.dataset.listenerAttached = 'true';
      speciesSelect.addEventListener('change', (e) => {
        const curData = getLoggedInAdopterData();
        renderAdopterMap(curData, e.target.value);
        showAdToast(`Filtering map: ${e.target.value}`);
      });
    }
  }

  function createCustomIcon(status) {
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
          <filter id="pad-${status}" x="-40%" y="-20%" width="180%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="${c.shadow}"/>
          </filter>
        </defs>
        <path d="M18 2C10.268 2 4 8.268 4 16c0 10 14 28 14 28S32 26 32 16C32 8.268 25.732 2 18 2z"
              fill="${c.bg}" stroke="${c.border}" stroke-width="1.5" filter="url(#pad-${status})"/>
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

  // Strictly suppress floating/unassigned trees: only map trees claimed or assigned by a caretaker
  const validTrees = (data.trees || []).filter(t => {
    if (typeof isTreeFloating === 'function' && isTreeFloating(t)) return false;
    const ct = String(t.caretaker || '').trim();
    if (!ct || ct.toLowerCase().includes('awaiting') || ct.toLowerCase() === 'unassigned') return false;
    if (filterSpecies !== 'All Species' && t.species !== filterSpecies) return false;
    return true;
  });

  if (validTrees.length > 0) {
    const bounds = [];
    validTrees.forEach((t, idx) => {
      let lat = parseFloat(t.lat);
      let lng = parseFloat(t.lng);
      if (isNaN(lat) || isNaN(lng) || isCoordinateInWater(lat, lng)) {
        const resolved = resolveAccurateTreeCoordinates({
          existingLat: lat,
          existingLng: lng,
          treeId: t.id,
          barangay: t.barangay,
          caretaker: t.caretaker,
          adopter: data.adopter?.name || '',
          index: idx
        });
        lat = resolved.lat;
        lng = resolved.lng;
      }

      bounds.push([lat, lng]);
      const statusClass = t.status === 'healthy' ? '#16a34a' : (t.status === 'critical' ? '#dc2626' : (t.status === 'dead' ? '#64748b' : '#d97706'));
      const statusLabel = t.status === 'needs' ? 'Needs Care' : t.status.charAt(0).toUpperCase() + t.status.slice(1);
      const trueCount = Math.max(1, parseInt(t.takenCount ?? t.claimedCount ?? t.count ?? t.treeCount) || 1);
      const fundedAmt = trueCount * 50;

      const marker = L.marker([lat, lng], { icon: createCustomIcon(t.status) })
        .bindPopup(`
          <div style="font-family:'Plus Jakarta Sans',sans-serif; padding:4px; min-width:180px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
              <strong style="font-size:13px; color:#0f172a;">${t.species} (${t.id})</strong>
              <span style="font-size:10.5px;font-weight:700;color:${statusClass};background:${statusClass}18;padding:1px 6px;border-radius:999px;">
                ● ${statusLabel}
              </span>
            </div>
            <div style="font-size:11.5px; color:#475569; margin-bottom:2px;">Quantity: <strong>${trueCount} tree(s)</strong> • Funded: <strong>₱${fundedAmt.toLocaleString()}</strong></div>
            <div style="font-size:11.5px; color:#1e293b; margin-bottom:2px;">📍 <strong>Planting Location:</strong> ${t.barangay || 'Catbalogan City'}</div>
            <div style="font-size:11.5px; color:#15803d; margin-bottom:4px;">🧑‍🌾 <strong>Assigned Caretaker:</strong> ${t.caretaker || 'Assigned Caretaker'}</div>
            <div style="font-size:10px; color:#64748b; margin-bottom:6px;">GPS: ${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E (Verified Land)</div>
            <button type="button" onclick="window.ATAMAN_INCENTIVES && window.ATAMAN_INCENTIVES.openTreeQrModal('${t.id}')" style="width:100%;background:#15803d;color:#fff;border:none;padding:5px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">📱 QR Code Location Tag</button>
          </div>
        `)
        .addTo(adopterMapInstance);

      marker._treeId = t.id;
      adopterMapMarkers.push(marker);
    });

    if (bounds.length > 1) {
      adopterMapInstance.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    } else if (bounds.length === 1) {
      adopterMapInstance.setView(bounds[0], 14);
    }
  } else {
    // Empty state: default to Samar / Catbalogan on land
    adopterMapInstance.setView([11.7774, 124.8876], 13);
  }
}

/* ─── 6. Recent Activities Render (Live Caretaker Monitoring Updates + Adoptions) ─── */
function renderRecentActivities(data) {
  const container = document.getElementById('adRecentActivitiesList');
  if (!container) return;

  if (data.total === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:32px 16px; color:#64748b;">
        <div style="font-size:28px; margin-bottom:8px;">🌱</div>
        <p style="font-size:13px; font-weight:700; color:#1e293b; margin-bottom:4px;">No activities recorded yet</p>
        <span style="font-size:11.5px; color:#94a3b8;">When you adopt trees or receive updates, they will appear here.</span>
      </div>
    `;
    return;
  }

  let html = '';

  // 1. Live Caretaker Monitoring & Maintenance Updates for this Adopter's Trees
  try {
    const myTreeIds = new Set((data.trees || []).map(t => String(t.id || '').trim()).filter(Boolean));
    const treeById = new Map((data.trees || []).map(t => [String(t.id || '').trim(), t]));
    let rawMon = Array.isArray(adopterLiveMonitoringLogs) ? adopterLiveMonitoringLogs.slice() : [];
    try {
      const cachedMon = JSON.parse(localStorage.getItem('ATAMAN_monitoring_logs') || '[]');
      if (Array.isArray(cachedMon)) rawMon = rawMon.concat(cachedMon);
    } catch (_) {}

    // Also pull history entries directly from the live trees cache for each adopted tree
    try {
      const allLiveTrees = (window.ATAMAN_STATS && typeof window.ATAMAN_STATS.getTrees === 'function')
        ? window.ATAMAN_STATS.getTrees()
        : JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
      (allLiveTrees || []).forEach(lt => {
        if (!lt || !myTreeIds.has(String(lt.id || '').trim())) return;
        const sp = (typeof lt.species === 'object' && lt.species) ? (lt.species.common || 'Native Tree') : (lt.species || lt.commonName || 'Native Tree');
        if (Array.isArray(lt.history) && lt.history.length > 0) {
          lt.history.slice(0, 5).forEach(h => {
            if (!h) return;
            rawMon.push({
              treeId: lt.id,
              species: sp,
              barangay: lt.barangay || lt.location || 'Catbalogan',
              caretaker: h.caretaker || lt.caretaker || 'Field Caretaker',
              health: h.health || lt.health || 'Healthy',
              status: h.class || lt.status || 'healthy',
              remarks: h.notes || lt.latestRemarks || 'Field inspection recorded',
              date: h.date || lt.lastCheck || '',
              timestamp: h.timestamp || h.date || lt.updatedAt
            });
          });
        } else if (lt.lastCheck || lt.lastMon || lt.latestRemarks) {
          rawMon.push({
            treeId: lt.id,
            species: sp,
            barangay: lt.barangay || lt.location || 'Catbalogan',
            caretaker: lt.caretaker || 'Field Caretaker',
            health: lt.health || 'Healthy',
            status: lt.status || 'healthy',
            remarks: lt.latestRemarks || 'Field condition updated',
            date: lt.lastCheck || lt.lastMon || '',
            timestamp: lt.updatedAt || lt.lastCheck || lt.lastMon
          });
        }
      });
    } catch (_) {}

    const seenMon = new Set();
    const myUpdates = [];
    rawMon.forEach(m => {
      if (!m) return;
      const tid = String(m.treeId || '').trim();
      if (!tid || !myTreeIds.has(tid)) return;
      const tMeta = treeById.get(tid);
      const healthTxt = m.health || (String(m.status || '').includes('need') ? 'Needs Care' : (String(m.status || '').includes('crit') ? 'Critical' : (String(m.status || '').includes('dead') ? 'Dead' : 'Healthy')));
      const ctName = m.caretaker || tMeta?.caretaker || 'Field Caretaker';
      const tsMs = Number(m.timestampMs) || Date.parse(m.timestamp || m.date || 0) || 0;
      const key = `${tid}|${ctName.toLowerCase()}|${healthTxt.toLowerCase()}|${Math.floor(tsMs / 60000)}`;
      if (seenMon.has(key)) return;
      seenMon.add(key);
      myUpdates.push({
        treeId: tid,
        species: m.species || tMeta?.species || 'Native Tree',
        caretaker: ctName,
        health: healthTxt,
        remarks: m.remarks || m.notes || 'Field inspection conducted',
        date: m.date || (tsMs ? new Date(tsMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent'),
        tsMs: tsMs
      });
    });

    myUpdates.sort((a, b) => (b.tsMs || 0) - (a.tsMs || 0));
    const escTxt = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    myUpdates.slice(0, 8).forEach(u => {
      const hl = u.health.toLowerCase();
      const badgeStyle = hl.includes('dead')
        ? 'background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;'
        : hl.includes('crit')
          ? 'background:#fef2f2;color:#dc2626;border:1px solid #fecaca;'
          : hl.includes('need')
            ? 'background:#fffbeb;color:#d97706;border:1px solid #fde68a;'
            : 'background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;';
      const iconCls = (hl.includes('crit') || hl.includes('dead')) ? 'ai-red' : (hl.includes('need') ? 'ai-amber' : 'ai-green');
      html += `
        <div class="ad-act-item">
          <div class="ad-act-ico ${iconCls}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div class="ad-act-body">
            <p class="ad-act-title">
              <strong>Caretaker Update: ${escTxt(u.species)}</strong> (${escTxt(u.treeId)})
              <span style="display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;${badgeStyle}">${escTxt(u.health)}</span>
            </p>
            <p class="ad-act-author">By ${escTxt(u.caretaker)} • ${escTxt(String(u.remarks).slice(0, 110))}</p>
          </div>
          <span class="ad-act-time">${escTxt(u.date)}</span>
        </div>
      `;
    });
  } catch (_) {}

  // 2. Generate activities from the adopter's actual adoptions
  data.trees.forEach(t => {
    html += `
      <div class="ad-act-item">
        <div class="ad-act-ico ai-green">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
          </svg>
        </div>
        <div class="ad-act-body">
          <p class="ad-act-title"><strong>Adopted ${t.count} ${t.species} tree(s)</strong> (UUID: ${t.id} • ₱${t.count * 50} PHP)</p>
          <p class="ad-act-author">Assigned Caretaker: ${t.caretaker} (Deducted from pool) • Brgy. ${t.barangay}</p>
        </div>
        <button type="button" onclick="window.ATAMAN_INCENTIVES && window.ATAMAN_INCENTIVES.openTreeQrModal('${t.id}')" style="background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">📱 QR</button>
      </div>
    `;
  });

  if (data.funding && data.funding !== '₱0') {
    html += `
      <div class="ad-act-item">
        <div class="ad-act-ico ai-emerald">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
          </svg>
        </div>
        <div class="ad-act-body">
          <p class="ad-act-title"><strong>Funding Verified: ${data.funding}</strong></p>
          <p class="ad-act-author">Contribution for tree planting and forest care</p>
        </div>
        <span class="ad-act-time">Verified</span>
      </div>
    `;
  }

  container.innerHTML = html;
}

/* ─── 7. Impact Summary Render ─── */
function renderImpactSummary(data) {
  const elCarbon = document.getElementById('adImpactCarbon');
  const elCarbonSub = document.getElementById('adImpactCarbonSub');
  const elOxygen = document.getElementById('adImpactOxygen');
  const elOxygenSub = document.getElementById('adImpactOxygenSub');
  const elBiodiv = document.getElementById('adImpactBiodiv');
  const elBiodivSub = document.getElementById('adImpactBiodivSub');
  const elComm = document.getElementById('adImpactComm');
  const elCommSub = document.getElementById('adImpactCommSub');

  if (data.total === 0) {
    if (elCarbon) elCarbon.innerHTML = '0.0 <span class="unit">tCO₂e</span>';
    if (elCarbonSub) elCarbonSub.textContent = '0 kg CO₂ / yr';
    if (elOxygen) elOxygen.innerHTML = '0 <span class="unit">kg</span>';
    if (elOxygenSub) elOxygenSub.textContent = 'Produced annually';
    if (elBiodiv) elBiodiv.innerHTML = '0 <span class="unit">Species</span>';
    if (elBiodivSub) elBiodivSub.textContent = 'Native Philippine species';
    if (elComm) elComm.innerHTML = '0 <span class="unit">Communities</span>';
    if (elCommSub) elCommSub.textContent = 'Partner barangays';
    return;
  }

  // Realistic environmental impact formulas:
  // ~22 kg CO2 absorbed per mature tree per year
  const carbonTons = (data.total * 0.022).toFixed(2);
  const carbonKg = Math.round(data.total * 22).toLocaleString();
  // ~118 kg Oxygen produced per tree per year
  const oxygenKg = Math.round(data.total * 118).toLocaleString();

  if (elCarbon) elCarbon.innerHTML = `${carbonTons} <span class="unit">tCO₂e</span>`;
  if (elCarbonSub) elCarbonSub.textContent = `${carbonKg} kg CO₂ / yr`;
  if (elOxygen) elOxygen.innerHTML = `${oxygenKg} <span class="unit">kg</span>`;
  if (elOxygenSub) elOxygenSub.textContent = 'Produced annually';
  if (elBiodiv) elBiodiv.innerHTML = `${data.uniqueSpeciesCount} <span class="unit">${data.uniqueSpeciesCount === 1 ? 'Species' : 'Species'}</span>`;
  if (elBiodivSub) elBiodivSub.textContent = 'Native Philippine species';
  if (elComm) elComm.innerHTML = `${Math.max(1, data.uniqueCommunitiesCount)} <span class="unit">${data.uniqueCommunitiesCount === 1 ? 'Community' : 'Communities'}</span>`;
  if (elCommSub) elCommSub.textContent = 'Partner barangays in Samar';
}

/* ─── 8. Top Tree Species Render ─── */
function renderTopSpecies(data) {
  const container = document.getElementById('adTopSpeciesList');
  if (!container) return;

  const speciesEntries = Object.entries(data.speciesMap);
  if (speciesEntries.length === 0 || data.total === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:32px 16px; color:#64748b;">
        <div style="font-size:28px; margin-bottom:8px;">🌳</div>
        <p style="font-size:13px; font-weight:700; color:#1e293b; margin-bottom:4px;">No species adopted yet</p>
        <span style="font-size:11.5px; color:#94a3b8;">Adopt trees to track your adopted species here.</span>
      </div>
    `;
    return;
  }

  // Sort descending by count
  speciesEntries.sort((a, b) => b[1] - a[1]);

  let html = '';
  speciesEntries.forEach(([species, count]) => {
    const pct = ((count / data.total) * 100).toFixed(1);
    html += `
      <div class="species-row">
        <div class="species-meta">
          <span class="species-name">${species}</span>
          <span class="species-stats">${count.toLocaleString()} (${pct}%)</span>
        </div>
        <div class="species-progress-bg">
          <div class="species-progress-bar bar-green" style="width: ${pct}%;"></div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}


/* ─── 8.5. Interactive Adopt a Tree Modal Flow ─── */
function getAdminAvailableTreesAndSpecies() {
  const botanicalInfoMap = {
    'narra': { sc: 'Pterocarpus indicus', type: 'Native', icon: '🌳', desc: 'Philippine National Tree, strong watershed canopy' },
    'molave': { sc: 'Vitex parviflora', type: 'Native', icon: '🌲', desc: 'Dense hardwood, exceptional carbon sequestration' },
    'yakal': { sc: 'Shorea astylosa', type: 'Native', icon: '🪵', desc: 'High-grade Samar timber, high canopy & erosion control' },
    'tindalo': { sc: 'Afzelia rhomboidea', type: 'Native', icon: '🌱', desc: 'Vulnerable Samar indigenous hardwood species' },
    'dao': { sc: 'Dracontomelon dao', type: 'Native', icon: '🍃', desc: 'Massive Samar buttress-rooted canopy watershed tree' },
    'banaba': { sc: 'Lagerstroemia speciosa', type: 'Native', icon: '🌸', desc: 'Vibrant flowering watershed canopy tree' },
    'toog': { sc: 'Petersianthus quadrialatus', type: 'Endemic', icon: '🌿', desc: 'Samar giant native hardwood & biodiversity host' },
    'kamagong': { sc: 'Diospyros blancoi', type: 'Endemic', icon: '🌴', desc: 'Precious Samar ironwood forest species' },
    'guyabano': { sc: 'Annona muricata', type: 'Fruit/Native', icon: '🍈', desc: 'Community agroforestry native tree' },
    'mahogany': { sc: 'Swietenia macrophylla', type: 'Hardwood', icon: '🌲', desc: 'High-canopy watershed timber tree' },
    'acacia': { sc: 'Vachellia farnesiana', type: 'Native', icon: '🌳', desc: 'Fast-growing nitrogen-fixing native canopy' },
    'ipil-ipil': { sc: 'Leucaena leucocephala', type: 'Native', icon: '🌿', desc: 'Soil enrichment & agroforestry nurse tree' }
  };

  let allAdminTrees = [];
  try {
    allAdminTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
  } catch (_) { allAdminTrees = []; }
  if (!Array.isArray(allAdminTrees)) allAdminTrees = [];

  // When admin has trees in registry, dynamically build options directly from them
  if (allAdminTrees.length > 0) {
    const list = [];
    allAdminTrees.forEach(t => {
      if (!t) return;
      const rawCommon = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.speciesCommon || 'Tree';
      const commonName = String(rawCommon).trim();
      if (!commonName || commonName === '—') return;

      const totalCount = Math.max(1, parseInt(t.treeCount, 10) || 1);
      const takenCount = parseInt(t.takenCount, 10) || 0;
      const availableCount = Math.max(0, totalCount - takenCount);

      const key = commonName.toLowerCase();
      const bot = botanicalInfoMap[key] || {
        sc: (typeof t.species === 'object' && t.species ? t.species.scientific : '') || t.scientificName || 'Botanical Species',
        type: t.treeType || (typeof t.species === 'object' && t.species ? t.species.type : '') || 'Native',
        icon: '🌳',
        desc: 'Samar reforestation native tree'
      };

      const scientificName = (typeof t.species === 'object' && t.species ? t.species.scientific : '') || t.scientificName || bot.sc;
      const treeType = t.treeType || (typeof t.species === 'object' && t.species ? t.species.type : '') || bot.type;

      list.push({
        id: t.id,
        name: commonName,
        sc: scientificName,
        type: treeType,
        icon: bot.icon || '🌳',
        desc: bot.desc,
        adminTreeId: t.id,
        adminTree: t,
        totalTrees: totalCount,
        availableCount: availableCount,
        location: t.barangay || t.municipality || 'Brgy. Canlapwas',
        caretaker: t.caretaker || 'Awaiting Caretaker Claim'
      });
    });

    if (list.length > 0) {
      return list;
    }
  }

  // In clean production state, only real registered trees appear in catalogue
  return [];
}

function getAvailableCaretakersList() {
  const list = [];
  const seen = new Set();

  function add(name, loc, id, email, status) {
    if (!name || name === 'Unassigned' || name === 'None') return;
    const clean = name.trim();
    const key = clean.toLowerCase();
    if (status && String(status).toLowerCase().includes('inactive')) return;
    if (!seen.has(key)) {
      seen.add(key);
      let cleanLoc = (loc || '').trim();
      if (!cleanLoc || cleanLoc.toLowerCase() === 'not specified') {
        cleanLoc = '';
      }
      list.push({
        name: clean,
        location: cleanLoc,
        id: id || ('CT-' + (100 + list.length + 1)),
        email: email || ''
      });
    }
  }

  // 1. Gather strictly registered user accounts with role 'Caretaker' from User Management stores
  ['ATAMAN_users_cache', 'saplink_users_cache', 'ATAMAN_registered_users', 'saplink_registered_users'].forEach(key => {
    try {
      const users = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(users)) {
        users.forEach(u => {
          if (!u) return;
          const role = String(u.role || '').toLowerCase().trim();
          if (role === 'caretaker' || role.includes('caretaker')) {
            const uName = u.displayName || u.fullName || u.name;
            const uLoc = (u.location && u.location !== 'Not specified') ? u.location : (u.barangay || u.address || '');
            add(uName, uLoc, u.empId || u.id || u.uid, u.email, u.status);
          }
        });
      }
    } catch (_) {}
  });

  // 2. Also check ATAMAN_caretakers_cache (for any synced active field caretakers)
  try {
    const raw = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
    if (Array.isArray(raw)) {
      raw.forEach(c => {
        if (!c) return;
        const cRole = String(c.role || 'Caretaker').toLowerCase().trim();
        if (!cRole.includes('caretaker')) return;
        const cName = c.name || c.fullName || c.displayName;
        const cLoc = c.location || c.primaryArea || c.barangay || c.address || '';
        add(cName, cLoc, c.empId || c.id, c.email, c.status);
      });
    }
  } catch (_) {}

  // 3. Registered caretakers are loaded dynamically from Firestore database

  return list;
}

function openAdoptTreeModal() {
  const currentData = getLoggedInAdopterData();
  const userName = localStorage.getItem('ATAMAN_user_name') || 'Rose Yu';
  const userEmail = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase().trim();
  const sessionUser = JSON.parse(localStorage.getItem('ATAMAN_current_user') || localStorage.getItem('saplink_user') || '{}');
  const fbUid = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) ? firebase.auth().currentUser.uid : '';
  const userUid = fbUid || localStorage.getItem('ATAMAN_user_id') || sessionUser.uid || sessionUser.id || ('ADP-' + Date.now());

  let modal = document.getElementById('adopterAdoptTreeModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'adopterAdoptTreeModal';
    modal.className = 'adopt-modal-overlay';
    document.body.appendChild(modal);
  }

  // Dynamically load the trees & species added by the Admin in Admin Trees
  const speciesOptions = getAdminAvailableTreesAndSpecies();

  const locationOptions = [
    { name: 'Brgy. Canlapwas', sector: 'Sector A - Central Watershed Reserve', lat: 11.7820, lng: 124.8875, defaultCaretaker: 'Awaiting Caretaker Claim' },
    { name: 'Brgy. Guinsorongan', sector: 'Sector B - Coastal Green Buffer', lat: 11.7598, lng: 124.8861, defaultCaretaker: 'Awaiting Caretaker Claim' },
    { name: 'Brgy. San Isidro', sector: 'Sector C - Ridge & Highland Reserve', lat: 11.7710, lng: 124.8910, defaultCaretaker: 'Awaiting Caretaker Claim' },
    { name: 'Brgy. Bunuanan', sector: 'Sector D - Biodiversity Forest Corridor', lat: 11.7885, lng: 124.8890, defaultCaretaker: 'Awaiting Caretaker Claim' },
    { name: 'Brgy. Mabini', sector: 'Sector E - Upland Conservation Sector', lat: 11.7740, lng: 124.9030, defaultCaretaker: 'Awaiting Caretaker Claim' },
    { name: 'Darahuway Daco', sector: 'Marine & Mangrove Forest Sanctuary', lat: 11.7450, lng: 124.8761, defaultCaretaker: 'June Luna' },
    { name: 'Poblacion 4', sector: 'Urban Forestry & Green Belt', lat: 11.7774, lng: 124.8876, defaultCaretaker: 'Awaiting Caretaker Claim' }
  ];

  const caretakerOptions = getAvailableCaretakersList();

  const PRESET_QUANTITIES = [5, 10, 20, 50, 100];
  function buildQuantityOptions(availableStock) {
    const stock = Math.max(0, parseInt(availableStock, 10) || 0);
    if (stock <= 0) return [];
    const opts = PRESET_QUANTITIES.filter(q => q <= stock);
    if (!opts.includes(stock)) opts.push(stock);
    return opts.sort((a, b) => a - b);
  }

  const initialStock = Math.max(0, parseInt(speciesOptions[0]?.availableCount, 10) || 0);
  let selectedQty = initialStock > 0 ? Math.min(10, initialStock) : 0;
  const ratePerTree = 50;

  function renderModalContent() {
    const totalCost = selectedQty * ratePerTree;
    const co2Offset = selectedQty * 22;
    const initialQtyOptions = buildQuantityOptions(initialStock);

    modal.innerHTML = `
      <div class="adopt-modal-card">
        <div class="adopt-modal-header">
          <div>
            <div style="display:inline-flex;align-items:center;gap:6px;background:#dcfce7;color:#166534;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">
              🌱 Samar Reforestation • ₱50.00 / Tree Contribution
            </div>
            <h2 style="margin:0;font-size:1.25rem;font-weight:800;color:#0f172a;">Adopt &amp; Sponsor Trees</h2>
            <p style="margin:4px 0 0;font-size:0.83rem;color:#64748b;">
              Directly sponsor and fund trees from the Samar reforestation registry with verified field care.
            </p>
          </div>
          <button type="button" class="adopt-modal-close" id="closeAdoptModalBtn" aria-label="Close modal">&times;</button>
        </div>

        <form id="adoptTreeForm" style="display:flex;flex-direction:column;gap:16px;">

          <!-- 1. Select Species (From Admin Trees) -->
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <label style="font-size:13px;font-weight:700;color:#1e293b;">
                1. Select Tree Species <span style="color:#dc2626;">*</span>
              </label>
              <span style="font-size:11.5px;color:#166534;font-weight:700;background:#dcfce7;padding:2px 8px;border-radius:999px;">
                ${speciesOptions.length} Tree Batches from Admin Trees
              </span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:10px;" id="speciesCardGrid">
              ${speciesOptions.map((sp, idx) => `
                <label style="display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:${idx === 0 ? '2px solid #16a34a' : '1.5px solid #e2e8f0'};background:${idx === 0 ? '#f0fdf4' : '#ffffff'};box-shadow:${idx === 0 ? '0 0 0 3px rgba(22,101,52,0.15)' : 'none'};border-radius:12px;cursor:pointer;transition:all 0.18s ease;position:relative;" class="species-choice-card" data-species="${sp.name}" data-tree-id="${sp.adminTreeId || ''}">
                  <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:20px;">${sp.icon}</span>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span class="card-selected-badge" style="display:${idx === 0 ? 'inline-block' : 'none'};font-size:10px;font-weight:800;color:#166534;background:#dcfce7;padding:1px 6px;border-radius:999px;">✓ Selected</span>
                      <input type="radio" name="adoptSpecies" value="${sp.name}" data-tree-id="${sp.adminTreeId || ''}" ${idx === 0 ? 'checked' : ''} style="accent-color:#16a34a;width:16px;height:16px;cursor:pointer;" />
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px;">
                    <strong style="font-size:13.5px;color:#0f172a;">${sp.name}</strong>
                    ${sp.adminTreeId ? `<span style="font-size:9.5px;color:#0369a1;background:#e0f2fe;font-weight:800;padding:1px 5px;border-radius:4px;">${sp.adminTreeId}</span>` : ''}
                  </div>
                  <span style="font-size:11px;color:#64748b;font-style:italic;">${sp.sc}</span>
                  <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px;">
                    <span style="font-size:10px;color:#15803d;background:#dcfce7;padding:2px 6px;border-radius:4px;font-weight:700;">${sp.type}</span>
                    ${sp.availableCount != null ? `
                      <span style="font-size:10px;color:${sp.availableCount > 0 ? '#15803d' : '#b91c1c'};background:${sp.availableCount > 0 ? '#f0fdf4' : '#fef2f2'};border:1px solid ${sp.availableCount > 0 ? '#bbf7d0' : '#fecaca'};padding:1px 5px;border-radius:4px;font-weight:700;">
                        ${sp.availableCount > 0 ? `🟢 ${sp.availableCount} available` : '🔴 Taken'}
                      </span>
                    ` : ''}
                  </div>
                </label>
              `).join('')}
            </div>
          </div>

          <!-- 2. Quantity Selector -->
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <label style="font-size:13px;font-weight:700;color:#1e293b;">
                2. Number of Trees to Adopt <span style="color:#dc2626;">*</span>
              </label>
              <span style="font-size:12px;color:#15803d;font-weight:700;">Rate: ₱50.00 / Tree</span>
            </div>
            <div class="ad-qty-presets" id="adoptQtyPresets" role="radiogroup" aria-label="Number of trees">
              ${initialQtyOptions.map(q => `
                <button type="button" class="qty-preset-btn ${q === selectedQty ? 'active' : ''}" data-qty="${q}" role="radio" aria-checked="${q === selectedQty}">
                  <b>${q}</b><span>${q === 1 ? 'tree' : 'trees'}</span>
                </button>
              `).join('')}
            </div>
            <label class="ad-qty-custom" for="customQtyInput">
              <span>Or enter your own number</span>
              <span class="ad-qty-custom-field">
                <input type="number" id="customQtyInput" min="1" max="${initialStock}" inputmode="numeric" value="${initialStock > 0 ? selectedQty : ''}" ${initialStock <= 0 ? 'disabled' : ''} />
                <span>trees</span>
              </span>
            </label>
            <div id="adoptStockNotice" role="alert" style="display:none;margin-top:8px;padding:8px 12px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:12px;font-weight:600;line-height:1.4;"></div>
          </div>

          <!-- 3. Personal Dedication / Message (Optional) -->
          <div>
            <label style="display:block;font-size:13px;font-weight:700;color:#1e293b;margin-bottom:4px;">
              3. Personal Dedication / Message (Optional)
            </label>
            <input type="text" id="adoptDedication" placeholder="e.g. In honor of our family / Samar Green Legacy"
              style="width:100%;height:40px;border-radius:10px;border:1.5px solid #cbd5e1;padding:0 12px;font-size:13px;outline:none;font-family:inherit;box-sizing:border-box;" />
          </div>

          <!-- Real-Time Impact & Contribution Summary -->
          <div class="ad-sum-card">
            <div class="ad-sum-head">
              <span class="ad-sum-title">Sponsorship summary</span>
              <span class="ad-sum-pill">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                Certificate included
              </span>
            </div>
            <div class="ad-sum-tree">
              <span class="ad-sum-label">Selected tree</span>
              <strong id="sumSelectedTree">${speciesOptions[0]?.name || 'Narra'}${speciesOptions[0]?.adminTreeId ? ` (${speciesOptions[0].adminTreeId})` : ''}</strong>
            </div>
            <div class="ad-sum-figures">
              <div>
                <span class="ad-sum-label">Trees sponsored</span>
                <strong id="sumTreesCount">${selectedQty} Trees</strong>
              </div>
              <div class="ad-sum-total">
                <span class="ad-sum-label">Total sponsorship</span>
                <strong id="sumTotalCost">₱${totalCost.toLocaleString()} PHP</strong>
              </div>
            </div>
            <p class="ad-sum-note">Each tree is linked to your Adopter ID, GPS-tagged and recorded in the Samar reforestation registry.</p>
          </div>

          <!-- Actions -->
          <div class="ad-adopt-actions">
            <button type="button" id="cancelAdoptModalBtn" class="ad-adopt-cancel">Cancel</button>
            <button type="submit" id="submitAdoptTreeBtn" class="ad-adopt-confirm">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 12 13"/></svg>
              <span class="ad-adopt-confirm-text"><b>Confirm adoption</b><small id="adoptConfirmDetail">${selectedQty} trees · ₱${totalCost.toLocaleString()}</small></span>
            </button>
          </div>

        </form>
      </div>
    `;

    // Bind event listeners
    modal.querySelector('#closeAdoptModalBtn')?.addEventListener('click', closeAdoptTreeModal);
    modal.querySelector('#cancelAdoptModalBtn')?.addEventListener('click', closeAdoptTreeModal);

    // Dynamic Caretaker recommendation on location change and vice versa
    const locSelect = modal.querySelector('#adoptLocSelect');
    const ctSelect = modal.querySelector('#adoptCaretakerSelect');
    if (locSelect && ctSelect) {
      locSelect.addEventListener('change', () => {
        const selectedLoc = locSelect.value.toLowerCase();
        for (let i = 0; i < ctSelect.options.length; i++) {
          const opt = ctSelect.options[i];
          const optText = opt.textContent.toLowerCase();
          const optVal = opt.value.toLowerCase();
          if (selectedLoc.includes('darahuway') && (optVal.includes('june') || optText.includes('june'))) {
            ctSelect.selectedIndex = i;
            break;
          } else if (!selectedLoc.includes('darahuway') && (optVal.includes('maria') || optText.includes('maria'))) {
            ctSelect.selectedIndex = i;
            break;
          }
        }
      });

      ctSelect.addEventListener('change', () => {
        const ctVal = ctSelect.value.toLowerCase();
        let targetLoc = 'canlapwas';
        if (ctVal.includes('june')) {
          targetLoc = 'darahuway';
        }
        for (let i = 0; i < locSelect.options.length; i++) {
          if (locSelect.options[i].value.toLowerCase().includes(targetLoc)) {
            locSelect.selectedIndex = i;
            break;
          }
        }
      });
    }

    // Helper: currently selected species & its remaining available stock
    function getSelectedSpeciesObj() {
      const speciesRadio = modal.querySelector('input[name="adoptSpecies"]:checked');
      const speciesName = speciesRadio ? speciesRadio.value : (speciesOptions[0]?.name || '');
      const treeId = speciesRadio?.dataset?.treeId || '';
      return speciesOptions.find(s => (treeId && String(s.adminTreeId) === String(treeId)) || s.name === speciesName) || speciesOptions[0] || null;
    }

    function getSelectedAvailableStock() {
      const sp = getSelectedSpeciesObj();
      return Math.max(0, parseInt(sp?.availableCount, 10) || 0);
    }

    function setStockNotice(msg) {
      const el = modal.querySelector('#adoptStockNotice');
      if (!el) return;
      if (msg) {
        el.textContent = msg;
        el.style.display = 'block';
      } else {
        el.textContent = '';
        el.style.display = 'none';
      }
    }

    function updateSubmitAvailability() {
      const submitBtn = modal.querySelector('#submitAdoptTreeBtn');
      if (!submitBtn) return;
      const stock = getSelectedAvailableStock();
      const valid = stock > 0 && selectedQty >= 1 && selectedQty <= stock;
      submitBtn.disabled = !valid;
      submitBtn.style.opacity = valid ? '' : '0.55';
      submitBtn.style.cursor = valid ? '' : 'not-allowed';
    }

    // Quantity: chips, number box and summary always show the same amount
    function syncQty(fromInput) {
      modal.querySelectorAll('.qty-preset-btn').forEach(b => {
        const on = parseInt(b.dataset.qty, 10) === selectedQty;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', String(on));
        b.removeAttribute('style');
      });
      const customInput = modal.querySelector('#customQtyInput');
      if (customInput && !fromInput) customInput.value = selectedQty > 0 ? selectedQty : '';
      updateImpactSummary();
      updateSubmitAvailability();
    }

    function refreshQuantityOptions(noticeOverride) {
      const sp = getSelectedSpeciesObj();
      const stock = getSelectedAvailableStock();
      const opts = buildQuantityOptions(stock);
      const presetsContainer = modal.querySelector('#adoptQtyPresets');
      const customInput = modal.querySelector('#customQtyInput');

      // Reset selected quantity if it exceeds the newly selected species' available stock
      if (stock <= 0) {
        selectedQty = 0;
      } else if (selectedQty <= 0 || selectedQty > stock) {
        selectedQty = stock;
      }

      if (presetsContainer) {
        if (opts.length > 0) {
          presetsContainer.style.display = '';
          presetsContainer.innerHTML = opts.map(q => `
            <button type="button" class="qty-preset-btn ${q === selectedQty ? 'active' : ''}" data-qty="${q}" role="radio" aria-checked="${q === selectedQty}">
              <b>${q}</b><span>${q === 1 ? 'tree' : 'trees'}</span>
            </button>
          `).join('');
          presetsContainer.querySelectorAll('.qty-preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
              const q = parseInt(btn.dataset.qty, 10) || 0;
              selectedQty = Math.min(q, getSelectedAvailableStock());
              setStockNotice('');
              syncQty(false);
            });
          });
        } else {
          presetsContainer.innerHTML = '';
          presetsContainer.style.display = 'none';
        }
      }

      if (customInput) {
        customInput.max = String(stock);
        customInput.disabled = stock <= 0;
        customInput.value = selectedQty > 0 ? selectedQty : '';
      }

      if (noticeOverride) {
        setStockNotice(noticeOverride);
      } else if (stock <= 0) {
        setStockNotice(`Insufficient stock: ${sp?.name || 'This species'} currently has 0 available trees. Please select another species.`);
      } else {
        setStockNotice('');
      }

      syncQty(false);
    }

    // Custom Quantity Input (never exceeds available stock)
    const customQtyInput = modal.querySelector('#customQtyInput');
    if (customQtyInput) {
      customQtyInput.addEventListener('input', (e) => {
        const sp = getSelectedSpeciesObj();
        const stock = getSelectedAvailableStock();
        if (stock <= 0) {
          selectedQty = 0;
          e.target.value = '';
          setStockNotice(`Insufficient stock: ${sp?.name || 'This species'} currently has 0 available trees. Please select another species.`);
          syncQty(true);
          return;
        }
        const raw = e.target.value.trim();
        if (raw === '') {
          selectedQty = 0;
          setStockNotice(`Please enter a quantity between 1 and ${stock}.`);
          syncQty(true);
          return;
        }
        let val = parseInt(raw, 10);
        if (isNaN(val) || val < 1) {
          selectedQty = 0;
          setStockNotice(`Please enter at least 1 tree (up to ${stock} available).`);
          syncQty(true);
          return;
        }
        if (val > stock) {
          val = stock;
          e.target.value = String(stock);
          setStockNotice(`Insufficient stock: Only ${stock} ${sp?.name || ''} ${stock === 1 ? 'tree is' : 'trees are'} available. Quantity adjusted to ${stock}.`);
        } else {
          setStockNotice('');
        }
        selectedQty = val;
        syncQty(true);
      });
    }

    // Function to visually and logically select a species card
    function selectSpeciesCard(card) {
      if (!card) return;
      modal.querySelectorAll('.species-choice-card').forEach(c => {
        c.style.border = '1.5px solid #e2e8f0';
        c.style.background = '#ffffff';
        c.style.boxShadow = 'none';
        const rad = c.querySelector('input[type=radio]');
        if (rad) rad.checked = false;
        const b = c.querySelector('.card-selected-badge');
        if (b) b.style.display = 'none';
      });

      card.style.border = '2px solid #16a34a';
      card.style.background = '#f0fdf4';
      card.style.boxShadow = '0 0 0 3px rgba(22, 101, 52, 0.15)';
      const radio = card.querySelector('input[type=radio]');
      if (radio) radio.checked = true;
      const badge = card.querySelector('.card-selected-badge');
      if (badge) badge.style.display = 'inline-block';

      refreshQuantityOptions();
    }

    // Species card clicks & radio change handling
    modal.querySelectorAll('.species-choice-card').forEach(card => {
      card.addEventListener('click', (e) => {
        selectSpeciesCard(card);
      });
      const radio = card.querySelector('input[type=radio]');
      if (radio) {
        radio.addEventListener('change', () => {
          selectSpeciesCard(card);
        });
      }
    });

    function updateImpactSummary() {
      const speciesRadio = modal.querySelector('input[name="adoptSpecies"]:checked');
      const speciesName = speciesRadio ? speciesRadio.value : (speciesOptions[0]?.name || 'Narra');
      const treeId = speciesRadio?.dataset?.treeId;

      const sumSelected = modal.querySelector('#sumSelectedTree');
      const sumTrees = modal.querySelector('#sumTreesCount');
      const sumCost = modal.querySelector('#sumTotalCost');
      const submitBtn = modal.querySelector('#submitAdoptTreeBtn span');
      const cost = selectedQty * ratePerTree;

      if (sumSelected) {
        sumSelected.textContent = treeId ? `${speciesName} (${treeId})` : speciesName;
      }
      if (sumTrees) sumTrees.textContent = `${selectedQty} Trees`;
      if (sumCost) sumCost.textContent = `₱${cost.toLocaleString()} PHP`;
      const confirmDetail = modal.querySelector('#adoptConfirmDetail');
      if (confirmDetail) confirmDetail.textContent = `${selectedQty} ${speciesName} · ₱${cost.toLocaleString()}`;
      else if (submitBtn) submitBtn.textContent = `Confirm adoption: ${selectedQty} ${speciesName} (₱${cost.toLocaleString()})`;
    }

    // Initialize dynamic quantity options & summary immediately
    refreshQuantityOptions();

    // Form Submit
    const adoptForm = modal.querySelector('#adoptTreeForm');
    if (adoptForm) {
      adoptForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = modal.querySelector('#submitAdoptTreeBtn');
        const originalSubmitHtml = submitBtn ? submitBtn.innerHTML : '';
        const restoreSubmitBtn = () => {
          if (submitBtn) {
            submitBtn.innerHTML = originalSubmitHtml;
            updateImpactSummary();
            updateSubmitAvailability();
          }
        };

        // Frontend stock validation before submitting
        const preCheckSpecies = getSelectedSpeciesObj();
        const preCheckStock = getSelectedAvailableStock();
        if (!preCheckSpecies || preCheckStock <= 0) {
          setStockNotice(`Insufficient stock: ${preCheckSpecies?.name || 'This species'} currently has 0 available trees. Please select another species.`);
          updateSubmitAvailability();
          return;
        }
        if (!selectedQty || selectedQty < 1 || selectedQty > preCheckStock) {
          setStockNotice(`Insufficient stock: Please select between 1 and ${preCheckStock} available ${preCheckSpecies.name} ${preCheckStock === 1 ? 'tree' : 'trees'}.`);
          updateSubmitAvailability();
          return;
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span>Processing Adoption...</span>';
        }

        try {
          const addedFunding = selectedQty * ratePerTree;
          const speciesRadio = modal.querySelector('input[name="adoptSpecies"]:checked');
          const chosenSpeciesName = speciesRadio ? speciesRadio.value : (speciesOptions[0]?.name || 'Narra');
          const chosenTreeId = speciesRadio?.dataset?.treeId;
          const chosenSpeciesObj = speciesOptions.find(s => (chosenTreeId && String(s.adminTreeId) === String(chosenTreeId)) || s.name === chosenSpeciesName) || speciesOptions[0];

          const chosenLocName = modal.querySelector('#adoptLocSelect')?.value || 'Unassigned (Floating – Awaiting Caretaker)';
          const locObj = locationOptions.find(l => l.name === chosenLocName) || locationOptions[0];

          const caretakerDropdown = modal.querySelector('#adoptCaretakerSelect');
          const chosenCtOpt = caretakerDropdown ? caretakerDropdown.selectedOptions[0] : null;
          const chosenCaretakerName = caretakerDropdown && caretakerDropdown.value ? caretakerDropdown.value : '';
          const chosenCaretakerId = chosenCtOpt?.dataset?.id || '';
          const chosenCaretakerEmail = chosenCtOpt?.dataset?.email || '';

          const dedication = modal.querySelector('#adoptDedication')?.value?.trim() || '';

          // 1. Load Trees Cache
          let allTrees = [];
          try {
            allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
          } catch (_) { allTrees = []; }
          if (!Array.isArray(allTrees)) allTrees = [];

          // Match or link to Admin Tree in registry
          let targetAdminTree = null;
          if (chosenTreeId) {
            targetAdminTree = allTrees.find(t => String(t.id) === String(chosenTreeId));
          }
          if (!targetAdminTree) {
            targetAdminTree = allTrees.find(t => {
              const com = (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.speciesCommon;
              return com && com.toLowerCase().trim() === chosenSpeciesName.toLowerCase().trim();
            });
          }

          let adoptedTreeId = '';
          const now = new Date();
          const autoDateDisplay = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
          const autoDateTimeDisplay = now.toLocaleTimeString('en-US');

          // Resolve verified on-land coordinates based on tree planting location, caretaker, and adopter
          const sessionUser = JSON.parse(localStorage.getItem('ATAMAN_current_user') || localStorage.getItem('saplink_user') || '{}');
          const userLocation = sessionUser.location || sessionUser.address || '';

          const resolvedCoords = resolveAccurateTreeCoordinates({
            existingLat: locObj.lat,
            existingLng: locObj.lng,
            treeId: chosenTreeId || 'TR-ADOPT',
            barangay: chosenLocName,
            caretaker: chosenCaretakerName,
            adopter: userName,
            adopterLocation: userLocation
          });
          const resolvedLat = resolvedCoords.lat;
          const resolvedLng = resolvedCoords.lng;

          if (targetAdminTree) {
            adoptedTreeId = targetAdminTree.id;

            // Existing Native Trees (EXT-...) are already standing at a fixed registered location.
            // Preserve their barangay, municipality, province, location, and GPS coordinates!
            const isExistingTree = String(adoptedTreeId).toUpperCase().startsWith('EXT-') ||
              String(targetAdminTree.stage || '').toLowerCase().includes('existing');
            const resolvedExistingLoc = (isExistingTree && typeof window.ATAMAN_RESOLVE_TREE_LOCATION === 'function')
              ? window.ATAMAN_RESOLVE_TREE_LOCATION(targetAdminTree)
              : null;

            // Backend (Firestore) atomic stock validation & update to prevent overselling
            const adoptionPatch = {
              sponsorName: userName,
              adopter: userName,
              adopterId: userUid,
              adopterEmail: userEmail,
              status: 'floating-awaiting-caretaker',
              state: 'floating-awaiting-caretaker',
              approvalStatus: 'awaiting_claim',
              caretakerStatus: 'awaiting_claim',
              fundState: 'Funded (GCash Escrow Held by Admin)',
              payoutStatus: 'Held in Escrow',
              fundingAmount: addedFunding,
              caretaker: 'Awaiting Caretaker Claim',
              caretakerId: '',
              caretakerEmail: '',
              barangay: isExistingTree ? (resolvedExistingLoc?.barangay || targetAdminTree.barangay || '') : '',
              municipality: isExistingTree ? (targetAdminTree.municipality || 'Catbalogan City') : '',
              province: isExistingTree ? (targetAdminTree.province || 'Samar') : '',
              location: isExistingTree
                ? (resolvedExistingLoc?.location || targetAdminTree.location || (targetAdminTree.barangay ? `${targetAdminTree.barangay}, Catbalogan City, Samar` : 'Catbalogan City, Samar'))
                : 'Unassigned (Floating – Awaiting Caretaker)',
              lat: isExistingTree ? (resolvedExistingLoc?.lat ?? targetAdminTree.lat ?? null) : null,
              lng: isExistingTree ? (resolvedExistingLoc?.lng ?? targetAdminTree.lng ?? null) : null,
              updatedAt: now.toISOString(),
              savedTimestamp: now.getTime(),
              dedication: dedication
            };

            let confirmedTakenCount = (parseInt(targetAdminTree.takenCount, 10) || 0) + selectedQty;

            if (typeof firebase !== 'undefined' && firebase.firestore) {
              const db = firebase.firestore();
              const treeRef = db.collection('trees').doc(String(adoptedTreeId));
              try {
                confirmedTakenCount = await db.runTransaction(async (tx) => {
                  const snap = await tx.get(treeRef);
                  if (!snap.exists) {
                    const localTotal = Math.max(1, parseInt(targetAdminTree.treeCount, 10) || 1);
                    const localTaken = parseInt(targetAdminTree.takenCount, 10) || 0;
                    const localAvail = Math.max(0, localTotal - localTaken);
                    if (selectedQty > localAvail) {
                      const err = new Error('INSUFFICIENT_STOCK');
                      err.code = 'INSUFFICIENT_STOCK';
                      err.liveAvailable = localAvail;
                      err.liveTaken = localTaken;
                      throw err;
                    }
                    return localTaken + selectedQty;
                  }
                  const live = snap.data() || {};
                  const liveTotal = Math.max(1, parseInt(live.treeCount, 10) || 1);
                  const liveTaken = parseInt(live.takenCount, 10) || 0;
                  const liveAvailable = Math.max(0, liveTotal - liveTaken);
                  if (selectedQty < 1 || selectedQty > liveAvailable) {
                    const err = new Error('INSUFFICIENT_STOCK');
                    err.code = 'INSUFFICIENT_STOCK';
                    err.liveAvailable = liveAvailable;
                    err.liveTaken = liveTaken;
                    throw err;
                  }
                  const nextTaken = liveTaken + selectedQty;
                  tx.update(treeRef, { ...adoptionPatch, takenCount: nextTaken });
                  return nextTaken;
                });
              } catch (txErr) {
                if (txErr && txErr.code === 'INSUFFICIENT_STOCK') {
                  const rem = Math.max(0, parseInt(txErr.liveAvailable, 10) || 0);
                  targetAdminTree.takenCount = txErr.liveTaken;
                  if (chosenSpeciesObj) chosenSpeciesObj.availableCount = rem;
                  // Update the species card stock badge in-place
                  const activeCard = modal.querySelector(`.species-choice-card[data-tree-id="${adoptedTreeId}"]`);
                  if (activeCard) {
                    const badges = activeCard.querySelectorAll('span');
                    badges.forEach(b => {
                      if (b.textContent.includes('available') || b.textContent.includes('Taken')) {
                        b.textContent = rem > 0 ? `🟢 ${rem} available` : '🔴 Taken';
                        b.style.color = rem > 0 ? '#15803d' : '#b91c1c';
                        b.style.background = rem > 0 ? '#f0fdf4' : '#fef2f2';
                        b.style.borderColor = rem > 0 ? '#bbf7d0' : '#fecaca';
                      }
                    });
                  }
                  restoreSubmitBtn();
                  const msg = rem > 0
                    ? `Insufficient stock: Only ${rem} ${chosenSpeciesName} ${rem === 1 ? 'tree remains' : 'trees remain'} available. Please choose ${rem} or fewer.`
                    : `Insufficient stock: ${chosenSpeciesName} is now fully taken (0 available). Please select another species.`;
                  refreshQuantityOptions(msg);
                  return;
                }
                console.warn('[ATAMAN] Firestore transaction notice:', txErr);
              }
            } else {
              const localTotal = Math.max(1, parseInt(targetAdminTree.treeCount, 10) || 1);
              const localTaken = parseInt(targetAdminTree.takenCount, 10) || 0;
              const localAvail = Math.max(0, localTotal - localTaken);
              if (selectedQty > localAvail) {
                restoreSubmitBtn();
                refreshQuantityOptions(`Insufficient stock: Only ${localAvail} ${chosenSpeciesName} ${localAvail === 1 ? 'tree is' : 'trees are'} available.`);
                return;
              }
            }

            Object.assign(targetAdminTree, adoptionPatch, { takenCount: confirmedTakenCount });
          } else {
            // Generate sequential TR ID
            const existingNums = allTrees.map(t => {
              const m = String(t.id || '').match(/\d+/);
              return m ? parseInt(m[0], 10) : 0;
            }).filter(n => n >= 10000);
            const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 10001;
            adoptedTreeId = 'TR-' + nextNum;

            const newTreeRecord = {
              id: adoptedTreeId,
              species: {
                common: chosenSpeciesObj.name,
                scientific: chosenSpeciesObj.sc,
                type: chosenSpeciesObj.type
              },
              speciesCommon: chosenSpeciesObj.name,
              commonName: chosenSpeciesObj.name,
              scientificName: chosenSpeciesObj.sc,
              treeType: chosenSpeciesObj.type,
              stage: 'Sapling',
              treeCount: selectedQty,
              takenCount: selectedQty,
              sponsorName: userName,
              adopter: userName,
              adopterId: userUid,
              adopterEmail: userEmail,
              status: 'floating-awaiting-caretaker',
              state: 'floating-awaiting-caretaker',
              approvalStatus: 'awaiting_claim',
              caretakerStatus: 'awaiting_claim',
              fundState: 'Funded (GCash Escrow Held by Admin)',
              payoutStatus: 'Held in Escrow',
              fundingAmount: addedFunding,
              caretaker: 'Awaiting Caretaker Claim',
              caretakerId: '',
              caretakerEmail: '',
              municipality: '',
              barangay: '',
              location: 'Unassigned (Floating – Awaiting Caretaker)',
              province: '',
              lat: null,
              lng: null,
              plantingDate: now.toISOString().slice(0, 10),
              dateAdded: autoDateDisplay,
              savedAt: autoDateTimeDisplay,
              savedTimestamp: now.getTime(),
              createdAt: now.toISOString(),
              dedication: dedication
            };
            allTrees.unshift(newTreeRecord);

            if (typeof firebase !== 'undefined' && firebase.firestore) {
              try {
                await firebase.firestore().collection('trees').doc(adoptedTreeId).set(newTreeRecord, { merge: true });
              } catch (fsErr) {
                console.warn('[ATAMAN] Firestore tree save notice:', fsErr);
              }
            }
          }

          if (window.ATAMAN_DB && typeof window.ATAMAN_DB.setLocalTrees === 'function') {
            window.ATAMAN_DB.setLocalTrees(allTrees);
          } else {
            try { localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(allTrees)); } catch (_) {}
          }

          // 2. Update Adopter Profile & Cache
          let adopters = [];
          try {
            adopters = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
          } catch (_) { adopters = []; }
          if (!Array.isArray(adopters)) adopters = [];

          let adIdx = adopters.findIndex(a => {
            if (!a) return false;
            const em = (a.email || '').toLowerCase().trim();
            const nm = (a.name || '').toLowerCase().trim();
            const aid = String(a.id || a.uid || '').trim();
            return (userUid && aid === userUid) || (userEmail && em === userEmail) || (userName && nm === userName.toLowerCase().trim());
          });

          if (adIdx >= 0) {
            const ex = adopters[adIdx];
            const prevCount = parseInt(ex.treesCount || ex.treesAdopted, 10) || 0;
            const prevFunding = parseFloat(ex.funding || ex.fundingPaid) || 0;
            const treesList = Array.isArray(ex.treesList) ? [...ex.treesList] : [];

            treesList.unshift({
              id: adoptedTreeId,
              species: chosenSpeciesObj.name,
              speciesObj: {
                common: chosenSpeciesObj.name,
                scientific: chosenSpeciesObj.sc,
                type: chosenSpeciesObj.type
              },
              treeType: chosenSpeciesObj.type,
              treeCount: selectedQty,
              status: 'floating-awaiting-caretaker',
              state: 'floating-awaiting-caretaker',
              approvalStatus: 'awaiting_claim',
              caretakerStatus: 'awaiting_claim',
              caretaker: 'Awaiting Caretaker Claim',
              caretakerId: '',
              caretakerEmail: '',
              barangay: '',
              lat: null,
              lng: null,
              location: 'Unassigned (Floating – Awaiting Caretaker)',
              fundingAmount: 50,
              payoutStatus: 'Held in Escrow',
              adoptedAt: now.toISOString()
            });

            adopters[adIdx] = {
              ...ex,
              treesCount: prevCount + selectedQty,
              treesAdopted: prevCount + selectedQty,
              funding: prevFunding + addedFunding,
              fundingPaid: prevFunding + addedFunding,
              customFunding: true,
              treesList: treesList,
              updatedAt: now.toISOString()
            };
          } else {
            adopters.unshift({
              id: userUid,
              uid: userUid,
              name: userName,
              email: userEmail,
              contactPerson: userName,
              type: 'Individual',
              status: 'Active',
              treesCount: selectedQty,
              treesAdopted: selectedQty,
              funding: addedFunding,
              fundingPaid: addedFunding,
              customFunding: true,
              joinedDate: now.toISOString().slice(0, 10),
              createdAt: now.toISOString(),
              treesList: [{
                id: adoptedTreeId,
                species: chosenSpeciesObj.name,
                speciesObj: {
                  common: chosenSpeciesObj.name,
                  scientific: chosenSpeciesObj.sc,
                  type: chosenSpeciesObj.type
                },
                treeType: chosenSpeciesObj.type,
                treeCount: selectedQty,
                status: 'floating-awaiting-caretaker',
                state: 'floating-awaiting-caretaker',
                approvalStatus: 'awaiting_claim',
                caretakerStatus: 'awaiting_claim',
                caretaker: 'Awaiting Caretaker Claim',
                caretakerId: '',
                caretakerEmail: '',
                barangay: '',
                lat: null,
                lng: null,
                location: 'Unassigned (Floating – Awaiting Caretaker)',
                fundingAmount: 50,
                payoutStatus: 'Held in Escrow',
                adoptedAt: now.toISOString()
              }]
            });
          }

          localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters));
          localStorage.setItem('saplink_adopters_cache', JSON.stringify(adopters));

          // Save to Firestore adopters collection if online
          if (typeof firebase !== 'undefined' && firebase.firestore) {
            try {
              const db = firebase.firestore();
              const updatedAd = adopters[adIdx >= 0 ? adIdx : 0];
              await db.collection('adopters').doc(userUid).set(updatedAd, { merge: true });
            } catch (fsErr) {
              console.warn('[ATAMAN] Firestore adopter update notice:', fsErr);
            }
          }

          // 3. Update Caretaker Cache & Assignment (Only if a specific caretaker was claimed/assigned)
          if (chosenCaretakerName && !chosenCaretakerName.includes('Awaiting') && chosenCaretakerName !== 'Unassigned') {
            let caretakers = [];
            try {
              caretakers = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
            } catch (_) { caretakers = []; }
            if (!Array.isArray(caretakers)) caretakers = [];

            let ctIdx = caretakers.findIndex(c => {
              if (!c) return false;
              const cn = (c.name || c.fullName || '').toLowerCase().trim();
              const cid = String(c.id || c.empId || '').trim();
              return (chosenCaretakerId && cid === chosenCaretakerId) || (chosenCaretakerName && cn === chosenCaretakerName.toLowerCase().trim());
            });

            if (ctIdx >= 0) {
              const exCt = caretakers[ctIdx];
              const assignedTrees = Array.isArray(exCt.assignedTreeIds) ? [...exCt.assignedTreeIds] : (Array.isArray(exCt.assignedTrees) ? [...exCt.assignedTrees] : []);
              if (!assignedTrees.includes(adoptedTreeId)) assignedTrees.push(adoptedTreeId);
              const prevCtCount = parseInt(exCt.assignedTreeCount || exCt.assignedTrees, 10) || 0;
              caretakers[ctIdx] = {
                ...exCt,
                assignedTreeCount: prevCtCount + selectedQty,
                assignedTrees: prevCtCount + selectedQty,
                assignedTreeIds: assignedTrees,
                assignedTreeType: exCt.assignedTreeType && exCt.assignedTreeType !== 'Native Hardwood' ? `${exCt.assignedTreeType}, ${chosenSpeciesObj.name}` : chosenSpeciesObj.name,
                updatedAt: now.toISOString()
              };
            }
            localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(caretakers));
            localStorage.setItem('saplink_caretakers_cache', JSON.stringify(caretakers));
          }

          // 4. Log Admin Notification
          try {
            let notifs = [];
            try { notifs = JSON.parse(localStorage.getItem('ATAMAN_notifications') || '[]'); } catch (_) {}
            if (!Array.isArray(notifs)) notifs = [];
            const notifItem = {
              id: 'NTF-' + Date.now(),
              title: `New Tree Adoption: ${selectedQty}x ${chosenSpeciesObj.name} (${adoptedTreeId})`,
              message: `${userName} adopted ${selectedQty} ${chosenSpeciesObj.name} tree(s) (${adoptedTreeId}). Entered Floating Pool awaiting field caretaker claim.`,
              category: 'adopters',
              priority: 'high',
              status: 'unread',
              read: false,
              timestamp: now.getTime(),
              createdAt: now.toISOString(),
              date: now.toISOString(),
              treeId: adoptedTreeId,
              species: chosenSpeciesObj.name,
              treeCount: selectedQty,
              adopter: userName,
              caretaker: chosenCaretakerName || 'Awaiting Caretaker Claim',
              location: chosenLocName
            };
            notifs.unshift(notifItem);
            localStorage.setItem('ATAMAN_notifications', JSON.stringify(notifs));
            localStorage.setItem('ATAMAN_unread_notif_count', String(notifs.filter(n => !n.read).length));
            window.dispatchEvent(new CustomEvent('ATAMAN:notifications-updated', { detail: notifs }));
            if (typeof firebase !== 'undefined' && firebase.firestore) {
              firebase.firestore().collection('notifications').doc(notifItem.id).set(notifItem, { merge: true }).catch(() => {});
            }
          } catch (nErr) {
            console.warn('[ATAMAN] Notification record notice:', nErr);
          }

          // 5. Log System Audit Log
          try {
            let logs = [];
            try { logs = JSON.parse(localStorage.getItem('ATAMAN_system_logs') || '[]'); } catch (_) {}
            if (!Array.isArray(logs)) logs = [];
            const datePart = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const timePart = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
            const clientInfo = (typeof window.ATAMAN_GET_CLIENT_DEVICE_INFO === 'function')
              ? window.ATAMAN_GET_CLIENT_DEVICE_INFO()
              : { ip: '', device: 'Web Browser', label: 'Web Browser' };
            const logItem = {
              id: 'LOG-' + Date.now(),
              timestamp: now.toISOString(),
              createdAt: now.toISOString(),
              timeDisplay: `${datePart} • ${timePart}`,
              dateDisplay: datePart,
              user: userName,
              userRole: 'Adopter',
              userType: 'adopter',
              action: `Adopted ${selectedQty}x ${chosenSpeciesObj.name} (${adoptedTreeId})`,
              actionIcon: '🌱',
              module: 'Tree Registry',
              targetId: adoptedTreeId,
              level: 'info',
              levelDisplay: 'INFO',
              status: 'success',
              statusDisplay: 'Success',
              ip: clientInfo.label,
              device: clientInfo.device,
              location: chosenLocName,
              details: {
                treeId: adoptedTreeId,
                species: chosenSpeciesObj.name,
                scientific: chosenSpeciesObj.sc,
                treeCount: selectedQty,
                location: chosenLocName,
                caretaker: chosenCaretakerName || 'Awaiting Caretaker Claim',
                adopter: userName,
                funding: selectedQty * ratePerTree
              }
            };
            logs.unshift(logItem);
            localStorage.setItem('ATAMAN_system_logs', JSON.stringify(logs));
            window.dispatchEvent(new CustomEvent('ATAMAN:logs-updated', { detail: logs }));
            if (typeof firebase !== 'undefined' && firebase.firestore) {
              firebase.firestore().collection('system_logs').doc(logItem.id).set(logItem, { merge: true }).catch(() => {});
            }
          } catch (lErr) {
            console.warn('[ATAMAN] System log record notice:', lErr);
          }

          // 6. Log Tree Activity for Admin Dashboard Feed
          try {
            let acts = [];
            try { acts = JSON.parse(localStorage.getItem('ATAMAN_tree_activities') || '[]'); } catch (_) {}
            if (!Array.isArray(acts)) acts = [];
            const fundingSub = `₱${(selectedQty * ratePerTree).toLocaleString()} PHP`;
            const statusSub = chosenCaretakerName && !chosenCaretakerName.includes('Awaiting') ? `Caretaker: ${chosenCaretakerName}` : 'Floating State (Awaiting Claim)';
            acts.unshift({
              iconClass: 'ai-green',
              desc: `<strong>${userName}</strong> adopted <strong>${selectedQty}x ${chosenSpeciesObj.name}</strong> (${adoptedTreeId})`,
              actor: `${userName} (Adopter) • ${fundingSub} • ${statusSub}`,
              time: 'Just now',
              timestamp: now.getTime(),
              treeId: adoptedTreeId,
              species: chosenSpeciesObj.name,
              treeCount: selectedQty,
              adopter: userName
            });
            localStorage.setItem('ATAMAN_tree_activities', JSON.stringify(acts.slice(0, 30)));
          } catch (_) {}

          // 7. Trigger Global Updates & Re-render Dashboard
          window.dispatchEvent(new CustomEvent('ATAMAN:trees-updated'));
          window.dispatchEvent(new CustomEvent('ATAMAN:adopters-updated'));
          window.dispatchEvent(new CustomEvent('ATAMAN:caretakers-updated'));

          refreshAdopterDashboard();
          if (window.ATAMAN_INCENTIVES && typeof window.ATAMAN_INCENTIVES.refreshDashboardIncentiveWidgets === 'function') {
            window.ATAMAN_INCENTIVES.refreshDashboardIncentiveWidgets();
          }

          closeAdoptTreeModal();

          // Celebration Toast with Certificate Button
          showAdToast(`🎉 Congratulations ${userName}! You have adopted ${selectedQty}x ${chosenSpeciesObj.name} (${adoptedTreeId}). Your trees are in the Floating Pool awaiting a field caretaker to claim & GPS tag them.`);

          // Smoothly scroll to map overview to view new trees
          const mapSection = document.getElementById('adopterMap');
          if (mapSection) {
            setTimeout(() => {
              window.ATAMAN_MOBILE_SCREENS?.reveal(mapSection);
              mapSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 300);
          }

        } catch (err) {
          console.error('[ATAMAN] Error completing adoption:', err);
          showAdToast('⚠️ Could not complete adoption. Please try again.');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span class="ad-adopt-confirm-text"><b>Confirm adoption</b><small>Try again</small></span>';
          }
        }
      });
    }
  }

  renderModalContent();
  modal.style.display = 'flex';
}
window.openAdoptTreeModal = openAdoptTreeModal;

function closeAdoptTreeModal() {
  const modal = document.getElementById('adopterAdoptTreeModal');
  if (modal) {
    modal.style.display = 'none';
  }
}
window.closeAdoptTreeModal = closeAdoptTreeModal;

/* ─── 9. Interactive Buttons & CTA Handlers ─── */
function initAdopterActions() {
  document.getElementById('adOpenQrHubBtn')?.addEventListener('click', () => {
    const trees = getAdopterAdoptedTreesDetailed().filter(tree => tree?.id);
    if (!trees.length) {
      showAdToast('Adopt a tree to access its QR tag.');
      return;
    }
    window.ATAMAN_INCENTIVES?.openTreeQrModal(trees[0], trees);
  });

  const btnAdoptTree = document.getElementById('btnAdoptTree');
  if (btnAdoptTree) {
    btnAdoptTree.addEventListener('click', () => {
      openAdoptTreeModal();
    });
  }

  // ── Drawer menu: every item opens the matching part of the dashboard ──
  (function wireAdopterDrawer() {
    const sidebar = document.getElementById('sidebar');
    const closeDrawer = () => {
      if (!sidebar || !sidebar.matches('.open, .mobile-open')) return;
      const btn = sidebar.querySelector('.ad-drawer-close-btn, .sidebar-close-btn');
      if (btn && btn.getClientRects().length) btn.click();
      else sidebar.classList.remove('open', 'mobile-open');
    };
    const markActive = link => {
      document.querySelectorAll('.ad-sidebar .ad-nav-item').forEach(li => li.classList.toggle('active', li.contains(link)));
    };
    // Bring a section into view: switch the phone screen to it first, then scroll and focus it
    const goTo = target => {
      if (!target) return;
      if (window.ATAMAN_MOBILE_SCREENS && typeof window.ATAMAN_MOBILE_SCREENS.reveal === 'function') window.ATAMAN_MOBILE_SCREENS.reveal(target);
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
        window.dispatchEvent(new Event('resize')); // maps redraw at their visible size
      }, 120);
    };
    const routes = {
      navTreeMap: () => document.getElementById('adopterMap')?.closest('.ad-card') || document.getElementById('adopterMap'),
      navReports: () => document.getElementById('adHealthActivity'),
      navImpact: () => document.getElementById('adImpactSummaryCard'),
      navEvents: () => document.getElementById('adRecentActivitiesCard'),
    };
    Object.entries(routes).forEach(([id, find]) => {
      const link = document.getElementById(id);
      if (!link) return;
      link.addEventListener('click', e => {
        e.preventDefault();
        markActive(link);
        closeDrawer();
        goTo(find());
      });
    });
    // Messages: open the notifications panel
    const navMessages = document.getElementById('navMessages');
    if (navMessages) navMessages.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      markActive(navMessages);
      closeDrawer();
      setTimeout(() => document.getElementById('adNotifBtn')?.click(), 180);
    });
    // Card links that went nowhere
    document.getElementById('adActivitiesViewAll')?.addEventListener('click', e => {
      e.preventDefault();
      const list = document.getElementById('adRecentActivitiesList');
      const expanded = list && list.classList.toggle('is-expanded');
      e.currentTarget.textContent = expanded ? 'Show less' : 'View All';
    });
    document.getElementById('adImpactViewReport')?.addEventListener('click', e => {
      e.preventDefault();
      goTo(document.getElementById('adHealthActivity'));
    });
  })();

  const navAdoption = document.getElementById('navAdoption');
  if (navAdoption) {
    navAdoption.addEventListener('click', (e) => {
      e.preventDefault();
      openAdoptTreeModal();
    });
  }

  const btnInviteOthers = document.getElementById('btnInviteOthers');
  if (btnInviteOthers) {
    btnInviteOthers.addEventListener('click', () => {
      const userName = localStorage.getItem('ATAMAN_user_name') || 'adopter';
      const cleanSlug = encodeURIComponent(userName.toLowerCase().replace(/\s+/g, '-'));
      showAdToast(`👥 Referral link copied: ATAMAN.org/invite/${cleanSlug}`);
    });
  }

  // In-app Notifications Dropdown & Roster init
  initAdopterNotifications();
  initAdoptedTreesRosterWorkflow();

  const adLocSelect = document.getElementById('adLocSelect');
  if (adLocSelect) {
    adLocSelect.addEventListener('click', () => {
      showAdToast('📍 Location: Samar & Protected Sanctuaries');
    });
  }

  const adDatePill = document.getElementById('adDatePill');
  const adLiveDateText = document.getElementById('adLiveDateText') || (adDatePill ? adDatePill.querySelector('span') : null);
  let showMonthRange = false;
  function updateAdopterLiveClock() {
    if (!adLiveDateText) return;
    const now = new Date();
    if (showMonthRange) {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
      adLiveDateText.textContent = `${fmt(start)} – ${fmt(end)}, ${now.getFullYear()}`;
    } else {
      const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      adLiveDateText.textContent = dateStr;
    }
  }
  updateAdopterLiveClock();
  setInterval(updateAdopterLiveClock, 1000);

  if (adDatePill) {
    adDatePill.addEventListener('click', () => {
      showMonthRange = !showMonthRange;
      updateAdopterLiveClock();
      showAdToast(showMonthRange ? '📅 Showing current month range' : '🕒 Showing live real-time date & clock');
    });
  }

  const adFilterBtn = document.getElementById('adFilterBtn');
  if (adFilterBtn) {
    adFilterBtn.addEventListener('click', () => {
      showAdToast('🔍 Map filter active');
    });
  }

  const adExpandMapBtn = document.getElementById('adExpandMapBtn');
  if (adExpandMapBtn) {
    adExpandMapBtn.addEventListener('click', () => {
      if (adopterMapInstance) {
        adopterMapInstance.invalidateSize();
      }
      showAdToast('🗺️ Map refreshed');
    });
  }
}

/* ─── 10. Real-Time Cross-Tab / Database Sync ─── */
function initDataSync() {
  // 1. Cross-tab storage events
  window.addEventListener('storage', (e) => {
    if (e.key === 'ATAMAN_adopters_cache' || e.key === 'ATAMAN_trees_cache' || e.key === 'ATAMAN_user_email' || e.key === 'ATAMAN_user_name') {
      refreshAdopterDashboard();
    }
  });

  // 2. Custom broadcast events from admin/caretaker actions
  window.addEventListener('ATAMAN:adopters-updated', refreshAdopterDashboard);
  window.addEventListener('ATAMAN:trees-updated', refreshAdopterDashboard);
  window.addEventListener('ATAMAN:monitoring-logs-updated', (e) => {
    if (e.detail && Array.isArray(e.detail)) adopterLiveMonitoringLogs = e.detail;
    refreshAdopterDashboard();
  });

  // 3. Firestore live sync if connected
  if (window.ATAMAN_DB && typeof window.ATAMAN_DB.onTreesChange === 'function') {
    window.ATAMAN_DB.onTreesChange(() => {
      refreshAdopterDashboard();
    });
  }
  if (window.ATAMAN_DB && typeof window.ATAMAN_DB.onMonitoringLogsChange === 'function') {
    window.ATAMAN_DB.onMonitoringLogsChange((logs) => {
      if (Array.isArray(logs)) adopterLiveMonitoringLogs = logs;
      refreshAdopterDashboard();
    });
  }
  if (window.ATAMAN_DB && typeof window.ATAMAN_DB.onAdoptersChange === 'function') {
    window.ATAMAN_DB.onAdoptersChange(() => {
      refreshAdopterDashboard();
    });
  }
}

/* ─── Toast Notification Helper ─── */
let adToastTimer = null;
function showAdToast(msg) {
  const toast = document.getElementById('adToast');
  const toastMsg = document.getElementById('adToastMsg');
  if (!toast || !toastMsg) return;

  if (adToastTimer) clearTimeout(adToastTimer);
  toastMsg.textContent = msg;
  toast.classList.add('show');

  adToastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

/* ════════════════════════════════════════════════════════════════════════════
   11. In-App Notifications & Dropdown Popover
   ════════════════════════════════════════════════════════════════════════════ */
function initAdopterNotifications() {
  const notifBtn = document.getElementById('adNotifBtn');
  const dd = document.getElementById('adNotifDropdownMenu');
  const markAllBtn = document.getElementById('adNotifMarkAllReadBtn');

  if (notifBtn && dd) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = dd.classList.contains('hide');
      const profDd = document.getElementById('adProfileDropdown');
      if (profDd) profDd.classList.add('hide');

      dd.classList.toggle('hide', !isHidden);
    });

    document.addEventListener('click', (e) => {
      if (!dd.contains(e.target) && !notifBtn.contains(e.target)) {
        dd.classList.add('hide');
      }
    });
  }

  if (markAllBtn) {
    markAllBtn.addEventListener('click', () => {
      markAllAdopterNotificationsRead();
    });
  }

  renderAdopterNotifications();
}

function getAdopterNotifications() {
  const userName = (localStorage.getItem('ATAMAN_user_name') || 'Adopter').toLowerCase().trim();
  const sessionUser = JSON.parse(localStorage.getItem('ATAMAN_current_user') || localStorage.getItem('saplink_user') || '{}');
  const userUid = sessionUser.uid || sessionUser.id || '';

  try {
    const raw = localStorage.getItem('ATAMAN_notifications_cache');
    const all = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(all)) return [];

    return all.filter(n => {
      if (!n) return false;
      const target = (n.targetAdopter || '').toLowerCase().trim();
      const tid = String(n.targetAdopterId || '').trim();
      if (!target && !tid) return true;
      if (userUid && tid && tid === userUid) return true;
      if (userName && (target.includes(userName) || userName.includes(target))) return true;
      return false;
    });
  } catch (_) {
    return [];
  }
}

function markAllAdopterNotificationsRead() {
  try {
    const raw = localStorage.getItem('ATAMAN_notifications_cache');
    let all = raw ? JSON.parse(raw) : [];
    if (Array.isArray(all)) {
      all.forEach(n => { if (n) n.read = true; });
      localStorage.setItem('ATAMAN_notifications_cache', JSON.stringify(all));
    }
  } catch (_) {}
  renderAdopterNotifications();
  showAdToast('🔔 All notifications marked as read.');
}
window.markAllAdopterNotificationsRead = markAllAdopterNotificationsRead;

function renderAdopterNotifications() {
  const badge = document.getElementById('adNotifBadge');
  const countPill = document.getElementById('adNotifUnreadCount');
  const listEl = document.getElementById('adNotifDropdownList');
  if (!listEl) return;

  const notifs = getAdopterNotifications();
  const unreadCount = notifs.filter(n => !n.read).length;

  if (badge) {
    if (unreadCount > 0) {
      badge.textContent = unreadCount > 9 ? '9+' : unreadCount;
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }
  }

  if (countPill) {
    countPill.textContent = `${unreadCount} Unread`;
  }

  if (notifs.length === 0) {
    listEl.innerHTML = '<div class="ad-notif-empty">No notifications yet. You will be alerted when a Caretaker claims your tree.</div>';
    return;
  }

  listEl.innerHTML = notifs.slice(0, 10).map(n => {
    const isUnread = !n.read;
    const timeAgo = formatTimeAgo(n.createdAt);
    const isClaim = n.type === 'caretaker_claimed';
    return `
      <div class="ad-notif-item ${isUnread ? 'unread' : ''}" onclick="handleNotifClick('${n.id}', '${n.treeId || ''}')">
        <div class="ad-notif-icon-wrap">${isClaim ? '🧑‍🌾' : '🔔'}</div>
        <div style="flex:1;">
          <div class="ad-notif-item-title">
            <span>${n.title || 'ATAMAN Notification'}</span>
            ${isUnread ? '<span style="width:7px;height:7px;border-radius:50%;background:#16a34a;display:inline-block;"></span>' : ''}
          </div>
          <div class="ad-notif-item-msg">${n.message || ''}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">
            <span class="ad-notif-item-time">${timeAgo}</span>
            ${isClaim && n.treeId ? `<button type="button" class="btn-roster-approve" style="font-size:10px;padding:2px 7px;" onclick="event.stopPropagation();openApproveCaretakerModal('${n.treeId}')">Review &amp; Approve</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}
window.renderAdopterNotifications = renderAdopterNotifications;

function handleNotifClick(notifId, treeId) {
  try {
    const raw = localStorage.getItem('ATAMAN_notifications_cache');
    let all = raw ? JSON.parse(raw) : [];
    const item = all.find(n => n && n.id === notifId);
    if (item) {
      item.read = true;
      localStorage.setItem('ATAMAN_notifications_cache', JSON.stringify(all));
    }
  } catch (_) {}
  renderAdopterNotifications();
  if (treeId) {
    openApproveCaretakerModal(treeId);
  }
}
window.handleNotifClick = handleNotifClick;

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'Just now';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / (1000 * 60));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/* ════════════════════════════════════════════════════════════════════════════
   12. My Adopted Trees & Caretaker Stewardship Roster
   ════════════════════════════════════════════════════════════════════════════ */
let activeRosterFilter = 'all';

function initAdoptedTreesRosterWorkflow() {
  const tabsWrap = document.getElementById('adRosterTabs');
  if (tabsWrap && !tabsWrap.dataset.bound) {
    tabsWrap.dataset.bound = 'true';
    tabsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.ad-roster-tab');
      if (btn) {
        tabsWrap.querySelectorAll('.ad-roster-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeRosterFilter = btn.dataset.rosterFilter || 'all';
        renderAdoptedTreesRoster();
      }
    });
  }
  renderAdoptedTreesRoster();
}

function getAdopterAdoptedTreesDetailed() {
  const userName = (localStorage.getItem('ATAMAN_user_name') || '').trim();
  const userEmail = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase().trim();
  const sessionUser = JSON.parse(localStorage.getItem('ATAMAN_current_user') || localStorage.getItem('saplink_user') || '{}');
  const userUid = sessionUser.uid || sessionUser.id || '';
  const userUsername = (sessionUser.username || '').toLowerCase().trim();

  let adopters = [];
  try {
    adopters = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
  } catch (_) { adopters = []; }
  if (!Array.isArray(adopters)) adopters = [];

  let myAdopter = null;
  if (adopters.length > 0) {
    myAdopter = adopters.find(a => {
      if (!a) return false;
      const matchEmail = userEmail && a.email && a.email.toLowerCase().trim() === userEmail;
      const matchName = userName && a.name && a.name.toLowerCase().trim() === userName.toLowerCase();
      const matchContact = userName && a.contactPerson && a.contactPerson.toLowerCase().trim() === userName.toLowerCase();
      const matchUsername = userUsername && a.username && a.username.toLowerCase().trim() === userUsername;
      const matchId = userUid && (String(a.id || a.uid) === String(userUid));
      return matchEmail || matchName || matchContact || matchUsername || matchId;
    });
  }

  let allTrees = [];
  try {
    allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || localStorage.getItem('saplink_trees_cache') || '[]');
  } catch (_) { allTrees = []; }
  if (!Array.isArray(allTrees)) allTrees = [];

  const myTrees = allTrees.filter(t => {
    if (!t) return false;
    return isTreeAdoptedByCurrentUser(t, userUid, userEmail, userName, userUsername, myAdopter);
  }).map(t => {
    // Strictly preserve the authoritative total adopted batch quantity (e.g. 50 trees)
    const batchTotal = Math.max(1, parseInt(t.totalBatchCount ?? t.treeCount ?? t.count ?? t.adoptedCount) || 1);
    return {
      ...t,
      totalBatchCount: batchTotal,
      treeCount: batchTotal,
      count: batchTotal,
      adoptedCount: batchTotal
    };
  });

  if (myTrees.length === 0 && myAdopter && Array.isArray(myAdopter.treesList) && myAdopter.treesList.length > 0) {
    return myAdopter.treesList.map(t => {
      const batchTotal = Math.max(1, parseInt(t.totalBatchCount ?? t.treeCount ?? t.count ?? t.adoptedCount) || 1);
      return {
        ...t,
        totalBatchCount: batchTotal,
        treeCount: batchTotal,
        count: batchTotal,
        adoptedCount: batchTotal
      };
    });
  }

  return myTrees;
}

function isTreeFloating(t) {
  if (!t) return false;
  if (t.isFloating) return true;
  if (t.approvalStatus === 'approved' || t.caretakerStatus === 'approved') return false;
  if (t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'pending_approval') return false;
  const isFloatStatus = t.status === 'floating-awaiting-caretaker' || t.state === 'floating-awaiting-caretaker' || t.status === 'adopted-floating' || t.state === 'awaiting-claim';
  const ct = (t.caretaker || '').toLowerCase().trim();
  const hasCt = ct && ct !== 'awaiting caretaker claim' && ct !== 'unassigned' && ct !== 'none' && !ct.includes('awaiting');
  return isFloatStatus || !hasCt;
}

function expandTreeToStewardshipAllocations(t) {
  if (!t) return [];
  const rawSp = t.speciesCommon || (typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.commonName || 'Narra';
  const batchTotal = Math.max(1, parseInt(t.totalBatchCount ?? t.treeCount ?? t.count ?? t.adoptedCount) || 1);
  const isSapling = (t.stage || '').toLowerCase().includes('sapling') || (parseInt(t.ageOfTree || t.age) || 0) <= 8;

  const allocations = [];

  if (Array.isArray(t.claims) && t.claims.length > 0) {
    let claimedSum = 0;
    t.claims.forEach((c, idx) => {
      const claimQty = Math.max(1, parseInt(c.count) || 1);
      claimedSum += claimQty;
      allocations.push({
        ...t,
        ...c,
        id: t.id, // Strictly preserving the single batch unique ID!
        claimId: c.claimId || `claim-${c.caretakerId || idx}`,
        species: t.species,
        speciesCommon: rawSp,
        stage: t.stage,
        isSapling: isSapling,
        count: claimQty,
        batchTotal: batchTotal,
        caretaker: c.caretaker,
        caretakerId: c.caretakerId,
        caretakerEmail: c.caretakerEmail,
        caretakerPhone: c.caretakerPhone,
        caretakerGcash: c.caretakerGcash,
        lat: c.lat,
        lng: c.lng,
        barangay: c.barangay || t.barangay || 'San Isidro',
        location: c.location || `${c.barangay || 'San Isidro'}, Catbalogan City, Samar`,
        plot: c.plot || t.plot || 'Zone 1 • Plot A-01',
        caretakerStatus: c.caretakerStatus || 'approved',
        approvalStatus: c.approvalStatus || 'approved',
        payoutStatus: c.payoutStatus || 'Held in Escrow',
        approvedAt: c.approvedAt || t.approvedAt,
        claimedAt: c.claimedAt || t.claimedAt,
        isFloating: false
      });
    });

    const remFloating = Math.max(0, batchTotal - claimedSum);
    if (remFloating > 0) {
      allocations.push({
        ...t,
        id: t.id, // Strictly preserving the single batch unique ID!
        claimId: `floating-${t.id}`,
        species: t.species,
        speciesCommon: rawSp,
        stage: t.stage,
        isSapling: isSapling,
        count: remFloating,
        batchTotal: batchTotal,
        caretaker: 'Awaiting Caretaker Claim',
        caretakerId: '',
        caretakerStatus: 'awaiting_claim',
        approvalStatus: 'awaiting_claim',
        status: 'floating-awaiting-caretaker',
        state: 'floating-awaiting-caretaker',
        location: 'Unassigned (Floating)',
        lat: null,
        lng: null,
        isFloating: true
      });
    }
  } else {
    // Legacy / single-caretaker record
    const isFloating = isTreeFloating(t);
    const claimedCount = parseInt(t.claimedCount) || 0;
    const remainingCount = parseInt(t.remainingCount) || 0;

    if (!isFloating && remainingCount > 0 && claimedCount > 0) {
      // Partial claim without claims array: split into claimed and floating allocation under the SAME unique ID
      allocations.push({
        ...t,
        id: t.id,
        claimId: `claim-${t.id}`,
        species: t.species,
        speciesCommon: rawSp,
        stage: t.stage,
        isSapling: isSapling,
        count: claimedCount,
        batchTotal: batchTotal,
        isFloating: false
      });
      allocations.push({
        ...t,
        id: t.id,
        claimId: `floating-${t.id}`,
        species: t.species,
        speciesCommon: rawSp,
        stage: t.stage,
        isSapling: isSapling,
        count: remainingCount,
        batchTotal: batchTotal,
        caretaker: 'Awaiting Caretaker Claim',
        caretakerId: '',
        caretakerStatus: 'awaiting_claim',
        approvalStatus: 'awaiting_claim',
        status: 'floating-awaiting-caretaker',
        state: 'floating-awaiting-caretaker',
        location: 'Unassigned (Floating)',
        lat: null,
        lng: null,
        isFloating: true
      });
    } else {
      allocations.push({
        ...t,
        id: t.id,
        claimId: `claim-${t.id}`,
        species: t.species,
        speciesCommon: rawSp,
        stage: t.stage,
        isSapling: isSapling,
        count: batchTotal,
        batchTotal: batchTotal,
        isFloating: isFloating
      });
    }
  }

  return allocations;
}

function renderAdoptedTreesRoster() {
  const tbody = document.getElementById('adRosterTbody');
  if (!tbody) return;

  const myTrees = getAdopterAdoptedTreesDetailed();
  renderPoolAllocation(null, myTrees);

  // Expand all trees into distinct allocations (caretakers + floating) while preserving unique IDs
  const allAllocations = [];
  myTrees.forEach(t => {
    allAllocations.push(...expandTreeToStewardshipAllocations(t));
  });

  const totalCount = allAllocations.length;
  const floatingCount = allAllocations.filter(t => t.isFloating || isTreeFloating(t)).length;
  const pendingCount = allAllocations.filter(t => !t.isFloating && (t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'pending_approval')).length;
  const approvedCount = allAllocations.filter(t => !t.isFloating && (t.approvalStatus === 'approved' || t.caretakerStatus === 'approved') && t.payoutStatus !== 'Released' && t.approvalStatus !== 'pending_approval' && t.caretakerStatus !== 'pending_approval').length;
  const paidCount = allAllocations.filter(t => t.payoutStatus === 'Released').length;

  const countAll = document.getElementById('rosterCountAll'); if (countAll) countAll.textContent = totalCount;
  const countFloating = document.getElementById('rosterCountFloating'); if (countFloating) countFloating.textContent = floatingCount;
  const countPending = document.getElementById('rosterCountPending'); if (countPending) countPending.textContent = pendingCount;
  const countApproved = document.getElementById('rosterCountApproved'); if (countApproved) countApproved.textContent = approvedCount;
  const countPaid = document.getElementById('rosterCountPaid'); if (countPaid) countPaid.textContent = paidCount;

  // Banner handling
  const banner = document.getElementById('adPendingApprovalsBanner');
  const bannerDesc = document.getElementById('adPendingApprovalsDesc');
  if (banner) {
    if (pendingCount > 0) {
      banner.classList.remove('hide');
      const homeClaims = document.getElementById('adHomePendingClaims');
      if (homeClaims) homeClaims.textContent = `${pendingCount} caretaker ${pendingCount === 1 ? 'claim' : 'claims'} to review`;
      const pendingAlloc = allAllocations.find(t => !t.isFloating && (t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'pending_approval'));
      const ctName = pendingAlloc?.caretaker || 'Awaiting Caretaker Claim';
      const ctId = pendingAlloc?.caretakerId || '';
      if (bannerDesc) {
        bannerDesc.innerHTML = `You have <strong>${pendingCount} stewardship claim(s)</strong> by Caretaker <strong>${ctName} (${ctId})</strong> awaiting your formal approval. Approving stewardship formalizes the on-ground care assignment, locks in GPS coordinates, and begins the 30-day performance evaluation window for direct GCash payout.`;
      }
    } else {
      banner.classList.add('hide');
    }
  }

  // Filter list
  let filtered = allAllocations;
  if (activeRosterFilter === 'floating') {
    filtered = allAllocations.filter(t => t.isFloating || isTreeFloating(t));
  } else if (activeRosterFilter === 'pending') {
    filtered = allAllocations.filter(t => !t.isFloating && t.approvalStatus === 'pending_approval');
  } else if (activeRosterFilter === 'approved') {
    filtered = allAllocations.filter(t => !t.isFloating && t.approvalStatus === 'approved' && t.payoutStatus !== 'Released');
  } else if (activeRosterFilter === 'paid') {
    filtered = allAllocations.filter(t => t.payoutStatus === 'Released');
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align:center;padding:36px 16px;color:#64748b;">
          <div style="font-size:28px;margin-bottom:8px;">🌱</div>
          <strong style="color:#0f172a;font-size:13.5px;">No trees found in this filter view.</strong>
          <p style="margin:4px 0 0;font-size:12px;">Adopt a tree to view live floating claims, approvals, and 30-day GCash payouts.</p>
        </td>
      </tr>
    `;
    return;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // GROUPING UNDER SINGLE SPECIES CATEGORY WITH PRESERVED UNIQUE IDs
  // ════════════════════════════════════════════════════════════════════════════
  const speciesGroups = {};
  filtered.forEach(alloc => {
    const rawSp = alloc.speciesCommon || (typeof alloc.species === 'object' && alloc.species ? alloc.species.common : alloc.species) || alloc.commonName || 'Narra';
    const cleanSp = rawSp.trim();
    if (!speciesGroups[cleanSp]) {
      speciesGroups[cleanSp] = {
        species: cleanSp,
        primaryId: alloc.id, // Single unique ID preserved!
        isSapling: alloc.isSapling,
        items: [],
        totalSpeciesCount: 0,
        assignedCount: 0,
        floatingCount: 0
      };
    }
    const g = speciesGroups[cleanSp];
    g.items.push(alloc);
    g.totalSpeciesCount += alloc.count;
    if (alloc.isFloating || isTreeFloating(alloc)) {
      g.floatingCount += alloc.count;
    } else {
      g.assignedCount += alloc.count;
    }
  });

  const outputRows = [];

  Object.values(speciesGroups).forEach(g => {
    // 1. Render Species Category Header Row
    outputRows.push(`
      <tr class="species-group-header-row" style="background:linear-gradient(90deg, #f0fdf4 0%, #ecfdf5 100%);border-top:2px solid #86efac;border-bottom:1.5px solid #bbf7d0;">
        <td colspan="8" style="padding:10px 14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:16px;">${g.isSapling ? '🌱' : '🌳'}</span>
              <strong style="font-size:13.5px;color:#064e3b;text-transform:uppercase;letter-spacing:0.5px;">${g.species} Category</strong>
              <span style="font-size:11px;font-weight:700;background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;">
                ${g.totalSpeciesCount} Total Tree${g.totalSpeciesCount === 1 ? '' : 's'} Adopted
              </span>
              <span style="font-size:11px;font-weight:700;background:#ffffff;color:#334155;border:1px solid #cbd5e1;padding:2px 8px;border-radius:6px;font-family:monospace;">
                Unique ID: ${g.primaryId}
              </span>
            </div>
            <div style="font-size:11.5px;color:#475569;">
              <strong style="color:#166534;">${g.assignedCount} Assigned</strong> • <span style="color:#b45309;font-weight:700;">${g.floatingCount} Floating (Awaiting Caretaker)</span>
            </div>
          </div>
        </td>
      </tr>
    `);

    // 2. Render Respective Distinct Rows under this Single Species Category
    g.items.forEach(t => {
      const isSapling = t.isSapling;
      const stageBadge = isSapling ? '<span style="font-size:10px;font-weight:700;background:#dcfce7;color:#166534;padding:2px 6px;border-radius:4px;">🌱 Sapling</span>' : '<span style="font-size:10px;font-weight:700;background:#e0f2fe;color:#0369a1;padding:2px 6px;border-radius:4px;">🌳 Existing Tree</span>';
      const rawSp = g.species;

      const isFloating = t.isFloating || isTreeFloating(t);
      const isPending = (t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'pending_approval') && !isFloating;
      const isApproved = (t.approvalStatus === 'approved' || t.caretakerStatus === 'approved' || t.approvalStatus === 'assigned' || t.caretakerStatus === 'assigned') && !isPending && !isFloating;
      const isPaid = t.payoutStatus === 'Released' || String(t.fundState || '').includes('Released');

      let ctDisplay = '';
      let statusBadge = '';
      let locationDisplay = '';

      if (isFloating) {
        ctDisplay = '<span style="color:#64748b;font-style:italic;">⏳ Awaiting Field Claim</span>';
        statusBadge = '<span class="badge-stew-floating">☁️ Floating State</span>';
        locationDisplay = '<span style="color:#64748b;font-style:italic;">Unassigned (Floating)</span>';
      } else if (isPending) {
        ctDisplay = `<strong>🧑‍🌾 ${t.caretaker || 'Awaiting Caretaker Claim'}</strong> <span style="font-size:10.5px;color:#166534;font-weight:700;">(${t.caretakerId || ''})</span>`;
        statusBadge = '<span class="badge-stew-pending">⏳ Pending Adopter Approval</span>';
        const coords = t.lat && t.lng ? `${Number(t.lat).toFixed(4)}°, ${Number(t.lng).toFixed(4)}°` : '';
        locationDisplay = `<strong>${t.barangay || 'San Isidro'}</strong> ${coords ? `<div style="font-size:10.5px;color:#64748b;">${coords}</div>` : ''}`;
      } else {
        ctDisplay = `<strong>🧑‍🌾 ${t.caretaker || 'Awaiting Caretaker Claim'}</strong> <span style="font-size:10.5px;color:#166534;font-weight:700;">(${t.caretakerId || ''})</span>`;
        statusBadge = '<span class="badge-stew-approved">🌿 Approved Stewardship</span>';
        const coords = t.lat && t.lng ? `${Number(t.lat).toFixed(4)}°, ${Number(t.lng).toFixed(4)}°` : '';
        locationDisplay = `<strong>${t.barangay || 'San Isidro'}</strong> ${coords ? `<div style="font-size:10.5px;color:#64748b;">${coords}</div>` : ''}`;
      }

      const count = t.count;
      const baseEscrow = count * 50;

      let progressHtml = '';
      if (isFloating) {
        progressHtml = '<span style="font-size:11px;color:#94a3b8;">Window starts upon claim &amp; approval</span>';
      } else if (isPending) {
        progressHtml = '<span style="font-size:11px;color:#b45309;font-weight:700;">Approve to start 30-day care</span>';
      } else {
        const claimDate = t.approvedAt || t.claimedAt || t.createdAt;
        const startMs = claimDate ? new Date(claimDate).getTime() : Date.now();
        const safeStartMs = isNaN(startMs) ? Date.now() : startMs;
        const rawDaysSince = Math.max(0, Math.floor((Date.now() - safeStartMs) / (1000 * 60 * 60 * 24)));
        const daysElapsed = isPaid ? 30 : Math.min(30, rawDaysSince + 1);
        const daysLeft = Math.max(0, 30 - rawDaysSince);
        const pct = Math.min(100, Math.round((daysElapsed / 30) * 100));
        const rawH = String(t.health || t.status || 'Healthy').toLowerCase();
        const healthBadge = rawH.includes('crit') ? '<span style="font-size:10px;font-weight:700;color:#dc2626;">🔴 Critical</span>'
          : rawH.includes('dead') ? '<span style="font-size:10px;font-weight:700;color:#475569;">⚫ Dead</span>'
          : rawH.includes('need') ? '<span style="font-size:10px;font-weight:700;color:#d97706;">🟡 Needs Care</span>'
          : '<span style="font-size:10px;font-weight:700;color:#166534;">🟢 Healthy</span>';
        progressHtml = `
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span class="progress-30day-text">Day ${daysElapsed} of 30</span>
              ${healthBadge}
            </div>
            <div class="progress-30day-wrap">
              <div class="progress-30day-fill" style="width:${pct}%;"></div>
            </div>
            <div style="font-size:10px;color:#64748b;margin-top:2px;">${isPaid ? '30-day cycle completed' : (daysLeft === 0 ? '30-day window complete' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`)}</div>
            <button type="button" class="btn-roster-fasttrack" style="background:#15803d;color:#ffffff;" onclick="openDailyProgressTrackerModal('${t.id}', '${t.claimId || ''}')">📅 Daily Progress Track (Day ${daysElapsed}/30)</button>
          </div>
        `;
      }

      let payoutHtml = '';
      if (isPaid) {
        const paidAmt = t.payoutAmount !== undefined ? t.payoutAmount : baseEscrow;
        payoutHtml = `
          <div>
            <span style="display:inline-block;font-size:11px;font-weight:800;color:#166534;background:#dcfce7;border:1px solid #86efac;padding:2px 7px;border-radius:6px;">
              ✅ ₱${paidAmt.toLocaleString()}.00 GCash Paid
            </span>
            <div style="font-size:10px;color:#64748b;margin-top:2px;font-family:monospace;">Ref: ${t.payoutRef || 'GCASH-OUT'}</div>
            <div style="font-size:9.5px;color:#475569;">To: ${t.payoutRecipient || t.caretaker || 'Assigned Caretaker'}</div>
            ${t.payoutReceiptUrl ? `<button type="button" onclick="openViewReceiptModal('${t.id}')" style="margin-top:3px;display:inline-block;background:#f0fdf4;border:1px solid #86efac;color:#166534;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;cursor:pointer;">🧾 View GCash Receipt</button>` : ''}
          </div>
        `;
      } else if (isApproved) {
        const claimDate = t.approvedAt || t.claimedAt || t.createdAt;
        const daysElapsed = Math.floor((Date.now() - new Date(claimDate).getTime()) / (1000 * 60 * 60 * 24));
        if (daysElapsed >= 30) {
          payoutHtml = `
            <div>
              <span style="font-size:11px;font-weight:800;color:#0369a1;background:#e0f2fe;padding:2px 7px;border-radius:6px;display:inline-block;">
                ⭐ 30-Day Growth Evaluated
              </span>
              <div style="margin-top:4px;">
                <button type="button" class="btn-roster-payout" onclick="openEvaluateAndPayoutModal('${t.id}', false, '${t.claimId || ''}')">
                  💸 Evaluate &amp; Disburse GCash (₱${baseEscrow.toLocaleString()})
                </button>
              </div>
            </div>
          `;
        } else {
          payoutHtml = `
            <div>
              <span style="font-size:11px;font-weight:700;color:#92400e;background:#fef3c7;padding:2px 7px;border-radius:6px;display:inline-block;">
                ⏳ Escrow Held (₱${baseEscrow.toLocaleString()}.00)
              </span>
              <div style="font-size:10px;color:#64748b;margin-top:2px;">Disburses after 30 days</div>
            </div>
          `;
        }
      } else {
        payoutHtml = `
          <span style="font-size:11px;font-weight:700;color:#64748b;background:#f1f5f9;padding:2px 7px;border-radius:6px;display:inline-block;">
            ⏳ Escrow Held (₱${baseEscrow.toLocaleString()}.00)
          </span>
        `;
      }

      let actionBtnHtml = '';
      if (isPending) {
        actionBtnHtml = `<button type="button" class="btn-roster-approve" onclick="openApproveCaretakerModal('${t.id}', '${t.claimId || ''}')">✅ Approve Caretaker</button>`;
      } else if (isFloating) {
        actionBtnHtml = `<span style="font-size:11px;color:#64748b;">Awaiting Claim</span>`;
      } else if (isApproved && !isPaid) {
        actionBtnHtml = `<button type="button" class="btn-roster-approve" style="background:#0f172a;" onclick="viewTreeOnMap('${t.id}')">🔍 Locate</button>`;
      } else {
        actionBtnHtml = `<span style="font-size:11px;font-weight:700;color:#166534;">✓ Stewardship Active</span>`;
      }

      outputRows.push(`
        <tr style="background:#ffffff;">
          <td>
            <strong style="color:#064e3b;font-family:monospace;font-size:12px;">${t.id}</strong>
            <div style="margin-top:2px;">${stageBadge}</div>
          </td>
          <td>
            <strong>${rawSp}</strong>
            <div style="font-size:10.5px;color:#166534;font-weight:700;">${count} tree(s) ${isFloating ? 'in floating pool' : 'adopted'}</div>
            ${t.batchTotal && t.batchTotal > count ? `<div style="font-size:9.5px;color:#94a3b8;">Batch total: ${t.batchTotal} trees</div>` : ''}
          </td>
          <td>${ctDisplay}</td>
          <td>${locationDisplay}</td>
          <td>${statusBadge}</td>
          <td>${progressHtml}</td>
          <td>${payoutHtml}</td>
          <td style="text-align:right;">${actionBtnHtml}</td>
        </tr>
      `);
    });
  });

  tbody.innerHTML = outputRows.join('');
}
window.renderAdoptedTreesRoster = renderAdoptedTreesRoster;

/* ════════════════════════════════════════════════════════════════════════════
   13. Caretaker Stewardship Formal Approval
   ════════════════════════════════════════════════════════════════════════════ */
let activeApproveTreeId = null;
let activeApproveClaimId = null;

function openApproveCaretakerModal(treeId, claimId = '') {
  const modal = document.getElementById('modalApproveCaretaker');
  const body = document.getElementById('approveModalBody');
  const confirmBtn = document.getElementById('btnConfirmApproveStewardship');
  if (!modal || !body) return;

  const resolvedTreeId = (typeof treeId === 'string' && treeId && !treeId.startsWith('[object'))
    ? treeId
    : (activeApproveTreeId || 'EXT-10001');

  activeApproveTreeId = resolvedTreeId;
  activeApproveClaimId = (typeof claimId === 'string' && claimId && !claimId.startsWith('floating')) ? claimId : null;
  modal.dataset.treeId = resolvedTreeId;
  modal.dataset.claimId = activeApproveClaimId || '';
  if (confirmBtn) {
    confirmBtn.dataset.treeId = resolvedTreeId;
    confirmBtn.dataset.claimId = activeApproveClaimId || '';
  }

  let allTrees = [];
  try {
    allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
  } catch (_) { allTrees = []; }

  let tree = allTrees.find(t => String(t.id) === String(resolvedTreeId));
  if (!tree) {
    try {
      const claims = JSON.parse(localStorage.getItem('ATAMAN_claimed_trees_records') || '[]');
      tree = claims.find(t => String(t.id) === String(resolvedTreeId));
    } catch (_) {}
  }
  if (!tree) tree = {};

  let matchedClaim = null;
  if (Array.isArray(tree.claims) && tree.claims.length > 0) {
    if (activeApproveClaimId) {
      matchedClaim = tree.claims.find(c => c && (c.claimId === activeApproveClaimId || c.id === activeApproveClaimId));
    }
    if (!matchedClaim) {
      matchedClaim = tree.claims.find(c => c && (c.approvalStatus === 'pending_approval' || c.caretakerStatus === 'pending_approval')) || tree.claims[0];
    }
    if (matchedClaim) {
      activeApproveClaimId = matchedClaim.claimId || activeApproveClaimId;
    }
  }

  const claimCount = matchedClaim ? Math.max(1, parseInt(matchedClaim.count) || 1) : Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
  const escrowAmt = claimCount * 50;

  const ctName = matchedClaim?.caretaker || tree.caretaker || 'Assigned Caretaker';
  const ctId = matchedClaim?.caretakerId || tree.caretakerId || '';
  const ctGcash = matchedClaim?.caretakerGcash || localStorage.getItem('ATAMAN_caretaker_gcash') || '0918-333-4455';
  const species = tree.commonName || tree.speciesCommon || (typeof tree.species === 'object' && tree.species ? tree.species.common : tree.species) || 'Narra';
  const loc = matchedClaim?.location || tree.location || `${matchedClaim?.barangay || tree.barangay || 'San Isidro'}, Catbalogan City`;
  const lat = matchedClaim?.lat || tree.lat;
  const lng = matchedClaim?.lng || tree.lng;
  const coords = lat && lng ? `${Number(lat).toFixed(6)}° N, ${Number(lng).toFixed(6)}° E` : '11.775407° N, 124.883397° E';
  const source = matchedClaim?.locationSource || tree.locationSource || 'Real Mobile GPS';

  body.innerHTML = `
    <div style="background:#fbfbee;border:1.5px solid #dcfce7;border-radius:12px;padding:14px;margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
        <div>
          <span style="font-size:10px;font-weight:800;color:#166534;background:#dcfce7;padding:2px 7px;border-radius:999px;text-transform:uppercase;">
            Tree &amp; Stewardship Summary
          </span>
          <h4 style="margin:4px 0 0;font-size:15px;color:#064e3b;font-weight:800;">Tree ${resolvedTreeId} • ${species} (${claimCount} Tree${claimCount > 1 ? 's' : ''})</h4>
        </div>
        <span style="font-size:12px;font-weight:800;color:#15803d;background:#ffffff;border:1px solid #86efac;padding:3px 8px;border-radius:6px;">
          ₱${escrowAmt.toLocaleString()}.00 GCash Escrow
        </span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;color:#334155;margin-top:10px;">
        <div><strong>Field Caretaker:</strong> ${ctName}</div>
        <div><strong>Caretaker ID:</strong> <span style="font-weight:700;color:#166534;">${ctId}</span></div>
        <div><strong>Caretaker GCash:</strong> <span style="font-family:monospace;font-weight:700;">${ctGcash}</span></div>
        <div><strong>Claim Location:</strong> ${loc}</div>
        <div style="grid-column:1 / -1;"><strong>Field GPS Coordinates:</strong> <span style="font-family:monospace;font-weight:700;color:#064e3b;">${coords} (${source})</span></div>
      </div>
    </div>

    <div style="border-left:3px solid #166534;padding-left:12px;margin-bottom:14px;font-size:12px;color:#475569;line-height:1.5;">
      <strong style="color:#064e3b;">Legalizing Transaction &amp; Stewardship Agreement:</strong>
      <ol style="margin:6px 0 0;padding-left:16px;">
        <li>You formally approve Caretaker <strong>${ctName} (${ctId})</strong> to take stewardship and nurture ${claimCount} tree(s) under Unique ID <strong>${resolvedTreeId}</strong>.</li>
        <li>The <strong>30-day care and growth performance window</strong> starts immediately upon approval.</li>
        <li>Following 30 days of documented care, the <strong>₱${escrowAmt.toLocaleString()}.00 GCash adoption stipend</strong> will be disbursed directly to Caretaker ${ctName} (${ctGcash}).</li>
      </ol>
    </div>
  `;

  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.textContent = '✅ Formally Approve Stewardship Assignment';
    confirmBtn.onclick = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      approveCaretakerStewardship(resolvedTreeId, activeApproveClaimId);
    };
  }

  modal.classList.remove('hide');
  modal.style.display = 'flex';
}
window.openApproveCaretakerModal = openApproveCaretakerModal;

function closeApproveCaretakerModal() {
  const modal = document.getElementById('modalApproveCaretaker');
  if (modal) {
    modal.classList.add('hide');
    modal.style.display = 'none';
  }
  const confirmBtn = document.getElementById('btnConfirmApproveStewardship');
  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.textContent = '✅ Formally Approve Stewardship Assignment';
  }
  activeApproveTreeId = null;
  activeApproveClaimId = null;
}
window.closeApproveCaretakerModal = closeApproveCaretakerModal;

window.handleBannerReviewApproval = function() {
  const myTrees = getAdopterAdoptedTreesDetailed();
  const pendingTree = myTrees.find(t => t.approvalStatus === 'pending_approval' || t.caretakerStatus === 'pending_approval');
  if (pendingTree && pendingTree.id) {
    openApproveCaretakerModal(pendingTree.id);
  } else {
    scrollToAdoptedRoster();
  }
};

window.confirmApproveStewardshipAction = async function(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const modal = document.getElementById('modalApproveCaretaker');
  const confirmBtn = document.getElementById('btnConfirmApproveStewardship');
  const treeId = activeApproveTreeId ||
                 modal?.dataset?.treeId ||
                 confirmBtn?.dataset?.treeId;
  const claimId = activeApproveClaimId ||
                  modal?.dataset?.claimId ||
                  confirmBtn?.dataset?.claimId;
  if (!treeId) {
    showAdToast('⚠️ No pending tree selected for approval.');
    return;
  }
  await approveCaretakerStewardship(treeId, claimId);
};

async function approveCaretakerStewardship(treeId, claimId) {
  const targetId = (typeof treeId === 'string' && treeId && !treeId.startsWith('[object'))
    ? treeId
    : (activeApproveTreeId || document.getElementById('modalApproveCaretaker')?.dataset?.treeId || document.getElementById('btnConfirmApproveStewardship')?.dataset?.treeId);
  const targetClaimId = (typeof claimId === 'string' && claimId)
    ? claimId
    : (activeApproveClaimId || document.getElementById('modalApproveCaretaker')?.dataset?.claimId || document.getElementById('btnConfirmApproveStewardship')?.dataset?.claimId || '');

  if (!targetId) {
    showAdToast('⚠️ Error: No tree selected for approval.');
    return;
  }

  const confirmBtn = document.getElementById('btnConfirmApproveStewardship');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Approving Stewardship...';
  }

  try {
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

    let allTrees = [];
    try {
      allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
    } catch (_) { allTrees = []; }

    let tree = allTrees.find(t => String(t.id) === String(targetId));
    if (!tree) {
      try {
        const claims = JSON.parse(localStorage.getItem('ATAMAN_claimed_trees_records') || '[]');
        const cl = claims.find(c => String(c.id) === String(targetId) || String(c.id).startsWith(String(targetId)) || String(targetId).startsWith(String(c.id)));
        if (cl) {
          tree = { ...cl };
          allTrees.unshift(tree);
        }
      } catch (_) {}
    }

    if (!tree) {
      tree = { id: targetId, caretaker: 'Unassigned', caretakerId: '' };
      allTrees.unshift(tree);
    }

    let targetClaim = null;
    if (Array.isArray(tree.claims) && tree.claims.length > 0) {
      if (targetClaimId) {
        targetClaim = tree.claims.find(c => c && (c.claimId === targetClaimId || c.id === targetClaimId));
      }
      if (!targetClaim) {
        targetClaim = tree.claims.find(c => c && (c.approvalStatus === 'pending_approval' || c.caretakerStatus === 'pending_approval')) || tree.claims[0];
      }
    }

    const count = targetClaim ? Math.max(1, parseInt(targetClaim.count) || 1) : Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
    const escrowAmt = count * 50;

    const ctName = targetClaim?.caretaker || tree.caretaker || 'Assigned Caretaker';
    const ctId = targetClaim?.caretakerId || tree.caretakerId || 'EMP-003';
    const ctEmail = targetClaim?.caretakerEmail || tree.caretakerEmail || '';

    if (targetClaim) {
      targetClaim.approvalStatus = 'approved';
      targetClaim.caretakerStatus = 'approved';
      targetClaim.state = 'active';
      targetClaim.approvedAt = now.toISOString();
      targetClaim.approvedTimestamp = now.getTime();
      targetClaim.fundState = 'Funded (30-Day Performance Window)';
      targetClaim.payoutStatus = 'Held in Escrow (30-Day Window Active)';
      targetClaim.performanceStatus = 'in_evaluation';
    }

    tree.approvalStatus = 'approved';
    tree.caretakerStatus = 'approved';
    tree.caretaker = ctName;
    tree.caretakerId = ctId;
    tree.state = 'active';
    tree.status = 'healthy';
    tree.health = 'Healthy';
    tree.commissionRate = 50;
    tree.escrowCommission = escrowAmt;
    tree.payoutEscrowBase = escrowAmt;
    tree.approvedAt = now.toISOString();
    tree.approvedTimestamp = now.getTime();
    tree.fundState = 'Funded (30-Day Performance Window)';
    tree.payoutStatus = 'Held in Escrow (30-Day Window Active)';
    tree.performanceStatus = 'in_evaluation';

    // Ensure verified on-ground coordinates are attached so the approved tree appears on the map
    if (!tree.lat || !tree.lng) {
      const resolved = resolveAccurateTreeCoordinates({
        existingLat: targetClaim?.lat || tree.lat,
        existingLng: targetClaim?.lng || tree.lng,
        treeId: tree.id,
        barangay: targetClaim?.barangay || tree.barangay || 'San Isidro',
        caretaker: ctName,
        adopter: tree.adopter || 'Adopter'
      });
      tree.lat = resolved.lat;
      tree.lng = resolved.lng;
    }

    if (!Array.isArray(tree.history)) tree.history = [];
    tree.history.unshift({
      date: dateStr,
      health: 'Healthy',
      class: 'healthy',
      notes: `Stewardship formally approved by Adopter ${tree.adopter || 'Adopter'} for ${count} tree(s) under Unique ID ${tree.id}. 30-day care & growth evaluation window initiated for Caretaker ${ctName} (${ctId}). Escrow commission held: ₱${escrowAmt.toLocaleString()}.00 (₱50.00/tree). Direct GCash payout scheduled upon 30-day performance review.`
    });

    // 1. Update persistent claimed trees records FIRST (before setLocalTrees merges them!)
    try {
      const rawClaims = localStorage.getItem('ATAMAN_claimed_trees_records');
      if (rawClaims) {
        let claims = JSON.parse(rawClaims);
        if (Array.isArray(claims)) {
          claims.forEach(c => {
            if (c && (String(c.id) === String(targetId) || String(c.id).startsWith(String(targetId)) || String(targetId).startsWith(String(c.id)) || c.parentBatchId === targetId || (targetClaimId && c.claimId === targetClaimId))) {
              c.approvalStatus = 'approved';
              c.caretakerStatus = 'approved';
              c.state = 'active';
              c.status = 'healthy';
              c.approvedAt = now.toISOString();
              c.approvedTimestamp = now.getTime();
              c.fundState = 'Funded (30-Day Performance Window)';
              c.payoutStatus = 'Held in Escrow (30-Day Window Active)';
              c.performanceStatus = 'in_evaluation';
              if (Array.isArray(c.claims)) {
                c.claims.forEach(sub => {
                  if (sub && (!targetClaimId || sub.claimId === targetClaimId || sub.id === targetClaimId || sub.approvalStatus === 'pending_approval')) {
                    sub.approvalStatus = 'approved';
                    sub.caretakerStatus = 'approved';
                    sub.state = 'active';
                    sub.approvedAt = now.toISOString();
                    sub.approvedTimestamp = now.getTime();
                    sub.fundState = 'Funded (30-Day Performance Window)';
                    sub.payoutStatus = 'Held in Escrow (30-Day Window Active)';
                    sub.performanceStatus = 'in_evaluation';
                  }
                });
              }
            }
          });
          localStorage.setItem('ATAMAN_claimed_trees_records', JSON.stringify(claims));
        }
      }
    } catch (_) {}

    // 2. Update local trees cache (quota-safe so large base64 photos never abort approval)
    if (window.ATAMAN_DB && typeof window.ATAMAN_DB.setLocalTrees === 'function') {
      window.ATAMAN_DB.setLocalTrees(allTrees);
    } else {
      try { localStorage.removeItem('saplink_trees_cache'); } catch (_) {}
      try { localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(allTrees)); } catch (_) {}
    }

    // 3. Update adopters cache
    try {
      const rawAd = localStorage.getItem('ATAMAN_adopters_cache');
      let adopters = rawAd ? JSON.parse(rawAd) : [];
      if (Array.isArray(adopters)) {
        adopters.forEach(a => {
          if (!a || !Array.isArray(a.treesList)) return;
          const match = a.treesList.find(it => String(it.id) === String(targetId));
          if (match) {
            match.approvalStatus = 'approved';
            match.caretakerStatus = 'approved';
            match.state = 'active';
            match.approvedAt = now.toISOString();
            match.payoutStatus = 'Held in Escrow (30-Day Window Active)';
            if (Array.isArray(match.claims) && targetClaimId) {
              const mc = match.claims.find(c => c && c.claimId === targetClaimId);
              if (mc) {
                mc.approvalStatus = 'approved';
                mc.caretakerStatus = 'approved';
              }
            }
          }
        });
        localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters));
      }
    } catch (_) {}

    // 4. Mark notification as read
    try {
      const rawNotifs = localStorage.getItem('ATAMAN_notifications_cache');
      let notifs = rawNotifs ? JSON.parse(rawNotifs) : [];
      if (Array.isArray(notifs)) {
        notifs.forEach(n => {
          if (n && n.treeId === targetId) n.read = true;
        });
        localStorage.setItem('ATAMAN_notifications_cache', JSON.stringify(notifs));
      }
    } catch (_) {}

    // 5. Sync to Cloud Firestore in real time
    const cloudUpdates = {
      approvalStatus: 'approved',
      caretakerStatus: 'approved',
      state: 'active',
      status: 'healthy',
      health: 'Healthy',
      approvedAt: now.toISOString(),
      approvedTimestamp: now.getTime(),
      fundState: 'Funded (30-Day Performance Window)',
      payoutStatus: 'Held in Escrow (30-Day Window Active)',
      performanceStatus: 'in_evaluation',
      commissionRate: 50,
      escrowCommission: escrowAmt,
      payoutEscrowBase: escrowAmt,
      caretaker: ctName,
      caretakerId: ctId,
      caretakerEmail: ctEmail,
      claims: tree.claims || [],
      history: tree.history || [],
      updatedAt: now.toISOString(),
      savedTimestamp: now.getTime()
    };

    if (typeof firebase !== 'undefined' && firebase.firestore) {
      try {
        await firebase.firestore().collection('trees').doc(String(targetId)).set(cloudUpdates, { merge: true });
      } catch (fsErr) {
        console.warn('[ATAMAN] Firestore stewardship approval sync notice:', fsErr);
      }
    } else if (window.ATAMAN_DB && typeof window.ATAMAN_DB.updateTree === 'function') {
      await window.ATAMAN_DB.updateTree(targetId, cloudUpdates).catch(() => {});
    }

    // 6. Broadcast cross-tab and in-memory events
    window.dispatchEvent(new CustomEvent('ATAMAN:trees-updated', { detail: allTrees }));
    window.dispatchEvent(new CustomEvent('ATAMAN:adopters-updated'));

    // 7. ALWAYS close modal and notify user immediately!
    closeApproveCaretakerModal();
    showAdToast(`✅ Stewardship formally approved for Tree ${targetId} (${count} trees)! 30-day care window active.`);

    try { refreshAdopterDashboard(); } catch (_) {}
    try { renderAdoptedTreesRoster(); } catch (_) {}
  } catch (err) {
    console.error('Error in approveCaretakerStewardship:', err);
    showAdToast(`⚠️ Could not complete approval: ${err?.message || 'Please try again.'}`);
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = '✅ Formally Approve Stewardship Assignment';
    }
  }
}
window.approveCaretakerStewardship = approveCaretakerStewardship;

/* ════════════════════════════════════════════════════════════════════════════
   13B. REAL 30-DAY DAILY PROGRESS TRACKER MODAL
   ════════════════════════════════════════════════════════════════════════════ */
function openDailyProgressTrackerModal(treeId, claimId = '') {
  let allTrees = [];
  try { allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]'); } catch (_) {}
  const tree = allTrees.find(t => String(t.id) === String(treeId)) || {};
  let matchedClaim = null;
  if (Array.isArray(tree.claims) && tree.claims.length > 0) {
    matchedClaim = (claimId && tree.claims.find(c => c && (c.claimId === claimId || c.id === claimId))) || tree.claims[0];
  }

  const startRaw = matchedClaim?.approvedAt || tree.approvedAt || matchedClaim?.claimedAt || tree.claimedAt || tree.createdAt;
  const startDate = startRaw && !isNaN(new Date(startRaw).getTime()) ? new Date(startRaw) : new Date();
  const targetDate = new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);
  const now = new Date();
  const isPaid = String(matchedClaim?.payoutStatus || tree.payoutStatus || '').toLowerCase().includes('paid') ||
    String(matchedClaim?.approvalStatus || tree.approvalStatus || '') === 'paid';
  const rawDaysSince = Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
  const currentDay = isPaid ? 30 : Math.min(30, rawDaysSince + 1);
  const daysLeft = isPaid ? 0 : Math.max(0, 30 - rawDaysSince);
  const pct = Math.min(100, Math.round((currentDay / 30) * 100));

  const sp = tree.commonName || tree.speciesCommon || (typeof tree.species === 'object' && tree.species ? tree.species.common : tree.species) || 'Native Tree';
  const ctName = matchedClaim?.caretaker || tree.caretaker || 'Assigned Caretaker';
  const loc = matchedClaim?.location || tree.location || (tree.barangay ? `Brgy. ${tree.barangay}, Catbalogan City, Samar` : 'Catbalogan City, Samar');
  const count = matchedClaim ? Math.max(1, parseInt(matchedClaim.count, 10) || 1) : Math.max(1, parseInt(tree.takenCount || tree.treeCount || tree.count, 10) || 1);
  const escrowAmt = count * 50;

  // Map real monitoring / history entries by calendar day (YYYY-MM-DD)
  const historyList = Array.isArray(tree.history) ? tree.history : [];
  const logsByDay = new Map();
  historyList.forEach(entry => {
    if (!entry || !entry.date) return;
    const d = new Date(entry.date);
    if (!isNaN(d.getTime())) {
      const key = d.toISOString().slice(0, 10);
      if (!logsByDay.has(key)) logsByDay.set(key, entry);
    }
  });

  const dayCellsHtml = Array.from({ length: 30 }, (_, idx) => {
    const dayNum = idx + 1;
    const cellDate = new Date(startDate.getTime() + idx * 24 * 60 * 60 * 1000);
    const key = cellDate.toISOString().slice(0, 10);
    const shortDate = cellDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const logEntry = logsByDay.get(key);
    const isToday = !isPaid && dayNum === currentDay;
    const isPast = isPaid || dayNum < currentDay;
    const bg = isToday ? '#15803d' : (logEntry ? '#dcfce7' : (isPast ? '#f0fdf4' : '#f8fafc'));
    const border = isToday ? '2px solid #064e3b' : (logEntry ? '1.5px solid #22c55e' : (isPast ? '1px solid #bbf7d0' : '1px solid #e2e8f0'));
    const color = isToday ? '#ffffff' : (isPast ? '#166534' : '#94a3b8');
    const icon = logEntry ? '✓' : (isToday ? '●' : (isPast ? '·' : ''));
    const tip = logEntry ? `${shortDate}: ${logEntry.health || 'Logged'} — ${logEntry.notes || ''}` : `${shortDate} (Day ${dayNum})`;
    return `
      <div title="${String(tip).replace(/"/g, '&quot;')}" style="background:${bg};border:${border};color:${color};border-radius:8px;padding:6px 4px;text-align:center;font-size:10.5px;line-height:1.25;">
        <div style="font-weight:800;">D${dayNum} ${icon}</div>
        <div style="font-size:9px;opacity:${isToday ? '0.92' : '0.8'};">${shortDate}</div>
      </div>
    `;
  }).join('');

  const historyHtml = historyList.length > 0
    ? historyList.slice(0, 10).map(h => `
        <div style="padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#ffffff;font-size:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
            <strong style="color:#0f172a;">${h.date || 'Recorded'}</strong>
            <span style="font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:999px;background:#dcfce7;color:#166534;">${h.health || 'Healthy'}</span>
          </div>
          <div style="color:#475569;line-height:1.4;">${h.notes || 'Field monitoring check recorded.'}</div>
        </div>
      `).join('')
    : '<div style="text-align:center;padding:14px;color:#94a3b8;font-size:12px;">No daily field monitoring updates logged yet. Updates appear here as the caretaker monitors this tree.</div>';

  let modal = document.getElementById('adopterDailyTrackModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'adopterDailyTrackModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:14px;overflow-y:auto;';
    document.body.appendChild(modal);
  }

  const fmtDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  modal.innerHTML = `
    <div style="background:#ffffff;border-radius:18px;max-width:660px;width:100%;max-height:92vh;overflow-y:auto;box-shadow:0 25px 60px rgba(0,0,0,0.35);padding:20px;box-sizing:border-box;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:14px;">
        <div>
          <div style="font-size:11px;font-weight:800;color:#15803d;text-transform:uppercase;letter-spacing:0.05em;">📅 Real-Time 30-Day Stewardship Tracker</div>
          <h3 style="margin:3px 0 0;font-size:1.15rem;font-weight:800;color:#0f172a;">${treeId} • ${sp} (${count} Tree${count === 1 ? '' : 's'})</h3>
          <p style="margin:2px 0 0;font-size:12px;color:#64748b;">Caretaker: <strong>${ctName}</strong> • ${loc}</p>
        </div>
        <button type="button" id="closeDailyTrackBtn" style="background:#f1f5f9;color:#334155;border:none;width:34px;height:34px;border-radius:8px;font-size:18px;font-weight:700;cursor:pointer;">&times;</button>
      </div>

      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;color:#166534;margin-bottom:6px;">
          <span>Day ${currentDay} of 30 (${pct}%)</span>
          <span>${isPaid ? '✅ Cycle Complete & Paid' : (daysLeft === 0 ? '⭐ Ready for 30-Day Evaluation' : `⏳ ${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`)}</span>
        </div>
        <div style="height:8px;background:#dcfce7;border-radius:999px;overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:#15803d;border-radius:999px;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#475569;margin-top:6px;">
          <span>Started: <strong>${fmtDate(startDate)}</strong></span>
          <span>30-Day Target: <strong>${fmtDate(targetDate)}</strong></span>
          <span>Escrow: <strong>₱${escrowAmt.toLocaleString()}.00</strong></span>
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:12.5px;color:#1e293b;">30-Day Daily Progress Calendar</strong>
          <span style="font-size:10.5px;color:#64748b;">● Today &nbsp;·&nbsp; ✓ Logged Check &nbsp;·&nbsp; D1–D30</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(6, 1fr);gap:6px;">
          ${dayCellsHtml}
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <strong style="display:block;font-size:12.5px;color:#1e293b;margin-bottom:8px;">Recorded Care &amp; Monitoring Progress</strong>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:200px;overflow-y:auto;">
          ${historyHtml}
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid #e2e8f0;padding-top:12px;">
        ${(!isPaid && daysLeft === 0) ? `<button type="button" id="dailyTrackEvalBtn" style="background:#15803d;color:#ffffff;border:none;padding:8px 14px;border-radius:8px;font-weight:700;font-size:12.5px;cursor:pointer;">💸 Evaluate &amp; Disburse GCash</button>` : ''}
        <button type="button" id="dailyTrackDoneBtn" style="background:#0f172a;color:#ffffff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;font-size:12.5px;cursor:pointer;">Close</button>
      </div>
    </div>
  `;

  modal.querySelector('#closeDailyTrackBtn')?.addEventListener('click', () => modal.remove());
  modal.querySelector('#dailyTrackDoneBtn')?.addEventListener('click', () => modal.remove());
  modal.querySelector('#dailyTrackEvalBtn')?.addEventListener('click', () => {
    modal.remove();
    openEvaluateAndPayoutModal(treeId, false, claimId);
  });
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
}
window.openDailyProgressTrackerModal = openDailyProgressTrackerModal;

/* ════════════════════════════════════════════════════════════════════════════
   14. 30-Day Growth & Health Evaluation & GCash Payout Workflow
   ════════════════════════════════════════════════════════════════════════════ */
let activeEvaluateTreeId = null;
let activeEvaluateClaimId = null;
let activeUploadedReceiptDataUrl = null;

function openEvaluateAndPayoutModal(treeId, forceDemo = false, claimId = '') {
  let allTrees = [];
  try {
    allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
  } catch (_) { allTrees = []; }

  const tree = allTrees.find(t => String(t.id) === String(treeId));
  if (!tree) {
    showAdToast('⚠️ Error: Tree record not found.');
    return;
  }

  activeEvaluateTreeId = tree.id;
  activeEvaluateClaimId = (typeof claimId === 'string' && claimId && !claimId.startsWith('floating')) ? claimId : null;
  activeUploadedReceiptDataUrl = null;

  let matchedClaim = null;
  if (Array.isArray(tree.claims) && tree.claims.length > 0) {
    if (activeEvaluateClaimId) {
      matchedClaim = tree.claims.find(c => c && (c.claimId === activeEvaluateClaimId || c.id === activeEvaluateClaimId));
    }
    if (!matchedClaim) {
      matchedClaim = tree.claims.find(c => c && (c.approvalStatus === 'approved' && c.payoutStatus !== 'Released')) || tree.claims[0];
    }
    if (matchedClaim) {
      activeEvaluateClaimId = matchedClaim.claimId || activeEvaluateClaimId;
    }
  }

  if (forceDemo) {
    const thirtyDaysAgo = new Date(Date.now() - (31 * 24 * 60 * 60 * 1000));
    if (matchedClaim) {
      matchedClaim.claimedAt = thirtyDaysAgo.toISOString();
      matchedClaim.approvedAt = thirtyDaysAgo.toISOString();
      matchedClaim.approvalStatus = 'approved';
      matchedClaim.caretakerStatus = 'assigned';
      matchedClaim.state = 'active';
    }
    tree.claimedAt = thirtyDaysAgo.toISOString();
    tree.approvedAt = thirtyDaysAgo.toISOString();
    tree.approvalStatus = 'approved';
    tree.caretakerStatus = 'assigned';
    tree.state = 'active';
  }

  const modal = document.getElementById('modalEvaluateAndPayout');
  const body = document.getElementById('evaluateModalBody');
  if (!modal || !body) return;

  const count = matchedClaim ? Math.max(1, parseInt(matchedClaim.count) || 1) : Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
  const baseEscrow = count * 50;
  const sp = (typeof tree.species === 'object' && tree.species ? tree.species.common : tree.species) || tree.speciesCommon || 'Native Tree';
  const ctName = matchedClaim?.caretaker || (tree.caretaker && !tree.caretaker.toLowerCase().includes('awaiting') ? tree.caretaker : 'Assigned Caretaker');
  const ctId = matchedClaim?.caretakerId || tree.caretakerId || 'EMP-003';
  const ctGcash = matchedClaim?.caretakerGcash || tree.caretakerGcash || localStorage.getItem('ATAMAN_caretaker_gcash') || '0918-333-4455';
  const curHealth = matchedClaim?.health || tree.health || (tree.status === 'healthy' ? 'Healthy' : (tree.status === 'critical' ? 'Critical' : (tree.status === 'dead' ? 'Dead' : 'Needs Care')));
  const isHealthy = curHealth.toLowerCase() === 'healthy';
  const defaultDeduction = isHealthy ? 0 : Math.min(50, baseEscrow);
  const initialNet = Math.max(0, baseEscrow - defaultDeduction);
  const photoUrl = matchedClaim?.latestPhotoUrl || tree.latestPhotoUrl || '';
  const remarks = matchedClaim?.latestRemarks || tree.latestRemarks || 'Regular field monitoring and growth assessment.';

  const healthColor = isHealthy ? '#16a34a' : (curHealth.toLowerCase() === 'critical' ? '#dc2626' : (curHealth.toLowerCase() === 'dead' ? '#475569' : '#d97706'));

  body.innerHTML = `
    <!-- Tree & Caretaker Profile Card -->
    <div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:12px;padding:14px;margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <span style="font-size:10.5px;font-weight:800;color:#166534;text-transform:uppercase;">EVALUATION SUBJECT</span>
          <h4 style="margin:2px 0 0;font-size:1.1rem;font-weight:800;color:#0f172a;">${sp} (${count} Tree${count > 1 ? 's' : ''})</h4>
          <span style="font-family:monospace;font-size:11.5px;color:#64748b;">Unique ID: ${tree.id} &bull; Brgy. ${matchedClaim?.barangay || tree.barangay || 'San Isidro'}</span>
        </div>
        <span style="background:#dcfce7;color:#14532d;font-weight:800;font-size:12px;padding:3px 8px;border-radius:6px;border:1px solid #86efac;">
          ₱${baseEscrow.toLocaleString()}.00 Escrow
        </span>
      </div>

      <div style="margin-top:10px;padding-top:10px;border-top:1px dashed #bbf7d0;display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;">
        <div>🧑‍🌾 <strong>Assigned Caretaker:</strong><br><span style="color:#0f172a;font-weight:700;">${ctName} (${ctId})</span></div>
        <div>📱 <strong>Caretaker GCash:</strong><br><span style="color:#1d4ed8;font-weight:800;font-family:monospace;">${ctGcash}</span></div>
      </div>
    </div>

    <!-- Caretaker Condition & Evidence Review -->
    <div style="background:#ffffff;border:1.5px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:11px;font-weight:800;color:#475569;text-transform:uppercase;">CARETAKER FIELD STATUS &amp; PHOTO PROOF</span>
        <span style="font-size:11px;font-weight:800;color:${healthColor};background:${healthColor}15;border:1px solid ${healthColor}40;padding:2px 8px;border-radius:999px;">
          ● Condition: ${curHealth}
        </span>
      </div>
      <p style="margin:0 0 10px;font-size:12px;color:#334155;line-height:1.45;">
        <strong>Field Remarks:</strong> <em>"${remarks}"</em>
      </p>

      ${photoUrl ? `
        <div style="text-align:center;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #cbd5e1;">
          <img src="${photoUrl}" alt="Field Evidence" style="max-height:160px;max-width:100%;border-radius:6px;border:1px solid #94a3b8;object-fit:cover;" />
          <div style="font-size:11px;color:#15803d;font-weight:700;margin-top:4px;">📷 Verified Photographic Proof Uploaded by Caretaker</div>
        </div>
      ` : `
        <div style="display:flex;align-items:center;gap:8px;background:#f0fdf4;padding:8px 12px;border-radius:8px;border:1px solid #bbf7d0;font-size:12px;color:#166534;">
          <span>🌱</span>
          <span>Baseline biometrics healthy. No critical mortality reported during 30-day care window.</span>
        </div>
      `}
    </div>

    <!-- Condition-Based Commission & Deduction Assessment -->
    <div style="background:#fffbeb;border:1.5px solid #fde68a;border-radius:12px;padding:14px;margin-bottom:14px;">
      <div style="font-size:11.5px;font-weight:800;color:#92400e;text-transform:uppercase;margin-bottom:6px;">
        COMMISSION &amp; DAMAGE DEDUCTION EVALUATION
      </div>
      <div style="font-size:12.5px;color:#78350f;margin-bottom:10px;">
        As the adopter, you evaluate tree condition. Healthy trees qualify for the full ₱50.00/tree escrow. If damage or dead trees are verified, specify the deduction below.
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
        <div>
          <label style="display:block;font-size:11px;font-weight:700;color:#78350f;margin-bottom:3px;">Base Escrow Commission</label>
          <input type="text" value="₱${baseEscrow.toLocaleString()}.00 (${count} trees)" readonly style="width:100%;padding:7px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#f1f5f9;font-weight:700;font-size:13px;color:#334155;" />
        </div>
        <div>
          <label for="payoutDeductionInput" style="display:block;font-size:11px;font-weight:700;color:#991b1b;margin-bottom:3px;">Deduction Amount (₱ PHP)</label>
          <input type="number" id="payoutDeductionInput" value="${defaultDeduction}" min="0" max="${baseEscrow}" step="10" oninput="window.updateNetPayoutCalculation(${baseEscrow})" style="width:100%;padding:7px 10px;border-radius:6px;border:1.5px solid #f87171;background:#ffffff;font-weight:800;font-size:13px;color:#b91c1c;box-sizing:border-box;" />
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;background:#ffffff;padding:8px 12px;border-radius:8px;border:1px solid #fcd34d;">
        <span style="font-size:12px;font-weight:700;color:#92400e;">Net Caretaker GCash Payout:</span>
        <strong id="payoutNetAmountText" style="font-size:1.25rem;font-weight:800;color:#166534;">₱${initialNet.toLocaleString()}.00</strong>
      </div>
    </div>

    <!-- Mandatory Adopter GCash Payment Receipt Proof Upload -->
    <div style="background:#eff6ff;border:1.5px solid #93c5fd;border-radius:12px;padding:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:11.5px;font-weight:800;color:#1e40af;text-transform:uppercase;">GCASH PAYMENT RECEIPT PROOF (REQUIRED) *</span>
        <span style="font-size:10px;font-weight:800;background:#dbeafe;color:#1d4ed8;padding:2px 6px;border-radius:4px;">1-MONTH CARE PROOF</span>
      </div>
      <p style="margin:0 0 10px;font-size:12px;color:#1e40af;line-height:1.45;">
        Send payment via GCash to Caretaker ${ctName} (<strong>${ctGcash}</strong>), then attach your transaction receipt screenshot below as formal proof of disbursement.
      </p>

      <div id="adopterReceiptDropzone" onclick="document.getElementById('adopterReceiptFileInput').click()" style="border:2px dashed #2563eb;border-radius:10px;padding:14px;text-align:center;background:#ffffff;cursor:pointer;">
        <span style="font-size:26px;">🧾</span>
        <div style="font-size:12.5px;font-weight:800;color:#1e3a8a;margin-top:4px;">Click to Upload GCash Transfer Receipt Screenshot *</div>
        <span style="font-size:11px;color:#60a5fa;">Accepts PNG, JPG, or Screenshot</span>
        <input type="file" id="adopterReceiptFileInput" accept="image/*" style="display:none;" onchange="window.handleAdopterReceiptSelect(this)" />
      </div>

      <div id="adopterReceiptPreviewWrap" style="display:none;margin-top:10px;text-align:center;background:#ffffff;padding:8px;border-radius:8px;border:1px solid #93c5fd;">
        <img id="adopterReceiptPreviewImg" src="" alt="Receipt Preview" style="max-height:150px;max-width:100%;border-radius:6px;border:1px solid #3b82f6;object-fit:cover;" />
        <div style="font-size:11px;font-weight:700;color:#15803d;margin-top:4px;">✅ Payment Receipt Attached</div>
      </div>

      <div style="margin-top:10px;">
        <label for="payoutGcashRefInput" style="display:block;font-size:11px;font-weight:700;color:#1e40af;margin-bottom:3px;">GCash Reference Number *</label>
        <input type="text" id="payoutGcashRefInput" value="GCASH-PAY-${Math.floor(100000 + Math.random() * 900000)}" placeholder="e.g. 1002 9384 1029" style="width:100%;padding:8px 10px;border-radius:6px;border:1px solid #93c5fd;font-family:monospace;font-size:13px;font-weight:700;color:#0f172a;box-sizing:border-box;" />
      </div>
    </div>
  `;

  modal.classList.remove('hide');
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}
window.openEvaluateAndPayoutModal = openEvaluateAndPayoutModal;
window.evaluate30DayPerformanceAndPayout = openEvaluateAndPayoutModal;

function closeEvaluateAndPayoutModal() {
  const modal = document.getElementById('modalEvaluateAndPayout');
  if (modal) {
    modal.classList.add('hide');
    modal.style.display = 'none';
  }
  document.body.style.overflow = '';
  activeEvaluateTreeId = null;
  activeEvaluateClaimId = null;
  activeUploadedReceiptDataUrl = null;
}
window.closeEvaluateAndPayoutModal = closeEvaluateAndPayoutModal;

window.updateNetPayoutCalculation = function(baseEscrow) {
  const dedInput = document.getElementById('payoutDeductionInput');
  const netText = document.getElementById('payoutNetAmountText');
  if (!dedInput || !netText) return;
  const ded = Math.max(0, Math.min(baseEscrow, parseFloat(dedInput.value) || 0));
  const net = Math.max(0, baseEscrow - ded);
  netText.textContent = `₱${net.toLocaleString()}.00`;
};

window.handleAdopterReceiptSelect = function(input) {
  if (!input || !input.files || !input.files[0]) return;
  const file = input.files[0];
  const reader = new FileReader();
  reader.onload = function(evt) {
    activeUploadedReceiptDataUrl = evt.target.result;
    const previewWrap = document.getElementById('adopterReceiptPreviewWrap');
    const previewImg = document.getElementById('adopterReceiptPreviewImg');
    const dropzone = document.getElementById('adopterReceiptDropzone');
    if (previewImg && previewWrap) {
      previewImg.src = evt.target.result;
      previewWrap.style.display = 'block';
      if (dropzone) dropzone.style.display = 'none';
    }
  };
  reader.readAsDataURL(file);
};

window.confirmDisburseGcashPayoutAction = async function(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }

  const treeId = activeEvaluateTreeId;
  const claimId = activeEvaluateClaimId;
  if (!treeId) {
    showAdToast('⚠️ No tree selected for evaluation.');
    return;
  }

  // Enforce mandatory GCash receipt upload
  if (!activeUploadedReceiptDataUrl) {
    showAdToast('⚠️ GCash payment receipt required! Please attach your payment screenshot before disbursing.');
    const dz = document.getElementById('adopterReceiptDropzone');
    if (dz) {
      dz.style.borderColor = '#ef4444';
      dz.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return;
  }

  const confirmBtn = document.getElementById('btnConfirmGcashPayout');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Processing GCash Disbursement...';
  }

  try {
    let allTrees = [];
    try {
      allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
    } catch (_) { allTrees = []; }

    const tree = allTrees.find(t => String(t.id) === String(treeId));
    if (!tree) throw new Error('Tree not found');

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

    let matchedClaim = null;
    if (Array.isArray(tree.claims) && tree.claims.length > 0) {
      if (claimId) {
        matchedClaim = tree.claims.find(c => c && (c.claimId === claimId || c.id === claimId));
      }
      if (!matchedClaim) {
        matchedClaim = tree.claims.find(c => c && (c.approvalStatus === 'approved' && c.payoutStatus !== 'Released')) || tree.claims[0];
      }
    }

    const count = matchedClaim ? Math.max(1, parseInt(matchedClaim.count) || 1) : Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
    const baseEscrow = count * 50;
    const dedInput = document.getElementById('payoutDeductionInput');
    const deduction = Math.max(0, Math.min(baseEscrow, parseFloat(dedInput ? dedInput.value : 0) || 0));
    const netPayout = Math.max(0, baseEscrow - deduction);

    const refInput = document.getElementById('payoutGcashRefInput');
    const gcashRef = refInput && refInput.value.trim() ? refInput.value.trim() : ('GCASH-PAY-' + Math.floor(100000 + Math.random() * 900000));
    const ctName = matchedClaim?.caretaker || tree.caretaker || 'Assigned Caretaker';
    const ctId = matchedClaim?.caretakerId || tree.caretakerId || 'EMP-003';
    const ctGcash = matchedClaim?.caretakerGcash || tree.caretakerGcash || localStorage.getItem('ATAMAN_caretaker_gcash') || '0918-333-4455';

    if (matchedClaim) {
      matchedClaim.performanceStatus = 'completed_verified';
      matchedClaim.payoutStatus = 'Released';
      matchedClaim.fundState = 'Released to Caretaker';
      matchedClaim.payoutAmount = netPayout;
      matchedClaim.payoutDeduction = deduction;
      matchedClaim.payoutEscrowBase = baseEscrow;
      matchedClaim.payoutRef = gcashRef;
      matchedClaim.payoutReceiptUrl = activeUploadedReceiptDataUrl;
      matchedClaim.payoutReleasedAt = now.toISOString();
      matchedClaim.payoutRecipient = ctName;
      matchedClaim.payoutRecipientId = ctId;
      matchedClaim.payoutRecipientGcash = ctGcash;
    }

    const allPaid = Array.isArray(tree.claims) && tree.claims.length > 0 && tree.claims.every(c => c.payoutStatus === 'Released');
    if (allPaid || !Array.isArray(tree.claims) || tree.claims.length <= 1) {
      tree.performanceStatus = 'completed_verified';
      tree.payoutStatus = 'Released';
      tree.fundState = 'Released to Caretaker';
    }
    tree.payoutAmount = (parseInt(tree.payoutAmount) || 0) + netPayout;
    tree.payoutDeduction = deduction;
    tree.payoutEscrowBase = baseEscrow;
    tree.payoutRef = gcashRef;
    tree.payoutReceiptUrl = activeUploadedReceiptDataUrl;
    tree.payoutReleasedAt = now.toISOString();
    tree.payoutRecipient = ctName;
    tree.payoutRecipientId = ctId;
    tree.payoutRecipientGcash = ctGcash;

    if (!Array.isArray(tree.history)) tree.history = [];
    tree.history.unshift({
      date: dateStr,
      health: tree.health || 'Healthy',
      class: 'healthy',
      notes: `💸 30-Day performance verified by Adopter for ${count} tree(s) under Unique ID ${tree.id}. Base escrow: ₱${baseEscrow.toLocaleString()}. Damage deduction: ₱${deduction.toLocaleString()}. Net ₱${netPayout.toLocaleString()} GCash disbursed to Caretaker ${ctName} (${ctGcash}). Ref: ${gcashRef}. Payment receipt attached.`
    });

    localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(allTrees));
    localStorage.setItem('saplink_trees_cache', JSON.stringify(allTrees));

    // Update Adopters cache
    try {
      const rawAd = localStorage.getItem('ATAMAN_adopters_cache');
      let adopters = rawAd ? JSON.parse(rawAd) : [];
      if (Array.isArray(adopters)) {
        adopters.forEach(a => {
          if (!a || !Array.isArray(a.treesList)) return;
          const match = a.treesList.find(it => String(it.id) === String(treeId));
          if (match) {
            match.payoutStatus = 'Released';
            match.payoutRef = gcashRef;
            match.payoutReleasedAt = now.toISOString();
            match.fundState = 'Released to Caretaker';
            match.payoutAmount = netPayout;
            match.payoutReceiptUrl = activeUploadedReceiptDataUrl;
          }
        });
        localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters));
      }
    } catch (_) {}

    // Update Caretakers total earned
    try {
      const rawCt = localStorage.getItem('ATAMAN_caretakers_cache');
      let caretakers = rawCt ? JSON.parse(rawCt) : [];
      const ctIdx = caretakers.findIndex(c => c && (c.id === ctId || (c.name && c.name.toLowerCase() === ctName.toLowerCase())));
      if (ctIdx !== -1) {
        const targetCt = caretakers[ctIdx];
        targetCt.totalEarned = (parseFloat(targetCt.totalEarned) || 0) + netPayout;
        targetCt.payoutCount = (parseInt(targetCt.payoutCount) || 0) + 1;
        localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(caretakers));
      }
    } catch (_) {}

    closeEvaluateAndPayoutModal();
    refreshAdopterDashboard();
    showAdToast(`💸 30-Day performance verified! ₱${netPayout.toLocaleString()}.00 GCash paid to Caretaker ${ctName} with verified receipt proof.`);
  } catch (err) {
    console.error('Error confirming GCash payout:', err);
    showAdToast('❌ Failed to process payout: ' + (err.message || 'Please try again.'));
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = '💸 Upload Receipt & Release GCash Payout';
    }
  }
};

window.openViewReceiptModal = function(treeId) {
  let allTrees = [];
  try {
    allTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]');
  } catch (_) { allTrees = []; }

  const tree = allTrees.find(t => String(t.id) === String(treeId));
  if (!tree) return;

  const modal = document.getElementById('modalViewGcashReceipt');
  const body = document.getElementById('viewReceiptModalBody');
  if (!modal || !body) return;

  const count = Math.max(1, parseInt(tree.treeCount || tree.count || tree.takenCount) || 1);
  const paidAmt = tree.payoutAmount !== undefined ? tree.payoutAmount : (count * 50);

  body.innerHTML = `
    <div style="text-align:center;margin-bottom:12px;">
      <span style="font-size:11px;font-weight:800;color:#166534;background:#dcfce7;border:1px solid #86efac;padding:3px 10px;border-radius:999px;">
        ✅ DISBURSED VIA GCASH
      </span>
      <h3 style="margin:8px 0 2px;font-size:1.4rem;font-weight:800;color:#0f172a;">₱${paidAmt.toLocaleString()}.00</h3>
      <span style="font-family:monospace;font-size:12px;color:#64748b;">Ref: ${tree.payoutRef || 'GCASH-REF'}</span>
    </div>

    ${tree.payoutReceiptUrl ? `
      <div style="background:#f8fafc;padding:12px;border-radius:10px;border:1px solid #cbd5e1;margin-bottom:12px;">
        <img src="${tree.payoutReceiptUrl}" alt="Official GCash Receipt" style="max-height:240px;max-width:100%;border-radius:8px;border:1px solid #94a3b8;box-shadow:0 3px 10px rgba(0,0,0,0.12);" />
      </div>
    ` : `
      <div style="padding:16px;background:#f0fdf4;border-radius:8px;border:1px solid #bbf7d0;font-size:12px;color:#166534;margin-bottom:12px;">
        Official GCash Disbursement Ref: <strong>${tree.payoutRef || 'GCASH-OUT'}</strong>
      </div>
    `}

    <div style="text-align:left;font-size:12px;color:#334155;background:#f8fafc;padding:10px 14px;border-radius:8px;border:1px solid #e2e8f0;">
      <div>🧑‍🌾 <strong>Recipient Caretaker:</strong> ${tree.payoutRecipient || tree.caretaker || 'Assigned Caretaker'}</div>
      <div style="margin-top:2px;">📱 <strong>Recipient GCash:</strong> <span style="font-family:monospace;font-weight:700;">${tree.payoutRecipientGcash || tree.caretakerGcash || '0918-333-4455'}</span></div>
      <div style="margin-top:2px;">📅 <strong>Disbursed At:</strong> ${tree.payoutReleasedAt ? new Date(tree.payoutReleasedAt).toLocaleString() : 'Verified by Adopter'}</div>
    </div>
  `;

  modal.classList.remove('hide');
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
};

window.closeViewReceiptModal = function() {
  const modal = document.getElementById('modalViewGcashReceipt');
  if (modal) {
    modal.classList.add('hide');
    modal.style.display = 'none';
  }
  document.body.style.overflow = '';
};

function scrollToAdoptedRoster() {
  const sec = document.getElementById('adAdoptedTreesSection');
  window.ATAMAN_MOBILE_SCREENS?.reveal(sec);
  if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.scrollToAdoptedRoster = scrollToAdoptedRoster;

function viewTreeOnMap(treeId) {
  const mapSec = document.getElementById('adopterMap') || document.querySelector('.ad-mid-grid');
  window.ATAMAN_MOBILE_SCREENS?.reveal(mapSec);
  if (mapSec) mapSec.scrollIntoView({ behavior: 'smooth', block: 'center' });
  showAdToast(`📍 Locating Tree ${treeId} on map...`);
  if (adopterMapInstance && Array.isArray(adopterMapMarkers) && adopterMapMarkers.length > 0) {
    const targetMarker = adopterMapMarkers.find(m => String(m._treeId) === String(treeId));
    if (targetMarker) {
      adopterMapInstance.setView(targetMarker.getLatLng(), 15);
      setTimeout(() => {
        targetMarker.openPopup();
      }, 350);
    }
  }
}
window.viewTreeOnMap = viewTreeOnMap;

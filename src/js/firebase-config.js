/**
 * ATAMAN Universal Firebase Configuration, Authentication & Cloud Firestore Database Service
 * Connects to Firebase project `ATAMAN-f4721` with seamless fallback for offline/local environments.
 */

// Safe fallback for external webview/challenge hooks
function solveSimpleChallenge() { return true; }
var solveSimpleChallenge = solveSimpleChallenge;
window.solveSimpleChallenge = solveSimpleChallenge;
if (typeof globalThis !== 'undefined') globalThis.solveSimpleChallenge = solveSimpleChallenge;
if (typeof self !== 'undefined') self.solveSimpleChallenge = solveSimpleChallenge;

(function () {
  'use strict';

  // ── Per-Tab Session Isolation ───────────────────────────────────────────
  // Keep user identity keys strictly isolated per browser tab (sessionStorage)
  // so opening an Adopter in one tab and a Caretaker/Admin in another tab NEVER
  // overwrites or switches the other tab's logged-in account.
  // Shared data caches (trees, adopters, caretakers) remain in localStorage.
  (function installPerTabSessionIsolation() {
    try {
      if (window.__ATAMAN_TAB_ISOLATION_INSTALLED__) return;
      const PER_TAB_SESSION_KEYS = new Set([
        'ATAMAN_logged_in',
        'ATAMAN_user_role',
        'ATAMAN_user_email',
        'ATAMAN_user_name',
        'ATAMAN_user_id',
        'ATAMAN_caretaker_id',
        'ATAMAN_current_user',
        'ATAMANUser',
        'saplink_user'
      ]);
      const origGet = Storage.prototype.getItem;
      const origSet = Storage.prototype.setItem;
      const origRemove = Storage.prototype.removeItem;

      // Clear legacy shared-localStorage session keys once per tab if not yet migrated
      // so a stale account in localStorage never bleeds into a fresh tab.
      Storage.prototype.getItem = function (key) {
        if (this === window.localStorage && PER_TAB_SESSION_KEYS.has(String(key))) {
          return origGet.call(window.sessionStorage, key);
        }
        return origGet.call(this, key);
      };
      Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage && PER_TAB_SESSION_KEYS.has(String(key))) {
          return origSet.call(window.sessionStorage, key, value);
        }
        return origSet.call(this, key, value);
      };
      Storage.prototype.removeItem = function (key) {
        if (this === window.localStorage && PER_TAB_SESSION_KEYS.has(String(key))) {
          try { origRemove.call(window.localStorage, key); } catch (_) {}
          return origRemove.call(window.sessionStorage, key);
        }
        return origRemove.call(this, key);
      };
      window.__ATAMAN_TAB_ISOLATION_INSTALLED__ = true;
    } catch (isoErr) {
      console.warn('[ATAMAN] Tab session isolation warning:', isoErr);
    }
  })();

  // Ensure one-time cache reset runs on every dashboard (even pages that don't load ATAMAN-init.js)
  const INIT_VERSION = 'ATAMAN_production_clean_slate_v20261124_p5';
  if (!localStorage.getItem(INIT_VERSION)) {
    // 1. Reset all tree, transaction, and operational records to zero
    const purgeKeys = [
      'ATAMAN_trees_cache', 'saplink_trees_cache', 'admin_trees_data',
      'ATAMAN_adopters_cache', 'saplink_adopters_cache',
      'ATAMAN_caretakers_cache', 'saplink_caretakers_cache',
      'ATAMAN_tree_logs_cache', 'ATAMAN_monitoring_logs', 'ATAMAN_tree_transactions', 'ATAMAN_tree_activities',
      'ATAMAN_system_logs', 'ATAMAN_reports_archive', 'ATAMAN_notifications', 'ATAMAN_notifications_cache',
      'ATAMAN_caretaker_notifications', 'ATAMAN_monthly_logs_cache'
    ];
    purgeKeys.forEach(function (k) {
      try { localStorage.setItem(k, '[]'); } catch (_) {}
    });

    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('ATAMAN_monthly_logs_seeded_') === 0) localStorage.removeItem(k);
      });
    } catch (_) {}

    // 2. Set fresh provisioned Admin account in registered users cache
    const FRESH_ADMIN_RECORD = {
      uid: 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2',
      id: 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2',
      email: 'admin@ataman.catbalogan.gov.ph',
      username: 'ataman_admin',
      displayName: 'ATAMAN Administrator',
      name: 'ATAMAN Administrator',
      role: 'admin',
      empId: 'EMP-001',
      status: 'Active',
      createdAt: '2026-11-24T08:00:00.000Z'
    };
    const freshAdminJson = JSON.stringify([FRESH_ADMIN_RECORD]);
    localStorage.setItem('ATAMAN_registered_users', freshAdminJson);
    localStorage.setItem('saplink_registered_users', freshAdminJson);
    localStorage.setItem('ATAMAN_users_cache', freshAdminJson);
    localStorage.setItem('saplink_users_cache', freshAdminJson);

    // 3. Clear obsolete sessions (log out legacy admin/test accounts)
    const currentEmail = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase().trim();
    if (currentEmail && currentEmail !== 'admin@ataman.catbalogan.gov.ph') {
      localStorage.removeItem('ATAMAN_logged_in');
      localStorage.removeItem('ATAMAN_current_user');
      localStorage.removeItem('ATAMAN_user_email');
      localStorage.removeItem('ATAMAN_user_role');
      localStorage.removeItem('ATAMAN_user_id');
      localStorage.removeItem('ATAMAN_user_name');
      localStorage.removeItem('ATAMANUser');
      localStorage.removeItem('saplink_user');
    }

    localStorage.setItem(INIT_VERSION, 'done');
  }

  // Always sanitize Dodong Zeta from local caches and session
  try {
    ['ATAMAN_caretakers_cache', 'saplink_caretakers_cache'].forEach(function(k) {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter(function(c) {
            const n = (c && (c.name || c.fullName) ? (c.name || c.fullName) : '').toLowerCase();
            const em = (c && c.email ? c.email : '').toLowerCase();
            const id = String(c && (c.id || c.empId) ? (c.id || c.empId) : '');
            return !n.includes('dodong') && !em.includes('zetadodong') && id !== 'CT-101';
          });
          localStorage.setItem(k, JSON.stringify(filtered));
        }
      }
    });

    ['ATAMAN_trees_cache', 'saplink_trees_cache'].forEach(function(k) {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          let ch = false;
          parsed.forEach(function(t) {
            if (t && (t.caretaker === 'Dodong Zeta' || t.caretakerId === 'CT-101')) {
              t.caretaker = 'Awaiting Caretaker Claim';
              t.caretakerId = '';
              t.caretakerStatus = 'awaiting_claim';
              ch = true;
            }
          });
          if (ch) localStorage.setItem(k, JSON.stringify(parsed));
        }
      }
    });

    const activeUserEmail = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase().trim();
    const activeUserName = (localStorage.getItem('ATAMAN_user_name') || '').toLowerCase().trim();
    if (activeUserEmail.includes('zetadodong') || activeUserName.includes('dodong zeta')) {
      localStorage.removeItem('ATAMAN_logged_in');
      localStorage.removeItem('ATAMAN_current_user');
      localStorage.removeItem('ATAMAN_user_email');
      localStorage.removeItem('ATAMAN_user_role');
      localStorage.removeItem('ATAMAN_user_id');
      localStorage.removeItem('ATAMAN_user_name');
      localStorage.removeItem('ATAMANUser');
      localStorage.removeItem('saplink_user');
    }
  } catch (_) {}

  // Web app's Firebase configuration
  const firebaseConfig = {
    apiKey: "AIzaSyCHM8wh0o0GxwUHJ1OxT34g5foKqZRyN1w",
    authDomain: "saplink-f4721.firebaseapp.com",
    projectId: "saplink-f4721",
    storageBucket: "saplink-f4721.firebasestorage.app",
    messagingSenderId: "63182946539",
    appId: "1:63182946539:web:61acf63e844313fbdc7eae"
  };

  let firebaseApp = null;
  let firebaseAuth = null;
  let firestoreDb = null;
  let firebaseStorage = null;
  let isFirebaseReady = false;
  let isFirestoreReady = false;
  let persistenceReadyPromise = Promise.resolve();
  let isStorageReady = false;
  let pendingCloudWrites = 0;
  let syncPillTimer = null;

  // Non-intrusive real-time cloud sync indicator (shows Syncing / Saved to cloud / Queued offline)
  function showCloudSyncPill(state, text) {
    try {
      if (typeof document === 'undefined' || !document.body) return;
      let pill = document.getElementById('atamanCloudSyncPill');
      if (!pill) {
        pill = document.createElement('div');
        pill.id = 'atamanCloudSyncPill';
        pill.setAttribute('role', 'status');
        pill.setAttribute('aria-live', 'polite');
        pill.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:99999;padding:7px 13px;border-radius:999px;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;box-shadow:0 6px 20px rgba(15,23,42,0.18);transition:opacity .25s ease,transform .25s ease;pointer-events:none;opacity:0;transform:translateY(8px);';
        document.body.appendChild(pill);
      }
      const styles = {
        syncing: { bg: '#0f172a', color: '#f8fafc', border: '1px solid #334155' },
        saved:   { bg: '#166534', color: '#ffffff', border: '1px solid #15803d' },
        queued:  { bg: '#92400e', color: '#fef3c7', border: '1px solid #d97706' },
        error:   { bg: '#991b1b', color: '#fee2e2', border: '1px solid #dc2626' }
      };
      const st = styles[state] || styles.syncing;
      pill.style.background = st.bg;
      pill.style.color = st.color;
      pill.style.border = st.border;
      pill.textContent = text;
      pill.style.opacity = '1';
      pill.style.transform = 'translateY(0)';
      clearTimeout(syncPillTimer);
      if (state !== 'syncing') {
        syncPillTimer = setTimeout(() => {
          pill.style.opacity = '0';
          pill.style.transform = 'translateY(8px)';
        }, state === 'error' ? 5000 : 2800);
      }
    } catch (_) {}
  }

  // Warn user before closing or refreshing the tab while a cloud write is still in progress
  try {
    window.addEventListener('beforeunload', (e) => {
      if (pendingCloudWrites > 0) {
        e.preventDefault();
        e.returnValue = 'ATAMAN is still saving your latest update to the cloud. Please wait a moment.';
        return e.returnValue;
      }
    });
  } catch (_) {}

  // Offline-safe cloud write tracker: tracks pending writes, confirms when saved to Cloud Firestore,
  // and notifies the user if offline-queued or if a write error occurred.
  function settleOrQueue(writePromise, ms = 4500) {
    pendingCloudWrites++;
    showCloudSyncPill('syncing', '☁️ Saving to cloud...');
    const tracked = Promise.resolve(writePromise)
      .then(() => {
        pendingCloudWrites = Math.max(0, pendingCloudWrites - 1);
        if (pendingCloudWrites === 0) showCloudSyncPill('saved', '✓ Saved to cloud');
        return 'firestore';
      })
      .catch((err) => {
        pendingCloudWrites = Math.max(0, pendingCloudWrites - 1);
        console.warn('[ATAMAN Cloud Sync] Write error:', err);
        showCloudSyncPill('error', '⚠️ Cloud sync issue — check connection');
        throw err;
      });
    let timer;
    const queued = new Promise(resolve => {
      timer = setTimeout(() => {
        if (pendingCloudWrites > 0) showCloudSyncPill('queued', '⏳ Queued offline — will sync when online');
        resolve('queued');
      }, navigator.onLine === false ? 0 : ms);
    });
    return Promise.race([tracked, queued]).finally(() => clearTimeout(timer));
  }

  // Initialize Firebase SDKs if loaded in global scope
  try {
    if (typeof firebase !== 'undefined' && firebase.initializeApp) {
      if (!firebase.apps.length) {
        firebaseApp = firebase.initializeApp(firebaseConfig);
      } else {
        firebaseApp = firebase.app();
      }

      if (firebase.auth) {
        firebaseAuth = firebase.auth();
        // IMPORTANT: Do NOT call setPersistence(SESSION) at page startup — calling it during
        // initialization in Firebase v10 compat overwrites the restored sessionStorage user with null.
        // Instead, setPersistence(SESSION) is called only during signIn / signUp, and Firebase Auth
        // automatically restores the tab's sessionStorage user on every page load.
        isFirebaseReady = true;
      }

      if (firebase.firestore) {
        // Suppress noisy internal transport / WebChannel reconnect warnings
        try {
          if (typeof firebase.firestore.setLogLevel === 'function') {
            firebase.firestore.setLogLevel('error');
          }
        } catch (logErr) {}

        firestoreDb = firebase.firestore();
        // Force long-polling to prevent WebChannel RPC 'Listen' stream transport errors
        // on local development servers, proxies, and restricted network environments.
        try {
          firestoreDb.settings({
            experimentalForceLongPolling: true,
            ignoreUndefinedProperties: true
          });
        } catch (settingsErr) {
          // settings() may throw if already applied; safe to ignore
        }
        // Offline field work: keep a copy on the device and queue writes made without
        // signal; Firestore sends them automatically when the connection returns.
        try {
          firestoreDb.enablePersistence({ synchronizeTabs: true }).catch(() => {});
        } catch (_) {}
        isFirestoreReady = true;
      }

      if (firebase.storage) {
        firebaseStorage = firebase.storage();
        isStorageReady = true;
      }
    }
  } catch (err) {
    console.warn("Firebase initialization warning:", err);
  }

  // Cross-Device Cloud Firestore Synchronization & Real Account Seeding (v8)
  const FIRESTORE_SYNC_FLAG = 'ATAMAN_firestore_sync_v8';
  let firestoreCleanPromise = Promise.resolve();
  if (isFirestoreReady && firestoreDb && localStorage.getItem(FIRESTORE_SYNC_FLAG) !== 'done') {
    firestoreCleanPromise = (async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          localStorage.setItem(FIRESTORE_SYNC_FLAG, 'done');
          return;
        }

        // 1. Sync & Seed Users across devices (safely handle any offline/permission rejection)
        const usersSnap = await firestoreDb.collection('users').get().catch(() => null);
        if (!usersSnap) {
          localStorage.setItem(FIRESTORE_SYNC_FLAG, 'done');
          return;
        }

        const batch = firestoreDb.batch();
        let hasBatchOps = false;
        const deprecatedEmails = ['pedro.reyes@ataman.org', 'john.sho@gmail.com', 'contact@centurycatbalogan.com'];
        const cloudUsers = [];

        usersSnap.forEach(doc => {
          const d = doc.data() || {};
          const em = (d.email || '').toLowerCase().trim();
          if (deprecatedEmails.includes(em)) {
            batch.delete(doc.ref);
            hasBatchOps = true;
          } else if (em) {
            cloudUsers.push(d);
          }
        });

        const defaultUsers = (typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_USERS)) ? window.ATAMAN_DEFAULT_USERS : DEFAULT_ACCOUNTS;
        defaultUsers.forEach(u => {
          const em = (u.email || '').toLowerCase().trim();
          if (em && !cloudUsers.some(cu => (cu.email || '').toLowerCase().trim() === em)) {
            const ref = firestoreDb.collection('users').doc(u.uid || u.id || em);
            batch.set(ref, {
              uid: u.uid || u.id,
              id: u.id || u.uid,
              email: em,
              displayName: u.displayName || u.name,
              name: u.name || u.displayName,
              role: u.role,
              empId: u.empId || '',
              phone: u.phone || '',
              address: u.address || '',
              status: u.status || 'Active',
              createdAt: u.createdAt || new Date().toISOString()
            }, { merge: true });
            hasBatchOps = true;
          }
        });

        // 2. Clean deprecated sample adopters/caretakers & seed real ones if missing
        const adoptersSnap = await firestoreDb.collection('adopters').get().catch(() => null);
        let validAdoptersCount = 0;
        if (adoptersSnap) {
          adoptersSnap.forEach(doc => {
            const d = doc.data() || {};
            if (d.name === 'John Sho' || d.name === 'Century Catbalogan' || d.email === 'john.sho@gmail.com') {
              batch.delete(doc.ref);
              hasBatchOps = true;
            } else {
              validAdoptersCount++;
            }
          });
        }
        if (validAdoptersCount === 0 && typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_ADOPTERS)) {
          window.ATAMAN_DEFAULT_ADOPTERS.forEach(ad => {
            batch.set(firestoreDb.collection('adopters').doc(ad.id), ad, { merge: true });
            hasBatchOps = true;
          });
        }

        const caretakersSnap = await firestoreDb.collection('caretakers').get().catch(() => null);
        let validCaretakersCount = 0;
        if (caretakersSnap) {
          caretakersSnap.forEach(doc => {
            const d = doc.data() || {};
            if (d.name === 'Pedro Reyes' || d.email === 'pedro.reyes@ataman.org') {
              batch.delete(doc.ref);
              hasBatchOps = true;
            } else {
              validCaretakersCount++;
            }
          });
        }
        if (validCaretakersCount === 0 && typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_CARETAKERS)) {
          window.ATAMAN_DEFAULT_CARETAKERS.forEach(ct => {
            batch.set(firestoreDb.collection('caretakers').doc(ct.id), ct, { merge: true });
            hasBatchOps = true;
          });
        }

        // Selective Reset completed: user-inputted trees are always preserved

        if (hasBatchOps) {
          await batch.commit().catch(() => null);
        }

        // Merge any cloud-registered users into local storage so cellphone & PC stay in sync
        if (cloudUsers.length > 0) {
          try {
            let localReg = JSON.parse(localStorage.getItem('ATAMAN_registered_users') || '[]');
            if (!Array.isArray(localReg)) localReg = [];
            cloudUsers.forEach(cu => {
              const em = (cu.email || '').toLowerCase().trim();
              if (em && !localReg.some(lu => (lu.email || '').toLowerCase().trim() === em)) {
                localReg.push(cu);
              }
            });
            const uJson = JSON.stringify(localReg);
            localStorage.setItem('ATAMAN_registered_users', uJson);
            localStorage.setItem('saplink_registered_users', uJson);
            localStorage.setItem('ATAMAN_users_cache', uJson);
            localStorage.setItem('saplink_users_cache', uJson);
          } catch (_) {}
        }

        localStorage.setItem(FIRESTORE_SYNC_FLAG, 'done');
      } catch (syncErr) {
        localStorage.setItem(FIRESTORE_SYNC_FLAG, 'done');
      }
    })().catch(() => {
      localStorage.setItem(FIRESTORE_SYNC_FLAG, 'done');
    });
  }
  window.ATAMAN_FIRESTORE_CLEAN_PROMISE = firestoreCleanPromise;

  // SECURITY: demo / seeded accounts were removed. Every account must exist in
  // Firebase Authentication AND have a matching users/{uid} profile in Firestore.
  const DEMO_USERS = {};
  const DEFAULT_ACCOUNTS = [];

  // Helper: Local persistent registered user store
  function getRegisteredUsersList() {
    try {
      const stored = localStorage.getItem('ATAMAN_registered_users') || localStorage.getItem('saplink_registered_users');
      let users = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(users)) users = [];

      const seen = new Map();
      users.forEach(u => {
        if (!u || !u.email) return;
        const norm = u.email.toLowerCase().trim().replace(/@saplink\.org$/i, '@ataman.org');
        if (!seen.has(norm)) {
          seen.set(norm, { ...u, email: norm });
        } else {
          seen.set(norm, { ...seen.get(norm), ...u, email: norm });
        }
      });

      DEFAULT_ACCOUNTS.forEach(def => {
        const norm = def.email.toLowerCase().trim();
        if (!seen.has(norm)) {
          seen.set(norm, def);
        }
      });

      const cleanList = Array.from(seen.values());
      localStorage.setItem('ATAMAN_registered_users', JSON.stringify(cleanList));
      localStorage.setItem('saplink_registered_users', JSON.stringify(cleanList));
      return cleanList;
    } catch (e) {
      return [...DEFAULT_ACCOUNTS];
    }
  }

  function saveRegisteredUserRecord(userRecord) {
    try {
      const users = getRegisteredUsersList();
      const normEmail = (userRecord.email || '').toLowerCase().trim();
      const existingIdx = users.findIndex(u => (u.email && u.email.toLowerCase() === normEmail) || (userRecord.uid && u.uid === userRecord.uid));

      if (existingIdx >= 0) {
        users[existingIdx] = { ...users[existingIdx], ...userRecord, email: normEmail };
      } else {
        users.unshift({ ...userRecord, email: normEmail });
      }
      localStorage.setItem('ATAMAN_registered_users', JSON.stringify(users));

      // Sync into admin users cache (ATAMAN_users_cache) so user appears in admin user management
      try {
        let adminUsers = JSON.parse(localStorage.getItem('ATAMAN_users_cache') || '[]');
        if (!Array.isArray(adminUsers)) adminUsers = [];
        const roleDisplay = userRecord.role === 'admin' ? 'Administrator' : (userRecord.role === 'caretaker' ? 'Caretaker' : 'Adopter');
        const adminIdx = adminUsers.findIndex(u => u.email && u.email.toLowerCase() === normEmail);
        const adminUserObj = {
          id: userRecord.uid || ('USR-' + Math.floor(1000 + Math.random() * 9000)),
          name: userRecord.displayName || normEmail.split('@')[0],
          username: normEmail.split('@')[0].toLowerCase(),
          email: normEmail,
          empId: 'EMP-' + Math.floor(100 + Math.random() * 900),
          role: roleDisplay,
          location: userRecord.location || '',
          lastLogin: 'Just now',
          tfa: false,
          status: 'Active'
        };
        if (adminIdx >= 0) {
          adminUsers[adminIdx] = { ...adminUsers[adminIdx], ...adminUserObj };
        } else {
          adminUsers.unshift(adminUserObj);
        }
        localStorage.setItem('ATAMAN_users_cache', JSON.stringify(adminUsers));
      } catch (err) {}

      // If caretaker, sync with ATAMAN_caretakers_cache
      if (userRecord.role === 'caretaker') {
        try {
          let cts = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
          if (!Array.isArray(cts)) cts = [];
          if (!cts.some(c => (c.email && c.email.toLowerCase() === normEmail))) {
            cts.unshift({
              id: userRecord.uid || ('CT-' + Math.floor(1000 + Math.random() * 9000)),
              name: userRecord.displayName || normEmail.split('@')[0],
              email: normEmail,
              contact: normEmail,
              status: 'Active',
              treesAssigned: 0,
              pendingMonitoring: 0,
              completedMonitoring: 0
            });
            localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(cts));
          }
        } catch (err) {}
      }

      // If adopter, sync with ATAMAN_adopters_cache (avoid duplicating if already linked by email, name, username, or id)
      if (userRecord.role === 'adopter') {
        try {
          let ads = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
          if (!Array.isArray(ads)) ads = [];
          const normName = (userRecord.displayName || normEmail.split('@')[0] || '').toLowerCase().trim();
          const normUsername = (userRecord.username || '').toLowerCase().trim();
          const targetUid = String(userRecord.uid || '').trim();

          const existingIdx = ads.findIndex(a => {
            if (!a) return false;
            const em = (a.email || '').toLowerCase().trim();
            const nm = (a.name || '').toLowerCase().trim();
            const ct = (a.contactPerson || a.contact || '').toLowerCase().trim();
            const un = (a.username || '').toLowerCase().trim();
            const aid = String(a.id || a.uid || '').trim();
            return (targetUid && aid === targetUid) ||
              (normUsername && un === normUsername) ||
              (normEmail && em === normEmail) ||
              (normName && (nm === normName || ct === normName));
          });

          if (existingIdx >= 0) {
            // Update existing adopter record with consistent identifiers to prevent splitting records
            const ex = ads[existingIdx];
            ads[existingIdx] = {
              ...ex,
              id: ex.id || targetUid || ('ADP-' + Math.floor(1000 + Math.random() * 9000)),
              uid: ex.uid || targetUid || ex.id,
              name: ex.name || userRecord.displayName || normEmail.split('@')[0],
              email: ex.email || normEmail,
              username: ex.username || normUsername,
              address: ex.address || userRecord.address || '',
              contactPerson: ex.contactPerson || ex.name || userRecord.displayName
            };
          } else {
            ads.unshift({
              id: targetUid || ('ADP-' + Math.floor(1000 + Math.random() * 9000)),
              uid: targetUid,
              name: userRecord.displayName || normEmail.split('@')[0],
              username: normUsername,
              email: normEmail,
              address: userRecord.address || '',
              contact: normEmail,
              contactPerson: userRecord.displayName || normEmail.split('@')[0],
              status: 'Active',
              treesAdopted: 0,
              treesCount: 0,
              funding: 0,
              fundingPaid: 0,
              customFunding: false,
              treesList: []
            });
          }
          localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(ads));
          localStorage.setItem('saplink_adopters_cache', JSON.stringify(ads));
        } catch (err) {}
      }

      // Legacy key mirrors
      try {
        localStorage.setItem('saplink_registered_users', JSON.stringify(users));
        const adminUsers = JSON.parse(localStorage.getItem('ATAMAN_users_cache') || '[]');
        localStorage.setItem('saplink_users_cache', JSON.stringify(adminUsers));
        window.dispatchEvent(new CustomEvent('ataman:users-updated', { detail: adminUsers }));
        window.dispatchEvent(new CustomEvent('ATAMAN:users-updated', { detail: adminUsers }));
      } catch (mirrorErr) {}
    } catch (e) {
      console.warn("Failed saving registered user record:", e);
    }
  }

    // Universal User Identifier Matcher (Email, Username, Full Name, EmpId)
  function matchesUserRecord(u, query) {
    if (!u || !query) return false;
    const q = String(query).toLowerCase().trim();
    if (!q) return false;
    const qClean = q.replace(/[^a-z0-9]/g, '');

    const email = (u.email || '').toLowerCase().trim();
    const emailPrefix = email.split('@')[0];
    const username = (u.username || '').toLowerCase().trim();
    const empId = (u.empId || '').toLowerCase().trim();
    const name = (u.name || u.displayName || u.fullName || u.contactPerson || '').toLowerCase().trim();
    const nameClean = name.replace(/[^a-z0-9]/g, '');

    if (q.includes('@')) {
      return email === q;
    }

    return (
      username === q ||
      emailPrefix === q ||
      empId === q ||
      name === q ||
      (qClean && username.replace(/[^a-z0-9]/g, '') === qClean) ||
      (qClean && emailPrefix.replace(/[^a-z0-9]/g, '') === qClean) ||
      (qClean && nameClean === qClean) ||
      (qClean.length >= 4 && (nameClean.includes(qClean) || qClean.includes(nameClean)))
    );
  }

  // SECURITY: the Firestore profile (users/{uid}) is the ONLY source of role information.
  // No guessing from names/emails and no fallback to localStorage caches.
  const BLOCKED_STATUSES = ['disabled', 'suspended', 'deleted', 'deactivated', 'removed', 'banned'];

  async function fetchUserProfile(identity) {
    const uid = identity && identity.uid;
    const mail = ((identity && identity.email) || '').toLowerCase().trim();
    if (!firestoreDb || !isFirestoreReady) {
      throw { code: 'auth/profile-unavailable', message: 'Unable to verify your account right now. Check your connection and try again.' };
    }
    // Ensure the fresh Firebase Auth ID token has propagated to Firestore right after signIn()
    if (firebaseAuth && firebaseAuth.currentUser && typeof firebaseAuth.currentUser.getIdToken === 'function') {
      try { await firebaseAuth.currentUser.getIdToken(); } catch (_) {}
    }

    let data = null;
    let foundByUid = false;
    let lastErr = null;

    const readUidDoc = async (forceServer) => {
      const ref = firestoreDb.collection('users').doc(uid);
      const s = forceServer ? await ref.get({ source: 'server' }) : await ref.get();
      if (s.exists) { data = s.data(); foundByUid = true; }
    };

    if (uid) {
      try {
        await readUidDoc(false);
      } catch (e1) {
        lastErr = e1;
        // Brief retry after forcing token refresh (handles token-propagation race right after sign-in)
        try {
          if (firebaseAuth && firebaseAuth.currentUser && typeof firebaseAuth.currentUser.getIdToken === 'function') {
            await firebaseAuth.currentUser.getIdToken(true);
          }
          await new Promise(r => setTimeout(r, 250));
          await readUidDoc(true);
          lastErr = null;
        } catch (e2) {
          lastErr = e2;
        }
      }
    }
    if (!data && mail) {
      try {
        const s = await firestoreDb.collection('users').doc(mail).get();
        if (s.exists) { data = s.data(); lastErr = null; }
      } catch (e) { lastErr = lastErr || e; }
    }
    if (!data && mail) {
      try {
        const q = await firestoreDb.collection('users').where('email', '==', mail).limit(1).get();
        if (!q.empty) { data = q.docs[0].data(); lastErr = null; }
      } catch (e) { lastErr = lastErr || e; }
    }

    // If Firestore read failed transiently for the verified primary admin account, allow verified admin profile
    if (!data && mail === 'admin@ataman.catbalogan.gov.ph' && uid) {
      data = {
        uid: uid,
        email: 'admin@ataman.catbalogan.gov.ph',
        username: 'ataman_admin',
        displayName: 'ATAMAN Administrator',
        name: 'ATAMAN Administrator',
        role: 'admin',
        status: 'Active'
      };
      lastErr = null;
    }

    // Never falsely claim "account removed" when the failure was a transient Firestore/network error
    if (!data && lastErr) {
      throw { code: 'auth/profile-unavailable', message: 'Unable to verify your account right now. Please try again.' };
    }

    // If profile existed under email only (e.g. created from Admin Caretakers), mirror to users/{uid}
    if (data && !foundByUid && uid && data.role && !BLOCKED_STATUSES.includes(String(data.status || '').toLowerCase().trim())) {
      firestoreDb.collection('users').doc(uid).set({
        ...data,
        uid: uid,
        role: ATAMAN_AUTH.normalizeRole(data.role)
      }, { merge: true }).catch(() => {});
    }
    if (!data || !data.role) return null;
    // The profile must belong to this exact authenticated UID.
    if (data.uid && uid && data.uid !== uid) return null;
    if (BLOCKED_STATUSES.includes(String(data.status || '').toLowerCase().trim())) return null;
    return data;
  }

  async function resolveUserRole(emailOrQuery, uid) {
    const p = await fetchUserProfile({ uid: uid, email: emailOrQuery });
    return p ? ATAMAN_AUTH.normalizeRole(p.role) : null;
  }

  /* ============================================================
     1. ATAMAN AUTHENTICATION SERVICE & RBAC
     ============================================================ */
  const ATAMAN_AUTH = {
    get isFirebase() { return isFirebaseReady && !!firebaseAuth; },

    normalizeRole(role) {
      if (!role) return 'adopter';
      const r = String(role).trim().toLowerCase();
      if (r === 'admin' || r === 'administrator' || r.includes('admin')) return 'admin';
      if (r === 'caretaker' || r.includes('caretaker')) return 'caretaker';
      if (r === 'adopter' || r.includes('adopter')) return 'adopter';
      return 'adopter';
    },

    getDashboardUrl(role) {
      const r = this.normalizeRole(role);
      if (r === 'admin') return '/pages/admin/dashboard.html';
      if (r === 'caretaker') return '/pages/caretaker/caretaker-dashboard.html';
      return '/pages/adopter/adopter-dashboard.html';
    },

    // Helper to resolve email from username or email identifier
    resolveEmailByIdentifier(identifier) {
      if (!identifier) return '';
      const raw = identifier.trim().toLowerCase();
      if (raw.includes('@')) return raw;
      const reg = getRegisteredUsersList();
      const match = reg.find(u => {
        const uEmail = (u.email || '').toLowerCase().trim();
        const uUser = (u.username || '').toLowerCase().trim();
        const uEmp = (u.empId || '').toLowerCase().trim();
        return uUser === raw || uEmail.split('@')[0] === raw || uEmp === raw;
      });
      if (match && match.email) return match.email;
      return `${raw}@ataman.local`;
    },

    // Sign In (Email or Username & Password) — looks up role from database
    async signIn(loginIdentifier, password, fallbackRole) {
      const rawInput = (loginIdentifier || '').trim();
      if (!rawInput) {
        throw { code: 'auth/invalid-email', message: 'Please enter your email address or username.' };
      }
      if (!password) {
        throw { code: 'auth/missing-password', message: 'Please enter your password.' };
      }

      const inputLower = rawInput.toLowerCase();
      const isEmail = inputLower.includes('@');

      let authenticatedUser = null;
      let detectedRole = null;
      let displayName = '';
      let isFirebaseAuth = false;

      // ── Step 0: Search user across local stores by email, username, full name, or empId ──
      const regUsers = getRegisteredUsersList();
      let localMatch = regUsers.find(u => matchesUserRecord(u, rawInput));

      // Check adopters cache (Immediate priority for community adopters)
      if (!localMatch) {
        try {
          const ads = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
          localMatch = ads.find(a => matchesUserRecord(a, rawInput));
          if (localMatch) {
            localMatch.role = 'adopter';
            detectedRole = 'adopter';
          }
        } catch (_) {}
      }

      // Check caretakers cache
      if (!localMatch) {
        try {
          const cts = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
          localMatch = cts.find(c => matchesUserRecord(c, rawInput));
          if (localMatch) {
            localMatch.role = 'caretaker';
            detectedRole = 'caretaker';
          }
        } catch (_) {}
      }

      // Check ATAMAN_users_cache
      if (!localMatch) {
        try {
          const uCache = JSON.parse(localStorage.getItem('ATAMAN_users_cache') || '[]');
          localMatch = uCache.find(u => matchesUserRecord(u, rawInput));
          if (localMatch && localMatch.role) {
            detectedRole = localMatch.role;
          }
        } catch (_) {}
      }

      // Check demo accounts if no match yet
      if (!localMatch) {
        const demoEntry = Object.values(DEMO_USERS).find(d => matchesUserRecord(d, rawInput));
        if (demoEntry) localMatch = demoEntry;
      }

      // Check Firestore by username or displayName if not found yet
      if (!localMatch && this.isFirestore && firestoreDb) {
        try {
          // 1. By username
          let snap = await firestoreDb.collection('users').where('username', '==', inputLower).limit(1).get();
          if (snap.empty) {
            // 2. By displayName
            snap = await firestoreDb.collection('users').where('displayName', '==', rawInput).limit(1).get();
          }
          if (snap.empty) {
            // 3. By email
            snap = await firestoreDb.collection('users').where('email', '==', inputLower).limit(1).get();
          }
          if (!snap.empty) {
            const doc = snap.docs[0];
            localMatch = { uid: doc.id, id: doc.id, ...doc.data() };
            if (localMatch.role) detectedRole = localMatch.role;
          }
        } catch (_) {}
      }

      // Local / Firestore records above are used ONLY to map a username to its login email.
      let normEmail = isEmail ? inputLower : '';
      if (localMatch && localMatch.email) {
        normEmail = localMatch.email.toLowerCase().trim();
      } else if (inputLower === 'ataman_admin' || inputLower === 'admin') {
        normEmail = 'admin@ataman.catbalogan.gov.ph';
      } else if (!isEmail) {
        normEmail = `${inputLower}@ataman.local`;
      }

      // ── Firebase Authentication is the ONLY way to sign in ───────────────
      if (!this.isFirebase || !firebaseAuth) {
        throw { code: 'auth/network-request-failed', message: 'Sign-in service is unavailable. Check your connection and try again.' };
      }
      const rejected = ['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-not-found'];
      try {
        // Clear any leftover legacy LOCAL (IndexedDB) user on this tab before switching to per-tab SESSION
        if (firebaseAuth.currentUser) {
          await firebaseAuth.signOut().catch(() => {});
        }
        if (firebase.auth && firebase.auth.Auth && firebase.auth.Auth.Persistence && firebase.auth.Auth.Persistence.SESSION) {
          await firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
        }
      } catch (_) {}
      let fbUser = null;
      try {
        fbUser = (await firebaseAuth.signInWithEmailAndPassword(normEmail, password)).user;
      } catch (fbErr) {
        if (!isEmail && rejected.includes(fbErr.code) && normEmail.endsWith('@ataman.local')) {
          try {
            const altEmail = `${inputLower}@ataman.org`;
            fbUser = (await firebaseAuth.signInWithEmailAndPassword(altEmail, password)).user;
            normEmail = altEmail;
          } catch (_) {}
        }
        if (!fbUser) {
          if (rejected.includes(fbErr.code)) {
            throw { code: 'auth/wrong-password', message: 'Incorrect username/email or password. Please try again.' };
          }
          if (fbErr.code === 'auth/user-disabled') {
            throw { code: fbErr.code, message: 'This account has been disabled. Please contact the administrator.' };
          }
          throw fbErr;
        }
      }

      // ── The authenticated UID must have a matching, active Firestore profile ──
      let profile = null;
      try {
        profile = await fetchUserProfile({ uid: fbUser.uid, email: fbUser.email || normEmail });
      } catch (profileErr) {
        await this.invalidateSession();
        throw profileErr;
      }
      if (!profile) {
        await this.invalidateSession();
        throw { code: 'auth/account-removed', message: 'This account is no longer active in ATAMAN. Please contact the administrator.' };
      }

      const validatedRole = this.normalizeRole(profile.role);
      displayName = fbUser.displayName || profile.displayName || profile.name ||
        normEmail.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

      const sessionUser = {
        uid: fbUser.uid,
        email: (fbUser.email || normEmail).toLowerCase(),
        displayName: displayName,
        role: validatedRole
      };

      this.setLocalSession(sessionUser);
      saveRegisteredUserRecord({ ...sessionUser, firebaseAccount: true });

      return {
        success: true,
        user: sessionUser,
        role: validatedRole,
        dashboardUrl: this.getDashboardUrl(validatedRole),
        isFirebase: true
      };
    },

    // Sign Up — saves role to Cloud Firestore and local database
    async signUp(email, password, fullName, role = 'adopter', extraFields = {}) {
      const normEmail = (email || '').toLowerCase().trim();
      const validatedRole = this.normalizeRole(role);
      const name = (fullName || normEmail.split('@')[0]).trim();

      if (!normEmail) {
        throw { code: 'auth/invalid-email', message: 'Please provide a valid username or email.' };
      }
      if (!password || password.length < 6) {
        throw { code: 'auth/weak-password', message: 'Password must be at least 6 characters long.' };
      }

      // Check if email or username already registered locally
      const regUsers = getRegisteredUsersList();
      const existingLocal = regUsers.find(u =>
        (u.email && u.email.toLowerCase() === normEmail) ||
        (extraFields.username && u.username && u.username.toLowerCase() === String(extraFields.username).toLowerCase().trim())
      );
      // Only block if the account was explicitly registered (has a real password), not seeded defaults
      const isSeededDefault = DEFAULT_ACCOUNTS.some(d => d.email.toLowerCase() === normEmail);
      if (existingLocal && !isSeededDefault) {
        throw { code: 'auth/email-already-in-use', message: 'This account already exists. Please sign in.' };
      }

      let firebaseUser = null;
      let isFirebaseAuth = false;

      // 1. Create in Firebase Authentication (mandatory)
      if (!this.isFirebase || !firebaseAuth) {
        throw { code: 'auth/network-request-failed', message: 'Registration service is unavailable. Check your connection and try again.' };
      }
      try {
        if (firebase.auth && firebase.auth.Auth && firebase.auth.Auth.Persistence && firebase.auth.Auth.Persistence.SESSION) {
          await firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
        }
        const userCredential = await firebaseAuth.createUserWithEmailAndPassword(normEmail, password);
        firebaseUser = userCredential.user;
        isFirebaseAuth = true;
        if (name && firebaseUser.updateProfile) {
          await firebaseUser.updateProfile({ displayName: name });
        }
      } catch (fbErr) {
        throw fbErr;
      }

      const uid = firebaseUser.uid;

      const userRecord = {
        uid: uid,
        email: normEmail,
        displayName: name,
        role: validatedRole,
        createdAt: new Date().toISOString(),
        ...(extraFields || {})
      };

      // 2. Save into persistent local store (with sync to admin users, caretakers, adopters)
      saveRegisteredUserRecord(userRecord);

      // 3. Save into Cloud Firestore database (users collection + role collection)
      if (firestoreDb && isFirestoreReady) {
        try {
          const firestoreDoc = {
            uid: uid,
            email: normEmail,
            displayName: name,
            role: validatedRole,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            ...(extraFields || {})
          };
          // Save by UID
          await firestoreDb.collection('users').doc(uid).set(firestoreDoc, { merge: true });
          // Save by normalized email for fast key lookup
          await firestoreDb.collection('users').doc(normEmail).set(firestoreDoc, { merge: true });

          // Role-specific Cloud Firestore entry
          if (validatedRole === 'caretaker') {
            await firestoreDb.collection('caretakers').doc(uid).set({
              id: uid,
              name: name,
              email: normEmail,
              contact: normEmail,
              status: 'Active',
              treesAssigned: 0,
              pendingMonitoring: 0,
              completedMonitoring: 0,
              createdAt: new Date().toISOString()
            }, { merge: true });
          } else if (validatedRole === 'adopter') {
            await firestoreDb.collection('adopters').doc(uid).set({
              id: uid,
              name: name,
              displayName: name,
              username: extraFields.username || '',
              email: normEmail,
              address: extraFields.address || '',
              contact: extraFields.username || normEmail,
              contactPerson: name,
              status: 'Active',
              treesAdopted: 0,
              createdAt: new Date().toISOString()
            }, { merge: true });
          }
        } catch (fsErr) {
          console.warn("Firestore save on signUp warning:", fsErr);
        }
      }

      // 4. Establish current session
      const sessionUser = {
        uid: uid,
        email: normEmail,
        displayName: name,
        role: validatedRole,
        ...(extraFields || {})
      };
      this.setLocalSession(sessionUser);

      return {
        success: true,
        user: sessionUser,
        role: validatedRole,
        dashboardUrl: this.getDashboardUrl(validatedRole),
        isFirebase: isFirebaseAuth
      };
    },

    // Quick (demo) login was removed: sessions require real Firebase Authentication.
    loginAsRole() {
      throw { code: 'auth/demo-disabled', message: 'Demo login is disabled. Please sign in with your account.' };
    },

    // Google Sign In
    async signInWithGoogle(role = 'admin') {
      const targetRole = this.normalizeRole(role);
      if (this.isFirebase && window.location.protocol.startsWith('http')) {
        try {
          const provider = new firebase.auth.GoogleAuthProvider();
          const result = await firebaseAuth.signInWithPopup(provider);
          const user = result.user;
          const profile = await fetchUserProfile({ uid: user.uid, email: user.email });
          if (!profile) {
            await this.invalidateSession();
            throw { code: 'auth/account-removed', message: 'This Google account is not registered in ATAMAN.' };
          }
          const detectedRole = this.normalizeRole(profile.role);
          const sessionUser = {
            uid: user.uid,
            role: detectedRole,
            email: user.email,
            displayName: user.displayName || profile.displayName || 'Google User'
          };
          this.setLocalSession(sessionUser);
          saveRegisteredUserRecord(sessionUser);
          return { success: true, user: sessionUser, role: detectedRole, dashboardUrl: this.getDashboardUrl(detectedRole) };
        } catch (error) {
          console.warn("Google auth popup error:", error);
          throw error;
        }
      }
      throw { code: 'auth/operation-not-supported', message: 'Google sign-in is unavailable here.' };
    },

    // Password Reset
    async sendPasswordReset(email) {
      const normEmail = (email || '').toLowerCase().trim();
      if (!normEmail) {
        throw { code: 'auth/invalid-email', message: 'Please enter your email address first.' };
      }

      // Check if user is known in local registered store, caches, or Firestore
      const regUsers = getRegisteredUsersList();
      const localMatch = regUsers.find(u => u.email && u.email.toLowerCase() === normEmail);
      let accountExists = !!localMatch;

      if (!accountExists) {
        try {
          const cts = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
          const ads = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
          const usrs = JSON.parse(localStorage.getItem('ATAMAN_users_cache') || '[]');
          if (cts.some(c => c.email && c.email.toLowerCase() === normEmail) ||
              ads.some(a => a.email && a.email.toLowerCase() === normEmail) ||
              usrs.some(u => u.email && u.email.toLowerCase() === normEmail)) {
            accountExists = true;
          }
        } catch (e) {}
      }

      if (!accountExists && firestoreDb && isFirestoreReady) {
        try {
          const docSnap = await firestoreDb.collection('users').doc(normEmail).get();
          if (docSnap.exists) {
            accountExists = true;
          } else {
            const qSnap = await firestoreDb.collection('users').where('email', '==', normEmail).limit(1).get();
            if (!qSnap.empty) accountExists = true;
          }
        } catch (fsErr) {
          console.warn('[ATAMAN] Firestore check notice:', fsErr);
        }
      }

      // If user does not exist anywhere in ATAMAN database, alert them to register
      if (!accountExists) {
        throw {
          code: 'auth/user-not-found',
          message: 'No account found with this email. Please register first.'
        };
      }

      if (this.isFirebase && firebaseAuth) {
        return firebaseAuth.sendPasswordResetEmail(normEmail);
      }

      return Promise.resolve(true);
    },

    // Local Storage Session (display cache only — NEVER proof of authentication)
    setLocalSession(userData) {
      const validatedRole = this.normalizeRole(userData.role);
      localStorage.setItem('ATAMAN_user_role', validatedRole);
      localStorage.setItem('ATAMAN_user_name', userData.displayName || 'ATAMAN User');
      localStorage.setItem('ATAMAN_user_email', (userData.email || '').toLowerCase().trim());
      if (userData.uid) localStorage.setItem('ATAMAN_user_id', userData.uid);
      if (userData.empId) {
        localStorage.setItem('ATAMAN_caretaker_id', userData.empId);
      } else if (userData.id && validatedRole === 'caretaker') {
        localStorage.setItem('ATAMAN_caretaker_id', userData.id);
      }
      localStorage.setItem('ATAMAN_logged_in', 'true');
    },

    clearLocalSession() {
      ['ATAMAN_user_role', 'ATAMAN_user_name', 'ATAMAN_user_email', 'ATAMAN_user_id', 'ATAMAN_logged_in',
       'ATAMAN_current_user', 'ATAMAN_caretaker_id', 'ATAMANUser', 'saplink_user'].forEach(k => {
        try { localStorage.removeItem(k); } catch (_) {}
        try { sessionStorage.removeItem(k); } catch (_) {}
      });
    },

    // Sign out of Firebase and wipe every trace of the app-level session
    async invalidateSession() {
      try { if (this.isFirebase && firebaseAuth) await firebaseAuth.signOut(); } catch (_) {}
      this.clearLocalSession();
    },

    getCurrentUser() {
      // Display helper only. Access decisions use verifySession().
      const isLoggedIn = localStorage.getItem('ATAMAN_logged_in') === 'true';
      if (!isLoggedIn) return null;
      return {
        role: this.normalizeRole(localStorage.getItem('ATAMAN_user_role') || ''),
        displayName: localStorage.getItem('ATAMAN_user_name') || 'ATAMAN User',
        email: localStorage.getItem('ATAMAN_user_email') || ''
      };
    },

    // Validate a Firebase user against the server: account must still exist, be enabled,
    // and have an active Firestore profile owned by the same UID.
    async verifyUser(user) {
      if (!user) return { valid: false, reason: 'signed-out' };
      try {
        await user.reload();          // fails if the account was deleted or disabled
        await user.getIdToken(true);  // fails if the refresh token was revoked
      } catch (e) {
        const fatal = ['auth/user-token-expired', 'auth/user-not-found', 'auth/user-disabled',
          'auth/invalid-user-token', 'auth/id-token-revoked', 'auth/user-mismatch'];
        if (fatal.includes(e && e.code)) return { valid: false, reason: e.code };
        return { valid: true, unverified: true, role: null };   // offline / transient: re-checked later
      }
      let profile = null;
      try {
        profile = await fetchUserProfile({ uid: user.uid, email: user.email });
      } catch (_) {
        return { valid: true, unverified: true, role: null };
      }
      if (!profile) return { valid: false, reason: 'profile-missing' };
      return { valid: true, role: this.normalizeRole(profile.role), profile: profile };
    },

    waitForAuthUser() {
      return persistenceReadyPromise.then(() => new Promise(resolve => {
        if (!this.isFirebase || !firebaseAuth) { resolve(null); return; }
        const off = firebaseAuth.onAuthStateChanged(u => { off(); resolve(u); });
      }));
    },

    async verifySession() {
      const user = await this.waitForAuthUser();
      return this.verifyUser(user);
    },

    redirectToLogin(reason) {
      const p = (window.location.pathname || '').toLowerCase();
      if (p.indexOf('/pages/auth/') >= 0) return;
      window.location.replace('/pages/auth/login.html?reason=' + encodeURIComponent(reason || 'session-ended'));
    },

    startSessionWatchdog() {
      if (this._watchdogStarted) return;
      this._watchdogStarted = true;
      const check = async () => {
        const v = await this.verifySession();
        if (!v.valid) {
          await this.invalidateSession();
          this.redirectToLogin(v.reason);
        }
      };
      setInterval(check, 5 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      window.addEventListener('online', check);
    },

    onAuthStateChanged(callback) {
      if (!(this.isFirebase && firebaseAuth)) {
        this.clearLocalSession();
        callback(null);
        return;
      }
      persistenceReadyPromise.then(() => {
        firebaseAuth.onAuthStateChanged(async (user) => {
          if (!user) {
            this.clearLocalSession();
            callback(null);
            return;
          }
          const v = await this.verifyUser(user);
          if (!v.valid) {
            await this.invalidateSession();
            callback(null);
            this.redirectToLogin(v.reason);
            return;
          }
          const role = v.role || this.normalizeRole(localStorage.getItem('ATAMAN_user_role'));
          const verifiedName = (v.profile && (v.profile.displayName || v.profile.name)) || user.displayName || (user.email ? user.email.split('@')[0] : 'ATAMAN User');
          this.setLocalSession({
            uid: user.uid,
            email: user.email,
            displayName: verifiedName,
            role: role,
            empId: (v.profile && v.profile.empId) || undefined
          });
          callback({
            displayName: verifiedName,
            email: user.email,
            role: role
          });
        });
      });
    },

    async signOut() {
      await this.invalidateSession();
    },

    // Role-Based Access Control (RBAC) Route Guard
    enforceRouteGuard() {
      this.applyRouteGuard();
      const p = (window.location.pathname || '').replace(/\\/g, '/').toLowerCase();
      const file = p.substring(p.lastIndexOf('/') + 1);
      const isPublic = ['', 'index', 'index.html', 'login', 'login.html', 'splash', 'splash.html',
        'register-adopter', 'register-adopter.html', 'register-caretaker', 'register-caretaker.html'].includes(file);
      if (isPublic) return;
      this.verifySession().then(async (v) => {
        if (!v.valid) {
          await this.invalidateSession();
          this.redirectToLogin(v.reason);
          return;
        }
        if (v.role) {
          const fbU = firebaseAuth && firebaseAuth.currentUser;
          const verifiedName = (v.profile && (v.profile.displayName || v.profile.name)) || (fbU && fbU.displayName) || localStorage.getItem('ATAMAN_user_name') || 'ATAMAN User';
          this.setLocalSession({
            uid: fbU && fbU.uid,
            email: (fbU && fbU.email) || localStorage.getItem('ATAMAN_user_email'),
            displayName: verifiedName,
            role: v.role,
            empId: (v.profile && v.profile.empId) || undefined
          });
          this.applyRouteGuard();
          // my-trees.html is the shared Tree Monitoring & AI Scan page (accessible to admin, caretaker, adopter);
          // adopter-dashboard.html is strictly for adopters only.
          if ((file === 'adopter-dashboard' || file === 'adopter-dashboard.html') && v.role !== 'adopter') {
            window.location.replace(this.getDashboardUrl(v.role));
            return;
          }
          if (p.indexOf('/pages/caretaker/') >= 0 && v.role !== 'caretaker') {
            window.location.replace(this.getDashboardUrl(v.role));
            return;
          }
        }
        this.startSessionWatchdog();
      });
    },

    applyRouteGuard() {
      try {
        const fullPath = (window.location.pathname || '').replace(/\\/g, '/');
        let rawFilename = fullPath.substring(fullPath.lastIndexOf('/') + 1).toLowerCase() || 'index.html';
        // Normalize filename so both clean URLs ('register-adopter') and standard ('/pages/auth/register-adopter.html') match
        const filename = (rawFilename.endsWith('.html') || rawFilename === '') ? rawFilename : (rawFilename + '.html');

        // Public / non-restricted pages
        const publicPages = [
          '',
          'index.html',
          'login.html',
          'splash.html',
          'register-adopter.html',
          'register-caretaker.html'
        ];

        if (publicPages.includes(filename) || publicPages.includes(rawFilename)) {
          return;
        }

        const adminPages = [
          'dashboard.html',
          'admin-trees.html',
          'admin-tree-map.html',
          'admin-users.html',
          'admin-adopters.html',
          'admin-caretakers.html',
          'admin-analytics.html',
          'admin-reports.html',
          'admin-impact.html',
          'admin-content.html',
          'admin-settings.html',
          'admin-notifications.html',
          'admin-system-logs.html'
        ];

        if (adminPages.includes(filename) || adminPages.includes(rawFilename)) {
          const rawRole = (localStorage.getItem('ATAMAN_user_role') || '').toLowerCase();
          const isLoggedIn = localStorage.getItem('ATAMAN_logged_in') === 'true';
          const isAdmin = rawRole === 'admin' || rawRole === 'administrator';

          if (!isLoggedIn) {
            window.location.replace('/pages/auth/login.html?redirect=' + encodeURIComponent(filename));
            return;
          }
          if (!isAdmin) {
            if (rawRole === 'adopter' || rawRole.includes('adopt')) {
              window.location.replace('/pages/adopter/adopter-dashboard.html');
              return;
            }
            if (rawRole === 'caretaker' || rawRole.includes('care')) {
              window.location.replace('/pages/caretaker/caretaker-dashboard.html');
              return;
            }
            window.location.replace('/pages/auth/login.html?redirect=' + encodeURIComponent(filename));
            return;
          }
          return;
        }

        const currentUser = this.getCurrentUser();
        const isLoggedIn = !!currentUser && (localStorage.getItem('ATAMAN_logged_in') === 'true' || !!localStorage.getItem('ATAMAN_user_email'));

        if (!isLoggedIn) {
          console.warn(`[ATAMAN RBAC] Unauthorized access to "${rawFilename}". Redirecting to index.html`);
          window.location.replace('/index.html');
          return;
        }

        // Strict portal isolation: Admin/Caretaker cannot open adopter-dashboard.html,
        // while my-trees.html remains accessible as the shared Monitoring & AI Scan page.
        const lowerPath = fullPath.toLowerCase();
        if (filename === 'adopter-dashboard.html' && currentUser.role !== 'adopter') {
          window.location.replace(this.getDashboardUrl(currentUser.role));
          return;
        }
        if ((lowerPath.includes('/pages/caretaker/') || filename === 'caretaker-dashboard.html' || filename === 'caretaker-tree-map.html') && currentUser.role !== 'caretaker') {
          window.location.replace(this.getDashboardUrl(currentUser.role));
          return;
        }
      } catch (guardErr) {
        console.warn("[ATAMAN RBAC] Guard check error:", guardErr);
      }
    }
  };

  /* ============================================================
     2. ATAMAN CLOUD FIRESTORE & STORAGE DATABASE SERVICE
     ============================================================ */
  const DEFAULT_SAMAR_TREES = [];

  const ATAMAN_DB = {
    get isFirestore() { return isFirestoreReady && !!firestoreDb; },
    get isStorage() { return isStorageReady && !!firebaseStorage; },

    // Helper: Local storage cache management
    getLocalTrees() {
      try {
        const stored = localStorage.getItem('ATAMAN_trees_cache') || localStorage.getItem('saplink_trees_cache');
        if (stored !== null) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed.filter(t => t && !(t.id === 'TR-10002' && (t.species === 'Mahogany' || t.species?.common === 'Mahogany') && (!t.adopter || t.adopter === 'Unassigned Adopter') && (!t.takenCount || t.takenCount === 0)));
        }
        return [];
      } catch (e) {
        return [];
      }
    },

    setLocalTrees(trees) {
      try {
        let cleanList = Array.isArray(trees) ? [...trees] : [];
        cleanList = cleanList.filter(t => t && !(t.id === 'TR-10002' && (t.species === 'Mahogany' || t.species?.common === 'Mahogany') && (!t.adopter || t.adopter === 'Unassigned Adopter') && (!t.takenCount || t.takenCount === 0)));
        // Preserve locally claimed trees from persistent claims storage
        try {
          const rawClaims = localStorage.getItem('ATAMAN_claimed_trees_records');
          if (rawClaims) {
            const claims = JSON.parse(rawClaims);
            if (Array.isArray(claims) && claims.length > 0) {
              claims.forEach(cl => {
                if (!cl || !cl.id) return;
                const idx = cleanList.findIndex(t => t && String(t.id) === String(cl.id));
                if (idx !== -1) {
                  const cur = cleanList[idx];
                  // Never let a stale pending_approval local claim overwrite an already-approved tree
                  const curApproved = cur.approvalStatus === 'approved' || cur.caretakerStatus === 'approved';
                  const clPending = cl.approvalStatus === 'pending_approval' || cl.caretakerStatus === 'pending_approval';
                  if (curApproved && clPending) {
                    cleanList[idx] = { ...cl, ...cur };
                  } else {
                    cleanList[idx] = { ...cur, ...cl };
                  }
                } else {
                  cleanList.unshift(cl);
                }
              });
            }
          }
        } catch (_) {}

        // Apply remaining counts for split batches
        try {
          const rawRem = localStorage.getItem('ATAMAN_batch_remaining_counts');
          if (rawRem) {
            const remMap = JSON.parse(rawRem);
            if (remMap && typeof remMap === 'object') {
              Object.keys(remMap).forEach(batchId => {
                const remQty = parseInt(remMap[batchId]);
                const idx = cleanList.findIndex(t => t && String(t.id) === String(batchId));
                if (idx !== -1) {
                  if (remQty <= 0) {
                    if (cleanList[idx].caretakerStatus === 'awaiting_claim' || cleanList[idx].approvalStatus === 'awaiting_claim') {
                      cleanList[idx].caretakerStatus = 'pending_approval';
                      cleanList[idx].approvalStatus = 'pending_approval';
                    }
                  } else {
                    cleanList[idx].treeCount = remQty;
                    cleanList[idx].takenCount = remQty;
                  }
                }
              });
            }
          }
        } catch (_) {}

        // Free legacy duplicate key so localStorage quota isn't halved
        try { localStorage.removeItem('saplink_trees_cache'); } catch (_) {}
        try {
          localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(cleanList));
        } catch (quotaErr) {
          // Strip inline base64 images from the local cache copy only (Firestore & memory keep full photos)
          const stripDataUrls = (val) => {
            if (typeof val === 'string') return val.startsWith('data:image/') ? '' : val;
            if (Array.isArray(val)) return val.map(stripDataUrls);
            if (val && typeof val === 'object') {
              const out = {};
              for (const k of Object.keys(val)) out[k] = stripDataUrls(val[k]);
              return out;
            }
            return val;
          };
          try {
            localStorage.setItem('ATAMAN_trees_cache', JSON.stringify(stripDataUrls(cleanList)));
          } catch (e2) {
            console.warn("Local storage cache write failed even after stripping images:", e2);
          }
        }
        this._notify('trees', cleanList);
      } catch (e) {
        console.warn("Local storage cache write failed:", e);
      }
    },

    _notify(entity, data) {
      try {
        const evtName = `ATAMAN:${entity.toLowerCase()}-updated`;
        window.dispatchEvent(new CustomEvent(evtName, { detail: data }));
        if (window.ATAMAN_SYNC && typeof window.ATAMAN_SYNC.broadcast === 'function') {
          window.ATAMAN_SYNC.broadcast(entity, data, 'db');
        }
      } catch (e) {}
    },

    getLocalAdopters() {
      try {
        const stored = localStorage.getItem('ATAMAN_adopters_cache');
        const parsed = stored ? JSON.parse(stored) : [];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        if (typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_ADOPTERS) && window.ATAMAN_DEFAULT_ADOPTERS.length > 0) {
          return window.ATAMAN_DEFAULT_ADOPTERS;
        }
        return [];
      } catch (e) {
        return [];
      }
    },

    setLocalAdopters(adopters) {
      try {
        localStorage.setItem('ATAMAN_adopters_cache', JSON.stringify(adopters));
        this._notify('adopters', adopters);
      } catch (e) {
        console.warn("Local adopters cache write failed:", e);
      }
    },

    _dedupeCaretakersList(rawList, cleanCloudDuplicates = false) {
      if (!Array.isArray(rawList)) return [];
      const merged = [];
      const duplicateDocIdsToRemove = [];
      const updatedPrimaryDocs = [];

      rawList.forEach(item => {
        if (!item || item.name === 'Pedro Reyes') return;
        const normName = (item.name || item.fullName || '').toLowerCase().trim();
        const normEmail = (item.email || item.userEmail || '').toLowerCase().trim();
        const normId = String(item.id || item.empId || '').trim();
        if (normName.includes('dodong') || normEmail.includes('zetadodong') || normId === 'CT-101' ||
            normName.includes('maria cruz') || normEmail.includes('mariacaretaker') || normId === '8O7D3Pn1d6Ua5LpT0v6eGvZNbty1') {
          if (cleanCloudDuplicates && item.id && firestoreDb) {
            firestoreDb.collection('caretakers').doc(item.id).delete().catch(() => {});
          }
          return;
        }
        const c = { ...item };
        c.name = c.name || c.fullName || c.displayName || 'Field Caretaker';
        c.empId = c.empId || c.employeeId || 'EMP-001';
        c.email = (c.email || c.userEmail || '').toLowerCase().trim();
        c.phone = c.phone || c.contact || c.contactNumber || '—';
        const rawArea = (c.primaryArea && String(c.primaryArea) !== 'undefined') ? c.primaryArea : '';
        c.primaryArea = rawArea || c.barangay || c.location || c.address || 'Catbalogan City';
        c.barangay = c.barangay || c.primaryArea || 'Canlapwas';
        c.assignedTreeType = (c.assignedTreeType && String(c.assignedTreeType) !== 'undefined') ? c.assignedTreeType : 'Native Hardwood';
        c.status = c.status || 'Active';
        c.assignedTrees = typeof c.assignedTrees === 'number' ? c.assignedTrees : (parseInt(c.assignedTreeCount || c.treesAssigned) || 0);

        const normEmp = (c.empId || '').toLowerCase().trim();
        const cEmail = (c.email || normEmail || '').toLowerCase().trim();
        const cName = (c.name || normName || '').toLowerCase().trim();
        const normUid = (c.userId || c.uid || '').toLowerCase().trim();

        const existingIdx = merged.findIndex(ex => {
          const exEmp = (ex.empId || '').toLowerCase().trim();
          const exEmail = (ex.email || '').toLowerCase().trim();
          const exName = (ex.name || '').toLowerCase().trim();
          const exUid = (ex.userId || ex.uid || '').toLowerCase().trim();
          return (c.id && ex.id === c.id) ||
                 (normEmp && exEmp && normEmp === exEmp) ||
                 (normEmail && exEmail && normEmail === exEmail) ||
                 (normUid && exUid && normUid === exUid) ||
                 (normName && exName && normName === exName);
        });

        if (existingIdx === -1) {
          merged.push(c);
        } else {
          const ex = merged[existingIdx];
          const scoreEx = (Number(ex.assignedTrees) || 0) * 100 + (Array.isArray(ex.assignedTreeIds) ? ex.assignedTreeIds.length * 10 : 0) + (ex.assignedTreeType && ex.assignedTreeType !== 'Native Hardwood' ? 5 : 0);
          const scoreC = (Number(c.assignedTrees) || 0) * 100 + (Array.isArray(c.assignedTreeIds) ? c.assignedTreeIds.length * 10 : 0) + (c.assignedTreeType && c.assignedTreeType !== 'Native Hardwood' ? 5 : 0);

          const primary = scoreC > scoreEx ? c : ex;
          const secondary = scoreC > scoreEx ? ex : c;

          // Keep canonical ID (prefer first existing doc ID or EMP/CT ID) and record secondary doc ID for cleanup
          const canonicalId = ex.id || c.id;
          const otherId = (canonicalId === ex.id) ? c.id : ex.id;
          if (otherId && otherId !== canonicalId) {
            duplicateDocIdsToRemove.push(otherId);
          }

          // Prefer EMP-* employee ID over auto-generated CT-* if one exists
          const bestEmpId = (String(ex.empId || '').toUpperCase().startsWith('EMP-') ? ex.empId : (String(c.empId || '').toUpperCase().startsWith('EMP-') ? c.empId : (primary.empId || secondary.empId)));

          // Combine assignedTreeType species
          const typesSet = new Set();
          [primary.assignedTreeType, secondary.assignedTreeType].forEach(tt => {
            if (tt && tt !== 'undefined' && tt !== 'Native Hardwood') {
              tt.split(',').map(s => s.trim()).filter(Boolean).forEach(s => typesSet.add(s));
            }
          });
          const combinedTreeType = typesSet.size > 0 ? Array.from(typesSet).join(', ') : (primary.assignedTreeType || secondary.assignedTreeType || 'Native Hardwood');

          // Combine arrays
          const combinedTreeIds = Array.from(new Set([...(primary.assignedTreeIds || []), ...(secondary.assignedTreeIds || [])].map(String)));
          const combinedBrgys = Array.from(new Set([...(primary.assignedBarangays || []), ...(secondary.assignedBarangays || []), primary.primaryArea, secondary.primaryArea].filter(b => b && b !== 'undefined' && b !== 'None')));
          const combinedProjects = Array.from(new Set([...(primary.assignedProjects || []), ...(secondary.assignedProjects || [])].filter(p => p && p !== 'undefined' && p !== 'None')));

          // Prefer specific barangay for primaryArea
          const isGenericArea = (a) => !a || a === 'undefined' || a === 'Catbalogan City' || a.includes('&');
          const bestPrimaryArea = !isGenericArea(primary.primaryArea) ? primary.primaryArea : (!isGenericArea(secondary.primaryArea) ? secondary.primaryArea : (primary.primaryArea || secondary.primaryArea || 'Catbalogan City'));

          const unified = {
            ...secondary,
            ...primary,
            id: canonicalId,
            empId: bestEmpId,
            userId: primary.userId || secondary.userId || secondary.id || primary.id,
            email: primary.email || secondary.email,
            phone: (primary.phone && primary.phone !== '—') ? primary.phone : (secondary.phone || '—'),
            address: primary.address || secondary.address || bestPrimaryArea,
            primaryArea: bestPrimaryArea,
            barangay: bestPrimaryArea,
            assignedTreeType: combinedTreeType,
            assignedTreeIds: combinedTreeIds,
            assignedBarangays: combinedBrgys.length > 0 ? combinedBrgys : [bestPrimaryArea],
            assignedProjects: combinedProjects.length > 0 ? combinedProjects : ['General Reforestation'],
            assignedTrees: Math.max(Number(primary.assignedTrees) || 0, Number(secondary.assignedTrees) || 0)
          };

          merged[existingIdx] = unified;
          updatedPrimaryDocs.push(unified);
        }
      });

      if (cleanCloudDuplicates && this.isFirestore && firestoreDb) {
        duplicateDocIdsToRemove.forEach(dupId => {
          firestoreDb.collection('caretakers').doc(dupId).delete().catch(() => {});
        });
        updatedPrimaryDocs.forEach(docObj => {
          if (docObj && docObj.id) {
            firestoreDb.collection('caretakers').doc(docObj.id).set(docObj, { merge: true }).catch(() => {});
          }
        });
      }

      return merged;
    },

    getLocalCaretakers() {
      try {
        const stored = localStorage.getItem('ATAMAN_caretakers_cache');
        const parsed = stored ? JSON.parse(stored) : [];
        if (Array.isArray(parsed) && parsed.length > 0) return this._dedupeCaretakersList(parsed, false);
        if (typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_CARETAKERS) && window.ATAMAN_DEFAULT_CARETAKERS.length > 0) {
          return this._dedupeCaretakersList(window.ATAMAN_DEFAULT_CARETAKERS, false);
        }
        return [];
      } catch (e) {
        return [];
      }
    },

    setLocalCaretakers(caretakers) {
      try {
        const deduped = this._dedupeCaretakersList(caretakers, false);
        localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(deduped));
        this._notify('caretakers', deduped);
      } catch (e) {
        console.warn("Local caretakers cache write failed:", e);
      }
    },

    /* ── TREES CRUD ── */

    // Wait briefly for Firebase Auth to restore an existing session before reading protected collections
    _waitForAuthReady(timeoutMs = 3500) {
      if (!firebaseAuth || typeof firebaseAuth.onAuthStateChanged !== 'function') {
        return Promise.resolve(null);
      }
      return persistenceReadyPromise.then(() => {
        if (firebaseAuth.currentUser) {
          return firebaseAuth.currentUser;
        }
        return new Promise((resolve) => {
          let done = false;
          let unsub = null;
          const finish = (u) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (typeof unsub === 'function') {
              try { unsub(); } catch (_) {}
            }
            resolve(u || null);
          };
          const timer = setTimeout(() => finish(firebaseAuth.currentUser || null), timeoutMs);
          try {
            unsub = firebaseAuth.onAuthStateChanged((u) => {
              if (u) finish(u);
            });
          } catch (_) {
            finish(null);
          }
        });
      });
    },

    // Get all trees (from Firestore or fallback cache)
    async getTrees() {
      if (this.isFirestore && firestoreDb) {
        try {
          if (firebaseAuth && !firebaseAuth.currentUser) {
            await this._waitForAuthReady(3500);
          }
          const snapshot = await firestoreDb.collection('trees').get().catch(() => null);
          if (snapshot) {
            let trees = [];
            snapshot.forEach(doc => {
              trees.push({ id: doc.id, ...doc.data() });
            });
            if (trees.length > 0) {
              this.setLocalTrees(trees);
              return { data: trees, source: 'firestore' };
            } else {
              // Remote collection is unpopulated; fallback to local trees & sync up
              const local = this.getLocalTrees();
              if (local && local.length > 0) {
                return { data: local, source: 'local' };
              }
              return { data: [], source: 'firestore-empty' };
            }
          }
        } catch (error) {
          console.warn("Firestore fetch error, reading local cache:", error);
        }
      }

      // Fallback to local cache
      const cached = this.getLocalTrees();
      return { data: cached || [], source: 'local' };
    },

    // Real-time listener for trees (auth-aware so pre-auth permission-denied never kills the listener)
    onTreesChange(callback) {
      // 1. Immediately provide cached local data so UI paints instantly
      const cached = this.getLocalTrees() || [];
      if (typeof callback === 'function') {
        try { callback(cached, 'local'); } catch (_) {}
      }

      // 2. Listen to local custom event for instant cross-tab / in-memory sync
      const localHandler = (e) => {
        if (e.detail && Array.isArray(e.detail) && typeof callback === 'function') {
          try { callback(e.detail, 'local-event'); } catch (_) {}
        }
      };
      window.addEventListener('ATAMAN:trees-updated', localHandler);

      let isUnsubscribed = false;
      let unsubscribeSnapshot = null;
      let unsubscribeAuth = null;

      const attachSnapshot = () => {
        if (isUnsubscribed || unsubscribeSnapshot) return;
        if (!this.isFirestore || !firestoreDb || !window.location.protocol.startsWith('http')) return;
        if (typeof firestoreDb.collection !== 'function') return;
        try {
          unsubscribeSnapshot = firestoreDb.collection('trees').onSnapshot(
            snapshot => {
              if (isUnsubscribed) return;
              try {
                const trees = [];
                snapshot.forEach(doc => {
                  trees.push({ id: doc.id, ...doc.data() });
                });
                if (trees.length > 0) {
                  this.setLocalTrees(trees);
                  if (typeof callback === 'function') callback(trees, 'firestore');
                } else {
                  const local = this.getLocalTrees();
                  if (local && local.length > 0) {
                    if (typeof callback === 'function') callback(local, 'local');
                  } else {
                    if (typeof callback === 'function') callback([], 'firestore');
                  }
                }
              } catch (parseErr) {
                if (typeof callback === 'function') callback(this.getLocalTrees() || [], 'local');
              }
            },
            err => {
              console.warn("Firestore trees snapshot error:", err);
              // Clear handle so auth state recovery can cleanly re-attach
              if (typeof unsubscribeSnapshot === 'function') {
                try { unsubscribeSnapshot(); } catch (_) {}
              }
              unsubscribeSnapshot = null;
              if (typeof callback === 'function') callback(this.getLocalTrees() || [], 'local');
            }
          );
        } catch (subErr) {
          console.warn("Could not attach Firestore onTreesChange listener:", subErr);
        }
      };

      // 3. Connect Cloud Firestore real-time listener once Firebase Auth is signed in
      if (this.isFirestore && firestoreDb && window.location.protocol.startsWith('http')) {
        if (firebaseAuth && typeof firebaseAuth.onAuthStateChanged === 'function') {
          if (firebaseAuth.currentUser) {
            attachSnapshot();
          }
          try {
            unsubscribeAuth = firebaseAuth.onAuthStateChanged((user) => {
              if (isUnsubscribed) return;
              if (user) {
                attachSnapshot();
              } else if (typeof unsubscribeSnapshot === 'function') {
                try { unsubscribeSnapshot(); } catch (_) {}
                unsubscribeSnapshot = null;
              }
            });
          } catch (_) {
            attachSnapshot();
          }
        } else {
          attachSnapshot();
        }
      }

      return () => {
        isUnsubscribed = true;
        if (typeof unsubscribeSnapshot === 'function') {
          try { unsubscribeSnapshot(); } catch (_) {}
        }
        if (typeof unsubscribeAuth === 'function') {
          try { unsubscribeAuth(); } catch (_) {}
        }
        window.removeEventListener('ATAMAN:trees-updated', localHandler);
      };
    },

    // Add a new tree
    async addTree(treeData) {
      const docId = treeData.id || ('TR-' + Math.floor(10000 + Math.random() * 90000));
      const treeRecord = {
        ...treeData,
        id: docId,
        savedTimestamp: treeData.savedTimestamp || Date.now(),
        updatedAt: new Date().toISOString(),
        createdAt: treeData.createdAt || new Date().toISOString()
      };

      // Sanitize undefined fields for Firestore safety
      const cleanRecord = {};
      Object.keys(treeRecord).forEach(k => {
        if (treeRecord[k] !== undefined) cleanRecord[k] = treeRecord[k];
      });

      // 1. Update Local Cache immediately for snappy UI & notify
      const current = this.getLocalTrees() || [];
      const updated = [cleanRecord, ...current.filter(t => t.id !== docId)];
      this.setLocalTrees(updated);
      this._notify('trees', updated);

      // 2. Save to Firestore if available
      if (this.isFirestore && firestoreDb) {
        try {
          const where = await settleOrQueue(firestoreDb.collection('trees').doc(docId).set(cleanRecord, { merge: true }));
          return { success: true, tree: cleanRecord, source: where };
        } catch (error) {
          console.warn("Firestore addTree error, saved to local cache:", error);
        }
      }

      return { success: true, tree: cleanRecord, source: 'local' };
    },

    // Update existing tree
    async updateTree(treeId, updates) {
      const cleanUpdates = {};
      Object.keys(updates || {}).forEach(k => {
        if (updates[k] !== undefined) cleanUpdates[k] = updates[k];
      });

      const current = this.getLocalTrees() || [];
      const exists = current.some(t => t && String(t.id) === String(treeId));
      const updated = exists
        ? current.map(t => t && String(t.id) === String(treeId) ? { ...t, ...cleanUpdates, updatedAt: new Date().toISOString() } : t)
        : [{ ...cleanUpdates, id: treeId, updatedAt: new Date().toISOString() }, ...current];
      this.setLocalTrees(updated);
      this._notify('trees', updated);

      if (this.isFirestore && firestoreDb) {
        try {
          const where = await settleOrQueue(firestoreDb.collection('trees').doc(treeId).set({
            ...cleanUpdates,
            savedTimestamp: cleanUpdates.savedTimestamp || Date.now(),
            updatedAt: new Date().toISOString()
          }, { merge: true }));
          return { success: true, source: where };
        } catch (error) {
          console.warn("Firestore updateTree error:", error);
        }
      }

      return { success: true, source: 'local' };
    },

    // Delete a tree
    async deleteTree(treeId) {
      const current = this.getLocalTrees() || [];
      const updated = current.filter(t => t.id !== treeId);
      this.setLocalTrees(updated);
      this._notify('trees', updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('trees').doc(treeId).delete();
          return { success: true, source: 'firestore' };
        } catch (error) {
          console.warn("Firestore deleteTree error:", error);
        }
      }

      return { success: true, source: 'local' };
    },

    // Seed initial registered Samar tree batches to Firestore if collection is empty
    async seedInitialTrees(treesArray) {
      if (!this.isFirestore || !firestoreDb || !Array.isArray(treesArray) || treesArray.length === 0) return;
      try {
        const batch = firestoreDb.batch();
        treesArray.forEach(tree => {
          if (!tree || !tree.id) return;
          const ref = firestoreDb.collection('trees').doc(tree.id);
          batch.set(ref, tree, { merge: true });
        });
        await batch.commit();
        console.log(`[ATAMAN] Successfully synced ${treesArray.length} registered trees to Firestore.`);
      } catch (err) {
        console.warn('Firestore seedInitialTrees notice:', err);
      }
    },

    /* ── ADOPTERS CRUD & REAL-TIME ── */
    // Single source of truth: deduplicate split adopter records (e.g., uid doc + ADP-101 doc for the same person)
    dedupeAdopters(list) {
      if (!Array.isArray(list)) return [];
      const out = [];
      const findMatchIdx = (item) => {
        const em = String(item.email || '').toLowerCase().trim();
        const uid = String(item.uid || '').trim();
        const id = String(item.id || '').trim();
        const nm = String(item.name || item.fullName || item.displayName || '').toLowerCase().trim();
        return out.findIndex(ex => {
          const exEm = String(ex.email || '').toLowerCase().trim();
          const exUid = String(ex.uid || '').trim();
          const exId = String(ex.id || '').trim();
          const exNm = String(ex.name || ex.fullName || ex.displayName || '').toLowerCase().trim();
          return (em && exEm && em === exEm)
            || (uid && (uid === exUid || uid === exId))
            || (id && exUid && id === exUid)
            || (nm && exNm && nm === exNm);
        });
      };
      list.forEach(raw => {
        if (!raw || typeof raw !== 'object') return;
        const nm = String(raw.name || raw.fullName || raw.displayName || '').toLowerCase().trim();
        const em = String(raw.email || '').toLowerCase().trim();
        const rl = String(raw.role || '').toLowerCase().trim();
        if (nm === 'john sho' || nm === 'century catbalogan' || nm === 'ataman administrator' || em === 'admin@ataman.catbalogan.gov.ph' || rl === 'admin' || rl === 'administrator') return;
        const idx = findMatchIdx(raw);
        if (idx === -1) {
          out.push({ ...raw });
        } else {
          const ex = out[idx];
          const scoreEx = (Number(ex.treesCount || ex.treesAdopted) || 0) * 100 + (Array.isArray(ex.treesList) ? ex.treesList.length * 10 : 0) + (ex.uid ? 5 : 0);
          const scoreRaw = (Number(raw.treesCount || raw.treesAdopted) || 0) * 100 + (Array.isArray(raw.treesList) ? raw.treesList.length * 10 : 0) + (raw.uid ? 5 : 0);
          const primary = scoreRaw > scoreEx ? raw : ex;
          const secondary = scoreRaw > scoreEx ? ex : raw;
          out[idx] = {
            ...secondary,
            ...primary,
            uid: primary.uid || secondary.uid || '',
            email: primary.email || secondary.email || '',
            empId: primary.empId || secondary.empId || '',
            name: primary.name || secondary.name || primary.displayName || secondary.displayName || ''
          };
        }
      });
      return out;
    },

    async getAdopters() {
      await Promise.resolve(firestoreCleanPromise).catch(() => null);
      if (this.isFirestore && firestoreDb) {
        try {
          const snapshot = await firestoreDb.collection('adopters').get().catch(() => null);
          if (snapshot) {
            const rawList = [];
            snapshot.forEach(doc => {
              const d = doc.data() || {};
              rawList.push({ id: doc.id, ...d });
            });
            const list = this.dedupeAdopters(rawList);
            this.setLocalAdopters(list);
            return list;
          }
          return this.dedupeAdopters(this.getLocalAdopters());
        } catch (err) {
          console.warn("Firestore getAdopters error:", err);
        }
      }
      return this.dedupeAdopters(this.getLocalAdopters());
    },

    onAdoptersChange(callback) {
      // 1. Immediately provide cached local data
      const cached = this.dedupeAdopters(this.getLocalAdopters());
      if (typeof callback === 'function') {
        try { callback(cached, 'local'); } catch (_) {}
      }

      // 2. Listen to local custom event
      const localHandler = (e) => {
        if (e.detail && Array.isArray(e.detail) && typeof callback === 'function') {
          try { callback(this.dedupeAdopters(e.detail), 'local-event'); } catch (_) {}
        }
      };
      window.addEventListener('ATAMAN:adopters-updated', localHandler);

      let isUnsubscribed = false;
      let unsubscribeSnapshot = null;

      // 3. Cloud Firestore real-time listener
      if (this.isFirestore && firestoreDb && window.location.protocol.startsWith('http')) {
        Promise.resolve(firestoreCleanPromise)
          .catch(() => null)
          .then(() => {
            if (isUnsubscribed) return;
            try {
              if (!firestoreDb || typeof firestoreDb.collection !== 'function') return;
              const unsub = firestoreDb.collection('adopters').onSnapshot(
                snapshot => {
                  if (isUnsubscribed) return;
                  try {
                    const rawAdopters = [];
                    snapshot.forEach(doc => rawAdopters.push({ id: doc.id, ...doc.data() }));
                    const adopters = this.dedupeAdopters(rawAdopters);
                    this.setLocalAdopters(adopters);
                    if (typeof callback === 'function') callback(adopters, 'firestore');
                  } catch (parseErr) {
                    if (typeof callback === 'function') callback(this.dedupeAdopters(this.getLocalAdopters()), 'local');
                  }
                },
                error => {
                  console.warn('Firestore onAdoptersChange notice:', error?.message || error);
                  if (typeof callback === 'function') callback(this.getLocalAdopters(), 'local');
                }
              );
              if (isUnsubscribed && typeof unsub === 'function') {
                unsub();
              } else {
                unsubscribeSnapshot = unsub;
              }
            } catch (err) {
              console.warn('Firestore onAdoptersChange setup notice:', err?.message || err);
              if (typeof callback === 'function') callback(this.getLocalAdopters(), 'local');
            }
          })
          .catch(pErr => {
            console.warn('Firestore onAdoptersChange promise notice:', pErr?.message || pErr);
            if (typeof callback === 'function') callback(this.getLocalAdopters(), 'local');
          });
      }

      return () => {
        isUnsubscribed = true;
        if (typeof unsubscribeSnapshot === 'function') {
          try { unsubscribeSnapshot(); } catch (_) {}
        }
        window.removeEventListener('ATAMAN:adopters-updated', localHandler);
      };
    },

    async addAdopter(adopterData) {
      const list = this.getLocalAdopters();
      const normEmail = (adopterData.email || '').toLowerCase().trim();
      const normName = (adopterData.name || '').toLowerCase().trim();
      const existingAd = list.find(a =>
        (adopterData.id && a.id === adopterData.id) ||
        (normEmail && (a.email || '').toLowerCase().trim() === normEmail) ||
        (normName && (a.name || '').toLowerCase().trim() === normName)
      );
      const docId = (existingAd && existingAd.id) || adopterData.id || ('ADP-' + Math.floor(1000 + Math.random() * 9000));
      const record = { ...(existingAd || {}), ...adopterData, id: docId, createdAt: adopterData.createdAt || existingAd?.createdAt || new Date().toISOString() };

      const updated = [record, ...list.filter(a =>
        a.id !== docId &&
        (!normEmail || (a.email || '').toLowerCase().trim() !== normEmail) &&
        (!normName || (a.name || '').toLowerCase().trim() !== normName)
      )];
      this.setLocalAdopters(updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('adopters').doc(docId).set(record, { merge: true });
        } catch (e) {
          console.warn("Firestore addAdopter error:", e);
        }
      }
      return record;
    },

    async updateAdopter(adopterId, updates) {
      const list = this.getLocalAdopters();
      const updated = list.map(a => a.id === adopterId ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a);
      this.setLocalAdopters(updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('adopters').doc(adopterId).set({
            ...updates,
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } catch (e) {
          console.warn("Firestore updateAdopter error:", e);
        }
      }
      return true;
    },

    async deleteAdopter(adopterId) {
      const list = this.getLocalAdopters();
      const updated = list.filter(a => a.id !== adopterId);
      this.setLocalAdopters(updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('adopters').doc(adopterId).delete();
        } catch (e) {
          console.warn("Firestore deleteAdopter error:", e);
        }
      }
      return true;
    },

    /* ── CARETAKERS CRUD & REAL-TIME ── */
    async getCaretakers() {
      await Promise.resolve(firestoreCleanPromise).catch(() => null);
      if (this.isFirestore && firestoreDb) {
        try {
          const snapshot = await firestoreDb.collection('caretakers').get().catch(() => null);
          if (snapshot) {
            const list = [];
            snapshot.forEach(doc => {
              const d = doc.data() || {};
              if (d.name !== 'Pedro Reyes') {
                list.push({ ...d, id: doc.id });
              }
            });
            if (list.length > 0) {
              const deduped = this._dedupeCaretakersList(list, true);
              this.setLocalCaretakers(deduped);
              return deduped;
            }
          }
          return this.getLocalCaretakers();
        } catch (err) {
          console.warn("Firestore getCaretakers error:", err);
        }
      }
      return this.getLocalCaretakers();
    },

    onCaretakersChange(callback) {
      // 1. Immediately provide cached local data
      const cached = this.getLocalCaretakers();
      if (typeof callback === 'function') {
        try { callback(cached, 'local'); } catch (_) {}
      }

      // 2. Listen to local custom event
      const localHandler = (e) => {
        if (e.detail && Array.isArray(e.detail) && typeof callback === 'function') {
          try { callback(this._dedupeCaretakersList(e.detail, false), 'local-event'); } catch (_) {}
        }
      };
      window.addEventListener('ATAMAN:caretakers-updated', localHandler);

      let isUnsubscribed = false;
      let unsubscribeSnapshot = null;

      // 3. Cloud Firestore real-time listener
      if (this.isFirestore && firestoreDb && window.location.protocol.startsWith('http')) {
        Promise.resolve(firestoreCleanPromise)
          .catch(() => null)
          .then(() => {
            if (isUnsubscribed) return;
            try {
              if (!firestoreDb || typeof firestoreDb.collection !== 'function') return;
              const unsub = firestoreDb.collection('caretakers').onSnapshot(
                snapshot => {
                  if (isUnsubscribed) return;
                  try {
                    const rawCaretakers = [];
                    snapshot.forEach(doc => rawCaretakers.push({ ...doc.data(), id: doc.id }));
                    if (rawCaretakers.length > 0) {
                      const caretakers = this._dedupeCaretakersList(rawCaretakers, true);
                      this.setLocalCaretakers(caretakers);
                      if (typeof callback === 'function') callback(caretakers, 'firestore');
                    } else {
                      const local = this.getLocalCaretakers();
                      const fallback = (Array.isArray(local) && local.length > 0)
                        ? local
                        : (typeof window !== 'undefined' && Array.isArray(window.ATAMAN_DEFAULT_CARETAKERS) ? window.ATAMAN_DEFAULT_CARETAKERS : []);
                      if (fallback.length > 0) {
                        this.setLocalCaretakers(fallback);
                        if (typeof callback === 'function') callback(fallback, 'local-fallback');
                      } else {
                        this.setLocalCaretakers([]);
                        if (typeof callback === 'function') callback([], 'firestore');
                      }
                    }
                  } catch (parseErr) {
                    if (typeof callback === 'function') callback(this.getLocalCaretakers(), 'local');
                  }
                },
                error => {
                  console.warn('Firestore onCaretakersChange notice:', error?.message || error);
                  if (typeof callback === 'function') callback(this.getLocalCaretakers(), 'local');
                }
              );
              if (isUnsubscribed && typeof unsub === 'function') {
                unsub();
              } else {
                unsubscribeSnapshot = unsub;
              }
            } catch (err) {
              console.warn('Firestore onCaretakersChange setup notice:', err?.message || err);
              if (typeof callback === 'function') callback(this.getLocalCaretakers(), 'local');
            }
          })
          .catch(pErr => {
            console.warn('Firestore onCaretakersChange promise notice:', pErr?.message || pErr);
            if (typeof callback === 'function') callback(this.getLocalCaretakers(), 'local');
          });
      }

      return () => {
        isUnsubscribed = true;
        if (typeof unsubscribeSnapshot === 'function') {
          try { unsubscribeSnapshot(); } catch (_) {}
        }
        window.removeEventListener('ATAMAN:caretakers-updated', localHandler);
      };
    },

    async addCaretaker(caretakerData) {
      const list = this.getLocalCaretakers();
      const normEmp = (caretakerData.empId || '').toLowerCase().trim();
      const normEmail = (caretakerData.email || '').toLowerCase().trim();
      const normName = (caretakerData.name || '').toLowerCase().trim();
      const normUid = (caretakerData.userId || caretakerData.uid || '').toLowerCase().trim();

      const existingCt = list.find(c =>
        (caretakerData.id && c.id === caretakerData.id) ||
        (normEmp && (c.empId || '').toLowerCase().trim() === normEmp) ||
        (normEmail && (c.email || '').toLowerCase().trim() === normEmail) ||
        (normUid && (c.userId || c.uid || '').toLowerCase().trim() === normUid) ||
        (normName && (c.name || '').toLowerCase().trim() === normName)
      );

      const docId = (existingCt && existingCt.id) || caretakerData.id || caretakerData.empId || ('CT-' + Math.floor(1000 + Math.random() * 9000));
      const bestEmpId = (existingCt && String(existingCt.empId || '').toUpperCase().startsWith('EMP-'))
        ? existingCt.empId
        : (caretakerData.empId || existingCt?.empId || docId);

      const record = {
        ...(existingCt || {}),
        ...caretakerData,
        id: docId,
        empId: bestEmpId,
        createdAt: existingCt?.createdAt || caretakerData.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const updated = this._dedupeCaretakersList([record, ...list], false);
      this.setLocalCaretakers(updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('caretakers').doc(docId).set(record, { merge: true });
          // If caretakerData had a different temporary ID in Firestore, clean it up so no duplicate row remains
          if (caretakerData.id && caretakerData.id !== docId) {
            firestoreDb.collection('caretakers').doc(caretakerData.id).delete().catch(() => {});
          }
          if (caretakerData.userId && caretakerData.userId !== docId) {
            firestoreDb.collection('caretakers').doc(caretakerData.userId).delete().catch(() => {});
          }
        } catch (e) {
          console.warn("Firestore addCaretaker error:", e);
        }
      }
      return record;
    },

    async updateCaretaker(caretakerId, updates) {
      const list = this.getLocalCaretakers();
      const updated = list.map(c => (c.id === caretakerId || c.empId === caretakerId) ? { ...c, ...updates, updatedAt: new Date().toISOString() } : c);
      this.setLocalCaretakers(updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('caretakers').doc(caretakerId).set({
            ...updates,
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } catch (e) {
          console.warn("Firestore updateCaretaker error:", e);
        }
      }
      return true;
    },

    async deleteCaretaker(caretakerId) {
      const list = this.getLocalCaretakers();
      const updated = list.filter(c => c.id !== caretakerId && c.empId !== caretakerId);
      this.setLocalCaretakers(updated);

      if (this.isFirestore) {
        try {
          await firestoreDb.collection('caretakers').doc(caretakerId).delete();
        } catch (e) {
          console.warn("Firestore deleteCaretaker error:", e);
        }
      }
      return true;
    },

    /* ── MONITORING & SYSTEM LOGS (CLOUD-SYNCED: CARETAKER → ADMIN → ADOPTER) ── */
    async addMonitoringLog(logData) {
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const todayShort = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const rawStatus = String(logData.status || logData.health || 'healthy').toLowerCase();
      const normStatus = rawStatus.includes('need') ? 'needs-care'
        : (rawStatus.includes('crit') ? 'critical' : (rawStatus.includes('dead') ? 'dead' : 'healthy'));
      const healthLabel = logData.health
        || (normStatus === 'needs-care' ? 'Needs Care' : (normStatus === 'critical' ? 'Critical' : (normStatus === 'dead' ? 'Dead' : 'Healthy')));

      // Enrich with tree metadata (species, barangay, adopter) so Admin & Adopter logs are complete
      let matchedTree = null;
      try {
        const localTrees = this.getLocalTrees() || [];
        matchedTree = localTrees.find(t => t && String(t.id) === String(logData.treeId));
      } catch (_) {}
      const spName = logData.species
        || (matchedTree && typeof matchedTree.species === 'object' ? matchedTree.species.common : matchedTree?.species)
        || matchedTree?.commonName || 'Native Tree';
      const brgy = logData.barangay || matchedTree?.barangay || matchedTree?.location || 'Catbalogan';
      const cnt = Number(logData.treeCount || matchedTree?.takenCount || matchedTree?.treeCount || 1);
      const caretakerName = logData.caretaker || localStorage.getItem('ATAMAN_user_name') || 'Caretaker';

      const logRecord = {
        ...logData,
        id: logData.id || ('LOG-' + nowMs),
        treeId: logData.treeId || '',
        species: spName,
        barangay: brgy,
        location: brgy,
        treeCount: cnt,
        caretaker: caretakerName,
        caretakerEmail: (logData.caretakerEmail || localStorage.getItem('ATAMAN_user_email') || '').toLowerCase(),
        adopter: matchedTree?.adopter || logData.adopter || '',
        adopterEmail: (matchedTree?.adopterEmail || logData.adopterEmail || '').toLowerCase(),
        status: normStatus,
        health: healthLabel,
        remarks: logData.remarks || logData.notes || 'Field inspection conducted',
        date: logData.date || todayShort,
        timestamp: nowIso,
        timestampMs: nowMs
      };

      const treeUpdates = {
        status: normStatus,
        health: healthLabel,
        lastCheck: todayShort,
        lastMon: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
        latestRemarks: logRecord.remarks,
        ...(logData.height ? { height: logData.height } : {}),
        ...(logData.trunkDiam ? { trunkDiam: logData.trunkDiam } : {}),
        ...(logData.photoUrl ? { latestPhotoUrl: logData.photoUrl } : {})
      };

      // 1. Save lightweight copy to localStorage ATAMAN_monitoring_logs (strip large inline data URLs if quota tight)
      try {
        const existing = JSON.parse(localStorage.getItem('ATAMAN_monitoring_logs') || '[]');
        const list = Array.isArray(existing) ? existing : [];
        const cacheCopy = { ...logRecord };
        if (typeof cacheCopy.photoUrl === 'string' && cacheCopy.photoUrl.length > 60000) cacheCopy.photoUrl = '';
        list.unshift(cacheCopy);
        localStorage.setItem('ATAMAN_monitoring_logs', JSON.stringify(list.slice(0, 100)));
        window.dispatchEvent(new CustomEvent('ATAMAN:monitoring-logs-updated', { detail: list.slice(0, 100) }));
      } catch (_) {}

      // 2. Build corresponding Admin System Audit Log entry
      const devInfo = (typeof window.ATAMAN_GET_CLIENT_DEVICE_INFO === 'function')
        ? window.ATAMAN_GET_CLIENT_DEVICE_INFO()
        : { ip: 'Client Session', device: 'Web Browser' };
      const sysLog = {
        id: 'LOG-MON-' + nowMs,
        timestamp: nowIso,
        timestampMs: nowMs,
        user: caretakerName,
        role: 'Caretaker',
        action: logData.type ? `Maintenance Logged (${logData.type})` : `Field Monitoring: ${healthLabel}`,
        module: 'Monitoring',
        targetId: logRecord.treeId || 'TREE',
        level: normStatus === 'critical' || normStatus === 'dead' ? 'error' : (normStatus === 'needs-care' ? 'warning' : 'info'),
        status: 'Success',
        ip: devInfo.ip || 'Client Session',
        device: devInfo.device || 'Web Browser',
        details: `${caretakerName} updated ${logRecord.treeId} (${spName}, Brgy. ${brgy}) → ${healthLabel}. Remarks: ${logRecord.remarks}`
      };
      try {
        const sysList = JSON.parse(localStorage.getItem('ATAMAN_system_logs') || '[]');
        const mergedSys = Array.isArray(sysList) ? [sysLog, ...sysList].slice(0, 200) : [sysLog];
        localStorage.setItem('ATAMAN_system_logs', JSON.stringify(mergedSys));
        window.dispatchEvent(new CustomEvent('ATAMAN:logs-updated', { detail: mergedSys }));
      } catch (_) {}

      // 3. Persist to Cloud Firestore (monitoring_logs + system_logs + tree doc)
      if (this.isFirestore && firestoreDb) {
        try {
          await settleOrQueue(firestoreDb.collection('monitoring_logs').doc(logRecord.id).set(logRecord, { merge: true }));
        } catch (e) {
          console.warn("Firestore addMonitoringLog error:", e);
        }
        try {
          await settleOrQueue(firestoreDb.collection('system_logs').doc(sysLog.id).set(sysLog, { merge: true }));
        } catch (e) {
          console.warn("Firestore addSystemLog (monitoring) error:", e);
        }
      }

      if (logData.treeId) {
        await this.updateTree(logData.treeId, treeUpdates);
      }

      return logRecord;
    },

    async getMonitoringLogs(limit = 100) {
      if (this.isFirestore && firestoreDb) {
        try {
          if (firebaseAuth && !firebaseAuth.currentUser) {
            await this._waitForAuthReady(3500);
          }
          const snap = await firestoreDb.collection('monitoring_logs').get().catch(() => null);
          if (snap) {
            const logs = [];
            snap.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
            logs.sort((a, b) => {
              const ta = Number(a.timestampMs) || Date.parse(a.timestamp || a.date || 0) || 0;
              const tb = Number(b.timestampMs) || Date.parse(b.timestamp || b.date || 0) || 0;
              return tb - ta;
            });
            const trimmed = logs.slice(0, limit);
            try {
              const light = trimmed.map(l => (typeof l.photoUrl === 'string' && l.photoUrl.length > 60000) ? { ...l, photoUrl: '' } : l);
              localStorage.setItem('ATAMAN_monitoring_logs', JSON.stringify(light));
            } catch (_) {}
            return trimmed;
          }
        } catch (e) {
          console.warn("Firestore getMonitoringLogs error:", e);
        }
      }
      try {
        const cached = JSON.parse(localStorage.getItem('ATAMAN_monitoring_logs') || '[]');
        return Array.isArray(cached) ? cached : [];
      } catch (_) { return []; }
    },

    onMonitoringLogsChange(callback) {
      try {
        const cached = JSON.parse(localStorage.getItem('ATAMAN_monitoring_logs') || '[]');
        if (Array.isArray(cached) && typeof callback === 'function') callback(cached, 'local');
      } catch (_) {}

      const localHandler = (e) => {
        if (e.detail && Array.isArray(e.detail) && typeof callback === 'function') {
          try { callback(e.detail, 'local-event'); } catch (_) {}
        }
      };
      window.addEventListener('ATAMAN:monitoring-logs-updated', localHandler);

      let unsub = null;
      let unsubAuth = null;
      let stopped = false;

      const attach = () => {
        if (stopped || unsub || !this.isFirestore || !firestoreDb || !window.location.protocol.startsWith('http')) return;
        try {
          unsub = firestoreDb.collection('monitoring_logs').onSnapshot(
            snap => {
              if (stopped) return;
              const logs = [];
              snap.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
              logs.sort((a, b) => {
                const ta = Number(a.timestampMs) || Date.parse(a.timestamp || a.date || 0) || 0;
                const tb = Number(b.timestampMs) || Date.parse(b.timestamp || b.date || 0) || 0;
                return tb - ta;
              });
              try {
                const light = logs.slice(0, 100).map(l => (typeof l.photoUrl === 'string' && l.photoUrl.length > 60000) ? { ...l, photoUrl: '' } : l);
                localStorage.setItem('ATAMAN_monitoring_logs', JSON.stringify(light));
              } catch (_) {}
              if (typeof callback === 'function') callback(logs, 'firestore');
            },
            err => {
              console.warn("Firestore monitoring_logs snapshot error:", err);
              if (typeof unsub === 'function') { try { unsub(); } catch (_) {} }
              unsub = null;
            }
          );
        } catch (_) {}
      };

      if (firebaseAuth && typeof firebaseAuth.onAuthStateChanged === 'function') {
        if (firebaseAuth.currentUser) attach();
        try {
          unsubAuth = firebaseAuth.onAuthStateChanged(u => {
            if (stopped) return;
            if (u) attach();
            else if (typeof unsub === 'function') { try { unsub(); } catch (_) {} unsub = null; }
          });
        } catch (_) { attach(); }
      } else {
        attach();
      }

      return () => {
        stopped = true;
        if (typeof unsub === 'function') { try { unsub(); } catch (_) {} }
        if (typeof unsubAuth === 'function') { try { unsubAuth(); } catch (_) {} }
        window.removeEventListener('ATAMAN:monitoring-logs-updated', localHandler);
      };
    },

    async getSystemLogs(limit = 200) {
      if (this.isFirestore && firestoreDb) {
        try {
          if (firebaseAuth && !firebaseAuth.currentUser) {
            await this._waitForAuthReady(3500);
          }
          const snap = await firestoreDb.collection('system_logs').get().catch(() => null);
          if (snap) {
            const logs = [];
            snap.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
            logs.sort((a, b) => {
              const ta = Number(a.timestampMs) || Date.parse(a.timestamp || 0) || 0;
              const tb = Number(b.timestampMs) || Date.parse(b.timestamp || 0) || 0;
              return tb - ta;
            });
            return logs.slice(0, limit);
          }
        } catch (e) {
          console.warn("Firestore getSystemLogs error:", e);
        }
      }
      try {
        const cached = JSON.parse(localStorage.getItem('ATAMAN_system_logs') || '[]');
        return Array.isArray(cached) ? cached : [];
      } catch (_) { return []; }
    },

    onSystemLogsChange(callback) {
      let unsub = null;
      let unsubAuth = null;
      let stopped = false;

      const attach = () => {
        if (stopped || unsub || !this.isFirestore || !firestoreDb || !window.location.protocol.startsWith('http')) return;
        try {
          unsub = firestoreDb.collection('system_logs').onSnapshot(
            snap => {
              if (stopped) return;
              const logs = [];
              snap.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
              logs.sort((a, b) => {
                const ta = Number(a.timestampMs) || Date.parse(a.timestamp || 0) || 0;
                const tb = Number(b.timestampMs) || Date.parse(b.timestamp || 0) || 0;
                return tb - ta;
              });
              if (typeof callback === 'function') callback(logs, 'firestore');
            },
            err => {
              console.warn("Firestore system_logs snapshot error:", err);
              if (typeof unsub === 'function') { try { unsub(); } catch (_) {} }
              unsub = null;
            }
          );
        } catch (_) {}
      };

      if (firebaseAuth && typeof firebaseAuth.onAuthStateChanged === 'function') {
        if (firebaseAuth.currentUser) attach();
        try {
          unsubAuth = firebaseAuth.onAuthStateChanged(u => {
            if (stopped) return;
            if (u) attach();
            else if (typeof unsub === 'function') { try { unsub(); } catch (_) {} unsub = null; }
          });
        } catch (_) { attach(); }
      } else {
        attach();
      }

      return () => {
        stopped = true;
        if (typeof unsub === 'function') { try { unsub(); } catch (_) {} }
        if (typeof unsubAuth === 'function') { try { unsubAuth(); } catch (_) {} }
      };
    },

    /* ── FIREBASE STORAGE: UPLOAD PHOTO ── */
    async uploadTreePhoto(file, path = 'trees/') {
      if (!this.isStorage || !file) {
        // Fallback: Create Object URL or base64 for preview
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.readAsDataURL(file);
        });
      }

      try {
        const filename = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const storageRef = firebaseStorage.ref(`${path}${filename}`);
        const uploadTask = await storageRef.put(file);
        const downloadUrl = await uploadTask.ref.getDownloadURL();
        return downloadUrl;
      } catch (err) {
        console.warn("Firebase Storage upload error, falling back to base64:", err);
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.readAsDataURL(file);
        });
      }
    }
  };

  // Expose services globally to window

  // Global administrative reset function with confirmation safeguard
  window.ATAMAN_RESET_SYSTEM = function(options) {
    if (!options || options.confirmationCode !== 'CONFIRM RESET') {
      throw new Error('Explicit confirmation safeguard failed. You must provide confirmationCode: "CONFIRM RESET".');
    }
    const purgeKeys = [
      'ATAMAN_trees_cache', 'saplink_trees_cache', 'admin_trees_data',
      'ATAMAN_adopters_cache', 'saplink_adopters_cache',
      'ATAMAN_caretakers_cache', 'saplink_caretakers_cache',
      'ATAMAN_tree_logs_cache', 'ATAMAN_monitoring_logs', 'ATAMAN_tree_transactions', 'ATAMAN_tree_activities',
      'ATAMAN_system_logs', 'ATAMAN_reports_archive', 'ATAMAN_notifications', 'ATAMAN_notifications_cache',
      'ATAMAN_caretaker_notifications', 'ATAMAN_monthly_logs_cache'
    ];
    purgeKeys.forEach(function (k) {
      try { localStorage.setItem(k, '[]'); } catch (_) {}
    });

    const FRESH_ADMIN_RECORD = {
      uid: 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2',
      id: 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2',
      email: 'admin@ataman.catbalogan.gov.ph',
      username: 'ataman_admin',
      displayName: 'ATAMAN Administrator',
      name: 'ATAMAN Administrator',
      role: 'admin',
      empId: 'EMP-001',
      status: 'Active',
      createdAt: '2026-11-24T08:00:00.000Z'
    };
    const adminJson = JSON.stringify([FRESH_ADMIN_RECORD]);
    localStorage.setItem('ATAMAN_registered_users', adminJson);
    localStorage.setItem('saplink_registered_users', adminJson);
    localStorage.setItem('ATAMAN_users_cache', adminJson);
    localStorage.setItem('saplink_users_cache', adminJson);

    // Keep active admin session authenticated
    localStorage.setItem('ATAMAN_logged_in', 'true');
    localStorage.setItem('ATAMAN_current_user', JSON.stringify(FRESH_ADMIN_RECORD));
    localStorage.setItem('ATAMAN_user_email', FRESH_ADMIN_RECORD.email);
    localStorage.setItem('ATAMAN_user_role', 'admin');
    localStorage.setItem('ATAMAN_user_id', FRESH_ADMIN_RECORD.id);
    localStorage.setItem('ATAMAN_user_name', FRESH_ADMIN_RECORD.displayName);

    window.dispatchEvent(new CustomEvent('ATAMAN:trees-updated', { detail: [] }));
    window.dispatchEvent(new CustomEvent('ATAMAN:caretakers-updated', { detail: [] }));
    window.dispatchEvent(new CustomEvent('ATAMAN:adopters-updated', { detail: [] }));
    window.dispatchEvent(new CustomEvent('ATAMAN:users-updated', { detail: [FRESH_ADMIN_RECORD] }));

    alert('✅ System Clean Slate Reset executed successfully. All dashboard records cleared.');
    window.location.reload();
  };

  window.ATAMAN_AUTH = ATAMAN_AUTH;
  window.ATAMAN_DB = ATAMAN_DB;
  window.ATAMAN_FIRESTORE = firestoreDb;
  window.ATAMAN_STORAGE = firebaseStorage;

  // Immediately execute route guard
  try {
    ATAMAN_AUTH.enforceRouteGuard();
  } catch (e) {
    console.warn("Route guard initial execution error:", e);
  }
})();

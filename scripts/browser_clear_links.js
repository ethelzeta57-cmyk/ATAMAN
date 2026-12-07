/*
 * ATAMAN - keep saplings, clear adopter/caretaker links, logs, activity feed, notifications.
 * Run in the browser console on the ADMIN dashboard (the browser that still shows the saplings).
 * Reload the page afterwards.
 */
(async () => {
  const TREE_KEYS = ['ATAMAN_trees_cache', 'saplink_trees_cache'];
  const LINK_KEY_RE = /adopt|sponsor|caretaker|monitor|history|timeline|updates?$|logs?$/i;

  const clean = (t) => {
    const o = { ...t };
    Object.keys(o).forEach((k) => { if (LINK_KEY_RE.test(k)) delete o[k]; });
    return {
      ...o,
      takenCount: 0,
      sponsorName: '', adopter: '',
      caretaker: 'Unassigned', caretakerId: '', caretakerStatus: 'unassigned',
      status: 'floating', state: 'floating',
      fundState: 'Unfunded (Awaiting Adoption)',
      municipality: '', barangay: '', province: '',
      location: 'Unassigned (Floating)', lat: null, lng: null
    };
  };

  // 1. Trees: keep, but strip links
  let trees = [];
  for (const k of TREE_KEYS) {
    try { const a = JSON.parse(localStorage.getItem(k) || '[]'); if (a.length > trees.length) trees = a; } catch (_) {}
  }
  trees = trees.map(clean);
  TREE_KEYS.forEach((k) => localStorage.setItem(k, JSON.stringify(trees)));

  // 2. Logs, activity feed, notifications, adopter/caretaker caches
  [
    'ATAMAN_monitoring_logs', 'ATAMAN_monthly_logs_cache', 'ATAMAN_system_logs', 'ATAMAN_tree_logs_cache',
    'ATAMAN_tree_activities', 'ATAMAN_notifications', 'ATAMAN_notifications_cache', 'ATAMAN_caretaker_notifications',
    'ATAMAN_adopters_cache', 'ATAMAN_caretakers_cache', 'ATAMAN_registered_users'
  ].forEach((k) => localStorage.setItem(k, '[]'));
  localStorage.setItem('ATAMAN_unread_notif_count', '0');
  Object.keys(localStorage).filter((k) => k.startsWith('ATAMAN_monthly_logs_seeded_')).forEach((k) => localStorage.removeItem(k));
  // any other log / activity / notification cache (keeps login + retention settings)
  Object.keys(localStorage)
    .filter((k) => /log|activit|notif/i.test(k) && !/logged_in|login|log_retention|count|logo/i.test(k))
    .forEach((k) => localStorage.setItem(k, '[]'));

  // 3. Push cleaned trees to Firestore
  try {
    const db = window.firestoreDb || (window.firebase && firebase.firestore && firebase.firestore());
    if (db) {
      for (const t of trees) await db.collection('trees').doc(String(t.id)).set(t);
      for (const col of ['monitoring_logs', 'notifications', 'activities', 'systemLogs', 'inspectionLogs', 'maintenanceLogs']) {
        const snap = await db.collection(col).get().catch(() => null);
        if (snap) for (const d of snap.docs) await d.ref.delete().catch(() => {});
      }
      console.log('Firestore synced.');
    } else console.warn('No Firestore handle found; local cache only.');
  } catch (e) { console.warn('Firestore sync failed:', e); }

  console.log(`Done. ${trees.length} tree record(s) kept and cleaned. Reload the page.`);
})();

/* ATAMAN shared tree statistics — one source of truth for every page.
 *
 * A tree record is a batch: `treeCount` trees, of which `takenCount` are adopted.
 *   total     = sum of treeCount
 *   adopted   = sum of takenCount (capped at treeCount)
 *   available = total - adopted
 * Health comes from the record's health field. Lifecycle states such as
 * "floating" / "awaiting caretaker" are NOT health problems, so a batch with no
 * reported issue counts as healthy.
 */
(function () {
  'use strict';

  const RATE_PER_TREE = 50;

  function readJson(key) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (_) { return []; }
  }

  function getTrees() {
    const trees = readJson('ATAMAN_trees_cache');
    if (trees.length) return trees;
    return Array.isArray(window.ATAMAN_DEFAULT_TREES) ? window.ATAMAN_DEFAULT_TREES.slice() : [];
  }

  const lc = v => String(v == null ? '' : v).trim().toLowerCase();

  function count(t) {
    return Math.max(1, parseInt(t && (t.treeCount || t.count), 10) || 1);
  }

  function adoptedCount(t) {
    if (!t) return 0;
    const c = count(t);
    const taken = parseInt(t.takenCount, 10);
    if (!isNaN(taken) && taken >= 0) return Math.min(c, taken);
    return (t.adopter || t.sponsorName) ? c : 0;
  }

  function availableCount(t) {
    return Math.max(0, count(t) - adoptedCount(t));
  }

  /** 'healthy' | 'needs-care' | 'critical' | 'dead' */
  function health(t) {
    if (!t) return 'healthy';
    const parts = [t.health, t.healthStatus, t.condition, t.status, t.state].map(lc).filter(Boolean);
    for (const s of parts) {
      if (/dead|deceased|mortal|died|lost/.test(s)) return 'dead';
      if (/critical|severe|dying|poor/.test(s)) return 'critical';
      if (/need|warning|moderate|fair|attention|at[- ]?risk|sick|pest|damage/.test(s)) return 'needs-care';
      if (/healthy|good|thriving|excellent|ok\b/.test(s)) return 'healthy';
    }
    return 'healthy';
  }

  /** Caretaker assignment state of a batch: 'assigned' | 'awaiting' | 'unassigned' */
  function caretakerState(t) {
    const st = lc(t && (t.caretakerStatus || t.approvalStatus));
    const name = lc(t && t.caretaker);
    if (/awaiting|pending|claim/.test(st) || /awaiting/.test(name)) return 'awaiting';
    if (!name || name === 'unassigned' || /floating/.test(name)) return 'unassigned';
    return 'assigned';
  }

  function currentUser() {
    let u = {};
    try { u = JSON.parse(localStorage.getItem('ATAMAN_current_user') || '{}') || {}; } catch (_) {}
    return {
      email: lc(localStorage.getItem('ATAMAN_user_email') || u.email),
      name: lc(localStorage.getItem('ATAMAN_user_name') || u.displayName || u.name),
      id: lc(localStorage.getItem('ATAMAN_user_id') || u.uid || u.id),
      empId: lc(localStorage.getItem('ATAMAN_caretaker_id') || u.empId),
      username: lc(u.username),
    };
  }

  function isCaretakerOf(t, user) {
    if (!t || caretakerState(t) !== 'assigned') return false;
    const u = user || currentUser();
    const keys = [u.email, u.name, u.id, u.empId, u.username].filter(Boolean);
    const vals = [t.caretakerEmail, t.caretaker, t.caretakerId, t.caretakerUid].map(lc).filter(Boolean);
    return vals.some(v => keys.includes(v));
  }

  function isAdopterOf(t, user) {
    if (!t) return false;
    const u = user || currentUser();
    const keys = [u.email, u.name, u.id, u.username].filter(Boolean);
    const vals = [t.adopterId, t.adopterUid, t.adopterEmail, t.adopter, t.sponsorName].map(lc).filter(Boolean);
    return vals.some(v => keys.includes(v));
  }

  /** Summary over a list of batches. `weigh` picks how many trees each batch contributes. */
  function summarize(trees, weigh) {
    const w = weigh || count;
    const s = { records: 0, total: 0, adopted: 0, available: 0, healthy: 0, 'needs-care': 0, critical: 0, dead: 0,
      awaiting: 0, assigned: 0, unassigned: 0, species: 0, locations: 0, geotagged: 0 };
    const species = new Set(), places = new Set();
    for (const t of trees || []) {
      const n = w(t);
      if (n <= 0) continue;
      s.records++;
      s.total += n;
      s.adopted += Math.min(n, adoptedCount(t));
      s[health(t)] += n;
      s[caretakerState(t)] += n;
      const sp = typeof t.species === 'object' && t.species ? (t.species.common || t.species.name) : (t.speciesCommon || t.commonName || t.species);
      if (sp) species.add(lc(sp));
      const loc = t.barangay || t.location;
      if (loc && !/unassigned|floating/i.test(loc)) places.add(lc(loc));
      if (isFinite(parseFloat(t.lat)) && isFinite(parseFloat(t.lng))) s.geotagged += n;
    }
    s.available = Math.max(0, s.total - s.adopted);
    s.alive = s.total - s.dead;
    s.survivalRate = s.total ? (s.alive / s.total) * 100 : 0;
    s.species = species.size;
    s.locations = places.size;
    s.pct = k => (s.total ? (s[k] / s.total) * 100 : 0);
    return s;
  }

  /** Whole registry (admin view). */
  function registry(trees) { return summarize(trees || getTrees(), count); }

  /** The signed-in caretaker's adopted trees in batches assigned to them. */
  function caretaker(trees, user) {
    const list = (trees || getTrees()).filter(t => isCaretakerOf(t, user));
    const s = summarize(list, adoptedCount);
    s.list = list;
    s.wallet = { rate: RATE_PER_TREE, gross: s.total * RATE_PER_TREE, deduction: s.dead * RATE_PER_TREE,
      net: s.alive * RATE_PER_TREE };
    return s;
  }

  /** The signed-in adopter's adopted trees. */
  function adopter(trees, user) {
    const list = (trees || getTrees()).filter(t => isAdopterOf(t, user));
    const s = summarize(list, adoptedCount);
    s.list = list;
    s.funded = s.total * RATE_PER_TREE;
    return s;
  }

  /**
   * Unified caretaker update log for one tree (newest first).
   * Merges tree.history, tree.monitoringHistory and the cloud-synced monitoring_logs cache
   * so Admin, Caretaker and Adopter views all show the same caretaker updates.
   */
  function treeLogs(tree, extraLogs) {
    if (!tree) return [];
    const tid = String(tree.id || '').trim();
    const toKey = v => {
      const s = lc(v);
      if (/dead|deceased|died|lost/.test(s)) return 'dead';
      if (/crit|severe|dying/.test(s)) return 'critical';
      if (/need|warn|moderate|sick|pest|care/.test(s)) return 'needs-care';
      return 'healthy';
    };
    const LABEL = { healthy: 'Healthy', 'needs-care': 'Needs Care', critical: 'Critical', dead: 'Dead' };
    const toTs = (...vals) => {
      for (const v of vals) {
        if (v == null || v === '') continue;
        if (typeof v === 'number' && isFinite(v)) return v;
        const d = Date.parse(v);
        if (!isNaN(d)) return d;
      }
      return 0;
    };
    const out = [];
    const push = (e) => {
      const key = toKey(e.health || e.status || e.class);
      const ts = toTs(e.timestampMs, e.timestamp, e.date);
      out.push({
        ts,
        date: e.date || (ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : 'Recent'),
        healthKey: key,
        health: LABEL[key],
        caretaker: e.caretaker || e.by || e.inspector || tree.caretaker || 'Caretaker',
        remarks: e.remarks || e.notes || e.desc || '',
        height: e.height || '',
        trunk: e.trunk || e.trunkDiam || '',
        photoUrl: e.photoUrl || ''
      });
    };
    (Array.isArray(tree.history) ? tree.history : []).forEach(h => h && push(h));
    (Array.isArray(tree.monitoringHistory) ? tree.monitoringHistory : []).forEach(h => h && push(h));
    let logs = Array.isArray(extraLogs) ? extraLogs : [];
    if (!logs.length) logs = readJson('ATAMAN_monitoring_logs');
    logs.forEach(m => { if (m && String(m.treeId || '').trim() === tid) push(m); });

    // De-duplicate the same update arriving from both tree.history and monitoring_logs
    const seen = new Set();
    const deduped = [];
    out.sort((a, b) => b.ts - a.ts).forEach(e => {
      const dayKey = e.ts ? new Date(e.ts).toDateString() : e.date;
      const k = `${e.healthKey}|${lc(e.caretaker)}|${dayKey}|${lc(e.remarks).slice(0, 40)}`;
      if (seen.has(k)) return;
      seen.add(k);
      deduped.push(e);
    });
    return deduped;
  }

  window.ATAMAN_STATS = { RATE_PER_TREE, getTrees, count, adoptedCount, availableCount, health, caretakerState,
    currentUser, isCaretakerOf, isAdopterOf, summarize, registry, caretaker, adopter, treeLogs };
})();

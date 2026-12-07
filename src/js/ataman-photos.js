/* ATAMAN — tree photos from monitoring visits.
 *  - compress(): shrinks a camera photo before it is saved (phone storage and the cloud database both
 *    have size limits; a full camera photo is 3–5 MB and would silently fail to save)
 *  - collect(): every photo a tree has (monitoring history + latest photo), newest first
 *  - render() / galleryHtml(): thumbnails with date and health; tap opens a full-size viewer
 * Used by My Trees (caretaker + adopter), the caretaker Tree Map and the admin tree drawer. */
(function () {
  'use strict';
  if (window.ATAMAN_PHOTOS) return;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isImg = u => typeof u === 'string' && (/^data:image\//.test(u) || /^https?:\/\//.test(u) || /^\//.test(u));
  const HEALTH = { healthy: 'Healthy', 'needs-care': 'Needs Care', needs: 'Needs Care', critical: 'Critical', dead: 'Dead' };
  const healthKey = h => { const s = String(h || '').toLowerCase(); return s.includes('dead') ? 'dead' : s.includes('crit') ? 'critical' : s.includes('need') ? 'needs-care' : s ? 'healthy' : ''; };

  /* ── Shrink a photo (File or data URL) to a small, clear JPEG ── */
  function compress(input, max = 640, quality = 0.72) {
    return new Promise((resolve) => {
      const done = src => {
        const img = new Image();
        img.onload = () => {
          try {
            const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.naturalWidth * s));
            c.height = Math.max(1, Math.round(img.naturalHeight * s));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/jpeg', quality));
          } catch (_) { resolve(src); }
        };
        img.onerror = () => resolve(null);
        img.src = src;
      };
      if (!input) return resolve(null);
      if (typeof input === 'string') return done(input);
      const r = new FileReader();
      r.onload = e => done(e.target.result);
      r.onerror = () => resolve(null);
      r.readAsDataURL(input);
    });
  }

  /* Keep the newest photos only, so a tree record stays well under the cloud's size limit */
  function trimHistory(history, keep = 8) {
    if (!Array.isArray(history)) return history;
    let n = 0;
    return history.map(h => {
      if (h && isImg(h.photoUrl)) { n++; if (n > keep) return { ...h, photoUrl: null, photoRemoved: true }; }
      return h;
    });
  }

  function savedTree(id) {
    try { return (JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]') || []).find(t => String(t.id) === String(id)) || null; } catch (_) { return null; }
  }
  /* ── All photos of a tree, newest first ── */
  function collect(input) {
    if (!input) return [];
    const saved = input.id != null ? savedTree(input.id) : null;
    const tree = saved ? { ...saved, ...input,
      history: (Array.isArray(input.history) && input.history.some(h => h && h.photoUrl)) ? input.history : saved.history,
      latestPhotoUrl: input.latestPhotoUrl || saved.latestPhotoUrl } : input;
    const out = [], seen = new Set();
    const add = (src, meta) => {
      if (!isImg(src) || seen.has(src)) return;
      seen.add(src);
      out.push({ src, ...meta });
    };
    (Array.isArray(tree.history) ? tree.history : []).forEach(h => {
      if (!h) return;
      add(h.photoUrl, { date: h.date || h.timestamp || '', health: h.health || h.status || '', caretaker: h.caretaker || '', notes: String(h.notes || h.remarks || '').replace(/\s*\(Evidence Photo Attached\)\s*$/, '') });
    });
    add(tree.latestPhotoUrl, { date: tree.lastCheck || tree.lastMon || '', health: tree.healthLabel || tree.health || tree.status || '', caretaker: tree.caretaker || '', notes: tree.latestRemarks || '' });
    (Array.isArray(tree.monitoringPhotos) ? tree.monitoringPhotos : []).forEach(p => add(p && (p.url || p.src), { date: p.date || '', health: p.health || '', caretaker: p.caretaker || '', notes: p.notes || '' }));
    return out;
  }

  /* ── Gallery markup ── */
  const lists = new Map();
  let seq = 0;
  function galleryHtml(tree, opts = {}) {
    const photos = collect(tree);
    const limit = opts.limit || 4;
    if (!photos.length) return `<p class="atm-ph-empty">${esc(opts.emptyText || 'No photos yet. Photos taken during monitoring will appear here.')}</p>`;
    const id = 'g' + (++seq);
    lists.set(id, { photos, title: opts.title || (tree.id ? `${tree.id} photos` : 'Tree photos') });
    const shown = photos.slice(0, limit);
    const more = photos.length - shown.length;
    return `<div class="atm-ph-grid" data-atm-gallery="${id}">${shown.map((p, i) => {
      const hk = healthKey(p.health);
      const last = more > 0 && i === shown.length - 1;
      return `<button type="button" class="atm-ph-thumb" data-atm-photo="${i}" aria-label="Open photo${p.date ? ' from ' + esc(p.date) : ''}">
          <img src="${esc(p.src)}" alt="" loading="lazy">
          ${hk ? `<span class="atm-ph-dot is-${hk}" aria-hidden="true"></span>` : ''}
          ${p.date ? `<span class="atm-ph-date">${esc(p.date)}</span>` : ''}
          ${last ? `<span class="atm-ph-more">+${more}</span>` : ''}
        </button>`;
    }).join('')}</div>`;
  }
  function render(el, tree, opts = {}) {
    if (!el) return;
    el.classList.add('atm-ph-host');
    el.innerHTML = galleryHtml(tree, opts);
  }

  /* ── Full-size viewer ── */
  let viewer = null, cur = null, idx = 0, lastFocus = null;
  function buildViewer() {
    viewer = document.createElement('div');
    viewer.className = 'atm-ph-viewer';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', 'Tree photo');
    viewer.hidden = true;
    viewer.innerHTML = `
      <div class="atm-ph-bar"><span class="atm-ph-count"></span><button type="button" class="atm-ph-x" aria-label="Close photo">✕</button></div>
      <div class="atm-ph-stage"><button type="button" class="atm-ph-nav prev" aria-label="Previous photo">‹</button><img alt=""><button type="button" class="atm-ph-nav next" aria-label="Next photo">›</button></div>
      <div class="atm-ph-cap"><b></b><p></p></div>`;
    document.body.appendChild(viewer);
    viewer.querySelector('.atm-ph-x').addEventListener('click', close);
    viewer.querySelector('.prev').addEventListener('click', () => show(idx - 1));
    viewer.querySelector('.next').addEventListener('click', () => show(idx + 1));
    viewer.addEventListener('click', e => { if (e.target === viewer || e.target.classList.contains('atm-ph-stage')) close(); });
    let x0 = null;
    viewer.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    viewer.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); x0 = null; });
    document.addEventListener('keydown', e => {
      if (viewer.hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') show(idx + 1);
      else if (e.key === 'ArrowLeft') show(idx - 1);
    });
  }
  function show(i) {
    const ps = cur.photos;
    idx = (i + ps.length) % ps.length;
    const p = ps[idx];
    viewer.querySelector('img').src = p.src;
    viewer.querySelector('.atm-ph-count').textContent = `${cur.title} · ${idx + 1} of ${ps.length}`;
    const hk = healthKey(p.health);
    viewer.querySelector('.atm-ph-cap b').textContent = [p.date, HEALTH[hk] || p.health, p.caretaker && 'by ' + p.caretaker].filter(Boolean).join(' · ');
    viewer.querySelector('.atm-ph-cap p').textContent = p.notes || '';
    viewer.querySelectorAll('.atm-ph-nav').forEach(b => { b.hidden = ps.length < 2; });
  }
  function open(list, i = 0) {
    if (!list || !list.photos || !list.photos.length) return;
    if (!viewer) buildViewer();
    cur = list; lastFocus = document.activeElement;
    viewer.hidden = false;
    document.documentElement.classList.add('atm-ph-open');
    show(i);
    viewer.querySelector('.atm-ph-x').focus({ preventScroll: true });
  }
  function close() {
    if (!viewer || viewer.hidden) return;
    viewer.hidden = true;
    document.documentElement.classList.remove('atm-ph-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function openTree(tree, i = 0) {
    const photos = collect(tree);
    if (!photos.length) return false;
    open({ photos, title: tree.id ? `${tree.id} photos` : 'Tree photos' }, i);
    return true;
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-atm-photo]');
    if (!t) return;
    const g = t.closest('[data-atm-gallery]');
    const list = g && lists.get(g.dataset.atmGallery);
    if (!list) return;
    e.preventDefault();
    open(list, Number(t.dataset.atmPhoto) || 0);
  });

  window.ATAMAN_PHOTOS = { compress, trimHistory, collect, galleryHtml, render, open, openTree };
})();

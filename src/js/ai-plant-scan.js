/* ATAMAN — monitoring photo: camera capture + AI plant-health suggestion.
 *
 * Camera: on phones the photo box opens the rear camera directly (no gallery). On computers an
 * in-app camera window opens (shutter button); a file picker is used only if no camera is available.
 *
 * AI: after the photo is taken, a suggestion card shows the tree's condition, confidence, what was
 * seen and care steps. "Use suggestion" fills the health choice and remarks; the caretaker confirms.
 *   • Real AI: set AI_ENDPOINT below to the deployed Cloud Function URL (functions/index.js).
 *   • Until then: DEMO mode — a clearly labelled estimate from a leaf-colour check on the photo.
 */
(function () {
  'use strict';

  // After deploying functions/index.js, put its URL here, e.g.
  // 'https://asia-southeast1-saplink-f4721.cloudfunctions.net/scanTreePhoto'
  const AI_ENDPOINT = (window.ATAMAN_AI_CONFIG && window.ATAMAN_AI_CONFIG.endpoint) || '';

  const LABELS = { healthy: 'Healthy', 'needs-care': 'Needs Care', critical: 'Critical', dead: 'Dead' };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── Image helpers ───────────────────────────────────────────── */
  function loadImage(src) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  }
  // Downscale to keep uploads small and fast (max 1024 px, JPEG)
  async function toJpeg(dataUrl, max = 1024) {
    const im = await loadImage(dataUrl);
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', max <= 600 ? 0.8 : 0.85);
  }

  /* ── Demo estimate (no AI): share of green vs yellow/brown foliage pixels ── */
  async function demoScan(dataUrl) {
    const im = await loadImage(dataUrl);
    const W = 160, H = Math.max(1, Math.round(160 * im.naturalHeight / im.naturalWidth));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H);
    const p = x.getImageData(0, 0, W, H).data;
    // Leaf colours only (hue/saturation): green vs genuinely yellowed leaves. Browns are ignored —
    // soil, bark and skin share those colours, so they can't be told apart from dead leaves here.
    let green = 0, yellow = 0, total = 0;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255;
      total++;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (max < 0.2 || d < 0.08) continue;                       // too dark / grey
      const sat = d / max;
      let hue = max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
      if (hue < 0) hue += 360;
      if (hue >= 70 && hue <= 165 && sat > 0.25) green++;
      else if (hue >= 45 && hue < 70 && sat > 0.45 && max > 0.45) yellow++;
    }
    const brown = 0;
    const foliage = green + yellow;
    const share = total ? foliage / total : 0;
    if (share < 0.025) {
      return { demo: true, condition: null, confidence: 0, photoQuality: 'unclear',
        findings: ['Very few leaves are visible in this photo.'],
        careSteps: ['Retake the photo closer to the leaves and canopy, in daylight.', 'If the tree has lost its leaves, choose the condition yourself.'],
        summary: 'Not enough leaves are visible to estimate the tree’s health.' };
    }
    const g = green / foliage, bad = (yellow + brown) / foliage;
    let condition, confidence, findings = [], care = [];
    if (g >= 0.7) {
      condition = 'healthy'; confidence = 0.6;
      findings.push('Mostly green foliage.');
      care.push('Keep the regular monitoring schedule.');
    } else if (g >= 0.4) {
      condition = 'needs-care'; confidence = 0.5;
      findings.push(`About ${Math.round(bad * 100)}% of the leaves look yellowed.`);
      care.push('Check soil moisture and water if dry.', 'Look under leaves for pests or spots.', 'Re-check within 7 days.');
    } else {
      condition = 'critical'; confidence = 0.45;
      findings.push(`Most of the leaves (${Math.round(bad * 100)}%) look yellowed.`);
      care.push('Inspect roots, trunk and soil today.', 'Report to the admin if the tree is failing.', 'Take a close-up photo of affected leaves.');
    }
    return { demo: true, condition, confidence, photoQuality: 'good', findings, careSteps: care,
      summary: 'Estimated from leaf colour only — not an AI diagnosis.' };
  }

  /* ── Real AI via the Cloud Function ── */
  async function aiScan(jpegDataUrl, ctx) {
    let token = '';
    try { token = window.firebase?.auth?.().currentUser ? await window.firebase.auth().currentUser.getIdToken() : ''; } catch (_) {}
    // No Firebase session (local ATAMAN account): the scan service still accepts the ATAMAN site, rate-limited
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch(AI_ENDPOINT, {
        method: 'POST', signal: ctrl.signal,
        headers: token ? { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } : { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: jpegDataUrl.split(',')[1], mediaType: 'image/jpeg', species: ctx.species, treeId: ctx.treeId, notes: ctx.notes }),
      });
      if (!res.ok) throw new Error('http ' + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  async function scan(dataUrl, ctx) {
    if (AI_ENDPOINT && navigator.onLine !== false) {
      try { return { ...(await aiScan(await toJpeg(dataUrl, 512), ctx)), demo: false }; }
      catch (_) { const d = await demoScan(dataUrl); d.note = 'The AI scan could not be reached, so this is a colour-check estimate.'; return d; }
    }
    return demoScan(dataUrl);
  }

  /* ── Suggestion card ── */
  function card() {
    let el = $('aiScanCard');
    if (!el) {
      el = document.createElement('div');
      el.id = 'aiScanCard';
      el.className = 'ai-scan-card';
      el.setAttribute('role', 'status');
      $('uploadedPreviews')?.after(el);
    }
    return el;
  }
  function renderLoading() {
    const el = card(); el.hidden = false;
    el.innerHTML = '<div class="ai-scan-head"><span class="ai-scan-spark" aria-hidden="true"></span><b>Checking the tree’s health…</b></div><div class="ai-scan-shimmer"></div>';
  }
  function renderResult(r) {
    const el = card(); el.hidden = false;
    const ctx = context();
    const subjectType = String(r.subjectType || '').toLowerCase();
    const subjectLabel = String(r.subjectLabel || '').trim();
    const notATreeSubject = ['object', 'person_or_animal', 'non_tree_plant'].includes(subjectType);
    // Not a tree / object / non-tree plant / too unclear: no health verdict — ask for a real tree photo instead
    const unusable = !r.demo && (r.photoQuality === 'not_a_tree' || notATreeSubject || (r.photoQuality === 'unclear' && (r.confidence || 0) < 0.5));
    let cond = !unusable && r.condition && LABELS[r.condition] ? r.condition : null;
    const issues = Array.isArray(r.issues) ? r.issues : [];
    const sick = !r.demo && !unusable && (r.sicknessDetected || issues.length > 0);
    // Guarantee displayed & assigned health status matches detected issue severity
    if (cond && sick && cond !== 'dead') {
      const hasSevere = issues.some(i => i && i.severity === 'severe');
      const modCount = issues.filter(i => i && i.severity === 'moderate').length;
      if (hasSevere || modCount >= 2) cond = 'critical';
      else if (cond === 'healthy') cond = 'needs-care';
    }
    const pct = Math.round((r.confidence || 0) * 100);
    el.dataset.condition = cond || 'unclear';
    el.dataset.subjectType = subjectType || '';
    const gemini = !r.demo && /gemini/i.test(r.provider || '');
    const by = gemini ? 'Gemini AI' : 'AI';
    const TYPE = { disease: 'Disease', pest: 'Pest', nutrient: 'Nutrient', water: 'Water', sun: 'Sun', damage: 'Damage', other: 'Other' };
    const SUBJ_NAMES = {
      tree: 'Tree', sapling: 'Sapling', non_tree_plant: 'Non-tree plant',
      object: 'Object', person_or_animal: 'Person / Animal', unclear: 'Unclear photo'
    };
    const COND_EMOJI = { healthy: '🟢', 'needs-care': '🟡', critical: '🔴', dead: '⚫' };

    // Automatically assign the scanned health status & AI report into the monitoring form
    function applyResultToForm(forceRemarks) {
      if (!cond) return false;
      let assigned = false;
      const radio = document.querySelector(`input[name="newHealth"][value="${LABELS[cond]}"]`)
        || document.querySelector(`input[name="mHealth"][value="${LABELS[cond]}"]`);
      if (radio) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        assigned = true;
      }
      const remarks = $('monRemarks');
      if (remarks) {
        const sickText = sick
          ? 'Issues detected: ' + issues.map(i => `${i.name} (${i.severity || 'moderate'}${i.treatment ? '; treatment: ' + i.treatment : ''})`).join('; ') + '.'
          : (!r.demo && cond === 'healthy' ? 'No sickness detected.' : '');
        const spNote = r.speciesMatch === 'mismatch'
          ? `Species check: possible mismatch (expected ${ctx.species || 'registered'}, looks like ${r.detectedSpecies || 'another species'}).`
          : (r.speciesMatch === 'match' ? `Species verified (${ctx.species || r.detectedSpecies || 'tree'}).` : '');
        const text = [spNote, sickText, ...(r.findings || []), ...(r.careSteps || []).map(s => 'Action: ' + s)].filter(Boolean).join(' ');
        const prefix = r.demo
          ? '[Photo estimate] '
          : (gemini ? `[Gemini AI · ${LABELS[cond]}] ` : `[AI · ${LABELS[cond]}] `);
        if (forceRemarks || !remarks.value.trim() || remarks.value.startsWith('[')) {
          remarks.value = prefix + (text || r.summary || LABELS[cond]);
        }
      }
      return assigned;
    }

    // Auto-assign immediately for valid tree/sapling scans (never for non-tree/object photos)
    const autoAssigned = (!unusable && cond) ? applyResultToForm(false) : false;

    let verdict = '';
    if (unusable) {
      const whatText = notATreeSubject
        ? `Detected: ${esc(subjectLabel || SUBJ_NAMES[subjectType] || 'Not a tree')} (${esc(SUBJ_NAMES[subjectType] || 'Not a tree')}) — please take a photo of the actual tree`
        : (r.photoQuality === 'not_a_tree' ? 'No tree was found in this photo — please retake it' : 'The photo is too unclear — please retake it');
      verdict = `<div class="ai-verdict is-sick" role="alert"><span class="ai-verdict-ico" aria-hidden="true">✕</span><div><b>Not a valid tree photo</b><small>${whatText}</small></div></div>`;
    } else if (!r.demo && cond) {
      if (sick) verdict = `<div class="ai-verdict is-sick" role="alert"><span class="ai-verdict-ico" aria-hidden="true">⚠</span><div><b>Problem detected · Status: ${LABELS[cond]}</b><small>${issues.length} issue${issues.length === 1 ? '' : 's'} found by ${by} — health status automatically assigned</small></div></div>`;
      else if (cond === 'healthy') verdict = `<div class="ai-verdict is-ok"><span class="ai-verdict-ico" aria-hidden="true">✓</span><div><b>Status: Healthy (Approved by ${by})</b><small>No sickness detected — health status automatically assigned</small></div></div>`;
      else verdict = `<div class="ai-verdict is-warn"><span class="ai-verdict-ico" aria-hidden="true">!</span><div><b>Status: ${LABELS[cond]} (Flagged by ${by})</b><small>Health status automatically assigned based on scan</small></div></div>`;
    }

    // Species & Subject verification banner (when a valid tree/sapling was detected)
    let speciesHtml = '';
    if (!r.demo && !unusable && (subjectType || r.speciesMatch)) {
      const spMatch = String(r.speciesMatch || '').toLowerCase();
      const detSp = String(r.detectedSpecies || '').trim();
      const spReason = String(r.speciesReason || '').trim();
      const subjTag = SUBJ_NAMES[subjectType] || 'Tree';
      if (spMatch === 'mismatch') {
        speciesHtml = `<div class="ai-verdict is-warn" role="alert" style="margin-top:8px;"><span class="ai-verdict-ico" aria-hidden="true">⚠</span><div><b>Possible species mismatch (${esc(subjTag)})</b><small>Expected <b>${esc(ctx.species || 'registered species')}</b>, looks like <b>${esc(detSp || 'another species')}</b>${spReason ? ' — ' + esc(spReason) : ''}</small></div></div>`;
      } else if (spMatch === 'match') {
        speciesHtml = `<div style="margin-top:8px;padding:7px 10px;border-radius:8px;background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;font-size:12px;font-weight:700;">✓ ${esc(subjTag)} verified · Species matches ${esc(ctx.species || detSp || 'registered tree')}${spReason ? ` <span style="font-weight:500;color:#15803d;">(${esc(spReason)})</span>` : ''}</div>`;
      } else if (spMatch === 'uncertain') {
        speciesHtml = `<div style="margin-top:8px;padding:7px 10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;color:#475569;font-size:12px;font-weight:600;">🌿 ${esc(subjTag)} detected · Species check uncertain${detSp ? ` (looks like ${esc(detSp)})` : ''}${spReason ? ` — ${esc(spReason)}` : ''}</div>`;
      }
    }
    const issuesHtml = sick ? `<p class="ai-scan-sub">Detected sickness</p><div class="ai-issues">${issues.map(i => `
        <div class="ai-issue sev-${esc(i.severity || 'moderate')}">
          <div class="ai-issue-top"><b>${esc(i.name)}</b>
            <span class="ai-chip">${esc(TYPE[i.type] || 'Other')}</span>
            <span class="ai-chip sev">${esc((i.severity || 'moderate').replace(/^./, c => c.toUpperCase()))}</span></div>
          ${i.evidence ? `<p class="ai-issue-ev">${esc(i.evidence)}</p>` : ''}
          ${i.treatment ? `<p class="ai-issue-tx"><b>Treatment:</b> ${esc(i.treatment)}</p>` : ''}
        </div>`).join('')}</div>` : '';
    el.innerHTML = `
      <div class="ai-scan-head">
        <span class="ai-scan-spark" aria-hidden="true"></span>
        <b>${r.demo ? 'Photo health estimate' : (gemini ? 'Gemini AI health &amp; species check' : 'AI health suggestion')}</b>
        <span class="ai-scan-tag${gemini ? ' is-gemini' : ''}">${r.demo ? 'Demo · colour check' : (gemini ? '✦ Gemini' : 'AI')}</span>
      </div>
      ${verdict}
      ${speciesHtml}
      ${cond ? `<div class="ai-scan-result" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span class="ai-scan-badge is-${cond}">${COND_EMOJI[cond] || ''} ${LABELS[cond]}</span><span class="ai-scan-conf">${pct}% sure</span>${autoAssigned ? '<span style="font-size:11px;font-weight:700;color:#15803d;background:#dcfce7;padding:3px 8px;border-radius:999px;">✓ Auto-assigned</span>' : ''}</div>` : (unusable ? '' : '<p class="ai-scan-unclear">Couldn’t judge this photo.</p>')}
      ${r.summary ? `<p class="ai-scan-summary">${esc(r.summary)}</p>` : ''}
      <div class="ai-scan-actions">
        ${cond ? `<button type="button" class="ai-scan-use">${autoAssigned ? 'Status assigned ✓ (Re-apply)' : 'Use suggestion'}</button>` : ''}
        <button type="button" class="ai-scan-retake">Retake photo</button>
      </div>
      ${issuesHtml}
      ${((r.findings || []).length || (r.careSteps || []).length) ? `<details class="ai-scan-more">
        <summary>Details — what it saw &amp; suggested care</summary>
        ${(r.findings || []).length ? `<p class="ai-scan-sub">What it saw</p><ul>${r.findings.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
        ${(r.careSteps || []).length ? `<p class="ai-scan-sub">Suggested care</p><ul>${r.careSteps.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      </details>` : ''}
      ${r.note ? `<p class="ai-scan-note">${esc(r.note)}</p>` : ''}
      <p class="ai-scan-foot">${gemini ? `Checked by Google Gemini${r.checkedAt ? ' · ' + esc(new Date(r.checkedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })) : ''}. ` : ''}Health status is automatically assigned from the report; you can adjust it before saving.</p>`;
    el.querySelector('.ai-scan-use')?.addEventListener('click', () => {
      applyResultToForm(true);
      el.querySelector('.ai-scan-use').textContent = 'Report applied ✓';
    });
    el.querySelector('.ai-scan-retake')?.addEventListener('click', () => openCamera());
  }

  function context() {
    const title = $('monModalTitle')?.textContent || '';
    const treeId = (title.match(/[A-Z]{2,4}-\d+/) || [])[0] || '';
    let species = '';
    try {
      const t = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]').find(x => String(x.id) === treeId);
      species = t ? ((typeof t.species === 'object' && t.species ? t.species.common : t.species) || t.commonName || '') : '';
    } catch (_) {}
    if (!species) {
      const m = title.match(/\(([^)]+)\)/);
      if (m) species = m[1].trim();
    }
    return { treeId, species, notes: $('monRemarks')?.value || '' };
  }

  async function analyse(file) {
    if (!file || !/^image\//.test(file.type)) return;
    const dataUrl = await new Promise(res => { const r = new FileReader(); r.onload = e => res(e.target.result); r.readAsDataURL(file); });
    // Show photo thumbnail preview if page doesn't render one itself (e.g. caretaker-dashboard.html)
    const prev = $('uploadedPreviews');
    if (prev && !prev.querySelector('img')) {
      prev.innerHTML = `<div style="position:relative;display:inline-block;margin-top:8px;"><img src="${dataUrl}" alt="Tree photo preview" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1.5px solid #cbd5e1;" /></div>`;
    }
    renderLoading();
    try { renderResult(await scan(dataUrl, context())); }
    catch (_) { renderResult({ demo: true, condition: null, findings: [], careSteps: [], summary: 'The photo could not be checked. You can still choose the condition yourself.' }); }
  }

  /* ── Camera ── */
  const isPhone = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  function setFile(file) {
    const input = $('monPhotoInput');
    if (!input) return;
    try { const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; } catch (_) {}
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function openCamera() {
    const input = $('monPhotoInput');
    // Phones: the input already opens the rear camera directly (capture="environment")
    if (isPhone() || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext)) { input?.click(); return; }
    // Computers: in-app camera window with a shutter button
    const ov = document.createElement('div');
    ov.className = 'ai-cam';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'Take a photo of the tree');
    ov.innerHTML = '<div class="ai-cam-box"><video playsinline autoplay muted></video><div class="ai-cam-bar"><button type="button" class="ai-cam-cancel">Cancel</button><button type="button" class="ai-cam-shot" aria-label="Take photo"></button><span></span></div></div>';
    document.body.appendChild(ov);
    const video = ov.querySelector('video');
    let stream = null;
    const close = () => { stream && stream.getTracks().forEach(t => t.stop()); ov.remove(); };
    ov.querySelector('.ai-cam-cancel').addEventListener('click', close);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 } }, audio: false })
      .then(s => { stream = s; video.srcObject = s; })
      .catch(() => { close(); input?.click(); });   // no camera / permission denied → file picker
    ov.querySelector('.ai-cam-shot').addEventListener('click', () => {
      if (!video.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      c.toBlob(blob => { close(); if (blob) setFile(new File([blob], `tree-photo-${Date.now()}.jpg`, { type: 'image/jpeg' })); }, 'image/jpeg', 0.9);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const input = $('monPhotoInput'), dropzone = $('photoDropzone');
    if (!input || !dropzone) return;
    // Camera, not gallery: phones open the rear camera straight away
    input.setAttribute('capture', 'environment');
    input.removeAttribute('multiple');
    // Camera icon instead of the upload arrow
    const icon = dropzone.querySelector('svg');
    if (icon) icon.outerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.5"/></svg>';
    // Use the camera window on computers instead of a file picker (capture phase runs before the old handler)
    dropzone.addEventListener('click', e => {
      if (e.target === input) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openCamera();
    }, true);
    input.addEventListener('change', () => { if (input.files && input.files[0]) analyse(input.files[0]); });
    // Fresh form → hide any old suggestion (supports both my-trees.html and caretaker-dashboard.html)
    const modal = $('monModalBackdrop') || $('recordMonModal');
    // Wake the AI scan service as soon as the monitoring form opens, so the scan itself is quick
    let warmedAt = 0;
    const warm = () => {
      if (!AI_ENDPOINT || navigator.onLine === false || Date.now() - warmedAt < 4 * 60 * 1000) return;
      warmedAt = Date.now();
      fetch(AI_ENDPOINT, { method: 'POST', headers: { 'X-Warm': '1' }, keepalive: true }).catch(() => {});
    };
    if (modal && !modal.classList.contains('hide')) warm();
    if (modal) new MutationObserver(() => {
      if (!modal.classList.contains('hide')) warm();
      if (modal.classList.contains('hide')) {
        const c = $('aiScanCard'); if (c) { c.hidden = true; c.innerHTML = ''; }
        const p = $('uploadedPreviews'); if (p) p.innerHTML = '';
      }
    }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  });

  window.ATAMAN_AI_SCAN = { scan, openCamera, demoScan };
})();

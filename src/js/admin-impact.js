/* ==========================================================================
   admin-impact.js — ATAMAN Admin Program Impact Dashboard Logic
   Live-connected to Trees, Adopters, Caretakers, and Monitoring/Audit Logs
   ========================================================================== */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  /* ── DOM References ── */
  const sidebarToggle      = document.getElementById('sidebarToggle');
  const sidebar            = document.getElementById('sidebar');
  const toastMsg           = document.getElementById('toastMsg');
  const exportImpactCsvBtn = document.getElementById('exportImpactCsvBtn');
  const openModalBtn       = document.getElementById('openImpactReportModalBtn');
  const closeModalBtn      = document.getElementById('closeImpactModalBtn');
  const cancelModalBtn     = document.getElementById('cancelImpactModalBtn');
  const modalOverlay       = document.getElementById('impactModalOverlay');
  const confirmGenerateBtn = document.getElementById('confirmGenerateImpactBtn');
  const tabButtons         = document.querySelectorAll('.tab-btn');

  const locFilter          = document.getElementById('impactLocationFilter');
  const projFilter         = document.getElementById('impactProjectFilter');
  const adopterFilter      = document.getElementById('impactAdopterFilter');

  /* ── Live State ── */
  let stateTrees = [];
  let stateAdopters = [];
  let stateCaretakers = [];
  let lastComputed = null;

  /* ── Helpers ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function showToast(msg, duration = 3000) {
    if (!toastMsg) return;
    toastMsg.textContent = msg;
    toastMsg.classList.remove('hidden');
    clearTimeout(toastMsg._timer);
    toastMsg._timer = setTimeout(() => toastMsg.classList.add('hidden'), duration);
  }

  function getTreeCount(t) {
    return Math.max(1, parseInt(t?.treeCount || t?.count, 10) || 1);
  }

  function getAdoptedCount(t) {
    if (window.ATAMAN_STATS && typeof window.ATAMAN_STATS.adoptedCount === 'function') {
      return window.ATAMAN_STATS.adoptedCount(t);
    }
    return Math.max(0, parseInt(t?.takenCount, 10) || 0);
  }

  function getHealthKey(t) {
    if (window.ATAMAN_STATS && typeof window.ATAMAN_STATS.health === 'function') {
      return window.ATAMAN_STATS.health(t);
    }
    const s = String(t?.health || t?.status || 'healthy').toLowerCase();
    if (s.includes('dead')) return 'dead';
    if (s.includes('crit')) return 'critical';
    if (s.includes('need')) return 'needs-care';
    return 'healthy';
  }

  function getSpeciesName(t) {
    return String((typeof t?.species === 'object' && t.species ? t.species.common : t?.species) || t?.speciesCommon || t?.commonName || 'Native Tree').trim();
  }

  function getTreeBarangay(t) {
    const isExisting = String(t?.id || '').toUpperCase().startsWith('EXT-') || String(t?.stage || '').toLowerCase().includes('existing');
    if (isExisting && typeof window.ATAMAN_RESOLVE_TREE_LOCATION === 'function') {
      const loc = window.ATAMAN_RESOLVE_TREE_LOCATION(t);
      if (loc && loc.barangay && loc.barangay !== 'Catbalogan City') return loc.barangay;
    }
    const raw = String(t?.barangay || '').replace(/^Brgy\.?\s*/i, '').trim();
    if (raw && !/unassigned|floating/i.test(raw)) return raw;
    if (Array.isArray(t?.claims) && t.claims.length > 0 && t.claims[0]?.barangay) {
      return String(t.claims[0].barangay).replace(/^Brgy\.?\s*/i, '').trim();
    }
    return 'Unassigned (Floating)';
  }

  function getTreeProject(t) {
    const isExisting = String(t?.id || '').toUpperCase().startsWith('EXT-') || String(t?.stage || '').toLowerCase().includes('existing');
    return isExisting ? 'Existing Native Tree Conservation' : 'New Sapling Reforestation';
  }

  function getTreeDate(t) {
    const raw = t?.createdAt || t?.plantingDate || t?.dateAdded || t?.savedAt;
    if (!raw) return new Date();
    const d = new Date(raw);
    return isNaN(d.getTime()) ? new Date() : d;
  }

  function getRealName(v) {
    const s = String(v || '').trim();
    if (!s || /^(unassigned|none|available for adoption|not yet adopted)$/i.test(s) || /awaiting/i.test(s)) return '';
    return s;
  }

  /* ── Mobile Sidebar & Submenus ── */
  if (sidebarToggle && sidebar) {
    sidebarToggle.addEventListener('click', () => sidebar.classList.toggle('open'));
  }
  document.addEventListener('click', (e) => {
    if (sidebar && sidebar.classList.contains('open') && !sidebar.contains(e.target) && !sidebarToggle?.contains(e.target)) {
      sidebar.classList.remove('open');
    }
  });
  document.querySelectorAll('.nav-item.has-children .nav-toggle').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      btn.closest('.nav-item')?.classList.toggle('open');
    });
  });

  /* ── In-Page Tab Navigation ── */
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const map = {
        'tab-overview': 'secImpactSummary',
        'tab-trees': 'secSurvivalImpact',
        'tab-communities': 'secCommunityAdopter',
        'tab-adopters': 'secCommunityAdopter',
        'tab-projects': 'secProjectsProblems'
      };
      document.getElementById(map[btn.dataset.tab] || 'secImpactSummary')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  /* ── Top Filters ── */
  function populateFilterDropdowns() {
    if (locFilter) {
      const prev = locFilter.value;
      const brgys = [...new Set(stateTrees.map(getTreeBarangay).filter(b => b && !b.startsWith('Unassigned')))].sort();
      locFilter.innerHTML = `<option value="all">All Locations</option>` + brgys.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
      if ([...locFilter.options].some(o => o.value === prev)) locFilter.value = prev;
    }
    if (projFilter) {
      const prev = projFilter.value;
      projFilter.innerHTML = `
        <option value="all">All Projects</option>
        <option value="Existing Native Tree Conservation">Existing Native Tree Conservation</option>
        <option value="New Sapling Reforestation">New Sapling Reforestation</option>
      `;
      if ([...projFilter.options].some(o => o.value === prev)) projFilter.value = prev;
    }
    if (adopterFilter) {
      const prev = adopterFilter.value;
      const names = [...new Set([
        ...stateAdopters.map(a => getRealName(a?.name || a?.fullName || a?.displayName)),
        ...stateTrees.map(t => getRealName(t?.adopter || t?.sponsorName))
      ].filter(Boolean))].sort();
      adopterFilter.innerHTML = `<option value="all">All Adopters</option>` + names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
      if ([...adopterFilter.options].some(o => o.value === prev)) adopterFilter.value = prev;
    }
  }

  [locFilter, projFilter, adopterFilter].forEach(sel => {
    if (sel) {
      sel.addEventListener('change', () => {
        renderAllImpactSections();
        const txt = sel.options[sel.selectedIndex]?.text || 'All';
        showToast(`🔍 Impact metrics filtered by: ${txt}`);
      });
    }
  });

  /* ── Modal Controls ── */
  const openModal = () => modalOverlay?.classList.remove('hidden');
  const closeModal = () => modalOverlay?.classList.add('hidden');
  openModalBtn?.addEventListener('click', openModal);
  closeModalBtn?.addEventListener('click', closeModal);
  cancelModalBtn?.addEventListener('click', closeModal);
  modalOverlay?.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

  const radioPills = document.querySelectorAll('.radio-pill');
  radioPills.forEach(pill => {
    pill.addEventListener('click', () => {
      radioPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      const radio = pill.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
    });
  });

  if (confirmGenerateBtn) {
    confirmGenerateBtn.addEventListener('click', () => {
      const format = document.querySelector('input[name="impactFormat"]:checked')?.value || 'pdf';
      const period = document.getElementById('modalPeriod')?.value || 'Year-to-Date';
      confirmGenerateBtn.disabled = true;
      confirmGenerateBtn.textContent = '⏳ Compiling Impact Report...';
      setTimeout(() => {
        confirmGenerateBtn.disabled = false;
        confirmGenerateBtn.textContent = '⚡ Compile & Download Impact Report';
        closeModal();
        if (format === 'csv') {
          downloadImpactCsv();
        } else {
          window.print();
          showToast(`📄 Impact Report (${period}) ready to print / save as PDF.`);
        }
      }, 450);
    });
  }

  /* ── Real CSV Export ── */
  function downloadImpactCsv() {
    const m = lastComputed || { totalPlanted: 0, survived: 0, dead: 0, survRate: '0.0', totalAdoptedTrees: 0, adoptersCount: 0, caretakersCount: 0, geoRows: [], speciesRows: [] };
    const lines = [
      'ATAMAN PROGRAM IMPACT DASHBOARD EXPORT (LIVE DATA)',
      `Exported Date,${new Date().toLocaleDateString()}`,
      '',
      '=== IMPACT SUMMARY ===',
      'Metric,Value,Notes',
      `Total Trees Planted,${m.totalPlanted},Registered batches: ${m.batchCount || 0}`,
      `Total Trees Surviving,${m.survived},Survival Rate: ${m.survRate}%`,
      `Lost / Dead Trees,${m.dead},`,
      `Active Adopters,${m.adoptersCount},${m.totalAdoptedTrees} adopted trees`,
      `Field Caretakers,${m.caretakersCount},`,
      `Carbon Sequestered (Est.),${(m.survived * 0.022).toFixed(2)} Metric Tons CO2e/yr,`,
      '',
      '=== GEOGRAPHIC IMPACT BY BARANGAY ===',
      'Location,Trees Planted,Survival Rate,Caretakers,Adopters,Impact Status',
      ...m.geoRows.map(g => `"${g.brgy}",${g.planted},${g.rate}%,${g.caretakers.size},${g.adopters.size},"${g.level}"`),
      '',
      '=== SPECIES SURVIVAL IMPACT ===',
      'Species,Planted,Surviving,Survival Rate',
      ...m.speciesRows.map(s => `"${s.name}",${s.planted},${s.surviving},${s.rate}%`)
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ATAMAN_Program_Impact_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('📊 Live Impact CSV dataset exported.');
  }
  exportImpactCsvBtn?.addEventListener('click', downloadImpactCsv);

  /* ── Main Renderer: Connects EVERY Section to Real Trees, Adopters, Caretakers & Logs ── */
  function renderAllImpactSections() {
    const selLoc = locFilter?.value || 'all';
    const selProj = projFilter?.value || 'all';
    const selAdopter = adopterFilter?.value || 'all';

    const trees = stateTrees.filter(t => {
      if (!t) return false;
      if (selLoc !== 'all' && getTreeBarangay(t) !== selLoc) return false;
      if (selProj !== 'all' && getTreeProject(t) !== selProj) return false;
      if (selAdopter !== 'all') {
        const ad = getRealName(t.adopter || t.sponsorName).toLowerCase();
        if (ad !== selAdopter.toLowerCase()) return false;
      }
      return true;
    });

    const adopters = stateAdopters;
    const caretakers = stateCaretakers;

    const totalPlanted = trees.reduce((s, t) => s + getTreeCount(t), 0);
    const dead = trees.filter(t => getHealthKey(t) === 'dead').reduce((s, t) => s + getTreeCount(t), 0);
    const critical = trees.filter(t => getHealthKey(t) === 'critical').reduce((s, t) => s + getTreeCount(t), 0);
    const needsCare = trees.filter(t => getHealthKey(t) === 'needs-care').reduce((s, t) => s + getTreeCount(t), 0);
    const survived = Math.max(0, totalPlanted - dead);
    const survNumVal = totalPlanted > 0 ? (survived / totalPlanted) * 100 : 0;
    const survRate = survNumVal.toFixed(1);
    const deadPct = totalPlanted > 0 ? ((dead / totalPlanted) * 100).toFixed(1) : '0';
    const totalAdoptedTrees = trees.reduce((s, t) => s + getAdoptedCount(t), 0);
    const adoptedSurvived = trees.reduce((s, t) => s + (getHealthKey(t) === 'dead' ? 0 : getAdoptedCount(t)), 0);
    const adoptedSurvPct = totalAdoptedTrees > 0 ? ((adoptedSurvived / totalAdoptedTrees) * 100).toFixed(1) : '0';

    /* 1. Top Summary KPI Cards */
    const valPlanted = document.getElementById('valPlanted');
    if (valPlanted) valPlanted.textContent = totalPlanted.toLocaleString();
    const valSurvived = document.getElementById('valSurvived');
    if (valSurvived) valSurvived.textContent = survived.toLocaleString();
    const survSub = valSurvived?.closest('.imp-body')?.querySelector('.imp-sub');
    if (survSub) survSub.textContent = `${survRate}% survival rate`;

    const adopterVal = document.querySelector('.imp-teal .imp-val');
    if (adopterVal) adopterVal.textContent = adopters.length.toLocaleString();
    const adopterSub = document.querySelector('.imp-teal .imp-sub');
    if (adopterSub) adopterSub.textContent = `${totalAdoptedTrees.toLocaleString()} trees adopted`;

    const caretakerVal = document.querySelector('.imp-violet .imp-val');
    if (caretakerVal) caretakerVal.textContent = caretakers.length.toLocaleString();
    const caretakerSub = document.querySelector('.imp-violet .imp-sub');
    if (caretakerSub) caretakerSub.textContent = `${caretakers.filter(c => (c.status || 'Active').toLowerCase() === 'active').length} active on-ground`;

    const ecoVals = document.querySelectorAll('.eco-grid .eco-val');
    if (ecoVals.length >= 3) {
      ecoVals[0].textContent = `${(survived * 0.022).toFixed(2)} Metric Tons`;
      ecoVals[1].textContent = `${(survived * 0.0025).toFixed(2)} Hectares`;
      ecoVals[2].textContent = `${(survived * 450).toLocaleString()} Liters`;
    }

    /* 2. Overall Survival Status Card */
    const survNumEl = document.querySelector('.surv-num');
    if (survNumEl) survNumEl.textContent = `${survRate}%`;
    const ringCircles = document.querySelectorAll('.ring-svg circle');
    if (ringCircles.length >= 2) {
      const circ = 314.15;
      ringCircles[1].setAttribute('stroke-dashoffset', (circ * (1 - survNumVal / 100)).toFixed(2));
    }
    const ssInfos = document.querySelectorAll('.survival-card .ss-info strong');
    if (ssInfos.length >= 3) {
      ssInfos[0].textContent = `${totalPlanted.toLocaleString()} trees`;
      ssInfos[1].textContent = `${survived.toLocaleString()} trees`;
      ssInfos[2].textContent = `${dead.toLocaleString()} trees (${deadPct}%)`;
    }
    const survProgLbl = document.querySelector('.survival-card .prog-label strong');
    if (survProgLbl) survProgLbl.textContent = `${survRate}% (Target: 85%)`;
    const survProgFill = document.querySelector('.survival-card .prog-bar-fill');
    if (survProgFill) survProgFill.style.width = `${Math.min(100, survNumVal)}%`;

    /* 3. Monthly Survival Progression (last 8 months ending in current month) */
    const now = new Date();
    const monthSlots = [];
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthSlots.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        plantedUpTo: 0,
        survivingUpTo: 0,
        addedInMonth: 0
      });
    }
    trees.forEach(t => {
      const td = getTreeDate(t);
      const cnt = getTreeCount(t);
      const isDead = getHealthKey(t) === 'dead';
      monthSlots.forEach(slot => {
        const endOfMonth = new Date(slot.year, slot.month + 1, 0, 23, 59, 59);
        if (td <= endOfMonth) {
          slot.plantedUpTo += cnt;
          if (!isDead) slot.survivingUpTo += cnt;
        }
        if (td.getFullYear() === slot.year && td.getMonth() === slot.month) {
          slot.addedInMonth += cnt;
        }
      });
    });

    const barWrap = document.querySelector('.trend-month-bar-wrap');
    if (barWrap) {
      barWrap.innerHTML = monthSlots.map((slot, idx) => {
        const pct = slot.plantedUpTo > 0 ? Math.round((slot.survivingUpTo / slot.plantedUpTo) * 100) : 0;
        const isLast = idx === monthSlots.length - 1;
        return `
          <div class="month-prog-item ${isLast ? 'active' : ''}">
            <span class="mp-pct">${pct}%</span>
            <div class="mp-bar">
              <div class="mp-fill ${isLast ? 'highlight' : ''}" style="height:${pct}%"></div>
            </div>
            <span class="mp-label">${slot.label}</span>
          </div>
        `;
      }).join('');
    }
    const calloutTip = document.querySelector('#secSurvivalImpact .callout-tip');
    if (calloutTip) {
      const totalLogs = trees.reduce((s, t) => s + (Array.isArray(t.history) ? t.history.length : 0), 0);
      calloutTip.innerHTML = totalPlanted > 0
        ? `💡 <strong>Impact Insight:</strong> ${survived.toLocaleString()} of ${totalPlanted.toLocaleString()} registered trees (${survRate}%) are thriving across ${trees.length} batch(es), backed by ${totalLogs} recorded monitoring/stewardship log(s).`
        : '💡 <strong>Impact Insight:</strong> No monthly survival trends recorded yet.';
    }

    /* 4. Cumulative Trees Planted Curve */
    const thisMonthAdded = monthSlots[monthSlots.length - 1]?.addedInMonth || 0;
    const monthBadge = document.querySelector('#secPlantingProgress .badge-soft-green');
    if (monthBadge) monthBadge.textContent = `+${thisMonthAdded.toLocaleString()} this month`;

    const trendSvg = document.querySelector('#secPlantingProgress .trend-svg');
    if (trendSvg) {
      const maxVal = Math.max(10, ...monthSlots.map(s => s.plantedUpTo));
      const xs = [40, 103, 166, 229, 292, 355, 418, 480];
      const pts = monthSlots.map((s, i) => {
        const y = Math.round(155 - (s.plantedUpTo / maxVal) * 125);
        return { x: xs[i], y, label: s.label, val: s.plantedUpTo };
      });
      const polyStr = pts.map(p => `${p.x},${p.y}`).join(' ');
      const areaD = `M${pts[0].x},${pts[0].y} ` + pts.slice(1).map(p => `L${p.x},${p.y}`).join(' ') + ` L${pts[pts.length - 1].x},160 L${pts[0].x},160 Z`;
      trendSvg.innerHTML = `
        <defs>
          <linearGradient id="plantGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#4ade80" stop-opacity="0.4" />
            <stop offset="100%" stop-color="#4ade80" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <line x1="0" y1="30" x2="500" y2="30" stroke="#f1f5f9" stroke-width="1" />
        <line x1="0" y1="75" x2="500" y2="75" stroke="#f1f5f9" stroke-width="1" />
        <line x1="0" y1="120" x2="500" y2="120" stroke="#f1f5f9" stroke-width="1" />
        <path d="${areaD}" fill="url(#plantGrad)" />
        <polyline points="${polyStr}" fill="none" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        ${pts.map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="${i === pts.length - 1 ? 4.5 : 3}" fill="#15803d" stroke="#ffffff" stroke-width="1.5"><title>${p.label}: ${p.val} trees</title></circle>`).join('')}
        ${pts.map((p, i) => `<text x="${p.x - 10}" y="174" fill="${i === pts.length - 1 ? '#166534' : '#94a3b8'}" font-size="10" ${i === pts.length - 1 ? 'font-weight="700"' : ''}>${p.label}</text>`).join('')}
      `;
    }

    /* 5. Strategic Impact Goals */
    const geoMap = new Map();
    trees.forEach(t => {
      const brgy = getTreeBarangay(t);
      if (!geoMap.has(brgy)) geoMap.set(brgy, { brgy, planted: 0, surviving: 0, critical: 0, needsCare: 0, caretakers: new Set(), adopters: new Set() });
      const g = geoMap.get(brgy);
      const cnt = getTreeCount(t);
      const hk = getHealthKey(t);
      g.planted += cnt;
      if (hk !== 'dead') g.surviving += cnt;
      if (hk === 'critical') g.critical += cnt;
      if (hk === 'needs-care') g.needsCare += cnt;
      const ct = getRealName(t.caretaker);
      if (ct) g.caretakers.add(ct);
      if (Array.isArray(t.claims)) t.claims.forEach(cl => { const n = getRealName(cl?.caretaker); if (n) g.caretakers.add(n); });
      const ad = getRealName(t.adopter || t.sponsorName);
      if (ad) g.adopters.add(ad);
    });
    const realBarangaysCount = [...geoMap.keys()].filter(b => !b.startsWith('Unassigned')).length;

    const goals = [
      { cur: totalPlanted, target: 500, label: `${totalPlanted.toLocaleString()} / 500`, pct: Math.min(100, Math.round((totalPlanted / 500) * 100)) },
      { cur: survNumVal, target: 85, label: `${survRate}% / 85%`, pct: Math.min(100, Math.round((survNumVal / 85) * 100)) },
      { cur: adopters.length, target: 20, label: `${adopters.length} / 20`, pct: Math.min(100, Math.round((adopters.length / 20) * 100)) },
      { cur: realBarangaysCount, target: 15, label: `${realBarangaysCount} / 15`, pct: Math.min(100, Math.round((realBarangaysCount / 15) * 100)) }
    ];
    const goalItems = document.querySelectorAll('.goals-card .goal-item');
    goalItems.forEach((item, idx) => {
      const g = goals[idx];
      if (!g) return;
      const strong = item.querySelector('.goal-hd strong');
      if (strong) strong.innerHTML = `${g.label} <em class="goal-pct">${g.pct}%</em>`;
      const fill = item.querySelector('.prog-bar-fill');
      if (fill) fill.style.width = `${g.pct}%`;
    });

    /* 6. Geographic Impact by Barangay Table */
    const geoRows = [...geoMap.values()].map(g => {
      const rate = g.planted > 0 ? ((g.surviving / g.planted) * 100).toFixed(1) : '0.0';
      const level = g.critical > 0 ? 'Needs Attention' : (g.planted >= 20 ? 'High Impact' : 'Active');
      return { ...g, rate, level };
    }).sort((a, b) => b.planted - a.planted);

    const geoTbody = document.querySelector('#secGeoImpact tbody');
    if (geoTbody) {
      if (geoRows.length === 0) {
        geoTbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:36px; color:#94a3b8; font-weight:600;">📍 No geographic impact data recorded yet.</td></tr>';
      } else {
        geoTbody.innerHTML = geoRows.map(g => {
          const lvlColor = g.level === 'High Impact' ? '#166534;background:#dcfce7' : (g.level === 'Needs Attention' ? '#b91c1c;background:#fee2e2' : '#0369a1;background:#e0f2fe');
          return `
            <tr>
              <td><strong>📍 ${esc(g.brgy)}</strong></td>
              <td><strong>${g.planted.toLocaleString()}</strong></td>
              <td><strong class="text-success">${g.rate}%</strong></td>
              <td>${g.caretakers.size}</td>
              <td>${g.adopters.size}</td>
              <td><span style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;color:${lvlColor};">${g.level}</span></td>
              <td><a href="/pages/admin/admin-tree-map.html" style="color:#15803d;font-weight:700;text-decoration:none;font-size:12px;">View on Map →</a></td>
            </tr>
          `;
        }).join('');
      }
    }

    /* 7. Adopter Contribution Impact & Community Participation */
    const adopterMap = new Map();
    trees.forEach(t => {
      const adName = getRealName(t.adopter || t.sponsorName);
      const adopted = getAdoptedCount(t);
      if (!adName || adopted <= 0) return;
      if (!adopterMap.has(adName)) adopterMap.set(adName, { name: adName, adopted: 0, surviving: 0 });
      const rec = adopterMap.get(adName);
      rec.adopted += adopted;
      if (getHealthKey(t) !== 'dead') rec.surviving += adopted;
    });
    const topAdopters = [...adopterMap.values()].sort((a, b) => b.adopted - a.adopted);

    const adSecBadge = document.querySelector('#secCommunityAdopter .card:first-child .badge-soft-green');
    if (adSecBadge) adSecBadge.textContent = `${adoptedSurvPct}% Adopted Survival`;
    const akStrongs = document.querySelectorAll('#secCommunityAdopter .ak-item strong');
    if (akStrongs.length >= 4) {
      akStrongs[0].textContent = adopters.length.toLocaleString();
      akStrongs[1].textContent = topAdopters.length.toLocaleString();
      akStrongs[2].textContent = totalAdoptedTrees.toLocaleString();
      akStrongs[3].textContent = adoptedSurvived.toLocaleString();
    }
    const topAdTbody = document.querySelector('#secCommunityAdopter .mini-table tbody');
    if (topAdTbody) {
      if (topAdopters.length === 0) {
        topAdTbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:20px; color:#94a3b8; font-weight:600;">🤝 No sponsoring partner records yet.</td></tr>';
      } else {
        topAdTbody.innerHTML = topAdopters.slice(0, 6).map(a => {
          const r = a.adopted > 0 ? ((a.surviving / a.adopted) * 100).toFixed(1) : '100.0';
          return `<tr><td><strong>${esc(a.name)}</strong></td><td>${a.adopted.toLocaleString()} trees</td><td class="text-success"><strong>${r}%</strong></td></tr>`;
        }).join('');
      }
    }

    const activeCtNames = new Set();
    let livelihoodPhp = 0;
    trees.forEach(t => {
      const ct = getRealName(t.caretaker);
      if (ct) activeCtNames.add(ct);
      if (Array.isArray(t.claims)) {
        t.claims.forEach(cl => {
          const n = getRealName(cl?.caretaker);
          if (n) activeCtNames.add(n);
          livelihoodPhp += (parseInt(cl?.escrowCommission || (parseInt(cl?.count, 10) || 0) * 50, 10) || 0);
        });
      } else if (ct) {
        livelihoodPhp += getAdoptedCount(t) * 50;
      }
    });
    const commBadge = document.querySelector('#secCommunityAdopter .card:nth-child(2) .badge-soft-green');
    if (commBadge) commBadge.textContent = `${Math.max(caretakers.length, activeCtNames.size)} Caretakers`;
    const cmVals = document.querySelectorAll('#secCommunityAdopter .cm-val');
    if (cmVals.length >= 4) {
      cmVals[0].textContent = Math.max(caretakers.length, activeCtNames.size).toLocaleString();
      cmVals[1].textContent = realBarangaysCount.toLocaleString();
      cmVals[2].textContent = caretakers.length.toLocaleString();
      cmVals[3].textContent = `₱${livelihoodPhp.toLocaleString()}`;
    }

    /* 8. Impact by Tree Species & Maintenance Effectiveness */
    const spMap = new Map();
    trees.forEach(t => {
      const name = getSpeciesName(t);
      if (!spMap.has(name)) spMap.set(name, { name, planted: 0, surviving: 0 });
      const s = spMap.get(name);
      const cnt = getTreeCount(t);
      s.planted += cnt;
      if (getHealthKey(t) !== 'dead') s.surviving += cnt;
    });
    const speciesRows = [...spMap.values()].map(s => ({
      ...s,
      rate: s.planted > 0 ? ((s.surviving / s.planted) * 100).toFixed(1) : '0.0'
    })).sort((a, b) => b.planted - a.planted);

    const spTbody = document.querySelector('#secSpeciesMaint .card:first-child tbody');
    if (spTbody) {
      if (speciesRows.length === 0) {
        spTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:#94a3b8; font-weight:600;">🌿 No species impact data recorded yet.</td></tr>';
      } else {
        spTbody.innerHTML = speciesRows.map(s => `
          <tr>
            <td><strong>${esc(s.name)}</strong></td>
            <td>${s.planted.toLocaleString()}</td>
            <td class="text-success"><strong>${s.surviving.toLocaleString()}</strong></td>
            <td><strong>${s.rate}%</strong></td>
          </tr>
        `).join('');
      }
    }

    // Maintenance & Monitoring Logs Effectiveness (from tree.history)
    const maintBuckets = {
      'Field Monitoring & Inspection': { treated: 0, improved: 0 },
      'Stewardship & Care Assignment': { treated: 0, improved: 0 },
      'Watering & Soil Care': { treated: 0, improved: 0 }
    };
    trees.forEach(t => {
      const hist = Array.isArray(t.history) ? t.history : [];
      const healthy = getHealthKey(t) === 'healthy';
      hist.forEach(h => {
        const txt = String(h?.notes || '').toLowerCase();
        const key = /water|soil|fertil|mulch|weed|pest/.test(txt)
          ? 'Watering & Soil Care'
          : (/claim|steward|approv|assign/.test(txt) ? 'Stewardship & Care Assignment' : 'Field Monitoring & Inspection');
        maintBuckets[key].treated++;
        if (healthy || String(h?.health || '').toLowerCase().includes('healthy')) maintBuckets[key].improved++;
      });
    });
    const totalTreated = Object.values(maintBuckets).reduce((s, b) => s + b.treated, 0);
    const totalImproved = Object.values(maintBuckets).reduce((s, b) => s + b.improved, 0);
    const maintRate = totalTreated > 0 ? ((totalImproved / totalTreated) * 100).toFixed(1) : '0';

    const maintBadge = document.querySelector('#secSpeciesMaint .card:nth-child(2) .badge-soft-green');
    if (maintBadge) maintBadge.textContent = `${maintRate}% Recovery Rate`;
    const mibStrongs = document.querySelectorAll('#secSpeciesMaint .mib-item strong');
    if (mibStrongs.length >= 3) {
      mibStrongs[0].textContent = totalTreated.toLocaleString();
      mibStrongs[1].textContent = totalImproved.toLocaleString();
      mibStrongs[2].textContent = `${maintRate}%`;
    }
    const maintTbody = document.querySelector('#secSpeciesMaint .card:nth-child(2) tbody');
    if (maintTbody) {
      const activeMaint = Object.entries(maintBuckets).filter(([, b]) => b.treated > 0);
      if (activeMaint.length === 0) {
        maintTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:#94a3b8; font-weight:600;">🔧 No maintenance intervention records yet.</td></tr>';
      } else {
        maintTbody.innerHTML = activeMaint.map(([label, b]) => {
          const eff = b.treated > 0 ? ((b.improved / b.treated) * 100).toFixed(1) : '0.0';
          return `<tr><td><strong>${esc(label)}</strong></td><td>${b.treated}</td><td class="text-success"><strong>${b.improved}</strong></td><td><strong>${eff}%</strong></td></tr>`;
        }).join('');
      }
    }

    /* 9. Project Comparison & Problem Areas */
    const projMap = new Map();
    trees.forEach(t => {
      const pName = getTreeProject(t);
      if (!projMap.has(pName)) projMap.set(pName, { name: pName, trees: 0, surviving: 0, adopters: new Set(), sites: new Set() });
      const p = projMap.get(pName);
      const cnt = getTreeCount(t);
      p.trees += cnt;
      if (getHealthKey(t) !== 'dead') p.surviving += cnt;
      const ad = getRealName(t.adopter || t.sponsorName);
      if (ad) p.adopters.add(ad);
      const b = getTreeBarangay(t);
      if (!b.startsWith('Unassigned')) p.sites.add(b);
    });
    const projTbody = document.querySelector('#secProjectsProblems .impact-table tbody');
    if (projTbody) {
      const pRows = [...projMap.values()];
      if (pRows.length === 0) {
        projTbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px; color:#94a3b8; font-weight:600;">🏆 No project comparison records yet.</td></tr>';
      } else {
        projTbody.innerHTML = pRows.map(p => {
          const r = p.trees > 0 ? ((p.surviving / p.trees) * 100).toFixed(1) : '0.0';
          return `<tr><td><strong>${esc(p.name)}</strong></td><td>${p.trees.toLocaleString()}</td><td class="text-success"><strong>${r}%</strong></td><td>${p.adopters.size}</td><td>${p.sites.size}</td></tr>`;
        }).join('');
      }
    }

    const problemSites = geoRows.filter(g => g.critical > 0 || g.needsCare > 0);
    const alertCard = document.querySelector('#secProjectsProblems .alert-card');
    if (alertCard) {
      const badge = alertCard.querySelector('.badge-soft-green');
      if (badge) badge.textContent = `${problemSites.length} Priority Site${problemSites.length === 1 ? '' : 's'}`;
      const bodyDiv = alertCard.querySelector(':scope > div:last-child');
      if (bodyDiv && !bodyDiv.classList.contains('card-hd-flex')) {
        if (problemSites.length === 0) {
          bodyDiv.innerHTML = '✅ All monitored sites are currently healthy — no critical areas requiring immediate intervention.';
          bodyDiv.style.color = '#16a34a';
        } else {
          bodyDiv.style.textAlign = 'left';
          bodyDiv.style.color = '#334155';
          bodyDiv.innerHTML = problemSites.map(g => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid #fecaca;background:#fef2f2;border-radius:8px;margin-bottom:6px;font-size:12.5px;">
              <span><strong>📍 ${esc(g.brgy)}</strong> — ${g.critical} critical, ${g.needsCare} needs care</span>
              <a href="/pages/admin/admin-tree-map.html" style="color:#b91c1c;font-weight:700;text-decoration:none;">Inspect →</a>
            </div>
          `).join('');
        }
      }
    }

    lastComputed = {
      batchCount: trees.length,
      totalPlanted, survived, dead, survRate,
      totalAdoptedTrees,
      adoptersCount: adopters.length,
      caretakersCount: caretakers.length,
      geoRows, speciesRows
    };
  }

  /* ── Load Local Caches Immediately, Then Sync Live from Firestore ── */
  function loadLocalCaches() {
    try { stateTrees = JSON.parse(localStorage.getItem('ATAMAN_trees_cache') || '[]') || []; } catch (_) { stateTrees = []; }
    try { stateAdopters = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]') || []; } catch (_) { stateAdopters = []; }
    try { stateCaretakers = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]') || []; } catch (_) { stateCaretakers = []; }
    if (window.ATAMAN_DB && typeof window.ATAMAN_DB.dedupeAdopters === 'function') {
      stateAdopters = window.ATAMAN_DB.dedupeAdopters(stateAdopters);
    }
    populateFilterDropdowns();
    renderAllImpactSections();
  }

  function syncFromFirestore() {
    if (!window.ATAMAN_DB) return;
    if (typeof window.ATAMAN_DB.onTreesChange === 'function') {
      window.ATAMAN_DB.onTreesChange((list) => {
        if (Array.isArray(list)) {
          stateTrees = list;
          populateFilterDropdowns();
          renderAllImpactSections();
        }
      });
    } else if (typeof window.ATAMAN_DB.getTrees === 'function') {
      window.ATAMAN_DB.getTrees().then(res => {
        const d = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : null);
        if (d) { stateTrees = d; populateFilterDropdowns(); renderAllImpactSections(); }
      }).catch(() => {});
    }

    if (typeof window.ATAMAN_DB.onAdoptersChange === 'function') {
      window.ATAMAN_DB.onAdoptersChange((list) => {
        if (Array.isArray(list)) {
          stateAdopters = window.ATAMAN_DB.dedupeAdopters ? window.ATAMAN_DB.dedupeAdopters(list) : list;
          populateFilterDropdowns();
          renderAllImpactSections();
        }
      });
    }

    if (typeof window.ATAMAN_DB.onCaretakersChange === 'function') {
      window.ATAMAN_DB.onCaretakersChange((list) => {
        if (Array.isArray(list)) {
          stateCaretakers = list;
          renderAllImpactSections();
        }
      });
    } else if (typeof window.ATAMAN_DB.getCaretakers === 'function') {
      window.ATAMAN_DB.getCaretakers().then(res => {
        if (Array.isArray(res)) { stateCaretakers = res; renderAllImpactSections(); }
      }).catch(() => {});
    }
  }

  loadLocalCaches();
  syncFromFirestore();

  window.addEventListener('ATAMAN:trees-updated', loadLocalCaches);
  window.addEventListener('ATAMAN:adopters-updated', loadLocalCaches);
  window.addEventListener('ATAMAN:caretakers-updated', loadLocalCaches);
});

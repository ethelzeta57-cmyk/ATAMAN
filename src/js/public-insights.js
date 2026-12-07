/* Public home → Activities & Updates: "Tree Health Distribution" and "Top Tree Species",
   computed from the live tree registry (same numbers as the dashboards, via ataman-stats.js). */
(function () {
  'use strict';

  const HEALTH = [
    ['healthy', 'Healthy', '#2f9e5e'],
    ['needs-care', 'Needs Care', '#d9a23a'],
    ['critical', 'Critical', '#c2554b'],
    ['dead', 'Dead', '#9aa69e'],
  ];
  const SPECIES_SHADES = ['#1f6a45', '#2f8a58', '#4fa271', '#7dbb92', '#a9d3b4', '#c9e4cf'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('en-PH');
  const pct = (n, t) => (t ? (n / t) * 100 : 0).toFixed(1) + '%';

  function speciesName(t) {
    const sp = typeof t.species === 'object' && t.species ? (t.species.common || t.species.name) : (t.speciesCommon || t.commonName || t.species);
    return sp ? String(sp).trim() : '';
  }

  function build() {
    const section = document.getElementById('updates');
    if (!section || document.getElementById('pubInsights')) return document.getElementById('pubInsights');
    const wrap = document.createElement('div');
    wrap.className = 'pub-insights';
    wrap.id = 'pubInsights';
    wrap.innerHTML = `
      <article class="pub-card" aria-labelledby="pubHealthTitle">
        <h3 class="pub-card-title" id="pubHealthTitle">Tree Health Distribution</h3>
        <div class="pub-donut-wrap">
          <div class="pub-donut" id="pubDonut" role="img" aria-label="Tree health distribution">
            <div class="pub-donut-hole"><strong id="pubDonutTotal">0</strong><span>Total Trees</span></div>
          </div>
        </div>
        <ul class="pub-legend" id="pubLegend"></ul>
      </article>
      <article class="pub-card" aria-labelledby="pubSpeciesTitle">
        <div class="pub-card-head">
          <h3 class="pub-card-title" id="pubSpeciesTitle">Top Tree Species</h3>
          <a class="pub-card-link" href="#species">View All</a>
        </div>
        <table class="pub-species">
          <thead><tr><th scope="col">Species</th><th scope="col" class="pub-bar-col"><span class="sr-only">Share</span></th><th scope="col" class="num">Total Trees</th><th scope="col" class="num">Percentage</th></tr></thead>
          <tbody id="pubSpeciesBody"><tr><td colspan="4" class="pub-empty">Loading tree registry…</td></tr></tbody>
        </table>
      </article>`;
    const header = section.querySelector('.section-header');
    if (header) header.after(wrap); else section.prepend(wrap);
    return wrap;
  }

  function render(trees) {
    const S = window.ATAMAN_STATS;
    if (!S || !build()) return;
    const list = Array.isArray(trees) && trees.length ? trees : S.getTrees();
    const s = S.registry(list);

    // Health ring
    let at = 0;
    const stops = [];
    HEALTH.forEach(([key, , color]) => {
      const share = s.total ? (s[key] / s.total) * 100 : 0;
      if (share > 0) { stops.push(`${color} ${at}% ${at + share}%`); at += share; }
    });
    const donut = document.getElementById('pubDonut');
    donut.style.background = stops.length ? `conic-gradient(${stops.join(', ')})` : '#e3ece3';
    donut.setAttribute('aria-label', 'Tree health: ' + HEALTH.map(([k, label]) => `${label} ${fmt(s[k])}`).join(', '));
    document.getElementById('pubDonutTotal').textContent = fmt(s.total);
    document.getElementById('pubLegend').innerHTML = HEALTH.map(([key, label, color]) =>
      `<li><span class="pub-dot" style="background:${color}"></span><span class="pub-legend-name">${label}</span>` +
      `<span class="pub-legend-n">${fmt(s[key])}</span><b>${pct(s[key], s.total)}</b></li>`).join('');

    // Species table (weighted by number of trees in each batch)
    const bySpecies = new Map();
    for (const t of list) {
      const n = S.count(t), name = speciesName(t);
      if (n > 0 && name) bySpecies.set(name, (bySpecies.get(name) || 0) + n);
    }
    const rows = [...bySpecies.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const total = [...bySpecies.values()].reduce((a, b) => a + b, 0);
    document.getElementById('pubSpeciesBody').innerHTML = rows.length ? rows.map(([name, n], i) => {
      const color = SPECIES_SHADES[i % SPECIES_SHADES.length];
      const w = total ? Math.max(4, (n / total) * 100) : 0;
      return `<tr><th scope="row"><span class="pub-dot" style="background:${color}"></span>${esc(name)}</th>` +
        `<td class="pub-bar-col"><span class="pub-bar"><span style="width:${w.toFixed(1)}%;background:${color}"></span></span></td>` +
        `<td class="num"><b>${fmt(n)}</b></td><td class="num">${pct(n, total)}</td></tr>`;
    }).join('') : '<tr><td colspan="4" class="pub-empty">No trees in the registry yet.</td></tr>';
  }

  function start() {
    render();
    try {
      if (window.ATAMAN_DB && typeof window.ATAMAN_DB.onTreesChange === 'function') {
        window.ATAMAN_DB.onTreesChange(fresh => { if (Array.isArray(fresh) && fresh.length) render(fresh); });
      }
    } catch (_) {}
    window.addEventListener('storage', e => { if (e.key === 'ATAMAN_trees_cache') render(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

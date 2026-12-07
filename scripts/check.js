#!/usr/bin/env node
/* ATAMAN health check — `npm run check` (dev server must be running: `npm run dev`)
 *
 *  1. Syntax-checks every script in src/js
 *  2. Signs in as admin, caretaker and adopter in a headless browser
 *  3. Fails on JavaScript errors while pages load
 *  4. Verifies totals agree across pages (single source of truth: src/js/ataman-stats.js)
 *  5. Phone layout (390px): no sideways page scroll, nothing hidden under the bottom bar
 *  6. With --full: clicks every safe (non data-changing) button and reports errors
 *
 * Env: ATAMAN_URL (default http://localhost:5174), BROWSER (path to Edge/Chrome)
 */
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BASE = process.env.ATAMAN_URL || 'http://localhost:5174';
const FULL = process.argv.includes('--full');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HARD = setTimeout(() => { console.error('\n✖ check timed out'); process.exit(2); }, (FULL ? 30 : 12) * 60000); HARD.unref();

const ACCOUNTS = {
  admin: ['admin@ataman.catbalogan.gov.ph', (process.env.ATAMAN_ADMIN_PASSWORD || ''), '/pages/admin/dashboard.html'],
  caretaker: ['marioyang@ataman.local', 'Password123!', '/pages/caretaker/caretaker-dashboard.html'],
  adopter: ['marinaduque123@ataman.local', 'Password123!', '/pages/adopter/adopter-dashboard.html'],
};
const PAGES = {
  admin: ['/pages/admin/dashboard.html', '/pages/admin/admin-trees.html', '/pages/admin/admin-tree-map.html', '/pages/admin/admin-analytics.html',
    '/pages/admin/admin-reports.html', '/pages/admin/admin-impact.html', '/pages/admin/admin-caretakers.html', '/pages/admin/admin-adopters.html',
    '/pages/admin/admin-users.html', '/pages/admin/admin-notifications.html', '/pages/admin/admin-content.html', '/pages/admin/admin-settings.html',
    '/pages/admin/admin-system-logs.html'],
  caretaker: ['/pages/caretaker/caretaker-dashboard.html', '/pages/adopter/my-trees.html?role=caretaker', '/pages/caretaker/caretaker-tree-map.html'],
  adopter: ['/pages/adopter/adopter-dashboard.html', '/pages/adopter/my-trees.html?role=adopter'],
};
// Elements whose numbers must match, per role: [page, element id]
const MUST_MATCH = {
  admin: [['/pages/admin/dashboard.html', 'dashTotalPlanted'], ['/pages/admin/admin-trees.html', 'statTotalTrees'],
    ['/pages/admin/admin-reports.html', 'cardTotalTrees'], ['/pages/admin/admin-impact.html', 'valPlanted']],
  caretaker: [['/pages/caretaker/caretaker-dashboard.html', 'ctStatTotal'], ['/pages/adopter/my-trees.html?role=caretaker', 'cntTotal']],
  adopter: [['/pages/adopter/adopter-dashboard.html', 'adStatTotalTrees'], ['/pages/adopter/my-trees.html?role=adopter', 'cntTotal']],
};
const DANGER = /delete|remove|archive|deactivat|suspend|ban\b|approve|reject|decline|confirm|submit|save|claim|take tree|adopt|assign|release|pay|disburse|logout|log out|sign out|reset|purge|clear all|wipe|seed|send|broadcast|publish|upload|import|record|log monthly|mark|resolve|escalat|sync|recalibrate|generate|transfer|revoke|restore|install|camera|scan|gps|locat/i;

let failures = 0, warnings = 0;
const fail = m => { failures++; console.log('  ✖ ' + m); };
const warn = m => { warnings++; console.log('  ! ' + m); };
const pass = m => console.log('  ✓ ' + m);

function findBrowser() {
  const c = [process.env.BROWSER,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  return c.find(p => p && fs.existsSync(p));
}

/* ── 1. syntax ─────────────────────────────────────────────────────────────── */
function syntaxCheck() {
  console.log('\n1. Script syntax');
  const dir = path.join(ROOT, 'src', 'js');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js') && !f.startsWith('__'));
  let bad = 0;
  for (const f of files) {
    try { execFileSync(process.execPath, ['--check', path.join(dir, f)], { stdio: 'pipe' }); }
    catch (e) { bad++; fail(`${f}: ${String(e.stderr || e.message).split('\n').find(l => /Error/.test(l)) || 'syntax error'}`); }
  }
  if (!bad) pass(`${files.length} scripts parse cleanly`);
}

/* ── minimal DevTools client ───────────────────────────────────────────────── */
async function openBrowser(width) {
  const exe = findBrowser();
  if (!exe) throw new Error('No Edge/Chrome found — set BROWSER=/path/to/browser');
  const port = 9600 + Math.floor(Math.random() * 300);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ataman-check-'));
  const proc = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`, `--window-size=${width},844`, 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 80; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.length) break; } catch {} await sleep(250); }
  const ws = new WebSocket(targets.find(x => x.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pend = new Map(); const errors = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').split('\n')[0]);
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: false });
  });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 600 });
  const go = async (url, wait = 6000) => { errors.length = 0; await send('Page.navigate', { url: BASE + url }); await sleep(wait); };
  const close = () => { try { ws.close(); } catch {} proc.kill(); setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 1500); };
  return { ev, go, errors, close };
}

async function signIn(b, role) {
  const [user, pass_, home] = ACCOUNTS[role];
  await b.go('/pages/auth/login.html', 4000);
  await b.ev(`(() => { const s=(id,v)=>{const el=document.getElementById(id); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true}))};
    s('emailInput', ${JSON.stringify(user)}); s('passwordInput', ${JSON.stringify(pass_)}); document.getElementById('submitBtn').click(); })()`);
  for (let i = 0; i < 15; i++) { await sleep(1000); if ((await b.ev('location.pathname')) === home) return true; }
  return false;
}

const NUMBER_OF = id => `(() => { const el = document.getElementById(${JSON.stringify(id)}); return el ? parseInt((el.textContent || '').replace(/[^0-9]/g, ''), 10) : null; })()`;

function LAYOUT() {
  const nav = document.querySelector('.ataman-bottom-nav');
  const sideways = document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : 0;
  let hidden = 0;
  if (nav && getComputedStyle(nav).display !== 'none') {
    // Pages either scroll the window or an inner screen area — scroll whichever it is to the end
    const inner = document.querySelector('.mobile-screen-content');
    const scroller = inner && inner.scrollHeight > inner.clientHeight ? inner : null;
    window.scrollTo(0, document.documentElement.scrollHeight);
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    const limit = Math.min(nav.getBoundingClientRect().top, scroller ? scroller.getBoundingClientRect().bottom : Infinity);
    // After scrolling to the very end, a control still past the limit can never be reached
    hidden = [...document.querySelectorAll('main button, main a, main input, main select')].filter(el => {
      if (el.closest('.ms-off, .mobile-screen-inactive, [class*="modal"], [class*="drawer"], .leaflet-container')) return false;
      if (!el.offsetParent) return false;
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      return r.height > 4 && cs.visibility !== 'hidden' && r.bottom > limit + 2 && r.top < innerHeight;
    }).length;
    window.scrollTo(0, 0);
    if (scroller) scroller.scrollTop = 0;
  }
  return { sideways, hidden };
}

function SAFE_BUTTONS(dangerSrc) {
  const danger = new RegExp(dangerSrc, 'i');
  const els = [...document.querySelectorAll('main button, main [role="button"], header button')].filter(el => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const label = (el.innerText || el.getAttribute('aria-label') || el.title || el.id || '').trim();
    return r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && !el.disabled && label && !danger.test(label + ' ' + el.id)
      && !el.closest('.ms-off, [class*="modal"], [class*="drawer"], [class*="dropdown"], .ms-tabbar');
  });
  els.forEach((el, i) => el.setAttribute('data-check', i));
  return els.length;
}

async function roleChecks(role) {
  console.log(`\n2. ${role[0].toUpperCase() + role.slice(1)} — desktop`);
  const b = await openBrowser(1440);
  try {
    if (!(await signIn(b, role))) { fail(`${role} sign-in did not reach ${ACCOUNTS[role][2]}`); return; }
    pass(`${role} signs in`);
    const values = {};
    for (const pg of PAGES[role]) {
      await b.go(pg);
      const at = await b.ev('location.pathname');
      if (at !== pg.split('?')[0]) { fail(`${pg} redirected to ${at}`); continue; }
      const errs = [...new Set(b.errors)].filter(e => !/ResizeObserver|Failed to fetch|NetworkError|firestore|Firebase/i.test(e));
      if (errs.length) fail(`${pg}: ${errs.length} JS error(s) — ${errs[0]}`); else pass(`${pg} loads without errors`);
      for (const [p, id] of MUST_MATCH[role]) if (p === pg) values[`${pg.split('/').pop()}#${id}`] = await b.ev(NUMBER_OF(id));
      if (FULL) {
        const n = await b.ev('(' + SAFE_BUTTONS.toString() + ')(' + JSON.stringify(DANGER.source) + ')');
        let broken = 0;
        for (let i = 0; i < n; i++) {
          b.errors.length = 0;
          const clicked = await b.ev(`(() => { const el = document.querySelector('[data-check="${i}"]'); if (!el) return false; el.click(); return true; })()`);
          if (!clicked) continue;
          await sleep(700);
          if (b.errors.length) { broken++; fail(`${pg}: button #${i} threw ${b.errors[0]}`); }
          if ((await b.ev('location.pathname')) !== pg.split('?')[0]) { await b.go(pg); await b.ev('(' + SAFE_BUTTONS.toString() + ')(' + JSON.stringify(DANGER.source) + ')'); continue; }
          await b.ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        }
        if (!broken) pass(`${pg}: ${n} safe buttons clicked, no errors`);
      }
    }
    const nums = Object.entries(values);
    const distinct = [...new Set(nums.map(([, v]) => v))];
    if (nums.length && distinct.length === 1 && distinct[0] != null) pass(`totals agree across pages (${distinct[0]} trees)`);
    else if (nums.length) fail(`totals disagree: ${nums.map(([k, v]) => `${k}=${v}`).join(', ')}`);
  } finally { b.close(); }

  console.log(`   ${role} — phone (390px)`);
  const m = await openBrowser(390);
  try {
    if (!(await signIn(m, role))) { fail(`${role} phone sign-in failed`); return; }
    for (const pg of PAGES[role]) {
      await m.go(pg);
      const tabs = (await m.ev(`document.querySelectorAll('.ms-tab, .mobile-screen-switcher > button').length`)) || 0;
      let sideways = 0, hidden = 0;
      for (let t = 0; t < Math.max(1, tabs); t++) {
        if (tabs) { await m.ev(`document.querySelectorAll('.ms-tab, .mobile-screen-switcher > button')[${t}].click()`); await sleep(500); }
        const r = await m.ev('(' + LAYOUT.toString() + ')()') || {};
        sideways = Math.max(sideways, r.sideways || 0); hidden += r.hidden || 0;
      }
      if (sideways) fail(`${pg}: page scrolls sideways on phones (${sideways}px wide)`);
      else if (hidden) warn(`${pg}: ${hidden} control(s) sit under the bottom bar at the end of the page`);
      else pass(`${pg} fits a phone screen`);
    }
  } finally { m.close(); }
}

(async () => {
  console.log(`ATAMAN check  →  ${BASE}${FULL ? '  (full button sweep)' : ''}`);
  syntaxCheck();
  try { await fetch(BASE, { signal: AbortSignal.timeout(4000) }); }
  catch { console.log(`\n✖ ${BASE} is not reachable — start the app with \`npm run dev\` and run again.`); process.exit(1); }
  for (const role of ['admin', 'caretaker', 'adopter']) {
    try { await roleChecks(role); } catch (e) { fail(`${role}: ${e.message}`); }
  }
  console.log(`\n${failures ? '✖' : '✓'} ${failures} problem(s), ${warnings} warning(s)`);
  process.exit(failures ? 1 : 0);
})();

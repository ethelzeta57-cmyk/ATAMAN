#!/usr/bin/env node
/**
 * ATAMAN - remove obsolete personal attribution of DELETED accounts from tree documents.
 *
 *   node scripts/cleanup_deleted_user_refs.js             -> DRY RUN (shows exact fields, changes nothing)
 *   node scripts/cleanup_deleted_user_refs.js --execute   -> applies (backs up trees first)
 *
 * Only these fields are touched, and only on trees that reference a deleted account:
 *   adopter, sponsorName, adopterId, adopterEmail      (adopter attribution)
 *   caretakerId, caretakerEmail, caretakerPhone        (caretaker attribution)
 *   + flags adopterRemoved / caretakerRemoved
 * NEVER touched: treeCount, takenCount, status, history, photos, GPS, any other field.
 */
const fs = require('fs');
const path = require('path');
const PROJECT = 'saplink-f4721';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/`;
const EXECUTE = process.argv.includes('--execute');

// Deleted accounts = everything in the pre-reset Auth export except the kept admin, plus legacy ids.
const KEEP_UID = 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2';
const exp = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'backups', '2026-12-01', 'auth', 'auth_users.json'), 'utf8')).users;
const gone = exp.filter((u) => u.localId !== KEEP_UID);
const ids = new Set(gone.map((u) => u.localId).concat(['marioyang', 'marinaduque123', 'marinaduque']));
const emails = new Set(gone.map((u) => (u.email || '').toLowerCase()).concat(['marioyang@ataman.local', 'marinaduque123@ataman.local']));

const str = (f) => (f && f.stringValue) || '';
async function main() {
  const r = await fetch(`${BASE}trees?pageSize=300`);
  const docs = (await r.json()).documents || [];
  const plan = [];
  for (const d of docs) {
    const f = d.fields || {};
    const id = d.name.split('/').pop();
    const hitA = ids.has(str(f.adopterId)) || emails.has(str(f.adopterEmail).toLowerCase());
    const hitC = ids.has(str(f.caretakerId)) || emails.has(str(f.caretakerEmail).toLowerCase());
    if (!hitA && !hitC) continue;
    const changes = {};
    const s = (k, v) => { if (str(f[k]) !== v && (k in f)) changes[k] = { from: str(f[k]), to: v }; };
    if (hitA) { s('adopter', ''); s('sponsorName', ''); s('adopterId', ''); s('adopterEmail', ''); changes.adopterRemoved = { from: '(unset)', to: true }; }
    if (hitC) { s('caretakerId', ''); s('caretakerEmail', ''); s('caretakerPhone', '');
      const nm = str(f.caretaker); if (nm && nm !== 'Unassigned' && /mario|juan|maria/i.test(nm)) changes.caretaker = { from: nm, to: 'Unassigned' };
      changes.caretakerRemoved = { from: '(unset)', to: true }; }
    plan.push({ id, name: d.name, changes, keep: { treeCount: f.treeCount && f.treeCount.integerValue, takenCount: f.takenCount && f.takenCount.integerValue, status: str(f.status) } });
  }
  console.log(EXECUTE ? '*** EXECUTE ***' : '--- DRY RUN (nothing changed) ---');
  console.log(`Trees scanned: ${docs.length} | trees to update: ${plan.length}\n`);
  plan.forEach((p) => {
    console.log(`trees/${p.id}   (kept as-is: treeCount=${p.keep.treeCount}, takenCount=${p.keep.takenCount}, status=${p.keep.status}, history untouched)`);
    Object.entries(p.changes).forEach(([k, v]) => console.log(`    ${k}: ${JSON.stringify(v.from)} -> ${JSON.stringify(v.to)}`));
  });
  if (!EXECUTE) return console.log('\nRe-run with --execute to apply.');

  const dir = path.join(__dirname, '..', 'backups', new Date().toISOString().slice(0, 10));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `trees_before_attribution_cleanup_${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify(docs, null, 2));
  console.log('\nBackup written:', file);
  for (const p of plan) {
    const fields = {};
    Object.entries(p.changes).forEach(([k, v]) => { fields[k] = typeof v.to === 'boolean' ? { booleanValue: v.to } : { stringValue: v.to }; });
    const mask = Object.keys(fields).map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    const res = await fetch(`https://firestore.googleapis.com/v1/${p.name}?${mask}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
    console.log(`  ${res.ok ? 'updated' : 'FAILED ' + res.status} trees/${p.id}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });

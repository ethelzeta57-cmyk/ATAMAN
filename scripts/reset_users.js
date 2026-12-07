#!/usr/bin/env node
/**
 * ATAMAN - user reset (keeps admin, trees, tree history).
 *
 *   node scripts/reset_users.js               -> DRY RUN (lists only, deletes nothing)
 *   node scripts/reset_users.js --execute     -> performs deletion
 *
 * No credentials are stored here. Auth deletion needs Admin SDK credentials
 * (GOOGLE_APPLICATION_CREDENTIALS=<service-account.json> or gcloud ADC); without them the
 * script prints the UID list to delete in the Firebase console instead.
 */
const fs = require('fs');
const path = require('path');

const PROJECT = 'saplink-f4721';
const KEEP_ADMIN_UID = 'qrrT7OfTAsYKfhSEc0HcrbD9rJg2';
const KEEP_ADMIN_EMAIL = 'admin@ataman.catbalogan.gov.ph';
const EXECUTE = process.argv.includes('--execute');
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/`;

// Collections that are open in firestore.rules (no auth needed). Trees are NEVER touched.
const WIPE = ['adopters', 'caretakers', 'notifications', 'systemLogs', 'inspectionLogs', 'maintenanceLogs'];
const FILTERED = { users: (id) => id !== KEEP_ADMIN_UID };

async function list(col) {
  const out = []; let tok = '';
  do {
    const r = await fetch(`${BASE}${col}?pageSize=300${tok}`);
    const j = await r.json();
    if (j.error) { console.log(`  [${col}] ${j.error.status} - cannot read`); return null; }
    out.push(...(j.documents || []));
    tok = j.nextPageToken ? `&pageToken=${j.nextPageToken}` : '';
  } while (tok);
  return out;
}

async function main() {
  console.log(EXECUTE ? '*** EXECUTE MODE ***' : '--- DRY RUN: nothing will be deleted ---');
  const plan = [];
  for (const col of WIPE) {
    const docs = await list(col); if (!docs) continue;
    docs.forEach((d) => plan.push({ col, name: d.name, id: d.name.split('/').pop() }));
  }
  for (const [col, keep] of Object.entries(FILTERED)) {
    const docs = await list(col); if (!docs) continue;
    docs.forEach((d) => { const id = d.name.split('/').pop(); if (keep(id)) plan.push({ col, name: d.name, id }); });
  }
  console.log('\nFirestore documents to delete:');
  plan.forEach((p) => console.log(`  ${p.col}/${p.id}`));
  console.log(`  (total ${plan.length}) | trees: untouched | users/${KEEP_ADMIN_UID}: kept`);

  // Auth accounts
  const exportFile = path.join(__dirname, '..', 'backups', '2026-12-01', 'auth', 'auth_users.json');
  const users = JSON.parse(fs.readFileSync(exportFile, 'utf8')).users;
  const authDel = users.filter((u) => u.localId !== KEEP_ADMIN_UID);
  console.log(`\nAuth accounts to delete (${authDel.length}), keeping ${KEEP_ADMIN_EMAIL}:`);
  authDel.forEach((u) => console.log(`  ${u.localId}  ${u.email}`));

  if (!EXECUTE) { console.log('\nDry run complete. Re-run with --execute to apply.'); return; }

  for (const p of plan) {
    const r = await fetch(`https://firestore.googleapis.com/v1/${p.name}`, { method: 'DELETE' });
    console.log(`  ${r.ok ? 'deleted' : 'FAILED ' + r.status} ${p.col}/${p.id}`);
  }
  try {
    const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
    admin.initializeApp({ projectId: PROJECT });
    const res = await admin.auth().deleteUsers(authDel.map((u) => u.localId));
    console.log(`Auth: deleted ${res.successCount}, failed ${res.failureCount}`);
    res.errors.forEach((e) => console.log('  ', e.index, e.error.message));
  } catch (e) {
    console.log('\nAuth deletion skipped (no Admin credentials):', e.message);
    console.log('Delete the accounts listed above in Firebase console > Authentication > Users.');
  }
}
main().catch((e) => { console.error(e); process.exit(1); });

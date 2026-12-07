/* Adopter "My profile" screen (Profile tab in the bottom bar). Same behaviour as the caretaker profile:
 * details load from the phone first, then the cloud copy if available; saving always keeps a copy on
 * the phone and also writes to the cloud when allowed. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const screen = $('adopter-profile');
    if (!screen) return;

    const form = $('adProfileForm'), fields = $('adProfileEditable'), status = $('adProfileStatus');
    const pwForm = $('adPasswordForm'), pwFields = $('adPasswordFields'), pwStatus = $('adPasswordStatus');
    const auth = window.ATAMAN_AUTH?.isFirebase && window.firebase?.auth ? window.firebase.auth() : null;
    const firestore = window.ATAMAN_FIRESTORE;
    let account = null;

    const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    const say = (el, msg, err = false) => { if (!el) return; el.textContent = msg; el.dataset.error = String(err); };
    const initials = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'AD';
    const localKey = uid => 'ATAMAN_account_profile:' + uid;
    const readLocal = uid => { try { return JSON.parse(localStorage.getItem(localKey(uid)) || 'null'); } catch (_) { return null; } };
    const writeLocal = (uid, d) => { try { localStorage.setItem(localKey(uid), JSON.stringify({ ...d, savedAt: new Date().toISOString() })); } catch (_) {} };

    function localAccount() {
      const email = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase();
      if (!email) return null;
      return { local: true, uid: localStorage.getItem('ATAMAN_user_id') || email, email, displayName: localStorage.getItem('ATAMAN_user_name') || '', providerData: [], metadata: {} };
    }
    function adopterRecord(user) {
      try {
        const list = JSON.parse(localStorage.getItem('ATAMAN_adopters_cache') || '[]');
        return list.find(a => a && (a.uid === user.uid || a.id === user.uid || String(a.email || '').toLowerCase() === user.email)) || {};
      } catch (_) { return {}; }
    }
    const canChangePassword = u => !!u && !u.local && Array.isArray(u.providerData) && u.providerData.some(p => p.providerId === 'password');

    function showIdentity(name) {
      setText('adProfileName', name || 'Adopter');
      setText('adProfileAvatar', initials(name));
    }

    function fillDetails(user) {
      const rec = user ? adopterRecord(user) : {};
      setText('adProfileEmailLine', user?.email || '');
      const since = user?.metadata?.creationTime || rec.createdAt || rec.dateJoined;
      const d = since ? new Date(since) : null;
      setText('adProfileSince', d && !isNaN(d) ? 'Member since ' + d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'ATAMAN member');
      const last = user?.metadata?.lastSignInTime;
      setText('adProfileLastLogin', last ? new Date(last).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : 'This device');
      setText('adProfileId', rec.id || rec.uid || (user?.uid ? String(user.uid).slice(0, 12) : '—'));
      // Same numbers as the dashboard
      const total = $('adStatTotalTrees')?.textContent || '0';
      const healthyPct = $('adStatHealthyChange')?.textContent || '0%';
      const funding = $('adStatFunding')?.textContent || '₱0';
      setText('adProfStatTrees', total);
      setText('adProfStatHealthy', healthyPct.replace(/\.0%$/, '%'));
      setText('adProfStatFunding', funding);
      const conn = $('adProfileConn');
      if (conn) conn.textContent = navigator.onLine !== false ? 'Online · changes sync automatically' : 'Offline · saved on this phone';
    }

    function applyProfile(user, p) {
      const name = p.displayName || p.name || user.displayName || 'Adopter';
      $('adProfileNameInput').value = name;
      const phone = [p.phone, p.phoneNumber, p.contactNumber, p.contact].find(v => v && /^[+\d ().-]{7,}$/.test(String(v).trim()));
      $('adProfilePhone').value = phone ? String(phone).trim() : '';
      $('adProfileAddress').value = p.address || '';
      $('adPrefHealth').checked = p.criticalAlerts ?? true;
      $('adPrefCaretaker').checked = p.scheduleReminders ?? true;
      $('adPrefSync').checked = p.realtimeSync ?? true;
      showIdentity(name);
      fields.disabled = false;
    }

    async function load(user) {
      account = user || localAccount();
      $('adProfileEmail').value = account?.email || '';
      fillDetails(account);
      if (!account) { say(status, 'Sign in to edit your profile.', true); return; }
      const editablePw = canChangePassword(account);
      pwFields.disabled = !editablePw;
      pwFields.hidden = !editablePw;
      say(pwStatus, editablePw ? '' : 'Your password is managed by your administrator. Ask them to reset it.');
      applyProfile(account, { ...adopterRecord(account), ...(readLocal(account.uid) || {}) });
      say(status, '');
      if (account.local || !firestore) return;
      try {
        const doc = await Promise.race([
          firestore.collection('accountProfiles').doc(account.uid).get(),
          new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 6000)),
        ]);
        if (doc.exists) { applyProfile(account, doc.data()); writeLocal(account.uid, doc.data()); }
      } catch (_) { /* keep the copy on this phone */ }
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!account || fields.disabled) return;
      const data = {
        displayName: $('adProfileNameInput').value.trim(),
        phone: $('adProfilePhone').value.trim(),
        address: $('adProfileAddress').value.trim(),
        criticalAlerts: $('adPrefHealth').checked,
        scheduleReminders: $('adPrefCaretaker').checked,
        realtimeSync: $('adPrefSync').checked,
      };
      if (!data.displayName || data.displayName.length > 100 || data.address.length > 500) { say(status, 'Enter a display name and keep the address to 500 characters.', true); return; }
      if (data.phone && (data.phone.length > 32 || !/^[+\d ().-]+$/.test(data.phone) || !/\d/.test(data.phone))) { say(status, 'Enter a valid phone number.', true); return; }
      fields.disabled = true;
      say(status, 'Saving…');
      writeLocal(account.uid, data);
      try { localStorage.setItem('ATAMAN_user_name', data.displayName); } catch (_) {}
      document.querySelectorAll('#hdrUserName').forEach(el => { el.textContent = data.displayName; });
      showIdentity(data.displayName);
      let cloud = false;
      if (!account.local && firestore && auth?.currentUser?.uid === account.uid && navigator.onLine !== false) {
        try {
          await Promise.race([firestore.collection('accountProfiles').doc(account.uid).set(data), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 6000))]);
          cloud = true;
        } catch (_) {}
      }
      say(status, cloud ? 'Profile saved.' : 'Profile saved on this phone.');
      fields.disabled = false;
    });

    pwForm.addEventListener('submit', async e => {
      e.preventDefault();
      const user = account;
      if (pwFields.disabled || !canChangePassword(user) || auth?.currentUser?.uid !== user.uid) return;
      const current = $('adCurrentPassword').value, next = $('adNewPassword').value;
      if (!current || next.length < 8 || next === current) { say(pwStatus, 'Enter your current password and a different new password of at least 8 characters.', true); return; }
      if (next !== $('adConfirmPassword').value) { say(pwStatus, 'The new passwords do not match.', true); return; }
      pwFields.disabled = true;
      say(pwStatus, 'Updating your password…');
      try {
        await user.reauthenticateWithCredential(window.firebase.auth.EmailAuthProvider.credential(user.email, current));
        await user.updatePassword(next);
        pwForm.reset();
        say(pwStatus, 'Password updated.');
      } catch (err) {
        const msg = { 'auth/wrong-password': 'The current password is incorrect.', 'auth/invalid-credential': 'The current password is incorrect.', 'auth/invalid-login-credentials': 'The current password is incorrect.', 'auth/weak-password': 'Choose a stronger new password.', 'auth/too-many-requests': 'Too many attempts. Try again later.', 'auth/network-request-failed': 'Check your internet connection and try again.' };
        say(pwStatus, msg[err.code] || 'Could not update your password. Try signing in again.', true);
      } finally { pwFields.disabled = false; }
    });

    // Shortcuts
    $('adProfileAdopt')?.addEventListener('click', e => { e.preventDefault(); window.openAdoptTreeModal && window.openAdoptTreeModal(); });
    $('adProfileCertificate')?.addEventListener('click', e => { e.preventDefault(); document.getElementById('navCertificateQr')?.click(); });
    // The drawer (all menu items) — on phones Profile replaced the "More" button that used to open it
    $('adProfileAllMenu')?.addEventListener('click', e => {
      e.preventDefault();
      const toggle = document.querySelector(':is(.mobile-nav-toggle, #mobileMenuBtn, .ad-mobile-menu-btn, #sidebarToggle)');
      if (toggle) toggle.click();
      else document.getElementById('sidebar')?.classList.add('mobile-open', 'open');
    });
    $('adProfileLogoutBtn')?.addEventListener('click', () => {
      const menuLogout = document.getElementById('adLogoutBtn');
      if (menuLogout) menuLogout.click();
      else window.ATAMAN_AUTH?.signOut?.().finally(() => { window.location.href = '/index.html'; });
    });

    // Safety net: when the Profile screen is the one selected, make sure it is actually shown
    // (an out-of-date cached stylesheet must never leave the page blank)
    const ensureVisible = () => {
      const content = screen.closest('.mobile-screen-content');
      const selected = location.hash === '#adopter-profile' || (content && !screen.classList.contains('mobile-screen-inactive') && content.dataset.mobileScreen === '5');
      if (selected && getComputedStyle(screen).display === 'none') screen.style.setProperty('display', 'grid', 'important');
      else if (!selected) screen.style.removeProperty('display');
    };
    new MutationObserver(ensureVisible).observe(screen, { attributes: true, attributeFilter: ['class'] });
    // Refresh the numbers whenever the Profile screen is opened
    const refresh = () => { ensureVisible(); if (location.hash === '#adopter-profile') { fillDetails(account); $('adProfileTitle')?.focus({ preventScroll: true }); } };
    window.addEventListener('hashchange', refresh);
    window.addEventListener('ataman:screenchange', () => { ensureVisible(); if (!screen.classList.contains('mobile-screen-inactive')) fillDetails(account); });
    window.addEventListener('online', () => fillDetails(account));
    window.addEventListener('offline', () => fillDetails(account));

    if (auth) auth.onAuthStateChanged(u => load(u), () => load(null));
    else load(null);
    setTimeout(refresh, 300);
  });
})();

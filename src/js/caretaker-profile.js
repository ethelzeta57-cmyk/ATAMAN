/* Private profile settings for the signed-in caretaker. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const element = id => document.getElementById(id);
    const workspace = element('caretaker-profile').closest('.ct-main-wrapper');
    const contactForm = element('caretakerSettingsForm');
    const contactFields = element('ctEditableProfile');
    const contactStatus = element('ctProfileStatus');
    const passwordDetails = element('ctPasswordDetails');
    const passwordForm = element('ctPasswordForm');
    const passwordFields = element('ctPasswordFields');
    const passwordStatus = element('ctPasswordStatus');
    const auth = window.ATAMAN_AUTH?.isFirebase ? window.firebase.auth() : null;
    const firestore = window.ATAMAN_FIRESTORE;
    const profileHash = '#caretaker-profile';
    let account;
    let requestedUid;

    const setText = (id, text) => { const el = element(id); if (el) el.textContent = text; };

    function showStatus(output, message, error = false) {
      output.dataset.error = String(error);
      output.textContent = message;
    }

    function displayIdentity(name) {
      element('settingsNamePreview').textContent = name;
      element('settingsAvatarPreview').textContent = name.split(/\s+/)
        .slice(0, 2).map(word => word[0]).join('').toUpperCase() || 'CT';
    }

    function canChangePassword(user) {
      return !!user?.email && !user.local && Array.isArray(user.providerData) &&
        user.providerData.some(provider => provider.providerId === 'password');
    }

    /* Accounts that signed in on this device only (no Firebase session) still get a profile. */
    function localAccount() {
      if (localStorage.getItem('ATAMAN_logged_in') !== 'true') return null;
      const email = (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase();
      if (!email) return null;
      return {
        local: true,
        uid: localStorage.getItem('ATAMAN_user_id') || email,
        email,
        displayName: localStorage.getItem('ATAMAN_user_name') || '',
        providerData: [],
        metadata: {}
      };
    }

    const localKey = uid => 'ATAMAN_account_profile:' + uid;
    function readLocalProfile(uid) {
      try { return JSON.parse(localStorage.getItem(localKey(uid)) || 'null'); } catch (_) { return null; }
    }
    function writeLocalProfile(uid, data) {
      try { localStorage.setItem(localKey(uid), JSON.stringify({ ...data, savedAt: new Date().toISOString() })); } catch (_) {}
    }

    function legacyContact(user) {
      try {
        const records = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
        return records.find(record => record && (record.uid === user.uid ||
          (user.email && String(record.email || '').toLowerCase() === user.email.toLowerCase()))) || {};
      } catch (_) {
        return {};
      }
    }

    function roleLabel() {
      const role = (localStorage.getItem('ATAMAN_user_role') || 'caretaker').toLowerCase();
      if (role.includes('admin')) return 'Administrator';
      if (role.includes('adopt')) return 'Tree Adopter';
      return 'Field Caretaker';
    }

    function formatDate(value) {
      const d = value ? new Date(value) : null;
      return d && !isNaN(d) ? d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    }

    /* Extra account details shown on the screen (role, since, ID, stats, connection). */
    function fillDetails(user) {
      const legacy = user ? legacyContact(user) : {};
      const role = roleLabel();
      setText('ctProfileRole', role);
      setText('ctProfileRoleLine', role + (legacy.barangay ? ` · ${legacy.barangay}` : ''));
      setText('ctProfileEmailLine', user?.email || '');
      const since = formatDate(user?.metadata?.creationTime || legacy.createdAt || legacy.dateJoined);
      setText('ctProfileSince', since ? `Member since ${since}` : 'ATAMAN member');
      const last = user?.metadata?.lastSignInTime;
      setText('ctProfileLastLogin', last ? new Date(last).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : 'This device');
      setText('ctProfileId', localStorage.getItem('ATAMAN_caretaker_id') || legacy.empId || legacy.id || '—');

      const stats = window.ATAMAN_STATS ? window.ATAMAN_STATS.caretaker() : null;
      if (stats) {
        setText('ctProfStatTrees', stats.total.toLocaleString());
        setText('ctProfStatHealthy', stats.total ? `${Math.round(stats.pct('healthy'))}%` : '—');
        setText('ctProfStatWallet', `₱${stats.wallet.net.toLocaleString()}`);
      }
      updateConnection();
    }

    function updateConnection() {
      const el = element('ctProfileConn');
      if (!el) return;
      const online = navigator.onLine !== false;
      el.dataset.online = String(online);
      el.textContent = online ? 'Online · changes sync automatically' : 'Offline · saved on this phone';
    }
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);

    function applyProfile(user, saved) {
      const name = saved.displayName || saved.name || user.displayName || 'Caretaker';
      element('settingCaretakerName').value = name;
      // Older records keep mixed contact info; only use a value that looks like a phone number
      const phone = [saved.phone, saved.phoneNumber, saved.contactNumber, saved.contact].find(v => v && /^[+\d ().-]{7,}$/.test(String(v).trim()));
      element('settingCaretakerPhone').value = phone ? String(phone).trim() : '';
      element('settingCaretakerAddress').value = saved.address || '';
      element('prefCriticalAlerts').checked = saved.criticalAlerts ?? true;
      element('prefScheduleReminders').checked = saved.scheduleReminders ?? true;
      element('prefRealtimeSync').checked = saved.realtimeSync ?? true;
      displayIdentity(name);
      contactFields.disabled = false;
    }

    async function loadProfile() {
      const user = account;
      if (!user || requestedUid === user.uid) return;
      requestedUid = user.uid;
      fillDetails(user);
      const local = { ...legacyContact(user), ...(readLocalProfile(user.uid) || {}) };
      // Show what this phone already knows straight away
      applyProfile(user, local);
      showStatus(contactStatus, '');
      if (user.local || !firestore) return;
      try {
        const read = firestore.collection('accountProfiles').doc(user.uid).get();
        const profile = await Promise.race([read, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000))]);
        if (account?.uid !== user.uid) return;
        if (profile.exists) {
          applyProfile(user, profile.data());
          writeLocalProfile(user.uid, profile.data());
        }
      } catch (_) {
        // Cloud copy unavailable (offline or not permitted yet): keep using the copy on this phone.
      }
    }

    function updateAccount(user) {
      if (!user) user = localAccount();
      if (account?.uid === user?.uid && account !== undefined) return;
      account = user;
      requestedUid = undefined;
      contactForm.reset();
      passwordForm.reset();
      contactFields.disabled = true;
      const editablePassword = canChangePassword(user);
      passwordFields.disabled = !editablePassword;
      passwordFields.hidden = !editablePassword;
      element('settingCaretakerEmail').value = user?.email || '';
      const name = user?.displayName || 'Caretaker';
      displayIdentity(name);
      element('settingCaretakerName').value = name;
      showStatus(contactStatus, user ? '' : 'Sign in to edit your profile.', !user);
      showStatus(passwordStatus, editablePassword ? '' : user
        ? 'Your password is managed by your administrator. Ask them to reset it.'
        : 'Sign in to change your password.');
      fillDetails(user);
      if (location.hash === profileHash) loadProfile();
    }

    contactForm.addEventListener('submit', async event => {
      event.preventDefault();
      const user = account;
      if (!user || contactFields.disabled) return;
      const data = {
        displayName: element('settingCaretakerName').value.trim(),
        phone: element('settingCaretakerPhone').value.trim(),
        address: element('settingCaretakerAddress').value.trim(),
        criticalAlerts: element('prefCriticalAlerts').checked,
        scheduleReminders: element('prefScheduleReminders').checked,
        realtimeSync: element('prefRealtimeSync').checked
      };
      if (!data.displayName || data.displayName.length > 100 || data.address.length > 500) {
        showStatus(contactStatus, 'Enter a display name and keep the address to 500 characters.', true);
        return;
      }
      if (data.phone && (data.phone.length > 32 || !/^[+\d ().-]+$/.test(data.phone) || !/\d/.test(data.phone))) {
        showStatus(contactStatus, 'Enter a valid phone number.', true);
        return;
      }
      contactFields.disabled = true;
      showStatus(contactStatus, 'Saving…');
      // Always keep a copy on this phone, so the profile survives offline and reloads
      writeLocalProfile(user.uid, data);
      try { localStorage.setItem('ATAMAN_user_name', data.displayName); } catch (_) {}
      document.querySelectorAll('#ctUserName, .ct-user-name').forEach(el => { el.textContent = data.displayName; });
      displayIdentity(data.displayName);
      let cloud = false;
      if (!user.local && firestore && auth?.currentUser?.uid === user.uid && navigator.onLine !== false) {
        try {
          await Promise.race([
            firestore.collection('accountProfiles').doc(user.uid).set(data),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000))
          ]);
          cloud = true;
        } catch (_) {}
      }
      if (account?.uid === user.uid) {
        showStatus(contactStatus, cloud ? 'Profile saved.' : 'Profile saved on this phone.');
        contactFields.disabled = false;
      }
    });

    passwordForm.addEventListener('submit', async event => {
      event.preventDefault();
      const user = account;
      if (passwordFields.disabled || !canChangePassword(user) || auth?.currentUser?.uid !== user.uid) return;
      const current = element('ctCurrentPassword').value;
      const next = element('ctNewPassword').value;
      if (!current || next.length < 8 || next === current) {
        showStatus(passwordStatus, 'Enter your current password and a different new password of at least 8 characters.', true);
        return;
      }
      if (next !== element('ctConfirmPassword').value) {
        showStatus(passwordStatus, 'The new passwords do not match.', true);
        return;
      }
      passwordFields.disabled = true;
      showStatus(passwordStatus, 'Updating your password…');
      try {
        const credential = window.firebase.auth.EmailAuthProvider.credential(user.email, current);
        await user.reauthenticateWithCredential(credential);
        if (auth.currentUser?.uid !== user.uid) return;
        await user.updatePassword(next);
        if (account?.uid !== user.uid) return;
        passwordForm.reset();
        showStatus(passwordStatus, 'Password updated.');
      } catch (error) {
        if (account?.uid !== user.uid) return;
        const messages = {
          'auth/wrong-password': 'The current password is incorrect.',
          'auth/invalid-credential': 'The current password is incorrect.',
          'auth/invalid-login-credentials': 'The current password is incorrect.',
          'auth/weak-password': 'Choose a stronger new password.',
          'auth/password-does-not-meet-requirements': 'Choose a stronger new password.',
          'auth/too-many-requests': 'Too many attempts. Try again later.',
          'auth/network-request-failed': 'Check your internet connection and try again.'
        };
        showStatus(passwordStatus, messages[error.code] || 'Could not update your password. Try signing in again.', true);
      } finally {
        if (account?.uid === user.uid) passwordFields.disabled = false;
      }
    });

    /* Log out: reuse the portal's own sign-out (same as the profile menu). */
    element('ctProfileLogoutBtn')?.addEventListener('click', async () => {
      const menuLogout = element('ctLogoutBtn');
      if (menuLogout) { menuLogout.click(); return; }
      try { await window.ATAMAN_AUTH?.signOut?.(); } catch (_) {}
      window.location.href = '/index.html';
    });

    function onProfileRoute() {
      const open = location.hash === profileHash;
      workspace.classList.toggle('ct-profile-open', open);
      if (open) {
        element('ctProfileTitle').focus({ preventScroll: true });
        fillDetails(account);
        loadProfile();
      } else {
        passwordForm.reset();
        passwordDetails.open = false;
      }
    }

    window.addEventListener('hashchange', onProfileRoute);
    const url = new URL(location.href);
    if (url.searchParams.get('action') === 'profile') {
      url.searchParams.delete('action');
      url.hash = profileHash;
      history.replaceState(history.state, '', url);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else if (location.hash === profileHash) {
      onProfileRoute();
    }
    if (auth) auth.onAuthStateChanged(user => updateAccount(user), () => updateAccount(null));
    else updateAccount(null);
  });
})();

/* Caretaker wallet — GCash payout account (name + GCash mobile number).
 * Saved on this phone and on the caretaker's record (so the admin knows where to send incentives). */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const form = $('ctGcashForm');
    if (!form) return;
    const nameIn = $('ctGcashName'), numIn = $('ctGcashNumber');
    const fields = $('ctGcashFields'), summary = $('ctGcashSummary');
    const saveBtn = $('ctGcashSave'), editBtn = $('ctGcashEdit');
    const status = $('ctGcashStatus'), badge = $('ctGcashBadge');

    const email = () => (localStorage.getItem('ATAMAN_user_email') || '').toLowerCase();
    const key = () => 'ATAMAN_gcash_payout:' + (email() || 'me');
    const say = (msg, err = false) => { status.textContent = msg; status.dataset.error = String(err); };

    // Accept 09XXXXXXXXX, 9XXXXXXXXX or +639XXXXXXXXX (spaces/dashes ignored) → "09XXXXXXXXX"
    function normalizeNumber(raw) {
      const d = String(raw || '').replace(/[^\d+]/g, '');
      let m = d.match(/^\+?63(9\d{9})$/) || d.match(/^0(9\d{9})$/) || d.match(/^(9\d{9})$/);
      return m ? '0' + m[1] : '';
    }
    const pretty = n => n.replace(/^0(\d{3})(\d{3})(\d{4})$/, '0$1 $2 $3');
    const masked = n => '•••• ' + n.slice(-4);

    function read() { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch (_) { return null; } }

    // Shortcut button in the balance card
    const quick = $('ctGcashQuick'), quickText = $('ctGcashQuickText');
    function updateQuick(data) {
      if (!quick) return;
      const saved = !!(data && data.number);
      quickText.textContent = saved ? `GCash ${masked(data.number)}` : 'Add GCash for payouts';
      quick.dataset.linked = String(saved);
      quick.setAttribute('aria-label', saved ? `GCash payout account ending ${data.number.slice(-4)}. Change` : 'Add your GCash account for payouts');
    }
    quick?.addEventListener('click', () => {
      // On phones the full GCash card lives on the Wallet tab: switch there first if needed
      const screen = form.closest('.mobile-screen-content');
      const goWallet = screen && screen.dataset.mobileScreen !== '3';
      if (goWallet) {
        if (location.hash === '#caretaker-wallet') window.dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = '#caretaker-wallet';
      }
      setTimeout(() => {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const data = read();
        if (!data || !data.number) setTimeout(() => nameIn.focus({ preventScroll: true }), 350);
        form.classList.remove('ct-gcash-flash'); void form.offsetWidth; form.classList.add('ct-gcash-flash');
      }, goWallet ? 120 : 0);
    });

    function showSaved(data) {
      updateQuick(data);
      const saved = !!(data && data.number);
      summary.hidden = !saved;
      fields.hidden = saved;
      saveBtn.hidden = saved;
      editBtn.hidden = !saved;
      badge.textContent = saved ? 'Linked' : 'Payout';
      badge.dataset.linked = String(saved);
      if (saved) {
        summary.innerHTML = '';
        const strong = document.createElement('strong');
        strong.textContent = data.name;
        summary.append('Payouts go to ', strong, ` · GCash ${masked(data.number)}`);
      }
    }

    function fill(data) {
      nameIn.value = data?.name || '';
      numIn.value = data?.number ? pretty(data.number).replace(/^0/, '') : '';
    }

    // Live format while typing: 9XX XXX XXXX
    numIn.addEventListener('input', () => {
      const digits = numIn.value.replace(/\D/g, '').replace(/^63/, '').replace(/^0/, '').slice(0, 10);
      numIn.value = digits.replace(/^(\d{3})(\d{0,3})(\d{0,4}).*$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(' ')) || digits;
      numIn.removeAttribute('aria-invalid');
    });
    nameIn.addEventListener('input', () => nameIn.removeAttribute('aria-invalid'));

    editBtn.addEventListener('click', () => {
      fill(read());
      summary.hidden = true; fields.hidden = false; saveBtn.hidden = false; editBtn.hidden = true;
      say('');
      nameIn.focus();
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const name = nameIn.value.trim().replace(/\s+/g, ' ');
      const number = normalizeNumber(numIn.value);
      if (name.length < 2) { nameIn.setAttribute('aria-invalid', 'true'); say('Enter the account name registered on GCash.', true); nameIn.focus(); return; }
      if (!number) { numIn.setAttribute('aria-invalid', 'true'); say('Enter a valid GCash mobile number (09XX XXX XXXX).', true); numIn.focus(); return; }

      const data = { name, number, updatedAt: new Date().toISOString() };
      try { localStorage.setItem(key(), JSON.stringify(data)); } catch (_) {}

      // Put it on the caretaker's record so the admin sees where to send the incentive
      const update = { gcashName: name, gcashNumber: number, payoutMethod: 'GCash', payoutUpdatedAt: data.updatedAt };
      try {
        const list = JSON.parse(localStorage.getItem('ATAMAN_caretakers_cache') || '[]');
        const me = list.find(c => c && String(c.email || '').toLowerCase() === email());
        if (me) { Object.assign(me, update); localStorage.setItem('ATAMAN_caretakers_cache', JSON.stringify(list)); }
        const docId = me && (me.uid || me.id);
        const db = window.ATAMAN_FIRESTORE;
        if (db && docId && navigator.onLine !== false) {
          db.collection('caretakers').doc(String(docId)).set(update, { merge: true }).catch(() => {});
        }
      } catch (_) {}

      showSaved(data);
      say('GCash details saved.');
    });

    const existing = read();
    fill(existing);
    showSaved(existing);
  });
})();

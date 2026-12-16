// Extras for the standalone DREAMRITE site: browser voice input, the account
// card on the Profile page, and the admin link.
(function () {
  const S = window.DR_SESSION;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Account card on Profile & privacy
  function accountCard() {
    const v = document.getElementById('v-profile');
    if (!v || !S || document.getElementById('acct-card')) return;
    const card = document.createElement('div');
    card.className = 'card'; card.id = 'acct-card'; card.style.marginBottom = '16px';
    card.innerHTML = '<div class="sh"><h3 class="st">Account</h3>' +
      (window.DR_IS_ADMIN ? '<a class="btn dark" href="admin.html">Admin panel</a>' : '') + '</div>' +
      '<p class="note" style="margin:0 0 12px">' + (S.kind === 'guest'
        ? 'You’re trying DREAMRITE without an account. Your dreams are saved in this browser only.'
        : 'Signed in as <b>' + esc(S.name || S.email) + '</b>' + (S.email ? ' · ' + esc(S.email) : '') + '. Your journal is private to you and saved in this browser.') + '</p>' +
      '<button class="btn" id="signout">' + (S.kind === 'guest' ? 'Sign in instead' : 'Sign out') + '</button>';
    const anchor = v.querySelector('.grid2') || v.lastChild;
    v.insertBefore(card, anchor);
    card.querySelector('#signout').addEventListener('click', () => window.DR_signOut());
  }
  accountCard();
  window.addEventListener('hashchange', accountCard);

  // Count visits per account (shown in the admin panel on this device).
  if (S) {
    try {
      const reg = JSON.parse(localStorage.getItem('dr.accounts') || '{}');
      if (reg[S.id]) { reg[S.id].last = new Date().toISOString(); reg[S.id].visits = (reg[S.id].visits || 0) + 1; localStorage.setItem('dr.accounts', JSON.stringify(reg)); }
    } catch (e) {}
  }
})();

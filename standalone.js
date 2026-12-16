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

// AI through the DREAMRITE server (fal): Proofread, Enhance, Interpret,
// Extract and Visualize. Turned on when config.js has AI_SERVER.
(function () {
  const API = ((window.DREAMRITE_CONFIG || {}).AI_SERVER || '').replace(/\/+$/, '');
  if (!API || window.claude) return;
  const INV = 'dr.invite';
  function invite(ask) {
    let c = localStorage.getItem(INV) || '';
    if (!c && ask) {
      c = (window.prompt('Enter the invite code you were given to use the AI features:') || '').trim();
      if (c) localStorage.setItem(INV, c);
    }
    return c;
  }
  async function call(path, body) {
    const code = invite(true);
    if (!code) throw Object.assign(new Error('An invite code is needed for AI features.'), { code: 'tool_error' });
    const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Invite': code }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) localStorage.removeItem(INV);
    if (!r.ok || (d.error && d.error !== 'moderation')) {
      const msg = d.message || 'The AI server didn’t answer.';
      try { window.DR_AI.toast(msg); } catch (e) {}
      throw Object.assign(new Error(msg), { code: 'tool_error' });
    }
    return d;
  }
  const smp = async prompt => ({ text: (await call('/text', { prompt })).text || '' });
  smp.json = async prompt => {
    const t = (await call('/text', { prompt, json: true })).text || '';
    return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  };
  // Results kept in memory between "create" and the app's status check.
  const jobs = {};
  const mcp = {
    async callTool(server, tool, args) {
      if (tool === 'openart_generate_image') {
        const p = (args && args.params) || {};
        const d = await call('/image', { prompt: p.prompt, aspectRatio: p.aspectRatio, model: args.model });
        const id = 'fal-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        jobs[id] = d.error === 'moderation' ? { status: 'FAILED', failedCode: 'input_moderation_blocked' } : { status: 'COMPLETED', url: d.url };
        return { payload: { historyId: id } };
      }
      if (tool === 'openart_creation_get') {
        return { payload: jobs[args.historyId] || { status: 'FAILED', failedCode: 'expired' } };
      }
      if (tool === 'openart_creation_find') return { payload: { items: [] } };
      throw Object.assign(new Error('Not available here.'), { code: 'tool_error' });
    },
  };
  if (!window.DR_AI) return;
  // Server voice input (DeepSeek or Whisper) instead of the browser's own.
  const sd = window.serverDict && window.serverDict(API, () => invite(true));
  if (sd && typeof window.initDict === 'function') window.initDict(sd);
  window.DR_AI.models.splice(0, window.DR_AI.models.length, ['z-image-turbo', 'Quality (Z-Image)', 1], ['flux-schnell', 'Fast (FLUX)', 1]);
  window.DR_AI.set(smp, mcp);
})();

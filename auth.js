// Sign-in for the standalone DREAMRITE site.
// Each signed-in person gets their own private journal space in this browser.
// There is no server yet, so dreams stay on the device where they were written.
(function () {
  const CFG = window.DREAMRITE_CONFIG || {};
  const KEY = 'dr.session';

  function readSession() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function decodeJwt(t) {
    const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(atob(p).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
    return JSON.parse(json);
  }
  function setSession(s) {
    localStorage.setItem(KEY, JSON.stringify(s));
    const reg = JSON.parse(localStorage.getItem('dr.accounts') || '{}');
    reg[s.id] = { name: s.name, email: s.email, kind: s.kind, first: (reg[s.id] && reg[s.id].first) || new Date().toISOString(), last: new Date().toISOString() };
    localStorage.setItem('dr.accounts', JSON.stringify(reg));
    location.reload();
  }

  const session = readSession();
  window.DR_SESSION = session;
  window.DR_NS = session ? 'u:' + session.id + ':' : 'guest:';
  window.DR_IS_ADMIN = !!(session && session.email && (CFG.ADMIN_EMAILS || []).map(e => e.toLowerCase()).includes(session.email.toLowerCase()));
  window.DR_signOut = function () {
    localStorage.removeItem(KEY);
    try { window.google && google.accounts && google.accounts.id.disableAutoSelect(); } catch (e) {}
    location.reload();
  };

  if (session) return;

  const css = `
  .gate{position:fixed;inset:0;z-index:200;display:grid;place-items:center;padding:20px;
    background:radial-gradient(1200px 600px at 50% 0%,rgba(136,136,179,.35),transparent 60%),#07070d;color:#f2f1f8;font-family:Inter,system-ui,sans-serif}
  .gate-in{width:min(420px,100%);text-align:center;background:rgba(0,0,0,.55);border:1px solid rgba(172,169,200,.22);border-radius:32px;padding:36px 28px;backdrop-filter:blur(16px)}
  .gate-orb{width:92px;height:92px;margin:0 auto 18px;border-radius:50%;
    background:radial-gradient(circle at 35% 30%,#fff 0,#e6e3f1 12%,#aca9c8 40%,#5d6194 75%,#2a2c52 100%);box-shadow:0 0 60px rgba(172,169,200,.45)}
  .gate h1{font:500 26px/1.1 Unbounded,sans-serif;letter-spacing:.18em;margin:0 0 8px}
  .gate p{color:#b9b7d0;font-size:15px;line-height:1.5;margin:0 0 24px}
  .gate .gbtn{display:flex;justify-content:center;min-height:44px}
  .gate .guest{margin-top:14px;background:none;border:1px solid rgba(172,169,200,.35);color:#e6e3f1;border-radius:999px;min-height:44px;padding:0 20px;font:500 14px Inter,sans-serif;cursor:pointer}
  .gate .guest:hover{background:rgba(172,169,200,.12)}
  .gate small{display:block;margin-top:18px;color:#9997b6;font-size:12.5px;line-height:1.5}`;

  function render() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const g = document.createElement('div'); g.className = 'gate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true');
    g.innerHTML = '<div class="gate-in"><div class="gate-orb"></div><h1>DREAMRITE</h1>' +
      '<p>Your private, voice-first dream journal.<br>Sign in to start your own journal.</p>' +
      '<div class="gbtn" id="gbtn"></div>' +
      (CFG.ALLOW_GUEST !== false ? '<button class="guest" id="guest">Try without an account</button>' : '') +
      '<small id="gnote">Your dreams are private to you. Each account starts with an empty journal.</small></div>';
    document.body.appendChild(g);
    const guest = document.getElementById('guest');
    if (guest) guest.addEventListener('click', () => setSession({ id: 'guest', name: 'Guest', email: '', kind: 'guest' }));

    if (!CFG.GOOGLE_CLIENT_ID) {
      document.getElementById('gbtn').innerHTML = '<button class="guest" disabled style="opacity:.55;cursor:default;margin:0">Sign in with Google · coming soon</button>';
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      google.accounts.id.initialize({
        client_id: CFG.GOOGLE_CLIENT_ID,
        callback: r => {
          try {
            const p = decodeJwt(r.credential);
            setSession({ id: 'g' + p.sub, name: p.given_name || p.name || '', email: p.email || '', picture: p.picture || '', kind: 'google' });
          } catch (e) { document.getElementById('gnote').textContent = 'Couldn’t sign in. Try again.'; }
        }
      });
      google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with' });
    };
    s.onerror = () => { document.getElementById('gnote').textContent = 'Google sign-in couldn’t load. Check your connection and try again.'; };
    document.head.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();

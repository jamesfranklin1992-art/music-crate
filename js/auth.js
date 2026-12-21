// auth.js: small sign-in box. Supabase remembers the session in this browser.
(function () {
  const db = window._supabase;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:1000;background:var(--paper);color:var(--ink);border:1px solid var(--ink);padding:10px;font:12px var(--mono, monospace);max-width:240px';
  box.innerHTML =
    '<button type="button" class="btn sm" id="a-toggle">Sign in</button>' +
    '<form id="a-form" hidden style="margin-top:8px">' +
    '<input id="a-email" type="email" placeholder="Email" autocomplete="username" required style="display:block;width:100%;margin-bottom:6px">' +
    '<input id="a-pass" type="password" placeholder="Password" autocomplete="current-password" required style="display:block;width:100%;margin-bottom:6px">' +
    '<button class="btn sm">Sign in</button> <span id="a-msg" role="alert"></span></form>';
  document.body.appendChild(box);

  const $ = id => box.querySelector('#' + id);
  let signedIn = false;

  db.auth.onAuthStateChange((event, session) => {
    signedIn = !!session;
    $('a-toggle').textContent = signedIn ? 'Sign out' : 'Sign in to edit';
    if (signedIn) { $('a-form').hidden = true; $('a-pass').value = ''; $('a-msg').textContent = ''; }
  });

  $('a-toggle').onclick = async () => {
    if (!signedIn) { $('a-form').hidden = !$('a-form').hidden; return; }
    const { error } = await db.auth.signOut();
    if (error) console.error('[Crate] Sign out failed:', error);
  };

  $('a-form').onsubmit = async e => {
    e.preventDefault();
    $('a-msg').textContent = 'Signing in…';
    const { error } = await db.auth.signInWithPassword({ email: $('a-email').value.trim(), password: $('a-pass').value });
    if (error) $('a-msg').textContent = error.message;
  };
})();

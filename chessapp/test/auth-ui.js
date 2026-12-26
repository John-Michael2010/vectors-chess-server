// Sign-in screen in a real browser: Google not configured vs configured,
// one-tap guest, stay signed in across reload, claim, sign out, sign in.
const puppeteer = require('puppeteer-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = '/workspace/chessapp/shots';
const results = [];
const ok = (name, cond, extra) => { results.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); };

function startServer(port, extraEnv, tag) {
  const env = Object.assign({}, process.env, { PORT: String(port), DB_FILE: '/tmp/authui-' + tag + '-' + Date.now() + '.db' }, extraEnv);
  const p = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore', 'pipe', 'pipe'] });
  p.log = '';
  p.stdout.on('data', (d) => p.log += d);
  p.stderr.on('data', (d) => p.log += d);
  return p;
}
async function waitUp(base) {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(base + '/api/health'); if (r.ok) return true; } catch (e) {}
    await sleep(200);
  }
  return false;
}
async function openPage(browser, base) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
  await page.goto(base + '/', { waitUntil: 'load' });
  await sleep(1500);
  const gate = await page.evaluate(() => !document.querySelector('#auth').hidden);
  if (gate) { await page.click('#authSkip'); await sleep(600); }
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(1800);
  return { ctx, page };
}

(async () => {
  fs.copyFileSync('/workspace/chessapp/dist/index.html', '/workspace/chess-server/public/index.html');
  const off = startServer(8181, { MODS: '' }, 'off');
  const on = startServer(8182, {
    GOOGLE_CLIENT_ID: 'demo-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'demo-secret',
    GOOGLE_REDIRECT_URI: 'http://127.0.0.1:8182/api/auth/oauth/google/callback'
  }, 'on');
  const upOff = await waitUp('http://127.0.0.1:8181');
  const upOn = await waitUp('http://127.0.0.1:8182');
  ok('server without Google credentials is up', upOff, off.log.slice(-300));
  ok('server with Google credentials is up', upOn, on.log.slice(-300));

  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });

  /* ---- Google NOT configured ---- */
  let s = await openPage(browser, 'http://127.0.0.1:8181');
  let ui = await s.page.evaluate(() => ({
    googleDisabled: document.querySelector('#onGoogle').getAttribute('aria-disabled') === 'true',
    googleOffClass: document.querySelector('#onGoogle').classList.contains('off'),
    googleWhy: document.querySelector('#onGoogleWhy').hidden ? '' : document.querySelector('#onGoogleWhy').textContent,
    fbDisabled: document.querySelector('#onFacebook').getAttribute('aria-disabled') === 'true',
    fbWhy: document.querySelector('#onFacebookWhy').hidden ? '' : document.querySelector('#onFacebookWhy').textContent,
    guestLabel: document.querySelector('#onGuest').textContent,
    state: document.querySelector('#srvState').textContent
  }));
  ok('google button is shown as off and says why', ui.googleDisabled === true && ui.googleOffClass === true && /not set up/.test(ui.googleWhy), ui);
  ok('facebook button is shown as off and says why', ui.fbDisabled === true && /Meta developer app/.test(ui.fbWhy), ui);
  ok('guest button is offered', /Continue as guest/.test(ui.guestLabel), ui);
  ok('server chip reads reachable', ui.state === 'reachable', ui.state);
  await s.page.screenshot({ path: SHOTS + '/80-signin-google-not-configured.png' });

  /* tapping the disabled Google button still explains itself */
  await s.page.evaluate(() => document.querySelector('#onGoogle').click());
  await sleep(300);
  const gErr = await s.page.evaluate(() => document.querySelector('#onErr').textContent);
  ok('tapping disabled Google shows the reason on screen', /not set up/.test(gErr), gErr);

  /* ---- one-tap guest ---- */
  await s.page.evaluate(() => document.querySelector('#onGuest').click());
  await sleep(2500);
  let me = await s.page.evaluate(() => ({ me: VC.Online.me && VC.Online.me.handle, guest: VC.Online.me && VC.Online.me.isGuest, claimShown: !document.querySelector('#onlineClaim').hidden, authHidden: document.querySelector('#onlineAuth').hidden, ws: VC.Online.ws && VC.Online.ws.readyState }));
  ok('guest sign-in lands signed in', !!me.me && /^Guest\d{4}$/.test(me.me), me);
  ok('guest account is marked as guest', me.guest === true, me);
  ok('claim card appears for a guest', me.claimShown === true, me);
  ok('the sign-in card is replaced after signing in', me.authHidden === true, me);
  ok('the socket is connected with the token', me.ws === 1, me);
  await s.page.screenshot({ path: SHOTS + '/81-guest-one-tap.png' });

  /* ---- stay signed in across a reload ---- */
  await s.page.reload({ waitUntil: 'load' });
  await sleep(2200);
  await s.page.evaluate(() => VC.setScreen('online'));
  await sleep(1500);
  me = await s.page.evaluate(() => ({ me: VC.Online.me && VC.Online.me.handle, token: !!VC.store.get('vc.token', null), authHidden: document.querySelector('#onlineAuth').hidden }));
  ok('still signed in after a reload', !!me.me && me.authHidden === true, me);
  ok('the token is kept in storage', me.token === true, me);
  await s.page.screenshot({ path: SHOTS + '/82-still-signed-in-after-reload.png' });

  /* ---- claim the guest account ---- */
  const claimEmail = 'john' + Date.now().toString(36) + '@example.com';
  const before = await s.page.evaluate(() => ({ id: VC.Online.me.id, handle: VC.Online.me.handle, rating: VC.Online.me.rating }));
  await s.page.type('#claimEmail', claimEmail);
  await s.page.type('#claimPass', 'a good password');
  await s.page.evaluate(() => document.querySelector('#claimGo').click());
  await sleep(1800);
  const after = await s.page.evaluate(() => ({ id: VC.Online.me.id, handle: VC.Online.me.handle, email: VC.Online.me.email, guest: VC.Online.me.isGuest, hasPassword: VC.Online.me.hasPassword, claimShown: !document.querySelector('#onlineClaim').hidden }));
  ok('claim keeps the same account id', after.id === before.id, [before, after]);
  ok('claimed account carries the email and a password', after.email === claimEmail && after.hasPassword === true && after.guest === false, after);
  ok('claim card goes away once the account is real', after.claimShown === false, after);
  await s.page.screenshot({ path: SHOTS + '/83-guest-claimed.png' });

  /* ---- sign out is visible and works ---- */
  await s.page.evaluate(() => document.querySelector('#onSignout').click());
  await sleep(3000);
  await s.page.evaluate(() => VC.setScreen('online'));
  await sleep(1500);
  const out = await s.page.evaluate(() => ({ me: VC.Online.me, token: VC.store.get('vc.token', null), authShown: !document.querySelector('#onlineAuth').hidden }));
  ok('sign out clears the account and the token', out.me === null && out.token === null, out);
  ok('sign-in card comes back after sign out', out.authShown === true, out);
  await s.page.screenshot({ path: SHOTS + '/84-signed-out.png' });

  /* ---- sign in with the email + password just set ---- */
  await s.page.type('#onHandle', claimEmail);
  await s.page.type('#onPass', 'a good password');
  await s.page.evaluate(() => document.querySelector('#onSignin').click());
  await sleep(2200);
  const back = await s.page.evaluate(() => ({ me: VC.Online.me && VC.Online.me.handle, id: VC.Online.me && VC.Online.me.id, err: document.querySelector('#onErr').textContent }));
  ok('email + password sign-in returns to the same account', back.id === before.id && !back.err, back);
  await s.page.screenshot({ path: SHOTS + '/85-email-signin.png' });

  /* a wrong email is refused with a plain message, not a dead button */
  await s.page.evaluate(() => { VC.Online.me = null; document.querySelector('#onlineAuth').hidden = false; document.querySelector('#onlineMe').hidden = true; });
  await s.page.evaluate(() => { document.querySelector('#onHandle').value = 'not-an-email'; document.querySelector('#onPass').value = 'whatever123'; document.querySelector('#onSignin').click(); });
  await sleep(500);
  const bad = await s.page.evaluate(() => document.querySelector('#onErr').textContent);
  ok('a bad email gets a plain on-screen message', /email address/.test(bad), bad);
  await s.page.screenshot({ path: SHOTS + '/86-signin-bad-email.png' });
  await s.ctx.close();

  /* ---- Google configured ---- */
  s = await openPage(browser, 'http://127.0.0.1:8182');
  ui = await s.page.evaluate(() => ({
    googleDisabled: document.querySelector('#onGoogle').getAttribute('aria-disabled') === 'true',
    googleOffClass: document.querySelector('#onGoogle').classList.contains('off'),
    googleWhyHidden: document.querySelector('#onGoogleWhy').hidden,
    fbDisabled: document.querySelector('#onFacebook').getAttribute('aria-disabled') === 'true',
    fbWhy: document.querySelector('#onFacebookWhy').hidden ? '' : document.querySelector('#onFacebookWhy').textContent
  }));
  ok('google button is live when the three values are set', ui.googleDisabled === false && ui.googleWhyHidden === true, ui);
  ok('facebook stays disabled with its reason', ui.fbDisabled === true && /Meta developer app/.test(ui.fbWhy), ui);
  await s.page.screenshot({ path: SHOTS + '/87-signin-google-configured.png' });
  const href = await s.page.evaluate(() => {
    const a = document.createElement('a');
    const p = (VC.Online.providers || []).find((x) => x.id === 'google');
    return p ? VC.Online.base.replace(/\/$/, '') + p.startUrl + '?next=%2F' : '';
  });
  ok('the google button points at the server start route', /\/api\/auth\/oauth\/google\/start/.test(href), href);
  await s.ctx.close();

  await browser.close();
  off.kill(); on.kill();
  const failed = results.filter((r) => !r).length;
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();

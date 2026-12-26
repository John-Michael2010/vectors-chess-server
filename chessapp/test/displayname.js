// Display name: sign up with one, validation, uniqueness, change it later, and
// MODS matching on the display name or the email local part.
const puppeteer = require('puppeteer-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = '/workspace/chessapp/shots';
const PORT = 8700 + Math.floor(Math.random() * 200);
const BASE = 'http://127.0.0.1:' + PORT;
const results = [];
const ok = (name, cond, extra) => { results.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); };

const env = Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: '/tmp/name-' + Date.now() + '.db', ADMIN_SECRET: 'test-admin-secret' });
const srv = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
srv.stdout.on('data', (d) => log += d);
srv.stderr.on('data', (d) => log += d);
async function waitUp() {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + '/api/health'); if (r.ok) return true; } catch (e) {} await sleep(200); }
  return false;
}

(async () => {
  fs.copyFileSync('/workspace/chessapp/dist/index.html', '/workspace/chess-server/public/index.html');
  ok('server up', await waitUp(), log.slice(-200));
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await sleep(1600);
  if (await page.evaluate(() => !document.querySelector('#auth').hidden)) { await page.click('#authSkip'); await sleep(500); }
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(1200);
  await page.screenshot({ path: SHOTS + '/B0-signup-display-name.png' });

  const hasField = await page.evaluate(() => !!document.querySelector('#onName'));
  ok('the sign-up form has a display name field', hasField === true, hasField);

  /* sign up with a chosen name; the email local part is the admin handle in MODS */
  await page.type('#onName', 'JohnMichael');
  await page.type('#onHandle', 'jmichael9479@gmail.com');
  await page.type('#onPass', 'a good password');
  await page.evaluate(() => document.querySelector('#onSignup').click());
  await sleep(2500);
  let me = await page.evaluate(() => VC.Online.me ? { handle: VC.Online.me.handle, role: VC.Online.me.role, err: document.querySelector('#onErr').textContent } : { err: document.querySelector('#onErr').textContent });
  ok('the display name is used as the in-game name', me.handle === 'JohnMichael', me);
  ok('a new account starts as a player, whatever the email', me.role === 'player', me);
  const claimed = await page.evaluate(async () => {
    const r = await VC.Online.api('/api/auth/admin-claim', 'POST', { secret: 'test-admin-secret' });
    VC.Online.me = r.user;
    return { role: r.user.role };
  });
  ok('the admin secret turns the signed-in account into an admin', claimed.role === 'admin', claimed);

  /* a second account with the same display name is refused */
  const dup = await page.evaluate(async () => {
    try { await VC.Online.api('/api/auth/signup', 'POST', { email: 'other' + Date.now() + '@example.com', password: 'a good password', handle: 'JohnMichael' }); return { status: 201 }; }
    catch (e) { return { error: e.message }; }
  });
  ok('a taken display name is refused', /taken/i.test(dup.error || ''), dup);

  /* invalid names are refused with a plain reason */
  const bad = await page.evaluate(async () => {
    const out = [];
    for (const h of ['jo', 'john michael', 'john$', 'a'.repeat(21)]) {
      try { await VC.Online.api('/api/auth/signup', 'POST', { email: 'x' + Math.random().toString(36).slice(2) + '@example.com', password: 'a good password', handle: h }); out.push({ h: h, ok: true }); }
      catch (e) { out.push({ h: h, err: e.message }); }
    }
    return out;
  });
  ok('short, spaced, punctuated and overlong names are all refused', bad.every((b) => !!b.err), bad);

  /* change the display name from the account screen */
  await page.evaluate(() => document.querySelector('#onRename').click());
  await sleep(300);
  await page.screenshot({ path: SHOTS + '/B1-account-rename.png' });
  await page.evaluate(() => { document.querySelector('#renameInput').value = 'JM_2010'; });
  await page.evaluate(() => document.querySelector('#renameSave').click());
  await sleep(1800);
  me = await page.evaluate(() => ({ handle: VC.Online.me && VC.Online.me.handle, role: VC.Online.me && VC.Online.me.role, shown: document.querySelector('#onlineMe').textContent, err: document.querySelector('#renameErr').textContent }));
  ok('the display name can be changed while signed in', me.handle === 'JM_2010' && /JM_2010/.test(me.shown), me);
  ok('the account keeps its admin role after the rename', me.role === 'admin', me);
  await page.screenshot({ path: SHOTS + '/B2-account-renamed.png' });

  /* the new name is what the lobby and leaderboard show */
  const shown = await page.evaluate(async () => {
    const lb = await VC.Online.api('/api/leaderboard');
    const lobby = await VC.Online.api('/api/lobby');
    return { leaderboard: JSON.stringify(lb), lobby: JSON.stringify(lobby) };
  });
  ok('the leaderboard and lobby use the display name', /JM_2010/.test(shown.leaderboard + shown.lobby) && !/jmichael9479/.test(shown.leaderboard), { lb: shown.leaderboard.slice(0, 120) });

  /* a second signup can now take the freed name */
  const reuse = await page.evaluate(async () => {
    try { const r = await VC.Online.api('/api/auth/signup', 'POST', { email: 'second' + Date.now() + '@example.com', password: 'a good password', handle: 'JohnMichael' }); return { handle: r.user.handle }; }
    catch (e) { return { error: e.message }; }
  });
  ok('the old name is free again after the change', reuse.handle === 'JohnMichael', reuse);

  /* admin comes from the secret */
  const claim = await page.evaluate(async () => {
    try { const r = await VC.Online.api('/api/auth/admin-claim', 'POST', { secret: 'test-admin-secret' }); return { role: r.user.role }; }
    catch (e) { return { error: e.message }; }
  });
  ok('the admin secret turns the signed-in account into an admin', claim.role === 'admin', claim);

  await browser.close();
  srv.kill();
  const failed = results.filter((r) => !r).length;
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();

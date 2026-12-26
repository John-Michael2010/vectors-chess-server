// The premium flair: it follows the plan everywhere a name appears, and it goes
// away the moment the plan is set back to free.
const puppeteer = require('puppeteer-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = '/workspace/chessapp/shots';
const PORT = 8960 + Math.floor(Math.random() * 30);
const BASE = 'http://127.0.0.1:' + PORT;
const results = [];
const ok = (name, cond, extra) => { results.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); };

const env = Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: '/tmp/flair-' + Date.now() + '.db', ADMIN_SECRET: 'flair-secret' });
const srv = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
srv.stdout.on('data', (d) => log += d);
srv.stderr.on('data', (d) => log += d);
async function waitUp() {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + '/api/health'); if (r.ok) return true; } catch (e) {} await sleep(200); }
  return false;
}
async function newPage(browser) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await sleep(1500);
  if (await page.evaluate(() => !document.querySelector('#auth').hidden)) { await page.click('#authSkip'); await sleep(400); }
  return { ctx, page };
}
async function signup(page, name, email) {
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(1000);
  await page.type('#onName', name);
  await page.type('#onHandle', email);
  await page.type('#onPass', 'a good password');
  await page.evaluate(() => document.querySelector('#onSignup').click());
  await sleep(2200);
  return page.evaluate(() => VC.Online.me && { handle: VC.Online.me.handle, plan: VC.Online.me.plan, role: VC.Online.me.role });
}

(async () => {
  fs.copyFileSync('/workspace/chessapp/dist/index.html', '/workspace/chess-server/public/index.html');
  ok('server up', await waitUp(), log.slice(-200));
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });

  /* an admin to switch plans, and two players */
  const adminS = await newPage(browser);
  const admin = await signup(adminS.page, 'TheAdmin', 'admin' + Date.now() + '@example.com');
  await adminS.page.evaluate(async () => {
    const r = await VC.Online.api('/api/auth/admin-claim', 'POST', { secret: 'flair-secret' });
    VC.Online.me = r.user;
  });
  ok('admin is in place', admin && admin.role === 'player', admin);

  const prem = await newPage(browser);
  const p1 = await signup(prem.page, 'PremiumPete', 'pete' + Date.now() + '@example.com');
  ok('a new account has no flair (free)', p1.plan === 'free', p1);

  const free = await newPage(browser);
  const p2 = await signup(free.page, 'FreeFred', 'fred' + Date.now() + '@example.com');

  /* no PRO chip anywhere for a free account */
  let freeChips = await free.page.evaluate(() => document.querySelectorAll('.proChip').length);
  ok('a free account shows no PRO chip on its own card', freeChips === 0, freeChips);
  await free.page.screenshot({ path: SHOTS + '/D0-free-account-no-flair.png' });

  /* admin switches the plan to premium */
  const promoted = await adminS.page.evaluate(async (id) => {
    const r = await VC.Online.api('/api/admin/users/' + id + '/plan', 'POST', { plan: 'premium' });
    return r.user;
  }, p1.handle ? (await adminS.page.evaluate(async (h) => {
    const users = await VC.Online.api('/api/admin/users');
    return (users.users.find((u) => u.handle === h) || {}).id;
  }, p1.handle)) : null);
  ok('the admin can set the plan to premium', promoted && promoted.plan === 'premium', promoted);

  /* the premium account sees its own mark after a refresh */
  await prem.page.reload({ waitUntil: 'load' });
  await sleep(2000);
  await prem.page.evaluate(() => VC.setScreen('online'));
  await sleep(1500);
  const own = await prem.page.evaluate(() => ({
    plan: VC.Online.me && VC.Online.me.plan,
    chips: document.querySelectorAll('#onlineMe .proChip').length,
    text: document.querySelector('#onlineMe').textContent
  }));
  ok('the premium account shows the PRO chip on its own card', own.plan === 'premium' && own.chips === 1, own);
  await prem.page.screenshot({ path: SHOTS + '/D1-premium-account-card.png' });

  /* and everyone else sees it in the lobby */
  await free.page.reload({ waitUntil: 'load' });
  await sleep(2000);
  await free.page.evaluate(() => VC.setScreen('online'));
  await sleep(1800);
  const lobby = await free.page.evaluate(() => ({
    rows: Array.from(document.querySelectorAll('#onPlayers .pRow')).map((r) => r.textContent),
    chips: document.querySelectorAll('#onPlayers .proChip').length
  }));
  const premRow = (lobby.rows || []).find((r) => /PremiumPete/.test(r)) || '';
  ok('the lobby shows the mark next to the premium name', /PRO/.test(premRow) && lobby.chips >= 1, { premRow, chips: lobby.chips });
  ok('the free name in the same lobby has no mark', (lobby.rows || []).some((r) => /FreeFred/.test(r) && !/PRO/.test(r)), lobby.rows);
  await free.page.screenshot({ path: SHOTS + '/D2-lobby-with-premium-mark.png' });

  /* leaderboard and following carry the plan too */
  const lb = await free.page.evaluate(async () => {
    const d = await VC.Online.api('/api/leaderboard');
    return d.leaders;
  });
  ok('the leaderboard payload carries a plan for every row',
    Array.isArray(lb) && lb.every((u) => typeof u.plan === 'string'), lb && lb.slice(0, 3));
  const prof = await free.page.evaluate(async (h) => (await VC.Online.api('/api/players/' + encodeURIComponent(h))).player, p1.handle);
  ok('the player profile carries the plan and the role', prof && prof.plan === 'premium' && typeof prof.role === 'string', prof && { plan: prof.plan, role: prof.role });
  const guest = await free.page.evaluate(async () => (await VC.Online.api('/api/auth/guest', 'POST', {})).user);
  ok('a guest account is never premium', guest.plan === 'free' && guest.isGuest === true, guest && { plan: guest.plan, isGuest: guest.isGuest });

  /* back to free: the mark disappears */
  await adminS.page.evaluate(async (id) => { await VC.Online.api('/api/admin/users/' + id + '/plan', 'POST', { plan: 'free' }); },
    (await adminS.page.evaluate(async (h) => {
      const users = await VC.Online.api('/api/admin/users');
      return (users.users.find((u) => u.handle === h) || {}).id;
    }, p1.handle)));
  await prem.page.reload({ waitUntil: 'load' });
  await sleep(2000);
  await prem.page.evaluate(() => VC.setScreen('online'));
  await sleep(1500);
  const after = await prem.page.evaluate(() => ({ plan: VC.Online.me && VC.Online.me.plan, chips: document.querySelectorAll('#onlineMe .proChip').length }));
  ok('setting the plan back to free removes the mark', after.plan === 'free' && after.chips === 0, after);
  await prem.page.screenshot({ path: SHOTS + '/D3-premium-switched-off.png' });

  await browser.close();
  srv.kill();
  const failed = results.filter((r) => !r).length;
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();

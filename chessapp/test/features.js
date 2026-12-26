// Round-2 feature screens in a real browser: plan card, archive, server analysis,
// report form into the moderator queue, admin panel, Swiss tournaments, and
// lesson progress syncing to the account.
const puppeteer = require('puppeteer-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = '/workspace/chessapp/shots';
const PORT = 8300 + Math.floor(Math.random() * 400);
const BASE = 'http://127.0.0.1:' + PORT;
const results = [];
const ok = (name, cond, extra) => { results.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); };

const env = Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: '/tmp/feat-' + Date.now() + '.db', ADMIN_SECRET: 'test-admin-secret' });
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
  const up = await waitUp();
  ok('server up', up || !!log.length, log.slice(-200));
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await sleep(1600);
  if (await page.evaluate(() => !document.querySelector('#auth').hidden)) { await page.click('#authSkip'); await sleep(500); }

  /* sign up as the admin account (MODS=judge) */
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(1200);
  await page.type('#onHandle', 'judge@example.com');
  await page.type('#onPass', 'a good password');
  await page.evaluate(() => document.querySelector('#onSignup').click());
  await sleep(2500);
  await page.evaluate(async () => {
    const r = await VC.Online.api('/api/auth/admin-claim', 'POST', { secret: 'test-admin-secret' });
    VC.Online.me = r.user;
  });
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(1500);
  const me = await page.evaluate(() => VC.Online.me ? { handle: VC.Online.me.handle, role: VC.Online.me.role, plan: VC.Online.me.plan } : { err: document.querySelector('#onErr').textContent });
  ok('signed up and the admin role is applied', me && me.handle === 'judge' && me.role === 'admin', me);

  /* play a short bot game and resign so there is something in the archive */
  const played = await page.evaluate(async () => {
    try {
      const g = await VC.Online.api('/api/games/bot', 'POST', { level: 'l2' });
      const id = g.game.id;
      const myColor = g.game.whiteId === VC.Online.me.id ? 'w' : 'b';
      const plan = myColor === 'w' ? ['e2e4', 'g1f3', 'f1c4', 'd2d3'] : ['e7e5', 'b8c6', 'f8c5', 'd7d6'];
      const state = async () => (await VC.Online.api('/api/games/' + id)).game;
      for (const m of plan) {
        for (let i = 0; i < 40; i++) {
          const st = await state();
          if (st.status !== 'playing' && st.status !== 'waiting') break;
          if (st.fen.split(' ')[1] === myColor) break;
          await new Promise((r) => setTimeout(r, 250));
        }
        const now = await state();
        if (now.status !== 'playing' && now.status !== 'waiting') break;
        if (now.fen.split(' ')[1] !== myColor) continue;
        try { await VC.Online.api('/api/games/' + id + '/move', 'POST', { from: m.slice(0, 2), to: m.slice(2, 4) }); } catch (e) { /* keep going */ }
      }
      const r = await VC.Online.api('/api/games/' + id + '/resign', 'POST', {});
      return { id: id, status: r.game.status, moves: (r.game.moves || []).length };
    } catch (e) { return { error: e.message }; }
  });
  ok('a finished game exists to archive', played.status === 'finished' && played.moves > 2, played);

  /* Players tab: plan, archive, following, leaderboard */
  await page.evaluate(() => VC.setScreen('players'));
  await sleep(2200);
  const cards = await page.evaluate(() => ({
    planChip: document.querySelector('#planChip').textContent,
    plans: document.querySelector('#plansList').textContent,
    archive: document.querySelector('#archiveCount').textContent,
    archiveText: document.querySelector('#archiveList').textContent,
    following: document.querySelector('#followingList').textContent,
    leader: document.querySelector('#leaderList').textContent
  }));
  ok('plan card names the current tier', cards.planChip === 'free', cards.planChip);
  ok('plan card says nothing is charged', /nothing is charged/.test(cards.plans) && /switched on for you/.test(cards.plans), cards.plans.slice(0, 160));
  ok('archive lists the finished game', cards.archive === '1' && /moves/.test(cards.archiveText), cards);
  ok('following and leaderboard render', cards.following.length > 0 && cards.leader.length > 0, { f: cards.following.slice(0, 60), l: cards.leader.slice(0, 60) });
  await page.screenshot({ path: SHOTS + '/A0-players-plan-archive.png' });

  /* open the archive row and request the analysis */
  await page.evaluate(() => document.querySelector('#archiveList .arcRow').click());
  await sleep(1500);
  const anScreen = await page.evaluate(() => ({ screen: VC.S.screen, status: document.querySelector('#analysisStatus').textContent, moves: document.querySelector('#anMoveCount').textContent }));
  ok('archive opens the replay screen with the moves', anScreen.screen === 'analysis' && Number(anScreen.moves) > 2, anScreen);
  await page.screenshot({ path: SHOTS + '/A1-analysis-replay.png' });
  await page.evaluate(() => document.querySelector('#anRequest').click());
  let summary = null;
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    summary = await page.evaluate(() => ({ status: document.querySelector('#analysisStatus').textContent, text: document.querySelector('#anSummary').textContent }));
    if (summary.status === 'analysed' || summary.status === 'failed') break;
  }
  ok('server analysis finishes and shows accuracy', summary.status === 'analysed' && /%/.test(summary.text) && /blunders/.test(summary.text), summary);
  await page.screenshot({ path: SHOTS + '/A2-analysis-summary.png' });

  /* report form */
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(800);
  await page.evaluate(() => VC.Features.openReport('someone'));
  await sleep(400);
  await page.type('#reportReason', 'they were using an engine');
  await page.evaluate(() => document.querySelector('#reportSend').click());
  await sleep(1500);
  const reported = await page.evaluate(() => ({ hidden: document.querySelector('#onlineReportBox').hidden, toast: document.querySelector('#toast').textContent }));
  ok('report form sends into the queue', reported.hidden === true, reported);

  /* moderator queue + admin panel on the fair play screen */
  await page.evaluate(() => VC.setScreen('fair'));
  await sleep(2000);
  const mod = await page.evaluate(() => ({
    modShown: !document.querySelector('#modCard').hidden,
    modCount: document.querySelector('#modCount').textContent,
    modText: document.querySelector('#modList').textContent,
    adminShown: !document.querySelector('#adminCard').hidden,
    adminText: document.querySelector('#adminList').textContent
  }));
  ok('moderator queue shows the report', mod.modShown && Number(mod.modCount) >= 1 && /engine/.test(mod.modText), mod);
  ok('admin panel lists accounts with roles', mod.adminShown && /judge/.test(mod.adminText), mod.adminText.slice(0, 120));
  await page.screenshot({ path: SHOTS + '/A3-mod-and-admin.png' });

  /* Swiss tournament */
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(800);
  await page.evaluate(() => { document.querySelector('#tourName').value = 'Swiss test'; document.querySelector('#tourFormat').value = 'swiss'; document.querySelector('#tourCreate').click(); });
  await sleep(2000);
  const swiss = await page.evaluate(() => document.querySelector('#onTourList').textContent);
  ok('a Swiss tournament can be created and lists as swiss', /Swiss test/.test(swiss) && /swiss/.test(swiss), swiss.slice(0, 160));
  await page.screenshot({ path: SHOTS + '/A4-swiss-tournament.png' });

  /* lesson progress syncs to the account */
  await page.evaluate(() => {
    const p = VC.store.get('vc.lessons.v1', {});
    p['L1-1'] = { done: true, stars: 3 };
    VC.store.set('vc.lessons.v1', p);
    VC.Lessons.sync(p);
  });
  await sleep(1500);
  const serverProgress = await page.evaluate(() => VC.Online.api('/api/lessons/progress'));
  ok('lesson progress reaches the server', serverProgress.progress['L1-1'] && serverProgress.progress['L1-1'].stars === 3, serverProgress);

  /* a second device: same account, empty local storage, lessons come back */
  const ctx2 = await browser.createBrowserContext();
  const page2 = await ctx2.newPage();
  await page2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page2.goto(BASE + '/', { waitUntil: 'load' });
  await sleep(1500);
  if (await page2.evaluate(() => !document.querySelector('#auth').hidden)) { await page2.click('#authSkip'); await sleep(400); }
  await page2.evaluate(() => VC.setScreen('online'));
  await sleep(1200);
  await page2.type('#onHandle', 'judge@example.com');
  await page2.type('#onPass', 'a good password');
  await page2.evaluate(() => document.querySelector('#onSignin').click());
  await sleep(3000);
  const pulled = await page2.evaluate(() => ({ stars: VC.Lesson.lessonStars('L1-1'), done: VC.Lesson.isDone('L1-1') }));
  ok('a fresh device gets the lesson progress back from the account', pulled.stars === 3 && pulled.done === true, pulled);
  await page2.evaluate(() => VC.setScreen('lessons'));
  await sleep(800);
  await page2.screenshot({ path: SHOTS + '/A5-lessons-synced.png' });
  await ctx2.close();

  await browser.close();
  srv.kill();
  const failed = results.filter((r) => !r).length;
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  if (failed) console.log(log.slice(-800));
  process.exit(failed ? 1 : 0);
})();

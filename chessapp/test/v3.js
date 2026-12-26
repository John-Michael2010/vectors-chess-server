const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = '/workspace/chessapp/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = 'http://127.0.0.1:8155';
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files'] });
  const errs = [];
  const mk = async (url, ctx) => {
    const p = await (ctx ? ctx.newPage() : browser.newPage());
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(url, { waitUntil: 'load' });
    await sleep(900);
    return p;
  };
  const tapSq = async (p, board, name) => {
    const b = await p.evaluate((board, name) => { const el = document.querySelector(board + ' .sq[data-sq="' + name + '"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, board, name);
    await p.touchscreen.tap(b.x, b.y); await sleep(160);
  };
  const A = await mk('file:///workspace/chessapp/dist/index.html');
  await A.type('#authName', 'John');
  await A.type('#authPin', '1234');
  await A.evaluate(() => document.querySelector('#authCreate').click());
  await sleep(900);
  const hero = await A.evaluate(() => ({
    heroVisible: !!document.querySelector('.hero') && document.querySelector('.hero').getBoundingClientRect().height > 40,
    playPlayer: document.querySelector('#heroPlayPlayer').innerText.replace(/\n/g, ' | ')
  }));
  console.log('A hero on first screen:', JSON.stringify(hero));
  await A.screenshot({ path: OUT + '/60-hero.png' });
  await A.evaluate(() => document.querySelector('#heroPlayPlayer').click());
  await sleep(600);
  const routed = await A.evaluate(() => ({ screen: VC.S.screen, toast: document.querySelector('#toast').textContent }));
  console.log('A "Play a player" routes to:', JSON.stringify(routed));
  await A.screenshot({ path: OUT + '/61-online-gate.png' });
  await A.evaluate(() => {
    VC.setScreen('play');
    VC.S.chess = new Chess('6k1/5ppp/8/8/8/8/8/R6K w - - 0 1');
    VC.S.board.setChess(VC.S.chess);
    VC.S.turnStart = VC.perf();
  });
  await tapSq(A, '#playBoard', 'a1'); await tapSq(A, '#playBoard', 'a8');
  await sleep(700);
  const localRes = await A.evaluate(() => ({
    shown: !document.querySelector('#resultModal').hidden,
    result: document.querySelector('#rmResult').textContent,
    reason: document.querySelector('#rmReason').textContent,
    rating: document.querySelector('#rmRating').innerText.replace(/\n/g, ' | '),
    buttons: [document.querySelector('#rmPrimary').textContent, document.querySelector('#rmSecondary').textContent]
  }));
  console.log('A local game end modal:', JSON.stringify(localRes));
  await A.screenshot({ path: OUT + '/62-local-result.png' });
  const stamp = Date.now().toString(36).slice(-4);
  const boot = async (handle) => {
    const ctx = await browser.createBrowserContext();
    const p = await mk(SITE + '/', ctx);
    await p.type('#authName', handle);
    await p.type('#authPin', '1234');
    await p.evaluate(() => document.querySelector('#authCreate').click());
    await sleep(700);
    await p.evaluate(() => VC.setScreen('online'));
    await sleep(300);
    await p.type('#onHandle', handle + stamp);
    await p.type('#onPass', 'password ' + handle);
    await p.evaluate(() => document.querySelector('#onSignup').click());
    await sleep(1300);
    return p;
  };
  const P1 = await boot('alice');
  const P2 = await boot('bob');
  await P1.evaluate(() => document.querySelector('#onChallenge').click());
  await sleep(1200);
  const code = await P1.evaluate(() => document.querySelector('#onCode').textContent);
  console.log('B challenge code:', code, '| box shown:', await P1.evaluate(() => !document.querySelector('#onChallengeBox').hidden));
  await P1.screenshot({ path: OUT + '/63-challenge.png' });
  await P2.evaluate(() => { document.querySelector('#onJoinCode').click(); });
  await sleep(200);
  await P2.evaluate((c) => { document.querySelector('#onJoinInput').value = c; document.querySelector('#onJoinGo').click(); }, code);
  await sleep(1500);
  const joined = await P2.evaluate(() => ({ game: !document.querySelector('#onlineGame').hidden, moves: document.querySelector('#onMoves').textContent }));
  const joinedP1 = await P1.evaluate(() => ({ game: !document.querySelector('#onlineGame').hidden, moves: document.querySelector('#onMoves').textContent }));
  console.log('B joined by code:', JSON.stringify(joined), '| challenger sees game:', JSON.stringify(joinedP1));
  await tapSq(P1, '#onBoard', 'f2'); await tapSq(P1, '#onBoard', 'f3');
  await sleep(700);
  await tapSq(P2, '#onBoard', 'e7'); await tapSq(P2, '#onBoard', 'e5');
  await sleep(700);
  await tapSq(P1, '#onBoard', 'g2'); await tapSq(P1, '#onBoard', 'g4');
  await sleep(700);
  await tapSq(P2, '#onBoard', 'd8'); await tapSq(P2, '#onBoard', 'h4');
  await sleep(2200);
  const r1 = await P1.evaluate(() => ({ shown: !document.querySelector('#resultModal').hidden, result: document.querySelector('#rmResult').textContent, reason: document.querySelector('#rmReason').textContent, rating: document.querySelector('#rmRating').innerText.replace(/\n/g, ' | ') }));
  const r2 = await P2.evaluate(() => ({ shown: !document.querySelector('#resultModal').hidden, result: document.querySelector('#rmResult').textContent, reason: document.querySelector('#rmReason').textContent, rating: document.querySelector('#rmRating').innerText.replace(/\n/g, ' | ') }));
  console.log('B loser sees:', JSON.stringify(r1));
  console.log('B winner sees:', JSON.stringify(r2));
  await P1.screenshot({ path: OUT + '/64-online-lost.png' });
  await P2.screenshot({ path: OUT + '/65-online-won.png' });
  console.log('ERRORS:', errs.length ? JSON.stringify(errs.slice(0, 5)) : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });

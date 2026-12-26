const puppeteer = require('puppeteer-core');
const OUT = '/workspace/chess-server/shots';
require('fs').mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = 'http://127.0.0.1:8099';
const stamp = Date.now().toString(36).slice(-4);
async function boot(browser, handle) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', e => console.log('[' + handle + ' pageerror]', e.message));
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await sleep(900);
  await page.type('#authName', handle);
  await page.type('#authPin', '1234');
  await page.evaluate(() => document.querySelector('#authCreate').click());
  await sleep(900);
  await page.evaluate(() => VC.setScreen('online'));
  await sleep(400);
  await page.type('#onHandle', handle + stamp);
  await page.type('#onPass', 'password ' + handle);
  await page.evaluate(() => document.querySelector('#onSignup').click());
  await sleep(1200);
  return page;
}
const sqTap = async (page, name) => {
  const b = await page.evaluate((name) => { const el = document.querySelector('#onBoard .sq[data-sq="' + name + '"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, name);
  await page.touchscreen.tap(b.x, b.y); await sleep(150);
};
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const A = await boot(browser, 'alice');
  const B = await boot(browser, 'bob');
  const st = async (p) => p.evaluate(() => ({
    signed: !document.querySelector('#onlineMe').hidden,
    rating: (document.querySelector('#onlineMe').innerText.match(/rating (\d+)/) || [])[1],
    game: !document.querySelector('#onlineGame').hidden,
    moves: document.querySelector('#onMoves').textContent,
    status: document.querySelector('#onStatus').textContent
  }));
  console.log('A signed in:', JSON.stringify(await st(A)));
  console.log('B signed in:', JSON.stringify(await st(B)));
  await A.screenshot({ path: OUT + '/50-signed-in.png' });
  await A.evaluate(() => document.querySelector('#onQueue').click());
  await sleep(700);
  await B.evaluate(() => document.querySelector('#onQueue').click());
  await sleep(1500);
  const ga = await st(A), gb = await st(B);
  console.log('after queue: A game =', ga.game, '| B game =', gb.game);
  await A.screenshot({ path: OUT + '/51-online-game.png' });
  await sqTap(A, 'e2'); await sqTap(A, 'e4');
  await sleep(1500);
  const afterA = await st(A), afterB = await st(B);
  console.log('after white e4: A moves =', afterA.moves, '| B moves =', afterB.moves);
  await B.screenshot({ path: OUT + '/52-online-game-black.png' });
  await sqTap(B, 'e7'); await sqTap(B, 'e5');
  await sleep(1500);
  const afterB2 = await st(A), afterA2 = await st(B);
  console.log('after black e5: A moves =', afterA2.moves, '| B moves =', afterB2.moves);
  const fenA = await A.evaluate(() => VC.Online.game.fen);
  const fenB = await B.evaluate(() => VC.Online.game.fen);
  console.log('same position on both clients:', fenA === fenB, fenA);
  await A.screenshot({ path: OUT + '/53-online-midgame.png' });
  const rej = await A.evaluate(() => new Promise(res => {
    VC.Online.ws.send(JSON.stringify({ type: 'move', gameId: VC.Online.game.id, from: 'a2', to: 'a5' }));
    const h = ev => { const m = JSON.parse(ev.data); if (m.type === 'rejected') { VC.Online.ws.removeEventListener('message', h); res(m.error); } };
    VC.Online.ws.addEventListener('message', h);
    setTimeout(() => res('no rejection seen'), 3000);
  }));
  console.log('server rejected illegal socket move:', rej);
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });

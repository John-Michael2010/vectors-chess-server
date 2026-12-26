const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///downloads/vectors-chess-v3.html', { waitUntil: 'load' });
  await sleep(2500);
  const st = await p.evaluate(() => ({ hero: !!document.querySelector('#heroPlayPlayer'), tabs: document.querySelectorAll('#tabbar button').length, chip: document.querySelector('#engineChipText').textContent, srv: document.querySelector('#srvState') ? document.querySelector('#srvState').textContent : 'n/a' }));
  console.log('standalone:', JSON.stringify(st));
  // bot game still works offline
  await p.type('#authName', 'John'); await p.type('#authPin', '1234');
  await p.evaluate(() => document.querySelector('#authCreate').click());
  await sleep(800);
  const mv = await p.evaluate(() => { const ms = VC.S.chess.moves({ verbose: true }); return { from: ms[0].from, to: ms[0].to }; });
  const tap = async (n) => { const bb = await p.evaluate((n) => { const el = document.querySelector('#playBoard .sq[data-sq="' + n + '"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; }, n); await p.touchscreen.tap(bb.x, bb.y); await sleep(200); };
  await tap(mv.from); await tap(mv.to);
  let ok = false;
  for (let i = 0; i < 30; i++) { const n = await p.evaluate(() => VC.S.game.moves.length); if (n >= 2) { ok = true; break; } await sleep(250); }
  console.log('standalone bot game replied:', ok);
  console.log('standalone console errors:', errs.length ? JSON.stringify(errs.slice(0,4)) : 'none');
  await b.close();
})();

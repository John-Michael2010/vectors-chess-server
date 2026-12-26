const puppeteer = require('puppeteer-core');
const OUT = '/workspace/chessapp/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  // simulate a browser that refuses blob workers
  await p.evaluateOnNewDocument(() => {
    const Real = window.Worker;
    window.Worker = function (url) { throw new Error('worker blocked for test'); };
    window.Worker.prototype = Real.prototype;
  });
  await p.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  await sleep(2500);
  const chip = await p.evaluate(() => ({ text: document.querySelector('#engineChipText').textContent, kind: VC.S.engine.kind }));
  console.log('FALLBACK chip:', JSON.stringify(chip));
  const tapSq = async (sel, name) => {
    const bb = await p.evaluate((sel, name) => { const el = document.querySelector(sel + ' .sq[data-sq="' + name + '"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel, name);
    await p.touchscreen.tap(bb.x, bb.y); await sleep(150);
  };
  await tapSq('#playBoard', 'e2'); await tapSq('#playBoard', 'e4');
  let replied = false;
  for (let i = 0; i < 30; i++) {
    const n = await p.evaluate(() => VC.S.game.moves.length);
    if (n >= 2) { replied = true; break; }
    await sleep(400);
  }
  const moves = await p.evaluate(() => VC.S.game.moves.map(m => m.san));
  console.log('FALLBACK engine replied =', replied, '| moves =', JSON.stringify(moves));
  await p.screenshot({ path: OUT + '/23-fallback.png' });
  console.log('ERRORS:', errs.length ? JSON.stringify(errs.slice(0,3)) : 'none');
  await b.close();
})();

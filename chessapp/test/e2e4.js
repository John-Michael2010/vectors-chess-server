const puppeteer = require('puppeteer-core');
const OUT = '/workspace/chessapp/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  await sleep(1500);
  // lesson 2 (index 1), step 1 = knight on d4 with its eight squares
  await p.evaluate(() => { VC.setScreen('lessons'); });
  await sleep(300);
  await p.evaluate(() => { document.querySelectorAll('#lessonList .row')[1].click(); });
  await sleep(500);
  await p.screenshot({ path: OUT + '/17-lesson-board.png' });
  // puzzle hint on puzzle 9 (mate in 2)
  await p.evaluate(() => { VC.setScreen('puzzles'); VC.puzAPI.load(8); });
  await sleep(400);
  await p.evaluate(() => document.querySelector('#puzHint').click());
  await sleep(2500);
  const hintMsg = await p.evaluate(() => document.querySelector('#puzMsg').textContent);
  await p.screenshot({ path: OUT + '/18-puzzle-hint.png' });
  // fair play
  await p.evaluate(() => VC.setScreen('fair'));
  await sleep(300);
  await p.screenshot({ path: OUT + '/19-fairplay.png' });
  // flip board
  await p.evaluate(() => { VC.setScreen('play'); document.querySelector('#btnFlip').click(); });
  await sleep(400);
  await p.screenshot({ path: OUT + '/20-flipped.png' });
  console.log('HINT MSG:', hintMsg.slice(0, 120));
  console.log('ERRORS:', errs.length ? JSON.stringify(errs.slice(0,4)) : 'none');
  await b.close();
})();

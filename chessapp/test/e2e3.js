const puppeteer = require('puppeteer-core');
const OUT = '/workspace/chessapp/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errors = [], bad = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  for (let i = 0; i < 40; i++) { const c = await page.evaluate(() => document.querySelector('#engineChipText').textContent); if (c.indexOf('Stockfish') >= 0) break; await sleep(400); }

  const tapSq = async (sel, name) => {
    const b = await page.evaluate((sel, name) => {
      const el = document.querySelector(sel + ' .sq[data-sq="' + name + '"]');
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel, name);
    await page.touchscreen.tap(b.x, b.y);
    await sleep(140);
  };

  // put the live game into a mate-in-1 position, then play it through the board
  await page.evaluate(() => {
    VC.S.chess = new Chess('6k1/5ppp/8/8/8/8/8/R6K w - - 0 1');
    VC.S.board.setChess(VC.S.chess);
    VC.S.turnStart = VC.perf();
    VC.playAPI.updatePlayUI();
  });
  await tapSq('#playBoard', 'a1');
  await tapSq('#playBoard', 'a8');
  await sleep(600);
  const card = await page.evaluate(() => ({
    hidden: document.querySelector('#resultCard').hidden,
    text: document.querySelector('#resultCard').innerText.replace(/\n+/g, ' | '),
    result: VC.S.game.result,
    games: VC.S.games.length
  }));
  console.log('GAME END:', JSON.stringify(card));
  await page.screenshot({ path: OUT + '/13-game-end.png' });

  // run the real analysis from the button
  await page.evaluate(() => { const b = document.querySelector('#btnAnalyse'); if (b) b.click(); });
  await sleep(9000);
  const after = await page.evaluate(() => ({
    text: document.querySelector('#resultCard').innerText.replace(/\n+/g, ' | ').slice(0, 400),
    integrity: VC.S.game.integrity ? { score: VC.S.game.integrity.score, band: VC.S.game.integrity.band, acc: VC.S.game.integrity.metrics.accuracy, top: VC.S.game.integrity.metrics.topMatchRate } : null,
    saved: VC.S.games.length
  }));
  console.log('AFTER ANALYSIS:', JSON.stringify(after));
  await page.screenshot({ path: OUT + '/14-game-analysed.png' });

  // open the report from the result card
  await page.evaluate(() => { const b = document.querySelector('#btnReport'); if (b) b.click(); });
  await sleep(700);
  const rep = await page.evaluate(() => document.querySelector('#reportBody').innerText.replace(/\n+/g, ' | ').slice(0, 420));
  console.log('REPORT:', rep);
  await page.screenshot({ path: OUT + '/15-report.png' });

  // players -> games list should now hold the game
  await page.evaluate(() => { VC.S.playersLoaded = false; VC.setScreen('players'); });
  await sleep(9000);
  const games = await page.evaluate(() => document.querySelector('#gamesList').innerText.replace(/\n+/g, ' | '));
  console.log('GAMES:', games);
  await page.screenshot({ path: OUT + '/16-players.png' });

  console.log('4xx:', bad.length ? JSON.stringify(bad.slice(0, 5)) : 'none');
  console.log('ERRORS:', errors.length ? JSON.stringify(errors.slice(0, 6)) : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });

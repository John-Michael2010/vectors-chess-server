const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = '/workspace/chessapp/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errors = [], notfound = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) notfound.push(r.status() + ' ' + r.url()); });
  await page.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  for (let i = 0; i < 40; i++) {
    const chip = await page.evaluate(() => document.querySelector('#engineChipText').textContent);
    if (chip.indexOf('Stockfish') >= 0) break;
    await sleep(400);
  }

  const res = await page.evaluate(async () => {
    const sans = ['e4','e5','Bc4','Nc6','Qh5','Nf6','Qxf7#'];
    const c = new Chess();
    const rec = VC.Integrity.makeRecord({
      id: 'gtest1', startedAt: new Date(Date.now() - 60000).toISOString(), humanSide: 'w',
      players: { white: { name: 'You', kind: 'human', id: 'local-player' }, black: { name: 'Stockfish 10', kind: 'engine', id: 'stockfish', level: 'club' } },
      engineId: 'Stockfish 10 (asm.js, in-browser)'
    });
    let ply = 0;
    const times = [3400, 0, 2100, 0, 1500, 0, 900];
    for (const san of sans) {
      const before = c.fen();
      const mv = c.move(san);
      ply++;
      rec.moves.push({ ply: ply, side: mv.color, uci: mv.from + mv.to + (mv.promotion || ''), san: mv.san,
        fenBefore: before, fenAfter: c.fen(), ms: times[ply - 1], legal: new Chess(before).moves().length });
    }
    rec.result = '1-0'; rec.resultReason = 'checkmate'; rec.endedAt = new Date().toISOString(); rec.pgn = c.pgn();
    const t0 = performance.now();
    const ig = await VC.Integrity.analyze(rec, VC.S.engine, null);
    const ms = Math.round(performance.now() - t0);
    window.__rec = rec;
    VC.openReport(rec);
    const ex = VC.Integrity.exportShape(rec);
    return { ig: ig, ms: ms, exportKeys: Object.keys(ex), moveKeys: Object.keys(ex.moves[0]), score: ig.score, band: ig.band,
             metrics: ig.metrics, flags: ig.flags.map(f => f.code) };
  });
  console.log('ANALYSIS ms=', res.ms, 'score=', res.score, 'band=', res.band);
  console.log('metrics=', JSON.stringify(res.metrics));
  console.log('flags=', JSON.stringify(res.flags));
  console.log('export keys=', JSON.stringify(res.exportKeys));
  console.log('move keys=', JSON.stringify(res.moveKeys));
  await sleep(600);
  await page.screenshot({ path: OUT + '/11-report.png' });
  const repTxt = await page.evaluate(() => document.querySelector('#reportBody').innerText.replace(/\n+/g, ' | ').slice(0, 600));
  console.log('REPORT SCREEN:', repTxt);

  await page.evaluate(() => { window.VC.S.playersLoaded = false; window.VC.setScreen('players'); });
  await sleep(11000);
  const tv = await page.evaluate(() => document.querySelector('#tvList').innerText.replace(/\n+/g, ' | '));
  const tour = await page.evaluate(() => document.querySelector('#tourList').innerText.split('\n').slice(0, 6).join(' | '));
  console.log('TV:', tv);
  console.log('TOUR:', tour);
  await page.screenshot({ path: OUT + '/12-players2.png' });
  const games = await page.evaluate(() => document.querySelector('#gamesList').innerText.replace(/\n+/g, ' | '));
  console.log('GAMES LIST:', games);
  console.log('4xx responses:', notfound.length ? JSON.stringify(notfound.slice(0, 6)) : 'none');
  console.log('ERRORS:', errors.length ? JSON.stringify(errors.slice(0, 6)) : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });

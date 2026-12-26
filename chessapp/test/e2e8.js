const puppeteer = require('puppeteer-core');
const OUT = '/workspace/chessapp/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  await sleep(1000);
  // fresh profile, then a win vs the weakest bot and a loss vs the weakest bot
  await p.evaluate(() => new Promise(r => VC.Profiles.create('Test', '1234').then(r)));
  await p.evaluate(() => { VC.authAPI.enter(VC.Profiles.current()); });
  await sleep(800);
  const run = (levelIdx, result) => p.evaluate((levelIdx, result) => {
    document.querySelectorAll('#levels button')[levelIdx].click();
    VC.playAPI.newGame();
    VC.S.chess.move('e4');
    VC.S.game.moves.push({ ply: 1, side: 'w', uci: 'e2e4', san: 'e4', fenBefore: VC.S.chess.fen(), fenAfter: VC.S.chess.fen(), ms: 1500, legal: 20 });
    const before = VC.Profiles.current().data.elo.rating;
    VC.playAPI.finish(result, 'test');
    return { before: before, after: VC.Profiles.current().data.elo.rating, delta: VC.S.ratingChange.delta, opp: VC.S.level.rating };
  }, levelIdx, result);
  const winWeak = await run(0, '1-0');
  const lossWeak = await run(0, '0-1');
  const drawMid = await run(4, '1/2-1/2');
  console.log('WIN vs 800 :', JSON.stringify(winWeak));
  console.log('LOSS vs 800:', JSON.stringify(lossWeak));
  console.log('DRAW vs 1600:', JSON.stringify(drawMid));
  // screenshots: level picker, profile, after-game
  await p.evaluate(() => { VC.setScreen('play'); });
  await sleep(300);
  await p.screenshot({ path: OUT + '/40-levels.png' });
  await p.evaluate(() => { VC.S.playersLoaded = false; VC.setScreen('players'); });
  await sleep(3000);
  await p.screenshot({ path: OUT + '/41-profile.png' });
  await p.evaluate(() => { VC.setScreen('play'); VC.playAPI.newGame(); });
  await sleep(200);
  await p.evaluate(() => { VC.S.chess.move('e4'); VC.playAPI.finish('1-0','checkmate'); });
  await sleep(400);
  await p.screenshot({ path: OUT + '/42-after-game.png' });
  await p.evaluate(() => { VC.Profiles.signOut(); });
  await p.evaluate(() => { VC.authAPI.render(); document.querySelector('#auth').hidden = false; });
  await sleep(300);
  await p.screenshot({ path: OUT + '/43-auth.png' });
  console.log('ERRORS:', errs.length ? JSON.stringify(errs.slice(0,3)) : 'none');
  await b.close();
})();

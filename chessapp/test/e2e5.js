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
  const tapSq = async (sel, name) => {
    const bb = await p.evaluate((sel, name) => { const el = document.querySelector(sel + ' .sq[data-sq="' + name + '"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel, name);
    await p.touchscreen.tap(bb.x, bb.y); await sleep(160);
  };
  // promotion position: white pawn g7, kings apart
  await p.evaluate(() => {
    VC.S.chess = new Chess('7k/5pP1/8/8/8/8/8/6K1 w - - 0 1');
    VC.S.board.setChess(VC.S.chess);
    VC.S.turnStart = VC.perf();
  });
  await tapSq('#playBoard', 'g7');
  await tapSq('#playBoard', 'g8');
  await sleep(300);
  const promo = await p.evaluate(() => ({ hidden: document.querySelector('#promo').hidden, buttons: document.querySelectorAll('#promoRow button').length }));
  console.log('PROMO overlay shown =', !promo.hidden, '| choices =', promo.buttons);
  await p.screenshot({ path: OUT + '/21-promotion.png' });
  // choose the rook (2nd button)
  await p.evaluate(() => { document.querySelectorAll('#promoRow button')[1].click(); });
  await sleep(500);
  const afterPromo = await p.evaluate(() => ({ fen: VC.S.chess.fen(), last: document.querySelector('#playBoard .sq[data-sq="g8"] .pc').className }));
  console.log('AFTER PROMO:', afterPromo.fen.split(' ')[0], '| piece =', afterPromo.last);
  // hint in play mode
  await p.evaluate(() => { VC.S.chess = new Chess(); VC.S.board.setChess(VC.S.chess); VC.S.board.setLocked(false); });
  await p.evaluate(() => document.querySelector('#btnHint').click());
  await sleep(2500);
  const hint = await p.evaluate(() => ({ hints: document.querySelectorAll('#playBoard .sq.hint').length, status: document.querySelector('#playStatus').textContent }));
  console.log('HINT squares =', hint.hints, '| status =', hint.status);
  await p.screenshot({ path: OUT + '/22-hint.png' });
  // undo
  await p.evaluate(() => { VC.S.chess = new Chess(); VC.S.board.setChess(VC.S.chess); VC.S.game.moves = []; VC.playAPI.updatePlayUI(); });
  await tapSq('#playBoard', 'e2'); await tapSq('#playBoard', 'e4');
  await sleep(2500);
  const before = await p.evaluate(() => VC.S.chess.history().length);
  await p.evaluate(() => document.querySelector('#btnUndo').click());
  await sleep(400);
  const after = await p.evaluate(() => VC.S.chess.history().length);
  console.log('UNDO: plies before =', before, 'after =', after);
  console.log('ERRORS:', errs.length ? JSON.stringify(errs.slice(0,4)) : 'none');
  await b.close();
})();

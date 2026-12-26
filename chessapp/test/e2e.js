const puppeteer = require('puppeteer-core');
const fs = require('fs');

const URL = 'file:///workspace/chessapp/dist/index.html';
const OUT = '/workspace/chessapp/shots';
fs.mkdirSync(OUT, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--font-render-hinting=none']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errors = [], logs = [];
  page.on('console', m => { const t = m.text(); logs.push(m.type() + ': ' + t); if (m.type() === 'error') errors.push(t); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errors.push('reqfail: ' + r.url().slice(0, 90) + ' ' + (r.failure() && r.failure().errorText)));

  await page.goto(URL, { waitUntil: 'load' });
  await sleep(500);

  const sq = async (sel, name) => {
    const b = await page.evaluate((sel, name) => {
      const el = document.querySelector(sel + ' .sq[data-sq="' + name + '"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel, name);
    if (!b) throw new Error('square not found ' + name);
    return b;
  };
  const tap = async (sel, name) => { const b = await sq(sel, name); await page.touchscreen.tap(b.x, b.y); await sleep(120); };
  const state = () => page.evaluate(() => ({
    fen: window.VC.S.chess.fen(),
    moves: window.VC.S.game ? window.VC.S.game.moves.map(m => m.san) : [],
    status: document.querySelector('#playStatus').textContent,
    chip: document.querySelector('#engineChipText').textContent,
    engineKind: window.VC.S.engine && window.VC.S.engine.kind,
    selected: document.querySelectorAll('#playBoard .sq.sel').length,
    puzzleMsg: document.querySelector('#puzMsg').textContent,
    puzSolved: window.VC.S.puzSolved.slice()
  }));

  // 1. engine ready
  let ready = false;
  for (let i = 0; i < 60; i++) {
    const s = await state();
    if (s.chip.indexOf('Stockfish') >= 0 || s.chip.indexOf('built-in') >= 0) { ready = true; break; }
    await sleep(500);
  }
  const s0 = await state();
  console.log('ENGINE:', s0.engineKind, '|', s0.chip, '| ready=', ready);
  await page.screenshot({ path: OUT + '/01-play-start.png' });

  // 2. illegal move: tap a black pawn on white's turn
  await tap('#playBoard', 'e7');
  let s1 = await state();
  console.log('ILLEGAL-SELECT (tap e7 as white): selected =', s1.selected, '| moves =', s1.moves.length);
  // illegal destination: select e2 then tap e5
  await tap('#playBoard', 'e2');
  const selAfter = (await state()).selected;
  await tap('#playBoard', 'e5');
  let s2 = await state();
  console.log('ILLEGAL-DEST (e2 then e5): selected after e2 =', selAfter, '| moves after =', s2.moves.length, '| fen unchanged =', s2.fen.startsWith('rnbqkbnr/pppppppp'));

  // 3. legal move e2e4 and engine reply
  await tap('#playBoard', 'e2');
  await tap('#playBoard', 'e4');
  let replied = false;
  for (let i = 0; i < 40; i++) {
    const s = await state();
    if (s.moves.length >= 2) { replied = true; break; }
    await sleep(300);
  }
  let s3 = await state();
  console.log('PLAY: moves =', JSON.stringify(s3.moves), '| engine replied =', replied, '| status =', s3.status);
  await page.screenshot({ path: OUT + '/02-play-after-move.png' });

  // 4. a few more moves by tapping best-ish legal moves from the app itself
  for (let i = 0; i < 3; i++) {
    const legal = await page.evaluate(() => {
      const c = window.VC.S.chess;
      const ms = c.moves({ verbose: true });
      const pick = ms.find(m => m.piece === 'n') || ms[0];
      return pick ? { from: pick.from, to: pick.to } : null;
    });
    if (!legal) break;
    await tap('#playBoard', legal.from);
    await tap('#playBoard', legal.to);
    await sleep(1600);
  }
  s3 = await state();
  console.log('PLAY after 4 user moves:', s3.moves.length, 'plies |', JSON.stringify(s3.moves));
  await page.screenshot({ path: OUT + '/03-play-midgame.png' });

  // 5. puzzles
  await page.evaluate(() => window.VC.setScreen('puzzles'));
  await sleep(400);
  await page.screenshot({ path: OUT + '/04-puzzle.png' });
  // puzzle 1 is Ra8# : a1 -> a8
  await tap('#puzBoard', 'a1');
  await tap('#puzBoard', 'a8');
  await sleep(500);
  let s4 = await state();
  console.log('PUZZLE1:', s4.puzzleMsg.slice(0, 80), '| solved =', JSON.stringify(s4.puzSolved));
  await page.screenshot({ path: OUT + '/05-puzzle-solved.png' });

  // wrong move on puzzle 2: play something that is not mate
  await page.evaluate(() => window.VC.puzAPI.load(1));
  await sleep(300);
  const legalP = await page.evaluate(() => {
    const c = window.VC.S.puzChess;
    const ms = c.moves({ verbose: true });
    // find a move that is NOT mate
    for (const m of ms) {
      const d = new Chess(c.fen()); d.move({ from: m.from, to: m.to, promotion: m.promotion });
      if (!d.in_checkmate()) return { from: m.from, to: m.to };
    }
    return null;
  });
  if (legalP) {
    await tap('#puzBoard', legalP.from);
    await tap('#puzBoard', legalP.to);
    await sleep(300);
    const s5 = await state();
    console.log('PUZZLE2 wrong move:', s5.puzzleMsg.slice(0, 90));
    await sleep(900);
  }

  // 6. lesson
  await page.evaluate(() => window.VC.setScreen('lessons'));
  await sleep(300);
  await page.screenshot({ path: OUT + '/06-lessons.png' });
  await page.evaluate(() => { document.querySelector('#lessonList .row').click(); });
  await sleep(500);
  await page.screenshot({ path: OUT + '/07-lesson.png' });

  // 7. players
  await page.evaluate(() => window.VC.setScreen('players'));
  await sleep(9000);
  const players = await page.evaluate(() => ({
    state: document.querySelector('#lichessState').textContent,
    tour: document.querySelector('#tourList').innerText.slice(0, 300),
    tv: document.querySelector('#tvList').innerText.slice(0, 300)
  }));
  console.log('PLAYERS state:', players.state);
  console.log('TOURNAMENTS:\n' + players.tour);
  console.log('TV:\n' + players.tv);
  await page.screenshot({ path: OUT + '/08-players.png' });

  // 8. user search
  await page.type('#userInput', 'DrNykterstein');
  await page.evaluate(() => document.querySelector('#userSearch').click());
  await sleep(3000);
  const usr = await page.evaluate(() => document.querySelector('#userResult').innerText.slice(0, 300));
  console.log('USER SEARCH:\n' + usr);
  await page.screenshot({ path: OUT + '/09-player-search.png' });

  // 9. fair play screen
  await page.evaluate(() => window.VC.setScreen('fair'));
  await sleep(300);
  await page.screenshot({ path: OUT + '/10-fairplay.png' });

  console.log('CONSOLE ERRORS:', errors.length ? JSON.stringify(errors, null, 1) : 'none');
  await browser.close();
})().catch(e => { console.error('TEST FAILED', e); process.exit(1); });

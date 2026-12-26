const puppeteer = require('puppeteer-core');
const OUT = '/workspace/chessapp/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = 'file:///workspace/chessapp/dist/index.html';
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  const tapSq = async (sel, name) => {
    const b = await page.evaluate((sel, name) => { const el = document.querySelector(sel + ' .sq[data-sq="' + name + '"]'); const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; }, sel, name);
    await page.touchscreen.tap(b.x, b.y); await sleep(130);
  };

  await page.goto(URL, { waitUntil: 'load' });
  await sleep(1200);
  const authShown = await page.evaluate(() => !document.querySelector('#auth').hidden);
  console.log('1. auth screen on first load =', authShown);
  await page.screenshot({ path: OUT + '/30-signup.png' });

  // create profile
  await page.type('#authName', 'John');
  await page.type('#authPin', '1234');
  await page.evaluate(() => document.querySelector('#authCreate').click());
  await sleep(1600);
  const afterCreate = await page.evaluate(() => ({
    hidden: document.querySelector('#auth').hidden,
    name: VC.Profiles.current() && VC.Profiles.current().name,
    rating: VC.Profiles.current().data.elo.rating,
    levels: document.querySelectorAll('#levels button').length,
    hashed: VC.Profiles.current().hash.slice(0, 12),
    plainStored: JSON.stringify(VC.Profiles.list()).indexOf('1234') >= 0
  }));
  console.log('2. created:', JSON.stringify(afterCreate));
  await page.screenshot({ path: OUT + '/31-levels.png' });

  // every level: one real move (engine must answer), then finish the game with a mate
  const levelResults = [];
  for (let i = 0; i < 9; i++) {
    await page.evaluate((i) => { document.querySelectorAll('#levels button')[i].click(); }, i);
    await sleep(200);
    const lvl = await page.evaluate(() => ({ label: VC.S.level.label, rating: VC.S.level.rating }));
    await page.evaluate(() => { VC.playAPI.newGame(); });
    await sleep(250);
    // pick a legal opening move from the app itself
    const mv = await page.evaluate(() => { const ms = VC.S.chess.moves({ verbose: true }); return { from: ms[0].from, to: ms[0].to }; });
    await tapSq('#playBoard', mv.from);
    await tapSq('#playBoard', mv.to);
    let replied = false;
    for (let k = 0; k < 40; k++) {
      const n = await page.evaluate(() => VC.S.game.moves.length);
      if (n >= 2) { replied = true; break; }
      await sleep(250);
    }
    // now finish: drop into a mate in 1 and play it
    await page.evaluate(() => {
      VC.S.chess = new Chess('6k1/5ppp/8/8/8/8/8/R6K w - - 0 1');
      VC.S.board.setChess(VC.S.chess);
      VC.S.turnStart = VC.perf();
    });
    await tapSq('#playBoard', 'a1');
    await tapSq('#playBoard', 'a8');
    await sleep(400);
    const st = await page.evaluate(() => ({
      result: VC.S.game.result,
      rating: VC.Profiles.current().data.elo.rating,
      change: VC.S.ratingChange,
      card: document.querySelector('#resultCard').innerText.replace(/\n+/g, ' | ').slice(0, 150)
    }));
    levelResults.push({ lvl, replied, result: st.result, delta: st.change && st.change.delta, rating: st.rating });
    console.log('3.' + (i+1) + ' level', JSON.stringify(lvl), 'engine replied =', replied, '| result =', st.result, '| delta =', st.change && st.change.delta, '| rating =', st.rating);
  }
  const allReplied = levelResults.every(r => r.replied);
  const allWon = levelResults.every(r => r.result === '1-0');
  const allUp = levelResults.every(r => r.delta > 0);
  console.log('LEVELS: all replied =', allReplied, '| all games completed =', allWon, '| every win raised rating =', allUp);

  // loss direction
  await page.evaluate(() => { VC.playAPI.newGame(); });
  await sleep(200);
  const mv2 = await page.evaluate(() => { const ms = VC.S.chess.moves({ verbose: true }); return { from: ms[0].from, to: ms[0].to }; });
  await tapSq('#playBoard', mv2.from); await tapSq('#playBoard', mv2.to);
  for (let k = 0; k < 30; k++) { const n = await page.evaluate(() => VC.S.game.moves.length); if (n >= 2) break; await sleep(200); }
  const loss = await page.evaluate(() => {
    const before = VC.Profiles.current().data.elo.rating;
    VC.playAPI.finish('0-1', 'checkmate');
    return { before: before, after: VC.Profiles.current().data.elo.rating, delta: VC.S.ratingChange.delta };
  });
  console.log('4. LOSS: before', loss.before, 'after', loss.after, 'delta', loss.delta);
  await page.screenshot({ path: OUT + '/32-after-game.png' });

  // profile card
  await page.evaluate(() => { VC.S.playersLoaded = false; VC.setScreen('players'); });
  await sleep(4000);
  const prof = await page.evaluate(() => document.querySelector('#profileCard').innerText.replace(/\n+/g, ' | ').slice(0, 320));
  console.log('5. PROFILE CARD:', prof);
  await page.screenshot({ path: OUT + '/33-profile.png' });

  // sign out
  const ratingBefore = await page.evaluate(() => VC.Profiles.current().data.elo.rating);
  await page.evaluate(() => { document.querySelector('#signOutLink').click(); });
  await sleep(2500);
  const signedOut = await page.evaluate(() => ({ authShown: !document.querySelector('#auth').hidden, session: VC.Profiles.current(), rows: document.querySelectorAll('.authRow').length }));
  console.log('6. SIGNED OUT: auth shown =', signedOut.authShown, '| session =', signedOut.session, '| saved profiles =', signedOut.rows);
  await page.screenshot({ path: OUT + '/34-signin.png' });

  // wrong pin
  await page.evaluate(() => document.querySelector('.authRow').click());
  await sleep(300);
  await page.type('#authPin2', '9999');
  await page.evaluate(() => document.querySelector('#authGo').click());
  await sleep(900);
  const wrong = await page.evaluate(() => ({ err: document.querySelector('#authErr2').textContent, stillAuth: !document.querySelector('#auth').hidden, session: VC.Profiles.current() }));
  console.log('7. WRONG PIN:', JSON.stringify(wrong));

  // right pin
  await page.evaluate(() => { document.querySelector('#authPin2').value = ''; });
  await page.type('#authPin2', '1234');
  await page.evaluate(() => document.querySelector('#authGo').click());
  await sleep(1600);
  const right = await page.evaluate(() => ({ hidden: document.querySelector('#auth').hidden, rating: VC.Profiles.current().data.elo.rating, games: VC.Profiles.current().data.elo.games, history: VC.Profiles.current().data.elo.history.length }));
  console.log('8. RIGHT PIN: app shown =', right.hidden, '| rating restored =', right.rating, '(was', ratingBefore + ')', '| games =', right.games, '| history =', right.history);

  // regressions: puzzle + lesson
  await page.evaluate(() => { VC.setScreen('puzzles'); VC.puzAPI.load(0); });
  await sleep(300);
  await tapSq('#puzBoard', 'a1'); await tapSq('#puzBoard', 'a8');
  await sleep(500);
  const pz = await page.evaluate(() => ({ msg: document.querySelector('#puzMsg').textContent.slice(0, 40), solved: VC.S.puzSolved, inProfile: VC.Profiles.current().data.puzzles }));
  console.log('9. PUZZLE:', pz.msg, '| solved list =', JSON.stringify(pz.solved), '| saved to profile =', JSON.stringify(pz.inProfile));
  await page.evaluate(() => { VC.setScreen('lessons'); document.querySelectorAll('#lessonList .row')[3].click(); });
  await sleep(400);
  const ls = await page.evaluate(() => ({ title: document.querySelector('#lessonTitle').textContent, step: document.querySelector('#lessonStep').textContent }));
  console.log('10. LESSON:', JSON.stringify(ls));
  await page.evaluate(() => VC.setScreen('players'));
  await sleep(6000);
  const lichess = await page.evaluate(() => ({ state: document.querySelector('#lichessState').textContent, tours: document.querySelectorAll('#tourList .pRow').length, tv: document.querySelectorAll('#tvList .pRow').length }));
  console.log('11. LICHESS:', JSON.stringify(lichess));
  console.log('ERRORS:', errors.length ? JSON.stringify(errors.slice(0, 5)) : 'none');
  await browser.close();
})().catch(e => { console.error('FAILED', e); process.exit(1); });

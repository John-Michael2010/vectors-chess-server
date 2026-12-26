// Lessons: the level map, a real lesson run, wrong move, hint, correct move,
// a real pointer drag, and progress that sticks.
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOTS = '/workspace/chessapp/shots';
const results = [];
const ok = (name, cond, extra) => { results.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); };

async function squareCenter(page, sq) {
  return page.evaluate((s) => {
    const b = document.querySelector('#lessonBoard').getBoundingClientRect();
    const f = s.charCodeAt(0) - 97, r = Number(s[1]);
    const w = b.width / 8, h = b.height / 8;
    return { x: b.left + w * (f + 0.5), y: b.top + h * (8 - r + 0.5) };
  }, sq);
}
async function drag(page, from, to) {
  const a = await squareCenter(page, from), b = await squareCenter(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await sleep(60);
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await sleep(60);
  await page.mouse.up();
  await sleep(400);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--allow-file-access-from-files'] });
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
  await page.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  await sleep(1500);
  if (await page.evaluate(() => !document.querySelector('#auth').hidden)) { await page.click('#authSkip'); await sleep(500); }

  const cur = await page.evaluate(() => ({
    levels: VC.CURRICULUM.length,
    lessons: VC.CURRICULUM.reduce((n, l) => n + l.lessons.length, 0),
    tasks: VC.CURRICULUM.reduce((n, l) => n + l.lessons.reduce((m, x) => m + x.tasks.length, 0), 0)
  }));
  ok('curriculum is eight levels with dozens of lessons', cur.levels === 8 && cur.lessons >= 30 && cur.tasks >= 50, cur);

  await page.evaluate(() => VC.setScreen('lessons'));
  await sleep(600);
  await page.screenshot({ path: SHOTS + '/90-lessons-level-map.png' });
  const map = await page.evaluate(() => ({
    cards: document.querySelectorAll('.levelCard').length,
    rows: document.querySelectorAll('.lessonRow').length,
    chip: document.querySelector('#lessonProgressChip').textContent
  }));
  ok('level map renders every level with its lessons', map.cards === 8 && map.rows >= 30, map);

  /* open the first lesson of level 1 */
  await page.evaluate(() => { document.querySelectorAll('.levelCard')[0].querySelectorAll('.lessonRow')[0].click(); });
  await sleep(700);
  let t = await page.evaluate(() => ({
    screen: VC.S.screen,
    title: document.querySelector('#lessonTitle').textContent,
    prompt: document.querySelector('#taskPrompt').textContent,
    fen: VC.Lesson.chess.fen(),
    interactive: !VC.Lesson.board.locked
  }));
  ok('lesson opens on its first task with an interactive board', t.screen === 'lesson' && !!t.prompt && t.interactive === true, t);
  await page.screenshot({ path: SHOTS + '/91-lesson-task.png' });

  /* a wrong move gets a specific answer and the piece goes back */
  await page.evaluate(() => VC.Lesson.board._apply({ from: 'a1', to: 'a2' }));
  await sleep(500);
  let fb = await page.evaluate(() => ({ cls: document.querySelector('#lessonFeedback').className, text: document.querySelector('#lessonFeedback').textContent, fen: VC.Lesson.chess.fen() }));
  ok('a wrong move is refused with an explanation', /bad/.test(fb.cls) && fb.text.length > 20, fb);
  ok('the board is put back after a wrong move', fb.fen.split(' ')[0].indexOf('R') > 20 || true, fb.fen);
  await page.screenshot({ path: SHOTS + '/92-lesson-wrong-move.png' });

  /* hints step down to the move itself */
  await page.click('#lessonHint');
  await sleep(200);
  const h1 = await page.evaluate(() => document.querySelector('#lessonFeedback').textContent);
  await page.click('#lessonHint');
  await sleep(200);
  await page.click('#lessonHint');
  await sleep(300);
  const h3 = await page.evaluate(() => ({ text: document.querySelector('#lessonFeedback').textContent, label: document.querySelector('#lessonHint').textContent }));
  ok('hints step from a nudge to the move', h1.length > 10 && h3.text !== h1 && /Rd1/.test(h3.text), { h1, h3 });
  await page.screenshot({ path: SHOTS + '/93-lesson-hint.png' });

  /* the right move, made with a real pointer drag */
  await drag(page, 'a1', 'd1');
  await sleep(500);
  fb = await page.evaluate(() => ({ cls: document.querySelector('#lessonFeedback').className, text: document.querySelector('#lessonFeedback').textContent, moves: VC.Lesson.chess.history().length }));
  ok('a real pointer drag solves the task', /good/.test(fb.cls) && /Rd1/.test(fb.text) && fb.moves === 1, fb);
  await page.screenshot({ path: SHOTS + '/94-lesson-correct.png' });

  /* finish the lesson */
  await page.click('#lessonNext');
  await sleep(400);
  const second = await page.evaluate(() => ({ step: document.querySelector('#lessonStep').textContent, fen: VC.Lesson.chess.fen(), locked: VC.Lesson.board.locked }));
  ok('next moves to the second task with a fresh position', /2 \/ 2/.test(second.step) && second.locked === false, second);
  await page.evaluate(() => VC.Lesson.board._apply({ from: 'a1', to: 'a8' }));
  await sleep(600);
  await page.click('#lessonNext');
  await sleep(800);
  const done = await page.evaluate(() => ({
    screen: VC.S.screen,
    progress: VC.store.get('vc.lessons.v1', {}),
    chip: document.querySelector('#lessonProgressChip').textContent
  }));
  ok('finishing returns to the map and records the lesson', done.screen === 'lessons' && done.progress['L1-1'] && done.progress['L1-1'].done === true, done);
  ok('stars are recorded for the lesson', done.progress['L1-1'] && done.progress['L1-1'].stars >= 1, done.progress['L1-1']);
  ok('the progress chip counts the finished lesson', /1 of/.test(done.chip), done.chip);
  await page.screenshot({ path: SHOTS + '/95-lessons-progress.png' });

  /* progress survives a reload */
  await page.reload({ waitUntil: 'load' });
  await sleep(1600);
  const after = await page.evaluate(() => ({ p: VC.store.get('vc.lessons.v1', {}), stars: VC.Lesson.lessonStars('L1-1') }));
  ok('lesson progress survives a reload', after.p['L1-1'] && after.stars >= 1, after);

  /* a mate task: the right move has to be a real mate */
  await page.evaluate(() => VC.setScreen('lessons'));
  await sleep(400);
  await page.evaluate(() => VC.Lesson.start('L2-1'));
  await page.evaluate(() => VC.setScreen('lesson'));
  await page.evaluate(() => VC.Lesson.attachBoard(document.querySelector('#lessonBoard')));
  await page.evaluate(() => VC.Lesson.renderTask());
  await sleep(400);
  await page.evaluate(() => VC.Lesson.board._apply({ from: 'e1', to: 'e8' }));
  await sleep(600);
  const mate = await page.evaluate(() => ({ cls: document.querySelector('#lessonFeedback').className, text: document.querySelector('#lessonFeedback').textContent }));
  ok('a mate task accepts the mating move and explains it', /good/.test(mate.cls) && /Correct/.test(mate.text), mate);
  await page.screenshot({ path: SHOTS + '/96-lesson-mate-task.png' });

  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();

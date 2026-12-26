const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => document.querySelector('#engineChipText').textContent); if (c.indexOf('Stockfish') >= 0) break; await sleep(400); }
  const out = await p.evaluate(async () => {
    const fens = {
      start: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      mid: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
      mate: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 5',
      mate1: '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1'
    };
    const res = {};
    for (const k of Object.keys(fens)) {
      for (const mode of ['mt140', 'mt110', 'd6']) {
        const t = performance.now();
        try {
          const opts = { fen: fens[k], skill: 20 };
          if (mode === 'd6') opts.depth = 6; else opts.movetime = mode === 'mt140' ? 140 : 110;
          const r = await VC.S.engine.search(opts);
          res[k + '/' + mode] = [Math.round(performance.now() - t), r.bestmove, r.score];
        } catch (e) { res[k + '/' + mode] = ['ERR ' + e.message, Math.round(performance.now() - t)]; }
      }
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();

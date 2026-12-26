const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => document.querySelector('#engineChipText').textContent); if (c.indexOf('Stockfish') >= 0) break; await sleep(400); }
  const out = await p.evaluate(async () => {
    const fens = [
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
      'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 4',
      'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 5 5',
      'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 5'
    ];
    const res = { movetime: [], depth8: [], depth6: [] };
    for (const f of fens.slice(0, 3)) { const t = performance.now(); const r = await VC.S.engine.search({ fen: f, movetime: 140, skill: 20 }); res.movetime.push([Math.round(performance.now() - t), r.bestmove, r.score]); }
    for (const f of fens.slice(0, 3)) { const t = performance.now(); const r = await VC.S.engine.search({ fen: f, depth: 8, skill: 20 }); res.depth8.push([Math.round(performance.now() - t), r.bestmove, r.score]); }
    for (const f of fens.slice(0, 3)) { const t = performance.now(); const r = await VC.S.engine.search({ fen: f, depth: 6, skill: 20 }); res.depth6.push([Math.round(performance.now() - t), r.bestmove, r.score]); }
    res.mateSkill0 = await VC.S.engine.search({ fen: '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1', movetime: 300, skill: 0 });
    res.matePos = await VC.S.engine.search({ fen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 5', movetime: 140, skill: 20 });
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();

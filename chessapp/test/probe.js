const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const sf = fs.readFileSync('/workspace/chessapp/vendor/stockfish.js', 'utf8');
const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<script id="sf" type="text/plain">${sf}</script>
<script>
window.LOG = [];
function log(s){ window.LOG.push(s); console.log(s); }
try {
  const t0 = performance.now();
  const src = document.getElementById('sf').textContent;
  const blob = new Blob([src], {type:'text/javascript'});
  const url = URL.createObjectURL(blob);
  const w = new Worker(url);
  window.__w = w;
  w.onmessage = (e) => {
    const d = e.data;
    const line = typeof d === 'string' ? d : JSON.stringify(d);
    if (line.indexOf('bestmove') >= 0) log('BESTMOVE ' + Math.round(performance.now()-t0) + 'ms :: ' + line);
    else if (line === 'uciok') log('UCIOK ' + Math.round(performance.now()-t0) + 'ms');
    else if (line === 'readyok') log('READYOK ' + Math.round(performance.now()-t0) + 'ms');
    else if (line.indexOf('option name Skill') >= 0) log('OPT ' + line);
    else if (line.indexOf('id name') >= 0) log('ID ' + line);
  };
  w.onerror = (e) => log('WORKER_ERROR ' + (e.message||e));
  w.postMessage('uci');
  w.postMessage('isready');
  setTimeout(()=>{ w.postMessage('setoption name Skill Level value 20'); w.postMessage('position startpos moves e2e4 e7e5 g1f3'); w.postMessage('go movetime 300'); }, 500);
  setTimeout(()=>{ const t=performance.now(); window.__t2=t; w.postMessage('position fen 7k/R7/6K1/8/8/8/8/8 w - - 0 1'); w.postMessage('go depth 8'); }, 2500);
} catch(err){ log('THROW ' + err.message); }
</script></body></html>`;
const probePath = '/workspace/chessapp/test/probe.html';
fs.writeFileSync(probePath, html);
(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'shell',
    args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files']
  });
  const page = await browser.newPage();
  page.on('console', m => console.log('[console]', m.text()));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  const t = Date.now();
  await page.goto('file://' + probePath, {waitUntil: 'load'});
  await new Promise(r => setTimeout(r, 9000));
  const log = await page.evaluate(() => window.LOG);
  console.log('--- collected ---');
  log.forEach(l => console.log(l));
  console.log('total wall', Date.now() - t);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });

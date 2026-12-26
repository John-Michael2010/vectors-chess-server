const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files'] });
  const p = await b.newPage();
  await p.goto('file:///workspace/chessapp/dist/index.html', { waitUntil: 'load' });
  await sleep(2000);
  const opts = await p.evaluate(() => new Promise(res => {
    const src = document.getElementById('sf-src').textContent;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const lines = [];
    w.onmessage = e => {
      const d = typeof e.data === 'string' ? e.data : '';
      if (d.indexOf('option name') === 0) lines.push(d);
      if (d === 'uciok') { res(lines); w.terminate(); }
    };
    w.postMessage('uci');
  }));
  console.log(opts.join('\n'));
  await b.close();
})();

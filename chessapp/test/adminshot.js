
const puppeteer = require('puppeteer-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 8930;
const BASE = 'http://127.0.0.1:' + PORT;
(async () => {
  fs.copyFileSync('/workspace/chessapp/dist/index.html', '/workspace/chess-server/public/index.html');
  const env = Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: '/tmp/adminshot-' + Date.now() + '.db', ADMIN_SECRET: 'shot-secret' });
  const srv = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + '/api/health'); if (r.ok) break; } catch (e) {} await sleep(200); }
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] });
  const p = await (await b.createBrowserContext()).newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.goto(BASE + '/', { waitUntil: 'load' });
  await sleep(1500);
  if (await p.evaluate(() => !document.querySelector('#auth').hidden)) { await p.click('#authSkip'); await sleep(400); }
  await p.evaluate(() => VC.setScreen('online'));
  await sleep(1200);
  await p.type('#onName', 'JohnMichael');
  await p.type('#onHandle', 'jmichael9479@gmail.com');
  await p.type('#onPass', 'a good password');
  await p.evaluate(() => document.querySelector('#onSignup').click());
  await sleep(2500);
  await p.screenshot({ path: '/workspace/chessapp/shots/C0-account-before-admin.png' });
  await p.evaluate(async () => {
    const r = await VC.Online.api('/api/auth/admin-claim', 'POST', { secret: 'shot-secret' });
    VC.Online.me = r.user; VC.Online.signedIn(r.user);
  });
  await sleep(2000);
  await p.evaluate(() => VC.setScreen('online'));
  await sleep(800);
  await p.screenshot({ path: '/workspace/chessapp/shots/C1-account-after-admin.png' });
  await b.close(); srv.kill(); process.exit(0);
})();

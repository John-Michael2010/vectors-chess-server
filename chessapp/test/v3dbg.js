const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = 'http://127.0.0.1:8155';
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
  const mk = async () => {
    const p = await browser.newPage();
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    p.on('pageerror', e => console.log('[pageerror]', e.message));
    await p.goto(SITE + '/', { waitUntil: 'load' });
    await sleep(800);
    return p;
  };
  const stamp = Date.now().toString(36).slice(-4);
  const boot = async (handle) => {
    const p = await mk();
    await p.type('#authName', handle); await p.type('#authPin', '1234');
    await p.evaluate(() => document.querySelector('#authCreate').click());
    await sleep(600);
    await p.evaluate(() => VC.setScreen('online'));
    await sleep(300);
    await p.type('#onHandle', handle + stamp); await p.type('#onPass', 'password ' + handle);
    await p.evaluate(() => document.querySelector('#onSignup').click());
    await sleep(1200);
    return p;
  };
  const P1 = await boot('alice');
  const P2 = await boot('bob');
  await P1.evaluate(() => document.querySelector('#onChallenge').click());
  await sleep(1000);
  const code = await P1.evaluate(() => document.querySelector('#onCode').textContent);
  console.log('code', code);

  await P2.evaluate(() => { document.querySelector('#onJoinCode').click(); });
  await sleep(200);
  await P2.evaluate((c) => { document.querySelector('#onJoinInput').value = c; document.querySelector('#onJoinGo').click(); }, code);
  await sleep(1500);
  const ui = await P2.evaluate(() => ({
    gameHidden: document.querySelector('#onlineGame').hidden,
    toast: document.querySelector('#toast').textContent,
    toastHidden: document.querySelector('#toast').hidden,
    online: !!VC.Online.game
  }));
  console.log('P2 ui after join:', JSON.stringify(ui));
  const ui1 = await P1.evaluate(() => ({ gameHidden: document.querySelector('#onlineGame').hidden, online: !!VC.Online.game }));
  console.log('P1 ui:', JSON.stringify(ui1));
  await browser.close();
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });

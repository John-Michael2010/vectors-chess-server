const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = '/workspace/chessapp/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = 'file:///workspace/chessapp/dist/index.html';

const scenarios = {
  normal: null,
  'storage-blocked': () => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('localStorage is blocked', 'SecurityError'); }
    });
  },
  'no-getrandomvalues': () => {
    try { crypto.getRandomValues = function () { throw new Error('getRandomValues blocked'); }; } catch (e) {}
  },
  'no-subtle': () => {
    try { Object.defineProperty(window.crypto, 'subtle', { get() { return undefined; } }); } catch (e) {}
  }
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files'] });
  for (const [name, patch] of Object.entries(scenarios)) {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (patch) await page.evaluateOnNewDocument(patch);
    await page.goto(URL, { waitUntil: 'load' });
    await sleep(1200);
    const before = await page.evaluate(() => ({ authShown: !document.querySelector('#auth').hidden }));
    await page.type('#authName', 'John');
    await page.type('#authPin', '1234');
    await page.evaluate(() => document.querySelector('#authCreate').click());
    await sleep(1200);
    const after = await page.evaluate(() => ({
      authHidden: document.querySelector('#auth').hidden,
      err: document.querySelector('#authErr').textContent,
      profile: VC.Profiles.current() ? VC.Profiles.current().name : null,
      stored: (function () { try { return localStorage.getItem('vc.profiles.v1'); } catch (e) { return 'THROWS: ' + e.name; } })(),
      toast: document.querySelector('#toast').textContent
    }));
    console.log('== ' + name + ' ==');
    console.log('   authShown initially:', before.authShown, '| after create:', JSON.stringify(after));
    console.log('   errors:', errs.length ? JSON.stringify(errs.slice(0, 3)) : 'none');
    if (name === 'storage-blocked') await page.screenshot({ path: OUT + '/70-signup-storage-blocked.png' });
    if (name === 'normal') await page.screenshot({ path: OUT + '/71-signup-normal.png' });
    await page.close();
  }
  await browser.close();
})();

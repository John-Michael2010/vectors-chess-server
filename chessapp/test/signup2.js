const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = 'file:///workspace/chessapp/dist/index.html';
const scenarios = {
  normal: null,
  'storage-blocked': () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); },
  'no-getrandomvalues': () => { try { crypto.getRandomValues = function () { throw new Error('getRandomValues blocked'); }; } catch (e) {} },
  'no-subtle': () => { try { Object.defineProperty(window.crypto, 'subtle', { get() { return undefined; } }); } catch (e) {} },
  'no-crypto-at-all': () => { try { Object.defineProperty(window, 'crypto', { get() { return undefined; } }); } catch (e) {} }
};
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--allow-file-access-from-files'] });
  for (const [name, patch] of Object.entries(scenarios)) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (patch) await page.evaluateOnNewDocument(patch);
    await page.goto(URL, { waitUntil: 'load' });
    await sleep(1000);
    await page.type('#authName', 'John');
    await page.type('#authPin', '1234');
    await page.evaluate(() => document.querySelector('#authCreate').click());
    await sleep(1500);
    const after = await page.evaluate(() => ({
      authHidden: document.querySelector('#auth').hidden,
      err: document.querySelector('#authErr').textContent,
      profile: VC.Profiles.current() ? VC.Profiles.current().name : null,
      profilesListed: VC.Profiles.list().length,
      toast: document.querySelector('#toast').textContent
    }));
    console.log(name.padEnd(20), JSON.stringify(after), errs.length ? '| ERR ' + errs[0].slice(0, 70) : '');
    await ctx.close();
  }
  await browser.close();
})();

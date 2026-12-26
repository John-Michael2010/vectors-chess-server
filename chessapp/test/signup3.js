const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = 'file:///workspace/chessapp/dist/index.html';
const SHOTS = '/workspace/chessapp/shots';
const blockStorage = () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); };
const blockRand = () => { try { crypto.getRandomValues = function () { throw new Error('getRandomValues blocked'); }; } catch (e) {} };

async function open(browser, patch) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  if (patch) await page.evaluateOnNewDocument(patch);
  await page.goto(URL, { waitUntil: 'load' });
  await sleep(1200);
  return { ctx, page, errs };
}
const state = page => page.evaluate(() => ({
  authHidden: document.querySelector('#auth').hidden,
  warnShown: !document.querySelector('#authStorageWarn').hidden,
  err: (document.querySelector('#authErr').textContent + ' | ' + document.querySelector('#authErr2').textContent),
  profile: VC.Profiles.current() ? VC.Profiles.current().name : null,
  listed: VC.Profiles.list().length,
  persistent: VC.store.persistent,
  toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent,
  errBar: document.getElementById('vcErrBar') && !document.getElementById('vcErrBar').hidden ? document.getElementById('vcErrText').textContent : ''
}));
async function create(page, name, pin) {
  await page.type('#authName', name);
  await page.type('#authPin', pin);
  await page.evaluate(() => document.querySelector('#authCreate').click());
  await sleep(1600);
}
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--allow-file-access-from-files'] });
  const log = (...a) => console.log(...a);

  // A: storage blocked
  let s = await open(browser, blockStorage);
  await s.page.screenshot({ path: SHOTS + '/72-signup-storage-blocked-form.png' });
  log('A before ', JSON.stringify(await state(s.page)));
  await create(s.page, 'John', '1234');
  log('A after  ', JSON.stringify(await state(s.page)));
  await s.page.screenshot({ path: SHOTS + '/73-signup-storage-blocked-created.png' });
  await s.page.reload({ waitUntil: 'load' }); await sleep(1200);
  log('A reload ', JSON.stringify(await state(s.page)), s.errs.length ? 'ERR ' + s.errs[0].slice(0, 80) : '');
  await s.ctx.close();

  // B: getRandomValues blocked
  s = await open(browser, blockRand);
  await create(s.page, 'John', '1234');
  log('B rand   ', JSON.stringify(await state(s.page)), s.errs.length ? 'ERR ' + s.errs[0].slice(0, 80) : '');
  await s.ctx.close();

  // C: normal, persistence across reload, wrong-PIN error state
  s = await open(browser, null);
  await create(s.page, 'John', '1234');
  log('C after  ', JSON.stringify(await state(s.page)));
  await s.page.reload({ waitUntil: 'load' }); await sleep(1200);
  log('C reload ', JSON.stringify(await state(s.page)));
  await s.page.evaluate(() => VC.setScreen('players'));
  await sleep(300);
  await s.page.evaluate(() => document.querySelector('#signOutLink').click());
  await sleep(1500);
  await s.page.evaluate(() => { document.querySelector('.authRow').click(); });
  await sleep(400);
  await s.page.type('#authPin2', '9999');
  await s.page.evaluate(() => document.querySelector('#authGo').click());
  await sleep(900);
  log('C wrong  ', JSON.stringify(await state(s.page)));
  await s.page.screenshot({ path: SHOTS + '/74-signin-wrong-pin.png' });
  await s.ctx.close();

  // D: online tab with no server, from file://
  s = await open(browser, null);
  await create(s.page, 'John', '1234');
  await s.page.evaluate(() => VC.setScreen('online'));
  await sleep(700);
  const online = await s.page.evaluate(() => ({
    state: document.querySelector('#srvState').textContent,
    note: document.querySelector('#srvNote').textContent,
    warn: document.querySelector('#onServerWarn').hidden ? '' : document.querySelector('#onServerWarn').textContent
  }));
  log('D online ', JSON.stringify(online));
  await s.page.screenshot({ path: SHOTS + '/75-online-no-server.png' });
  await s.page.type('#onHandle', 'johnny');
  await s.page.type('#onPass', 'hunter22');
  await s.page.evaluate(() => document.querySelector('#onSignup').click());
  await sleep(1200);
  log('D submit ', JSON.stringify(await s.page.evaluate(() => ({ err: document.querySelector('#onErr').textContent }))));
  await s.page.screenshot({ path: SHOTS + '/76-online-no-server-submit.png' });
  await s.ctx.close();
  await browser.close();
})();

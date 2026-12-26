// Stage 10: guest accounts, claim, email+password, providers, and the full
// OAuth 2.0 code flow against a local stub provider (so it is really exercised
// without needing a Google app). Starts its own server and stub.
import { spawn } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PORT = 8171, STUB = 8172;
const BASE = 'http://127.0.0.1:' + PORT;
const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const REDIRECT = BASE + '/api/auth/oauth/google/callback';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };

/* ---------- stub OAuth provider ---------- */
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'test-key-1', alg: 'RS256', use: 'sig' });
let mode = 'ok';
let lastAuthorize = null;
let stubEmail = 'john.oauth@example.com';

function sign(payload) {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), mode === 'badsig' ? crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey : privateKey);
  return h + '.' + p + '.' + sig.toString('base64url');
}

const stub = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:' + STUB);
  if (url.pathname === '/authorize') {
    lastAuthorize = Object.fromEntries(url.searchParams);
    stubEmail = url.searchParams.get('email') || 'john.oauth@example.com';
    res.writeHead(302, { location: url.searchParams.get('redirect_uri') + '?code=' + encodeURIComponent(url.searchParams.get('state')) + '&state=' + encodeURIComponent(url.searchParams.get('state')) });
    return res.end();
  }
  if (url.pathname === '/token') {
    let body = '';
    req.on('data', (c) => body += c);
    req.on('end', () => {
      const form = new URLSearchParams(body);
      const idToken = sign({ iss: 'https://accounts.google.com', aud: form.get('client_id'), sub: 'sub-' + stubEmail, email: stubEmail, email_verified: true, name: 'John Michael', exp: Math.floor(Date.now() / 1000) + 600 });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ access_token: 'stub-access', token_type: 'Bearer', id_token: idToken, expires_in: 3600 }));
    });
    return;
  }
  if (url.pathname === '/jwks') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ keys: [jwk] }));
  }
  if (url.pathname === '/me') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ id: 'fb-1', name: 'John Fb', email: 'john.fb@example.com' }));
  }
  res.writeHead(404); res.end('nope');
});

/* ---------- server under test ---------- */
const env = Object.assign({}, process.env, {
  PORT: String(PORT),
  DB_FILE: '/tmp/stage10-' + Date.now() + '.db',
  GOOGLE_CLIENT_ID: CLIENT_ID,
  GOOGLE_CLIENT_SECRET: 'test-secret',
  GOOGLE_REDIRECT_URI: REDIRECT,
  GOOGLE_AUTH_URL: 'http://127.0.0.1:' + STUB + '/authorize',
  GOOGLE_TOKEN_URL: 'http://127.0.0.1:' + STUB + '/token',
  GOOGLE_JWKS_URL: 'http://127.0.0.1:' + STUB + '/jwks',
  MODS: ''
});
delete env.FACEBOOK_CLIENT_ID; delete env.FACEBOOK_CLIENT_SECRET; delete env.FACEBOOK_REDIRECT_URI;

const srv = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = '';
srv.stdout.on('data', (d) => srvLog += d);
srv.stderr.on('data', (d) => srvLog += d);

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + '/api/health'); if (r.ok) return true; } catch (e) {}
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}
function jar() { return { cookie: '', token: '' }; }
async function call(j, method, path, body, opts) {
  const headers = { 'content-type': 'application/json' };
  if (j.cookie) headers.cookie = j.cookie;
  if (j.token) headers.authorization = 'Bearer ' + j.token;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: (opts && opts.redirect) || 'follow' });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set && set.length) j.cookie = set.map((c) => c.split(';')[0]).join('; ');
  let json = null; try { json = await res.json(); } catch (e) {}
  return { status: res.status, json, res, location: res.headers.get('location') };
}

await new Promise((r) => stub.listen(STUB, '127.0.0.1', r));
const up = await waitUp();
ok('server started with stub OAuth config', up, srvLog.slice(-400));
if (!up) { stub.close(); srv.kill(); process.exit(1); }

/* ---------- providers ---------- */
let p = await call(jar(), 'GET', '/api/auth/providers');
const google = (p.json.providers || []).find((x) => x.id === 'google');
const facebook = (p.json.providers || []).find((x) => x.id === 'facebook');
ok('providers lists google and facebook', !!google && !!facebook, p.json);
ok('google is enabled when its three values are set', google && google.enabled === true && google.reason === null, google);
ok('facebook is disabled with a plain reason', facebook && facebook.enabled === false && /Meta developer app/.test(facebook.reason || ''), facebook);

/* ---------- guest ---------- */
const g = jar();
const guest = await call(g, 'POST', '/api/auth/guest');
ok('guest account created (201)', guest.status === 201 && guest.json.user.isGuest === true, guest.json);
ok('guest gets a token back', typeof guest.json.token === 'string' && guest.json.token.length > 20, guest.json && guest.json.token);
ok('guest handle looks like Guest1234', /^Guest\d{4}$/.test(guest.json.user.handle), guest.json.user.handle);
g.token = guest.json.token;
const guestMe = await call({ cookie: '', token: g.token }, 'GET', '/api/me');
ok('bearer token alone authenticates (no cookie)', guestMe.status === 200 && guestMe.json.user.id === guest.json.user.id, guestMe.json);
const guestSession = await call({ cookie: '', token: g.token }, 'GET', '/api/auth/session');
ok('session endpoint restores a stored token', guestSession.status === 200 && guestSession.json.user.handle === guest.json.user.handle, guestSession.json);
ok('guest has no password and no email yet', guest.json.user.hasPassword === false && guest.json.user.email === null, guest.json.user);

const g2 = jar();
const guest2 = await call(g2, 'POST', '/api/auth/guest');
ok('second guest gets a different handle', guest2.json.user.handle !== guest.json.user.handle, [guest.json.user.handle, guest2.json.user.handle]);

/* ---------- claim ---------- */
const claimEmail = 'claim' + Date.now().toString(36) + '@example.com';
const claimed = await call({ cookie: '', token: g.token }, 'POST', '/api/auth/claim', { email: claimEmail, password: 'a good password' });
ok('guest can claim with email + password', claimed.status === 200 && claimed.json.user.email === claimEmail && claimed.json.user.hasPassword === true, claimed.json);
ok('claim keeps the same account id', claimed.json.user.id === guest.json.user.id, [claimed.json.user.id, guest.json.user.id]);
ok('claimed account is no longer a guest', claimed.json.user.isGuest === false, claimed.json.user);

const claimAgain = await call({ cookie: '', token: g.token }, 'POST', '/api/auth/claim', { email: 'other@example.com', password: 'another password' });
ok('claim is idempotent on the same account (200)', claimAgain.status === 200 && claimAgain.json.user.email === 'other@example.com', claimAgain.json);

/* ---------- email + password ---------- */
const e = 'player' + Date.now().toString(36) + '@example.com';
const su = await call(jar(), 'POST', '/api/auth/signup', { email: e, password: 'a good password' });
ok('sign up with email + password (201)', su.status === 201 && su.json.user.email === e, su.json);
ok('email signup derives a handle', /^[A-Za-z0-9_]{3,20}$/.test(su.json.user.handle), su.json.user.handle);
const dupMail = await call(jar(), 'POST', '/api/auth/signup', { email: e.toUpperCase(), password: 'a good password' });
ok('duplicate email refused (409)', dupMail.status === 409, dupMail.json);
const badMail = await call(jar(), 'POST', '/api/auth/signup', { email: 'not-an-email', password: 'a good password' });
ok('bad email refused (400)', badMail.status === 400, badMail.json);
const si = await call(jar(), 'POST', '/api/auth/signin', { email: e, password: 'a good password' });
ok('sign in with email + password', si.status === 200 && si.json.user.id === su.json.user.id, si.json);
ok('sign in returns a token too', typeof si.json.token === 'string', si.json && si.json.token);
const siBad = await call(jar(), 'POST', '/api/auth/signin', { email: e, password: 'wrong password' });
ok('wrong email password refused (401)', siBad.status === 401, siBad.json);

/* ---------- OAuth: unconfigured provider ---------- */
const fbStart = await call(jar(), 'GET', '/api/auth/oauth/facebook/start', null, { redirect: 'manual' });
ok('facebook start refused with a reason (503)', fbStart.status === 503 && /not configured/.test((fbStart.json && fbStart.json.error) || ''), fbStart.json);

/* ---------- OAuth: full code flow ---------- */
async function oauthRun(next) {
  const start = await fetch(BASE + '/api/auth/oauth/google/start?next=' + encodeURIComponent(next || '/'), { redirect: 'manual' });
  if (start.status !== 302) return { step: 'start', status: start.status };
  const authorizeUrl = start.headers.get('location');
  const auth = await fetch(authorizeUrl, { redirect: 'manual' });
  if (auth.status !== 302) return { step: 'authorize', status: auth.status };
  const cb = await fetch(auth.headers.get('location'), { redirect: 'manual' });
  return { step: 'callback', status: cb.status, location: cb.headers.get('location'), authorizeUrl };
}
const run1 = await oauthRun('/');
ok('google start redirects to the provider with client_id, redirect_uri and state', run1.step === 'callback' && /client_id=/.test(run1.authorizeUrl) && /state=/.test(run1.authorizeUrl) && /redirect_uri=/.test(run1.authorizeUrl), run1);
ok('callback redirects back into the app with a token', run1.status === 302 && /#token=/.test(run1.location || '') && /signedin=/.test(run1.location || ''), run1);
const oauthToken = decodeURIComponent((run1.location || '').split('token=')[1].split('&')[0]);
const oauthMe = await call({ cookie: '', token: oauthToken }, 'GET', '/api/auth/session');
ok('the OAuth token is a working session', oauthMe.status === 200 && oauthMe.json.user.email === 'john.oauth@example.com', oauthMe.json);
const oauthUserId = oauthMe.json.user.id;
ok('OAuth account is not a guest and has no password', oauthMe.json.user.isGuest === false && oauthMe.json.user.hasPassword === false, oauthMe.json.user);

const run2 = await oauthRun('/');
const oauthToken2 = decodeURIComponent((run2.location || '').split('token=')[1].split('&')[0]);
const oauthMe2 = await call({ cookie: '', token: oauthToken2 }, 'GET', '/api/auth/session');
ok('signing in with the same Google identity reuses the account (no duplicate)', oauthMe2.json.user.id === oauthUserId, [oauthMe2.json.user.id, oauthUserId]);

/* link by email: an existing email+password account is the same person */
const linkEmail = 'linked' + Date.now().toString(36) + '@example.com';
const linkUser = await call(jar(), 'POST', '/api/auth/signup', { email: linkEmail, password: 'a good password' });
ok('prepared an email account to be linked', linkUser.status === 201, linkUser.json);
// the stub echoes the email given on the authorize call, so this round is the
// same Google identity but with an email that already has a password account
const linkRun = await (async () => {
  const start = await fetch(BASE + '/api/auth/oauth/google/start?next=/', { redirect: 'manual' });
  const authorizeUrl = start.headers.get('location');
  const auth = await fetch(authorizeUrl + '&email=' + encodeURIComponent(linkEmail), { redirect: 'manual' });
  const cb = await fetch(auth.headers.get('location'), { redirect: 'manual' });
  return cb;
})();
ok('linking round returns to the app', linkRun.status === 302, linkRun.status);
const linkToken = decodeURIComponent((linkRun.headers.get('location') || '').split('token=')[1].split('&')[0]);
const linkMe = await call({ cookie: '', token: linkToken }, 'GET', '/api/auth/session');
ok('google identity with an existing email lands on that same account', linkMe.json.user.id === linkUser.json.user.id, [linkMe.json && linkMe.json.user && linkMe.json.user.id, linkUser.json.user.id]);

/* ---------- OAuth failure paths ---------- */
const badState = await fetch(BASE + '/api/auth/oauth/google/callback?code=x&state=not-a-real-state', { redirect: 'manual' });
ok('unknown state is refused (400)', badState.status === 400, badState.status);

mode = 'badsig';
const badRun = await oauthRun('/');
ok('a forged id_token is refused (400, no token handed out)', badRun.status === 400 && !/token=/.test(badRun.location || ''), badRun);
mode = 'ok';

/* ---------- sign out kills the token ---------- */
const out = await call({ cookie: '', token: oauthToken }, 'POST', '/api/auth/signout');
ok('sign out accepted', out.status === 200, out.json);
const afterOut = await call({ cookie: '', token: oauthToken }, 'GET', '/api/auth/session');
ok('token stops working after sign out (401)', afterOut.status === 401, afterOut.status);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) console.log('--- server log tail ---\n' + srvLog.slice(-1500));
srv.kill();
stub.close();
process.exit(fail ? 1 : 0);

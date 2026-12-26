// The admin hole is closed: no registration can produce an admin, whatever the
// email or display name. Admin comes from ADMIN_SECRET (plus ADMIN_EMAIL when set).
import { spawn } from 'node:child_process';
const results = [];
const ok = (name, cond, extra) => { results.push(cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SECRET = 'a-long-random-admin-secret';
const ADMIN_EMAIL = 'jmichael9479@gmail.com';

function startServer(port, extra, tag) {
  const env = Object.assign({}, process.env, { PORT: String(port), DB_FILE: '/tmp/sec-' + tag + '-' + Date.now() + '.db' }, extra);
  delete env.MODS;
  const p = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore', 'pipe', 'pipe'] });
  p.log = '';
  p.stdout.on('data', (d) => p.log += d);
  p.stderr.on('data', (d) => p.log += d);
  return p;
}
async function waitUp(base) {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base + '/api/health'); if (r.ok) return true; } catch (e) {} await sleep(200); }
  return false;
}
function jar() { return { cookie: '', token: '' }; }
async function call(base, j, method, path, body) {
  const headers = { 'content-type': 'application/json' };
  if (j.cookie) headers.cookie = j.cookie;
  if (j.token) headers.authorization = 'Bearer ' + j.token;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set && set.length) j.cookie = set.map((c) => c.split(';')[0]).join('; ');
  let json = null; try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}

const P1 = 8800 + Math.floor(Math.random() * 100);
const P2 = P1 + 100;
const P3 = P1 + 200;
const A = startServer(P1, { ADMIN_SECRET: SECRET, ADMIN_EMAIL: ADMIN_EMAIL }, 'a');
const B = startServer(P2, {}, 'b');           /* no secret configured at all */
const upA = await waitUp('http://127.0.0.1:' + P1);
const upB = await waitUp('http://127.0.0.1:' + P2);
ok('two servers up', upA && upB, { a: A.log.slice(-200), b: B.log.slice(-200) });
if (!upA || !upB) { A.kill(); B.kill(); process.exit(1); }

const base = 'http://127.0.0.1:' + P1;

/* 1. the exact attack: same local part, a domain the attacker owns */
const attacker = jar();
const a1 = await call(base, attacker, 'POST', '/api/auth/signup', { email: 'jmichael9479@attacker-owned.example', password: 'a good password' });
ok('a matching local part on another domain registers as a player', a1.status === 201 && a1.json.user.role === 'player', a1.json && a1.json.user);

/* 2. the real admin address, but without the secret */
const noSecret = jar();
const a2 = await call(base, noSecret, 'POST', '/api/auth/signup', { email: ADMIN_EMAIL, password: 'a good password', handle: 'RealJohn' });
ok('the admin address alone registers as a player', a2.status === 201 && a2.json.user.role === 'player', a2.json && a2.json.user);
ok('a second account with the same local part gets a numbered name, not a refusal',
  a1.json.user.handle !== a2.json.user.handle && /^jmichael9479\d*$/.test(a1.json.user.handle), { a1: a1.json.user.handle, a2: a2.json.user.handle });

/* 3. a display name that looks like an admin name */
const named = jar();
const a3 = await call(base, named, 'POST', '/api/auth/signup', { email: 'x' + Date.now() + '@example.com', password: 'a good password', handle: 'admin' });
ok('a display name like "admin" is still a player', a3.status === 201 && a3.json.user.role === 'player', a3.json && a3.json.user);

/* 4. guests are players */
const g = jar();
const a4 = await call(base, g, 'POST', '/api/auth/guest');
ok('a guest account is a player', a4.status === 201 && a4.json.user.role === 'player', a4.json && a4.json.user);

/* 5. wrong secret from the right address */
const wrong = await call(base, noSecret, 'POST', '/api/auth/admin-claim', { secret: 'not-the-secret' });
ok('a wrong secret is refused (403)', wrong.status === 403, wrong.json);

/* 6. right secret from the wrong address */
const wrongAddr = await call(base, attacker, 'POST', '/api/auth/admin-claim', { secret: SECRET });
ok('the right secret from another address is refused (403)', wrongAddr.status === 403, wrongAddr.json);

/* 7. nothing changed for either of them */
const stillPlayer = await call(base, attacker, 'GET', '/api/auth/session');
ok('the attacker is still a player after trying', stillPlayer.json.user.role === 'player', stillPlayer.json.user);

/* 8. the real account with the secret becomes admin */
const claim = await call(base, noSecret, 'POST', '/api/auth/admin-claim', { secret: SECRET });
ok('the admin address with the secret becomes admin', claim.status === 200 && claim.json.user.role === 'admin', claim.json && claim.json.user);
const adminPanel = await call(base, noSecret, 'GET', '/api/admin/users');
ok('the admin panel opens for that account', adminPanel.status === 200, adminPanel.status);

/* 9. the secret can be given at sign-up too, and only with the pinned address */
const signupSecret = jar();
const a9 = await call(base, signupSecret, 'POST', '/api/auth/signup', { email: 'jmichael9479@another-domain.example', password: 'a good password', handle: 'AnotherJohn', adminSecret: SECRET });
ok('the secret at sign-up from another address does not make an admin', a9.status === 201 && a9.json.user.role === 'player', a9.json && a9.json.user);

/* 10. an admin can still promote someone (the normal, in-app path) */
const promote = await call(base, noSecret, 'POST', '/api/admin/users/' + a1.json.user.id + '/role', { role: 'moderator' });
ok('an admin can still give another account a role', promote.status === 200 && promote.json.user.role === 'moderator', promote.json && promote.json.user);
const modQueue = await call(base, attacker, 'GET', '/api/mod/reports');
ok('that moderator can open the queue (role, not a name)', modQueue.status === 200, modQueue.status);

/* 11. no secret configured: there is no way to become admin */
const b = 'http://127.0.0.1:' + P2;
const nb = jar();
const b1 = await call(b, nb, 'POST', '/api/auth/signup', { email: ADMIN_EMAIL, password: 'a good password' });
ok('with no ADMIN_SECRET, even the admin address is a player', b1.status === 201 && b1.json.user.role === 'player', b1.json && b1.json.user);
const b2 = await call(b, nb, 'POST', '/api/auth/admin-claim', { secret: '' });
ok('with no ADMIN_SECRET, claiming says so (400)', b2.status === 400 && /no ADMIN_SECRET/.test(b2.json.error), b2.json);
const b3 = await call(b, nb, 'GET', '/api/admin/users');
ok('with no ADMIN_SECRET, the admin panel stays shut (403)', b3.status === 403, b3.status);
const b4 = await call(b, nb, 'GET', '/api/mod/integrity');
ok('with no ADMIN_SECRET, the integrity queue stays shut (403)', b4.status === 403, b4.status);

/* 12. an old MODS value does nothing any more */
const C = startServer(P3, { MODS: 'jmichael9479,judge' }, 'c');
await waitUp('http://127.0.0.1:' + P3);
const cj = jar();
const c1 = await call('http://127.0.0.1:' + P3, cj, 'POST', '/api/auth/signup', { email: 'jmichael9479@evil.example', password: 'a good password', handle: 'judge' });
ok('a leftover MODS entry grants nothing', c1.status === 201 && c1.json.user.role === 'player', c1.json && c1.json.user);

A.kill(); B.kill(); C.kill();
const failed = results.filter((r) => !r).length;
console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

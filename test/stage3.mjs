const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + JSON.stringify(x) : '')); } };
function jar() { return { cookie: '' }; }
async function call(j, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: Object.assign({ 'content-type': 'application/json' }, j.cookie ? { cookie: j.cookie } : {}), body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set.length) j.cookie = set.map(c => c.split(';')[0]).join('; ');
  let json = null; try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}
const j = jar();
const stamp = Date.now().toString(36);
await call(j, 'POST', '/api/auth/signup', { handle: 'carol_' + stamp, password: 'carol password' });
const g = await call(j, 'POST', '/api/games/bot', { level: 'l3' });
ok('bot game created and playing', g.status === 201 && g.json.game.mode === 'bot' && g.json.game.status === 'playing', g);
const gid = g.json.game.id;
const m1 = await call(j, 'POST', `/api/games/${gid}/move`, { from: 'e2', to: 'e4' });
ok('server played the bot reply', m1.status === 200 && m1.json.game.moves.length === 2, m1.json && m1.json.game && m1.json.game.moves);
ok('bot move is legal, black side', m1.json.game.moves[1].side === 'b' && !!m1.json.game.moves[1].san, m1.json.game.moves[1]);
const bad = await call(j, 'POST', `/api/games/${gid}/move`, { from: 'e4', to: 'e8' });
ok('illegal move refused in bot game', bad.status === 400, bad);
const m2 = await call(j, 'POST', `/api/games/${gid}/move`, { from: 'g1', to: 'f3' });
ok('second exchange works', m2.status === 200 && m2.json.game.moves.length === 4, m2.json.game.moves.length);
console.log('\nbot line: ' + m2.json.game.moves.map(m => m.san).join(' '));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

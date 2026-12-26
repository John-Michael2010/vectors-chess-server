import WebSocket from 'ws';
const BASE = process.env.BASE || 'http://127.0.0.1:8099';
const WSB = BASE.replace('http', 'ws') + '/ws';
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
function connect(j) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WSB, { headers: { cookie: j.cookie } });
    ws.inbox = []; ws.waiters = [];
    ws.on('message', d => {
      const m = JSON.parse(String(d));
      const i = ws.waiters.findIndex(w => w.match(m));
      if (i >= 0) { const w = ws.waiters.splice(i, 1)[0]; clearTimeout(w.t); w.resolve(m); }
      else ws.inbox.push(m);
    });
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });
}
function waitFor(ws, match, ms = 6000) {
  const i = ws.inbox.findIndex(match);
  if (i >= 0) return Promise.resolve(ws.inbox.splice(i, 1)[0]);
  return new Promise((resolve, reject) => {
    const w = { match, resolve };
    w.t = setTimeout(() => reject(new Error('timeout waiting for message')), ms);
    ws.waiters.push(w);
  });
}
const stamp = Date.now().toString(36);
const A = { handle: 'alice_' + stamp, password: 'alice password 1' };
const B = { handle: 'bob_' + stamp, password: 'bob password 2' };
const ja = jar(), jb = jar();
const sa = await call(ja, 'POST', '/api/auth/signup', A);
const sb = await call(jb, 'POST', '/api/auth/signup', B);
ok('two accounts created', sa.status === 201 && sb.status === 201, [sa.status, sb.status]);
const created = await call(ja, 'POST', '/api/games', { clockMs: 180000, incrementMs: 1000 });
ok('alice opens a game', created.status === 201 && created.json.game.status === 'waiting', created);
const gid = created.json.game.id;
const joined = await call(jb, 'POST', `/api/games/${gid}/join`);
ok('bob joins, game is playing', joined.status === 200 && joined.json.game.status === 'playing' && !!joined.json.game.blackId, joined);
const wsa = await connect(ja), wsb = await connect(jb);
const helloA = await waitFor(wsa, m => m.type === 'hello');
ok('alice socket authenticated', helloA.user.handle === A.handle, helloA);
const helloB = await waitFor(wsb, m => m.type === 'hello');
ok('bob socket authenticated', helloB.user.handle === B.handle, helloB);
const outOfTurn = await call(jb, 'POST', `/api/games/${gid}/move`, { from: 'e7', to: 'e5' });
ok('black cannot move on white turn', outOfTurn.status === 400 && /not your turn/.test(outOfTurn.json.error), outOfTurn);
wsa.send(JSON.stringify({ type: 'move', gameId: gid, from: 'f2', to: 'f3' }));
const gA1 = await waitFor(wsa, m => m.type === 'game' && m.game.moves.length === 1);
const gB1 = await waitFor(wsb, m => m.type === 'game' && m.game.moves.length === 1);
ok('white move accepted, both clients see it', gA1.game.moves[0].san === 'f3' && gB1.game.moves[0].san === 'f3', [gA1.game.moves, gB1.game.moves]);
wsb.send(JSON.stringify({ type: 'move', gameId: gid, from: 'e7', to: 'e4' }));
const rej = await waitFor(wsb, m => m.type === 'rejected');
ok('illegal move rejected by the server', /illegal move/.test(rej.error), rej);
wsb.send(JSON.stringify({ type: 'move', gameId: gid, from: 'e7', to: 'e5' }));
await waitFor(wsa, m => m.type === 'game' && m.game.moves.length === 2);
wsa.send(JSON.stringify({ type: 'move', gameId: gid, from: 'g2', to: 'g4' }));
await waitFor(wsa, m => m.type === 'game' && m.game.moves.length === 3);
wsb.send(JSON.stringify({ type: 'move', gameId: gid, from: 'd8', to: 'h4' }));
const finA = await waitFor(wsa, m => m.type === 'game' && m.game.status === 'finished');
const finB = await waitFor(wsb, m => m.type === 'game' && m.game.status === 'finished');
ok('server declares checkmate', finA.game.result === '0-1' && finA.game.resultReason === 'checkmate', finA.game);
ok('both clients agree on moves and result', JSON.stringify(finA.game.moves.map(m => m.san)) === JSON.stringify(finB.game.moves.map(m => m.san)) && finA.game.result === finB.game.result, [finA.game.moves.map(m => m.san), finB.game.moves.map(m => m.san)]);
ok('same fen on both sides', finA.game.fen === finB.game.fen);
const meA = await call(ja, 'GET', '/api/me'), meB = await call(jb, 'GET', '/api/me');
ok('winner gained rating', meB.json.user.rating > 1200, meB.json.user);
ok('loser lost rating', meA.json.user.rating < 1200, meA.json.user);
const histA = await call(ja, 'GET', `/api/games/${gid}`);
ok('stored game has 4 server-timestamped moves', histA.json.game.moves.length === 4 && histA.json.game.moves.every(m => m.at && m.ms >= 0), histA.json.game.moves);
console.log('\nratings: alice ' + meA.json.user.rating + ' / bob ' + meB.json.user.rating);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

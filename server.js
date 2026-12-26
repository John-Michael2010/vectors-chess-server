'use strict';
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const http = require('http');
const db = require('./db');
const sessions = require('./sessions');
const oauth = require('./oauth');
const games = require('./games');
const botMod = require('./bot');
const bot = botMod.Bot;
const integrity = require('./integrity');
const analysis = require('./analysis');
const puzzles = require('./puzzles');
const { WebSocketServer } = require('ws');

const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SESSION_COOKIE = sessions.SESSION_COOKIE;
const SESSION_DAYS = sessions.SESSION_DAYS;
const now = () => new Date().toISOString();
const id = (p) => p + '_' + crypto.randomBytes(9).toString('base64url');
const parseCookies = sessions.parseCookies;

/* The client may be a copy opened from a file, so it is a different origin.
   Cookies still work for the hosted copy; the file copy sends a Bearer token. */
app.use(function (req, res, next) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
const ROLE_RANK = { player: 0, moderator: 1, admin: 2 };
const PLAN_LIMITS = {
  free: {
    analysesPerDay: Number(process.env.FREE_ANALYSES_PER_DAY || 3),
    puzzlesPerDay: Number(process.env.FREE_PUZZLES_PER_DAY || 20)
  },
  premium: { analysesPerDay: Infinity, puzzlesPerDay: Infinity }
};
function roleOf(u) { return ROLE_RANK[u && u.role] != null ? u.role : 'player'; }
function planOf(u) { return (u && u.plan === 'premium') ? 'premium' : 'free'; }
function requireRole(min) {
  return function (req, res, next) {
    if ((ROLE_RANK[roleOf(req.user)] || 0) < ROLE_RANK[min]) return res.status(403).json({ error: min + ' only' });
    next();
  };
}
function startOfDay() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); }
function usageToday(table, userId, column) {
  const col = column || 'at';
  return db.prepare('SELECT COUNT(*) c FROM ' + table + ' WHERE user_id = ? AND ' + col + ' >= ?').get(userId, startOfDay()).c;
}
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, handle: u.handle, rating: u.rating, ratedGames: u.rated_games, createdAt: u.created_at,
    role: roleOf(u), plan: planOf(u), puzzleRating: u.puzzle_rating || 1200,
    bannedUntil: u.banned_until || null, mutedUntil: u.muted_until || null,
    email: u.email || null, isGuest: !!u.is_guest, hasPassword: !!u.pass_hash
  };
}
function emailOk(e) { return /^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$/.test(String(e || '')); }
function uniqueHandle(base) {
  let h = String(base || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  if (h.length < 3) h = 'Player';
  let cand = h, n = 1;
  while (db.prepare('SELECT id FROM users WHERE handle_lc = ?').get(cand.toLowerCase())) { n += 1; cand = h.slice(0, 16) + n; }
  return cand;
}
/* Admin is never decided by a name or an address on its own. Registration always
   makes a player. The one bootstrap path needs ADMIN_SECRET (and, when
   ADMIN_EMAIL is set, that exact address on the account), so nobody can become
   admin by picking a clever email or display name. */
function adminSecretConfigured() { return !!String(process.env.ADMIN_SECRET || ''); }
function adminSecretOk(secret) {
  const want = String(process.env.ADMIN_SECRET || '');
  if (!want) return false;
  const got = Buffer.from(String(secret || ''));
  const ref = Buffer.from(want);
  if (got.length !== ref.length) return false;
  return crypto.timingSafeEqual(got, ref);
}
function adminEmailOk(email) {
  const want = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!want) return true;
  return String(email || '').trim().toLowerCase() === want;
}
function canBootstrapAdmin(email, secret) {
  return adminSecretConfigured() && adminSecretOk(secret) && adminEmailOk(email);
}
function handleOk(h) { return /^[A-Za-z0-9_]{3,20}$/.test(String(h || '')); }
function handleTaken(h, exceptId) {
  const row = db.prepare('SELECT id FROM users WHERE handle_lc = ?').get(String(h).toLowerCase());
  return !!(row && row.id !== exceptId);
}

function createUser(fields) {
  const handle = uniqueHandle(fields.handle);
  const uid = id('u');
  const email = fields.email ? String(fields.email).trim() : null;
  const role = 'player';   /* registration never produces an admin */
  db.prepare('INSERT INTO users (id, handle, handle_lc, email, email_lc, pass_hash, rating, rated_games, created_at, last_seen_at, role, is_guest) VALUES (?,?,?,?,?,?,1200,0,?,?,?,?)')
    .run(uid, handle, handle.toLowerCase(), email, email ? email.toLowerCase() : null,
      fields.passHash || '', now(), now(), role, fields.isGuest ? 1 : 0);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
}
const newSession = sessions.newSession;
const auth = sessions.auth;

app.get('/api/health', function (req, res) {
  res.json({ ok: true, service: 'vectors-chess-server', version: 3, at: now() });
});

/* Sign up with email + password (the normal way in), or with a handle only,
   which older clients and the tests still use. */
app.post('/api/auth/signup', function (req, res) {
  const body = req.body || {};
  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  let handle = String(body.handle || '').trim();
  if (email) {
    if (!emailOk(email)) return res.status(400).json({ error: 'that email address does not look right' });
    if (db.prepare('SELECT id FROM users WHERE email_lc = ?').get(email.toLowerCase())) {
      return res.status(409).json({ error: 'an account with that email already exists. Sign in instead.' });
    }
    if (!handle) {
      handle = email.split('@')[0].replace(/[^A-Za-z0-9_]/g, '').slice(0, 16) || 'Player';
      if (handle.length < 3) handle = 'Player';
      handle = uniqueHandle(handle);
    }
  }
  if (!handleOk(handle)) return res.status(400).json({ error: 'the display name must be 3-20 letters, numbers or _' });
  if (password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });
  if (handleTaken(handle)) return res.status(409).json({ error: 'that display name is taken. Pick another one.' });
  const u = createUser({ handle: handle, email: email || null, passHash: bcrypt.hashSync(password, 10) });
  if (body.adminSecret && canBootstrapAdmin(email, body.adminSecret)) {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(u.id);
  }
  const token = newSession(res, u.id);
  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)), token: token });
});

/* One tap: a real server account with no email and no password, so a person can
   be playing another person straight away. It keeps its rating, history and
   role, and can be claimed later with an email + password. */
app.post('/api/auth/guest', function (req, res) {
  const n = crypto.randomInt(1000, 9999);
  const u = createUser({ handle: 'Guest' + n, passHash: '', isGuest: true });
  const token = newSession(res, u.id);
  res.status(201).json({ user: publicUser(u), token: token, guest: true,
    note: 'Guest account: it lives on this server and keeps its rating until you add an email and password.' });
});

/* Turn the account you are already signed in as (guest or not) into one with an
   email and password. Same account id, so rating, history, games and role stay. */
app.post('/api/auth/claim', auth, function (req, res) {
  const body = req.body || {};
  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  if (!emailOk(email)) return res.status(400).json({ error: 'that email address does not look right' });
  if (password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });
  const taken = db.prepare('SELECT id FROM users WHERE email_lc = ?').get(email.toLowerCase());
  if (taken && taken.id !== req.user.id) return res.status(409).json({ error: 'an account with that email already exists. Sign in to it instead.' });
  db.prepare('UPDATE users SET email = ?, email_lc = ?, pass_hash = ?, is_guest = 0 WHERE id = ?')
    .run(email, email.toLowerCase(), bcrypt.hashSync(password, 10), req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)), claimed: true });
});

app.post('/api/auth/signin', function (req, res) {
  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const handle = String(body.handle || '').trim().toLowerCase();
  const password = String(body.password || '');
  const u = email
    ? db.prepare('SELECT * FROM users WHERE email_lc = ?').get(email)
    : db.prepare('SELECT * FROM users WHERE handle_lc = ?').get(handle);
  if (!u || !u.pass_hash || !bcrypt.compareSync(password, u.pass_hash)) {
    return res.status(401).json({ error: email ? 'wrong email or password' : 'wrong handle or password' });
  }
  const token = newSession(res, u.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)), token: token });
});

/* ---------------- lesson progress ----------------
   Saved per account so the level map follows the player to another device.
   A lesson keeps the best result: stars only ever go up. */
app.get('/api/lessons/progress', auth, function (req, res) {
  const rows = db.prepare('SELECT lesson_id, stars, done FROM lesson_progress WHERE user_id = ?').all(req.user.id);
  const out = {};
  rows.forEach(function (r) { out[r.lesson_id] = { stars: r.stars, done: !!r.done }; });
  res.json({ progress: out });
});

app.post('/api/lessons/progress', auth, function (req, res) {
  const body = (req.body && req.body.progress) || {};
  const ids = Object.keys(body).slice(0, 500);
  const upsert = db.prepare('INSERT INTO lesson_progress (user_id, lesson_id, stars, done, updated_at) VALUES (?,?,?,?,?) ' +
    'ON CONFLICT(user_id, lesson_id) DO UPDATE SET stars = MAX(stars, excluded.stars), done = MAX(done, excluded.done), updated_at = excluded.updated_at');
  let saved = 0;
  for (const id of ids) {
    const row = body[id] || {};
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(id)) continue;
    const stars = Math.max(0, Math.min(3, Number(row.stars) || 0));
    upsert.run(req.user.id, id, stars, row.done ? 1 : 0, now());
    saved++;
  }
  res.json({ saved: saved });
});

/* What sign-in routes this server can actually offer right now. */
app.get('/api/auth/providers', function (req, res) {
  res.json({ providers: oauth.listProviders() });
});

app.use('/api/auth/oauth', oauth.router());

/* Silent check used on start-up so a stored token keeps the person signed in. */
app.get('/api/auth/session', function (req, res) {
  const u = sessions.userFromToken(sessions.tokenFromReq(req));
  if (!u) return res.status(401).json({ error: 'not signed in' });
  const limits = PLAN_LIMITS[planOf(u)];
  res.json({ user: publicUser(u), limits: { plan: planOf(u), analysesPerDay: limits.analysesPerDay, puzzlesPerDay: limits.puzzlesPerDay } });
});

/* The display name is what everyone sees: lobby, game, archive, leaderboard,
   moderator queue. It can be changed once the account exists, and it never
   changes the account id, so rating, games and role stay. */
app.post('/api/account/handle', auth, function (req, res) {
  const handle = String((req.body && req.body.handle) || '').trim();
  if (!handleOk(handle)) return res.status(400).json({ error: 'the display name must be 3-20 letters, numbers or _' });
  if (handleTaken(handle, req.user.id)) return res.status(409).json({ error: 'that display name is taken. Pick another one.' });
  db.prepare('UPDATE users SET handle = ?, handle_lc = ? WHERE id = ?').run(handle, handle.toLowerCase(), req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});

/* The one way an existing account becomes admin: prove the secret. When
   ADMIN_EMAIL is set the account must also be that exact address. */
app.post('/api/auth/admin-claim', auth, function (req, res) {
  if (!adminSecretConfigured()) return res.status(400).json({ error: 'this server has no ADMIN_SECRET set, so there is no admin to claim' });
  const secret = String((req.body && req.body.secret) || '');
  if (!adminSecretOk(secret)) return res.status(403).json({ error: 'that admin secret is not right' });
  if (!adminEmailOk(req.user.email)) return res.status(403).json({ error: 'this account is not the configured admin address' });
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)), claimed: true });
});

app.post('/api/auth/signout', auth, function (req, res) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

app.post('/api/auth/password', auth, function (req, res) {
  const current = String((req.body && req.body.current) || '');
  const next = String((req.body && req.body.next) || '');
  if (!bcrypt.compareSync(current, req.user.pass_hash)) return res.status(401).json({ error: 'current password is wrong' });
  if (next.length < 8) return res.status(400).json({ error: 'new password must be at least 8 characters' });
  db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(bcrypt.hashSync(next, 10), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(req.user.id, req.sessionToken);
  res.json({ ok: true });
});

app.get('/api/me', auth, function (req, res) {
  const limits = PLAN_LIMITS[planOf(req.user)];
  res.json({
    user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)),
    limits: { plan: planOf(req.user), analysesPerDay: limits.analysesPerDay, puzzlesPerDay: limits.puzzlesPerDay,
              analysesUsed: usageToday('analysis_jobs', req.user.id, 'created_at'), puzzlesUsed: usageToday('puzzle_attempts', req.user.id) }
  });
});

/* The tiers as the app shows them. Nothing here is for sale: there is no price,
   no checkout and no way to pay. A tier is switched on by an admin. */
app.get('/api/plans', auth, function (req, res) {
  const me = planOf(req.user);
  res.json({
    current: me,
    note: 'There is no payment anywhere in this app. The tier is switched on for your account by an admin, and nothing is charged.',
    plans: [
      { id: 'free', name: 'Free', switchedOn: me === 'free', includes: ['Lessons and puzzles', PLAN_LIMITS.free.analysesPerDay + ' game analyses a day', PLAN_LIMITS.free.puzzlesPerDay + ' rated puzzles a day', 'Online play and tournaments'] },
      { id: 'premium', name: 'Premium', switchedOn: me === 'premium', includes: ['Everything in Free', 'Unlimited game analyses', 'Unlimited rated puzzles', 'Analysis of older games in the archive'] }
    ]
  });
});

/* ---------------- roles, plans, admin ---------------- */
app.get('/api/admin/users', auth, requireRole('admin'), function (req, res) {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200').all();
  res.json({ users: rows.map(publicUser) });
});
app.post('/api/admin/users/:id/role', auth, requireRole('admin'), function (req, res) {
  const role = String((req.body && req.body.role) || '');
  if (['player', 'moderator', 'admin'].indexOf(role) < 0) return res.status(400).json({ error: 'role must be player, moderator or admin' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'no such user' });
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, target.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
});
app.post('/api/admin/users/:id/plan', auth, requireRole('admin'), function (req, res) {
  const plan = String((req.body && req.body.plan) || '');
  if (['free', 'premium'].indexOf(plan) < 0) return res.status(400).json({ error: 'plan must be free or premium' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'no such user' });
  db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, target.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
});
app.post('/api/mod/users/:id/:action', auth, requireRole('moderator'), function (req, res) {
  const action = req.params.action;
  if (['ban', 'mute'].indexOf(action) < 0) return res.status(400).json({ error: 'action must be ban or mute' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'no such user' });
  if (roleOf(target) === 'admin') return res.status(403).json({ error: 'cannot moderate an admin' });
  const minutes = Math.max(1, Math.min(60 * 24 * 30, Number(req.body && req.body.minutes) || 60));
  const until = new Date(Date.now() + minutes * 60000).toISOString();
  db.prepare(action === 'ban' ? 'UPDATE users SET banned_until = ? WHERE id = ?' : 'UPDATE users SET muted_until = ? WHERE id = ?').run(until, target.id);
  res.json({ ok: true, action: action, until: until, user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
});

/* ---------------- reports ---------------- */
app.post('/api/reports', auth, function (req, res) {
  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 60);
  if (reason.length < 3) return res.status(400).json({ error: 'say what happened (3+ characters)' });
  const target = req.body && req.body.targetHandle ? db.prepare('SELECT * FROM users WHERE handle_lc = ?').get(String(req.body.targetHandle).toLowerCase()) : null;
  const id = 'r_' + crypto.randomBytes(6).toString('base64url');
  db.prepare('INSERT INTO reports (id, reporter_id, target_id, game_id, reason, note, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, req.user.id, target ? target.id : null, (req.body && req.body.gameId) || null, reason, String((req.body && req.body.note) || '').slice(0, 500), now());
  res.status(201).json({ report: { id: id, status: 'open' } });
});
app.get('/api/mod/reports', auth, requireRole('moderator'), function (req, res) {
  const rows = db.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 100').all();
  const users = {};
  db.prepare('SELECT id, handle, plan, role FROM users').all().forEach(function (u) { users[u.id] = u; });
  res.json({ reports: rows.map(function (r) {
    const rep = users[r.reporter_id] || null, tgt = r.target_id ? users[r.target_id] : null;
    return { id: r.id, reporter: rep ? rep.handle : r.reporter_id, target: tgt ? tgt.handle : null,
             reporterHandle: rep ? rep.handle : r.reporter_id, targetHandle: tgt ? tgt.handle : null,
             targetPlan: tgt ? planOf(tgt) : 'free', targetRole: tgt ? roleOf(tgt) : 'player',
             gameId: r.game_id, reason: r.reason, note: r.note, status: r.status, createdAt: r.created_at };
  }) });
});
app.post('/api/mod/reports/:id/review', auth, requireRole('moderator'), function (req, res) {
  const action = String((req.body && req.body.action) || '');
  if (['dismiss', 'action'].indexOf(action) < 0) return res.status(400).json({ error: 'action must be dismiss or action' });
  const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'no such report' });
  db.prepare('UPDATE reports SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?')
    .run(action === 'dismiss' ? 'dismissed' : 'actioned', req.user.id, now(), r.id);
  res.json({ ok: true, status: action === 'dismiss' ? 'dismissed' : 'actioned' });
});

/* ---------------- puzzles ---------------- */
app.get('/api/puzzles/next', auth, function (req, res) {
  const limits = PLAN_LIMITS[planOf(req.user)];
  if (usageToday('puzzle_attempts', req.user.id) >= limits.puzzlesPerDay) {
    return res.status(402).json({ error: 'daily puzzle limit reached on the Free tier', plan: planOf(req.user), limit: limits.puzzlesPerDay });
  }
  const p = puzzles.nextPuzzle(req.user);
  if (!p) {
    puzzles.ensureStock(20).catch(function () {});
    return res.status(409).json({ error: 'no puzzles ready yet, generating', user: publicUser(req.user) });
  }
  res.json({ puzzle: puzzles.publicPuzzle(p), user: publicUser(req.user) });
});
app.post('/api/puzzles/:id/solve', auth, function (req, res) {
  const limits = PLAN_LIMITS[planOf(req.user)];
  if (usageToday('puzzle_attempts', req.user.id) >= limits.puzzlesPerDay) {
    return res.status(402).json({ error: 'daily puzzle limit reached on the Free tier' });
  }
  const out = puzzles.submit(req.user, req.params.id, req.body && req.body.uci);
  if (out.error) return res.status(400).json(out);
  res.json(out);
});
app.get('/api/puzzles/stats', auth, function (req, res) {
  const solved = db.prepare('SELECT COUNT(*) c FROM puzzle_attempts WHERE user_id = ? AND solved = 1').get(req.user.id).c;
  const tried = db.prepare('SELECT COUNT(*) c FROM puzzle_attempts WHERE user_id = ?').get(req.user.id).c;
  const total = db.prepare('SELECT COUNT(*) c FROM puzzles').get().c;
  res.json({ solved: solved, tried: tried, available: total, rating: req.user.puzzle_rating || 1200 });
});

/* ---------------- social ---------------- */
app.get('/api/players/:handle', auth, function (req, res) {
  const u = db.prepare('SELECT * FROM users WHERE handle_lc = ?').get(String(req.params.handle).toLowerCase());
  if (!u) return res.status(404).json({ error: 'no such player' });
  const list = db.prepare("SELECT * FROM games WHERE status = 'finished' AND (white_id = ? OR black_id = ?) ORDER BY ended_at DESC LIMIT 100").all(u.id, u.id);
  const asWhite = { w: 0, l: 0, d: 0 }, asBlack = { w: 0, l: 0, d: 0 };
  list.forEach(function (g) {
    const isWhite = g.white_id === u.id;
    const bucket = isWhite ? asWhite : asBlack;
    if (g.result === '1/2-1/2') bucket.d++;
    else if ((g.result === '1-0') === isWhite) bucket.w++;
    else bucket.l++;
  });
  const history = db.prepare('SELECT before, after, delta, at FROM rating_history WHERE user_id = ? ORDER BY id DESC LIMIT 30').all(u.id);
  const followers = db.prepare('SELECT COUNT(*) c FROM follows WHERE followee_id = ?').get(u.id).c;
  const following = db.prepare('SELECT COUNT(*) c FROM follows WHERE follower_id = ?').get(u.id).c;
  res.json({ player: publicUser(u), stats: { asWhite: asWhite, asBlack: asBlack, games: list.length },
             history: history, followers: followers, following: following });
});
app.post('/api/follow/:handle', auth, function (req, res) {
  const u = db.prepare('SELECT * FROM users WHERE handle_lc = ?').get(String(req.params.handle).toLowerCase());
  if (!u) return res.status(404).json({ error: 'no such player' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'you cannot follow yourself' });
  db.prepare('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?,?,?)').run(req.user.id, u.id, now());
  res.json({ ok: true, following: true });
});
app.delete('/api/follow/:handle', auth, function (req, res) {
  const u = db.prepare('SELECT * FROM users WHERE handle_lc = ?').get(String(req.params.handle).toLowerCase());
  if (!u) return res.status(404).json({ error: 'no such player' });
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?').run(req.user.id, u.id);
  res.json({ ok: true, following: false });
});
app.get('/api/following', auth, function (req, res) {
  const rows = db.prepare('SELECT u.id, u.handle, u.rating, u.rated_games, u.plan, u.role FROM follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = ?').all(req.user.id);
  res.json({ following: rows.map(function (r) { return { id: r.id, handle: r.handle, rating: r.rating, ratedGames: r.rated_games, plan: planOf(r), role: roleOf(r) }; }) });
});
app.get('/api/leaderboard', auth, function (req, res) {
  const rows = db.prepare('SELECT handle, rating, rated_games, plan, role FROM users WHERE rated_games > 0 ORDER BY rating DESC LIMIT 25').all();
  res.json({ leaders: rows.map(function (r) { return { handle: r.handle, rating: r.rating, ratedGames: r.rated_games, plan: planOf(r), role: roleOf(r) }; }) });
});

/* ---------------- per-game analysis, plan gated ---------------- */
app.post('/api/games/:id/analyse', auth, function (req, res) {
  const g = games.row(req.params.id);
  if (!g) return res.status(404).json({ error: 'no such game' });
  if (g.white_id !== req.user.id && g.black_id !== req.user.id) return res.status(403).json({ error: 'not your game' });
  const limits = PLAN_LIMITS[planOf(req.user)];
  if (usageToday('analysis_jobs', req.user.id, 'created_at') >= limits.analysesPerDay) {
    return res.status(402).json({ error: 'daily analysis limit reached on the Free tier', plan: planOf(req.user), limit: limits.analysesPerDay });
  }
  const id = 'a_' + crypto.randomBytes(6).toString('base64url');
  db.prepare('INSERT INTO analysis_jobs (id, game_id, user_id, status, created_at) VALUES (?,?,?,?,?)').run(id, g.id, req.user.id, 'running', now());
  analysis.analyseGame(g.id).then(function (rep) {
    db.prepare('UPDATE analysis_jobs SET status = ?, result = ? WHERE id = ?').run('done', JSON.stringify(rep || {}), id);
  }).catch(function (e) {
    db.prepare('UPDATE analysis_jobs SET status = ?, result = ? WHERE id = ?').run('failed', JSON.stringify({ error: e.message }), id);
  });
  res.status(202).json({ job: { id: id, status: 'running' } });
});
app.get('/api/analysis/:id', auth, function (req, res) {
  const j = db.prepare('SELECT * FROM analysis_jobs WHERE id = ?').get(req.params.id);
  if (!j) return res.status(404).json({ error: 'no such job' });
  if (j.user_id !== req.user.id && ROLE_RANK[roleOf(req.user)] < ROLE_RANK.moderator) return res.status(403).json({ error: 'not your analysis' });
  res.json({ job: { id: j.id, status: j.status, result: j.result ? JSON.parse(j.result) : null } });
});

/* ---------------- games over HTTP ---------------- */
app.post('/api/games', auth, function (req, res) {
  const g = games.createGame({ whiteId: req.user.id, mode: 'online', clockMs: req.body && req.body.clockMs, incrementMs: req.body && req.body.incrementMs });
  res.status(201).json({ game: g });
});
/* The archive: every finished game this account played, newest first. */
app.get('/api/games/mine', auth, function (req, res) {
  const rows = db.prepare("SELECT * FROM games WHERE (white_id = ? OR black_id = ?) AND status = 'finished' ORDER BY ended_at DESC LIMIT 60").all(req.user.id, req.user.id);
  const out = rows.map(function (g) {
    const pub = games.publicGame(g);
    const iAmWhite = g.white_id === req.user.id;
    let result = 'draw';
    if (g.result === '1-0') result = iAmWhite ? 'won' : 'lost';
    else if (g.result === '0-1') result = iAmWhite ? 'lost' : 'won';
    const oppId = iAmWhite ? g.black_id : g.white_id;
    const opp = oppId ? db.prepare('SELECT handle, rating, plan, role FROM users WHERE id = ?').get(oppId) : null;
    return {
      id: g.id, result: result, color: iAmWhite ? 'white' : 'black',
      opponent: opp ? opp.handle : (g.mode === 'bot' ? 'bot' : 'unknown'),
      opponentPlan: opp ? planOf(opp) : 'free',
      opponentRole: opp ? roleOf(opp) : 'player',
      opponentRating: opp ? opp.rating : null,
      moves: (JSON.parse(g.moves || '[]') || []).length,
      reason: g.result_reason, mode: g.mode, endedAt: g.ended_at, rated: !!g.rated
    };
  });
  res.json({ games: out });
});

app.get('/api/games/open', auth, function (req, res) {
  const rows = db.prepare("SELECT * FROM games WHERE status = 'waiting' ORDER BY started_at DESC LIMIT 50").all();
  res.json({ games: rows.map(games.publicGame) });
});
app.get('/api/games/:id', auth, function (req, res) {
  const g = games.publicGame(games.row(req.params.id));
  if (!g) return res.status(404).json({ error: 'no such game' });
  res.json({ game: g });
});
app.post('/api/games/:id/join', auth, function (req, res) {
  const r = games.joinGame(req.params.id, req.user.id);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json({ game: r.game });
});
app.post('/api/games/:id/move', auth, function (req, res) {
  const r = games.applyMove(req.params.id, req.user.id, req.body || {});
  if (r.error) return res.status(400).json({ error: r.error, game: r.game || null });
  const g = games.publicGame(games.row(req.params.id));
  if (g && g.mode === 'bot' && g.status === 'playing') {
    return botTurn(req.params.id).then(function () { res.json({ game: games.publicGame(games.row(req.params.id)) }); });
  }
  if (g && g.status === 'finished' && g.mode === 'online') integrity.schedule(g.id);
  res.json({ game: r.game });
});
app.post('/api/games/:id/resign', auth, function (req, res) {
  const g = games.row(req.params.id);
  if (!g) return res.status(404).json({ error: 'no such game' });
  if (g.white_id !== req.user.id && g.black_id !== req.user.id) return res.status(403).json({ error: 'not your game' });
  const result = g.white_id === req.user.id ? '0-1' : '1-0';
  res.json({ game: games.finish(g.id, result, 'resign') });
});

app.post('/api/games/bot', auth, function (req, res) {
  const level = String((req.body && req.body.level) || 'l4');
  const g = games.createGame({ whiteId: req.user.id, blackId: 'bot', mode: 'bot', level: level, rated: 0 });
  db.prepare("UPDATE games SET status = 'playing', started_at = ?, turn_started_at = ? WHERE id = ?").run(now(), now(), g.id);
  res.status(201).json({ game: games.publicGame(games.row(g.id)) });
});

function botTurn(gameId) {
  const g = games.publicGame(games.row(gameId));
  if (!g || g.mode !== 'bot' || g.status !== 'playing') return Promise.resolve(null);
  const turn = g.moves.length % 2 === 0 ? 'w' : 'b';
  if (turn !== 'b') return Promise.resolve(null);
  return bot.start().then(function () { return bot.search(g.fen, g.level); })
    .then(function (uci) { return games.applyEngineMove(gameId, uci); })
    .catch(function (e) { console.error('bot move failed:', e.message); return null; });
}

/* Moderation comes from the account's role, never from a name in the
   environment: a stranger registering a listed name would otherwise walk in. */
function requireMod(req, res, next) {
  if ((ROLE_RANK[roleOf(req.user)] || 0) < ROLE_RANK.moderator) return res.status(403).json({ error: 'moderators only' });
  next();
}

/* ---------------- integrity ---------------- */
app.get('/api/integrity/:gameId', auth, function (req, res) {
  const g = games.row(req.params.gameId);
  if (!g) return res.status(404).json({ error: 'no such game' });
  if (g.white_id !== req.user.id && g.black_id !== req.user.id) return res.status(403).json({ error: 'not your game' });
  const r = db.prepare('SELECT * FROM integrity_reports WHERE game_id = ?').get(req.params.gameId);
  if (!r) return res.status(404).json({ error: 'not analysed yet' });
  res.json({ report: { gameId: r.game_id, score: r.score, verdict: r.verdict, status: r.status, metrics: JSON.parse(r.metrics), flags: JSON.parse(r.flags), createdAt: r.created_at } });
});
app.get('/api/mod/integrity', auth, requireMod, function (req, res) {
  const status = String(req.query.status || 'open');
  const rows = status === 'all'
    ? db.prepare('SELECT * FROM integrity_reports ORDER BY created_at DESC LIMIT 100').all()
    : db.prepare('SELECT * FROM integrity_reports WHERE status = ? ORDER BY created_at DESC LIMIT 100').all(status);
  const users = {};
  db.prepare('SELECT id, handle, rating FROM users').all().forEach(function (u) { users[u.id] = u; });
  res.json({
    reports: rows.map(function (r) {
      const g = games.row(r.game_id);
      return {
        gameId: r.game_id, score: r.score, verdict: r.verdict, status: r.status,
        flagged: users[r.user_id] ? users[r.user_id].handle : r.user_id,
        players: g ? [users[g.white_id] && users[g.white_id].handle, users[g.black_id] && users[g.black_id].handle] : [],
        flags: JSON.parse(r.flags), createdAt: r.created_at, reviewedAt: r.reviewed_at
      };
    })
  });
});
app.post('/api/mod/integrity/:gameId/review', auth, requireMod, function (req, res) {
  const action = String((req.body && req.body.action) || '');
  if (['clear', 'confirm'].indexOf(action) < 0) return res.status(400).json({ error: 'action must be clear or confirm' });
  const r = db.prepare('SELECT * FROM integrity_reports WHERE game_id = ?').get(req.params.gameId);
  if (!r) return res.status(404).json({ error: 'no report for that game' });
  db.prepare('UPDATE integrity_reports SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE game_id = ?')
    .run(action === 'clear' ? 'cleared' : 'confirmed', req.user.id, now(), req.params.gameId);
  res.json({ ok: true, gameId: req.params.gameId, status: action === 'clear' ? 'cleared' : 'confirmed' });
});

/* ---------------- lobby + queue ---------------- */
const queue = []; /* { userId, handle, rating, clockMs, incrementMs, since } */

function lobbyState() {
  const open = db.prepare("SELECT * FROM games WHERE status = 'waiting' ORDER BY started_at DESC LIMIT 30").all().map(games.publicGame);
  return { online: onlineList(), queue: queue.map(function (q) { return { handle: q.handle, rating: q.rating, clockMs: q.clockMs }; }), openGames: open };
}
function broadcastLobby() {
  const msg = JSON.stringify(Object.assign({ type: 'lobby' }, lobbyState()));
  Array.from(wss.clients).forEach(function (c) { if (c.readyState === 1) c.send(msg); });
}

app.get('/api/lobby', auth, function (req, res) { res.json(lobbyState()); });

app.post('/api/queue/join', auth, function (req, res) {
  const clockMs = Math.max(30000, Math.min(1800000, Number(req.body && req.body.clockMs) || 300000));
  const inc = Math.max(0, Math.min(60000, Number(req.body && req.body.incrementMs) || 2000));
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].userId === req.user.id) queue.splice(i, 1);
  const i = queue.findIndex(function (q) { return q.clockMs === clockMs && q.userId !== req.user.id; });
  if (i >= 0) {
    const other = queue.splice(i, 1)[0];
    const game = games.createGame({ whiteId: other.userId, blackId: req.user.id, mode: 'online', clockMs: clockMs, incrementMs: inc });
    [other.userId, req.user.id].forEach(function (uid) {
      const ws = online.get(uid);
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'matched', game: game }));
    });
    broadcastLobby();
    return res.json({ matched: true, game: game });
  }
  queue.push({ userId: req.user.id, handle: req.user.handle, rating: req.user.rating, clockMs: clockMs, incrementMs: inc, since: now() });
  broadcastLobby();
  res.json({ matched: false, position: queue.length });
});

app.post('/api/queue/leave', auth, function (req, res) {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].userId === req.user.id) queue.splice(i, 1);
  broadcastLobby();
  res.json({ ok: true });
});

/* ---------------- tournaments ---------------- */
function tournamentView(t) {
  const entries = db.prepare('SELECT * FROM tournament_entries WHERE tournament_id = ?').all(t.id);
  const users = {};
  db.prepare('SELECT id, handle, rating FROM users').all().forEach(function (u) { users[u.id] = u; });
  const standings = entries.map(function (e) {
    const u = users[e.user_id] || {};
    return { handle: u.handle, rating: u.rating, score: e.score, played: e.played, won: e.won, drawn: e.drawn, lost: e.lost };
  }).sort(function (a, b) { return b.score - a.score || b.played - a.played; });
  return {
    id: t.id, name: t.name, format: t.format, status: t.status, startsAt: t.starts_at,
    durationMin: t.duration_min, clockMs: t.clock_ms, incrementMs: t.increment_ms,
    entries: standings.length, standings: standings
  };
}
app.post('/api/tournaments', auth, function (req, res) {
  const name = String((req.body && req.body.name) || '').trim().slice(0, 60);
  if (name.length < 3) return res.status(400).json({ error: 'name must be at least 3 characters' });
  const durationMin = Math.max(5, Math.min(240, Number(req.body.durationMin) || 30));
  const startsAt = (req.body && req.body.startsAt) || now();
  const t = {
    id: 't_' + crypto.randomBytes(8).toString('base64url'), name: name, createdBy: req.user.id,
    durationMin: durationMin, startsAt: startsAt, status: new Date(startsAt) <= new Date() ? 'live' : 'upcoming',
    clockMs: Math.max(30000, Math.min(1800000, Number(req.body && req.body.clockMs) || 180000)),
    inc: Math.max(0, Math.min(60000, Number(req.body && req.body.incrementMs) || 2000))
  };
  const format = (req.body && req.body.format) === 'swiss' ? 'swiss' : 'arena';
  db.prepare(`INSERT INTO tournaments (id, name, created_by, format, duration_min, starts_at, status, clock_ms, increment_ms, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(t.id, t.name, t.createdBy, format, t.durationMin, t.startsAt, t.status, t.clockMs, t.inc, now());
  db.prepare('INSERT INTO tournament_entries (tournament_id, user_id, joined_at) VALUES (?,?,?)').run(t.id, req.user.id, now());
  broadcastLobby();
  res.status(201).json({ tournament: tournamentView(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(t.id)) });
});
app.get('/api/tournaments', auth, function (req, res) {
  const rows = db.prepare('SELECT * FROM tournaments ORDER BY created_at DESC LIMIT 30').all();
  res.json({ tournaments: rows.map(tournamentView) });
});
app.get('/api/tournaments/:id', auth, function (req, res) {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'no such tournament' });
  res.json({ tournament: tournamentView(t) });
});
app.post('/api/tournaments/:id/join', auth, function (req, res) {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'no such tournament' });
  const already = db.prepare('SELECT 1 FROM tournament_entries WHERE tournament_id = ? AND user_id = ?').get(t.id, req.user.id);
  if (!already) db.prepare('INSERT INTO tournament_entries (tournament_id, user_id, joined_at) VALUES (?,?,?)').run(t.id, req.user.id, now());
  res.json({ tournament: tournamentView(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(t.id)) });
});
app.post('/api/tournaments/:id/pair', auth, function (req, res) {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'no such tournament' });
  const me = db.prepare('SELECT * FROM tournament_entries WHERE tournament_id = ? AND user_id = ?').get(t.id, req.user.id);
  if (!me) return res.status(400).json({ error: 'join the tournament first' });
  const entries = db.prepare('SELECT * FROM tournament_entries WHERE tournament_id = ? ORDER BY score DESC, played ASC').all(t.id);
  if (entries.length < 2) return res.status(409).json({ error: 'nobody else has joined yet' });

  /* Swiss: pair by score, best half against second half, never the same opponent
     twice. Arena: simply the strongest entry who is not you. */
  let opponent = null;
  if (t.format === 'swiss') {
    const played = db.prepare('SELECT white_id, black_id FROM games WHERE tournament_id = ?').all(t.id);
    const met = function (a, b) {
      return played.some(function (g) { return (g.white_id === a && g.black_id === b) || (g.white_id === b && g.black_id === a); });
    };
    const half = Math.ceil(entries.length / 2);
    const mine = entries.findIndex(function (e) { return e.user_id === req.user.id; });
    const sameHalf = mine < half ? entries.slice(half) : entries.slice(0, half);
    const otherHalf = mine < half ? entries.slice(0, half) : entries.slice(half);
    opponent = sameHalf.filter(function (e) { return e.user_id !== req.user.id && !met(req.user.id, e.user_id); })[0]
      || otherHalf.filter(function (e) { return e.user_id !== req.user.id && !met(req.user.id, e.user_id); })[0]
      || null;
    if (!opponent) return res.status(409).json({ error: 'everyone here has already played you. Wait for the next round.' });
  } else {
    opponent = entries.filter(function (e) { return e.user_id !== req.user.id; })[0];
  }
  const whiteFirst = (entries.indexOf(me) % 2) === 0;
  const game = games.createGame({
    whiteId: whiteFirst ? req.user.id : opponent.user_id,
    blackId: whiteFirst ? opponent.user_id : req.user.id,
    mode: 'online', clockMs: t.clock_ms, incrementMs: t.increment_ms, tournamentId: t.id
  });
  [opponent.user_id, req.user.id].forEach(function (uid) {
    const ws = online.get(uid);
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'matched', game: game }));
  });
  res.json({ game: game, format: t.format });
});

/* ---------------- websocket ---------------- */
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const online = new Map(); /* userId -> ws */

function userFromReq(req) {
  /* A copy opened from a file has no cookies for this origin, so it passes the
     session token on the socket URL instead. */
  try {
    const q = new URL(req.url, 'http://localhost').searchParams.get('token');
    if (q) {
      const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(q);
      if (s && s.expires_at >= now()) {
        const u = db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
        if (u) return u;
      }
    }
  } catch (e) {}
  const cookie = req.headers.cookie || '';
  const m = cookie.split(';').map(function (c) { return c.trim(); }).find(function (c) { return c.indexOf(SESSION_COOKIE + '=') === 0; });
  if (!m) return null;
  const token = decodeURIComponent(m.slice(SESSION_COOKIE.length + 1));
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires_at < now()) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
}
function broadcastGame(gameId) {
  const g = games.publicGame(games.row(gameId));
  if (!g) return;
  [g.whiteId, g.blackId].forEach(function (uid) {
    const ws = online.get(uid);
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'game', game: g }));
  });
}
function onlineList() {
  return Array.from(online.keys()).map(function (uid) {
    const u = db.prepare('SELECT handle, rating, plan, role FROM users WHERE id = ?').get(uid);
    return u ? { id: uid, handle: u.handle, rating: u.rating, plan: planOf(u), role: roleOf(u) } : null;
  }).filter(Boolean);
}
wss.on('connection', function (ws, req) {
  const user = userFromReq(req);
  if (!user) { ws.send(JSON.stringify({ type: 'error', message: 'not signed in' })); ws.close(); return; }
  ws.userId = user.id;
  online.set(user.id, ws);
  ws.send(JSON.stringify({ type: 'hello', user: publicUser(user) }));
  Array.from(wss.clients).forEach(function (c) {
    if (c.readyState === 1) c.send(JSON.stringify({ type: 'online', users: onlineList() }));
  });
  ws.on('message', function (raw) {
    let msg; try { msg = JSON.parse(String(raw)); } catch (e) { return; }
    if (msg.type === 'join') {
      const g = games.publicGame(games.row(msg.gameId));
      if (g) ws.send(JSON.stringify({ type: 'game', game: g }));
    } else if (msg.type === 'move') {
      const r = games.applyMove(msg.gameId, user.id, msg);
      if (r.error) ws.send(JSON.stringify({ type: 'rejected', gameId: msg.gameId, error: r.error, game: r.game || null }));
      else {
        broadcastGame(msg.gameId);
        const g = games.publicGame(games.row(msg.gameId));
        if (g && g.mode === 'bot' && g.status === 'playing') botTurn(msg.gameId).then(function () { broadcastGame(msg.gameId); });
        if (g && g.status === 'finished' && g.mode === 'online') integrity.schedule(g.id);
      }
    } else if (msg.type === 'resign') {
      const g = games.row(msg.gameId);
      if (g && (g.white_id === user.id || g.black_id === user.id)) {
        games.finish(g.id, g.white_id === user.id ? '0-1' : '1-0', 'resign');
        broadcastGame(g.id);
      }
    } else if (msg.type === 'online') {
      ws.send(JSON.stringify({ type: 'online', users: onlineList() }));
    }
  });
  ws.on('close', function () {
    if (online.get(user.id) === ws) online.delete(user.id);
    Array.from(wss.clients).forEach(function (c) {
      if (c.readyState === 1) c.send(JSON.stringify({ type: 'online', users: onlineList() }));
    });
  });
});

const PORT = process.env.PORT || 8080;
if (require.main === module) {
  server.listen(PORT, function () { console.log('vectors-chess-server listening on http://127.0.0.1:' + PORT); });
}
module.exports = app;

'use strict';
/* Sessions: one 30-day token per sign-in, delivered as an httpOnly cookie and
   also returned to the client so a copy opened from a file (no cookie jar for
   that origin) can keep it and send it back as a Bearer token. */
const crypto = require('crypto');
const db = require('./db');

const SESSION_COOKIE = 'vc_sid';
const SESSION_DAYS = 30;
const now = () => new Date().toISOString();

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(function (part) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function tokenFromReq(req) {
  const h = String(req.headers.authorization || '');
  if (/^bearer\s+/i.test(h)) return h.replace(/^bearer\s+/i, '').trim();
  return parseCookies(req)[SESSION_COOKIE];
}

function newSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)')
    .run(token, userId, now(), expires);
  if (res && res.cookie) {
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', maxAge: SESSION_DAYS * 86400000 });
  }
  return token;
}

function auth(req, res, next) {
  const token = tokenFromReq(req);
  if (!token) return res.status(401).json({ error: 'not signed in' });
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires_at < now()) return res.status(401).json({ error: 'session expired' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
  if (!u) return res.status(401).json({ error: 'no such user' });
  req.user = u;
  req.sessionToken = token;
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(now(), u.id);
  next();
}

/* Look up a user from a raw token without sending a 401 (used by the client's
   "am I still signed in?" check on start-up). */
function userFromToken(token) {
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires_at < now()) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id) || null;
}

module.exports = { SESSION_COOKIE, SESSION_DAYS, now, parseCookies, tokenFromReq, newSession, auth, userFromToken };

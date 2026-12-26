'use strict';
/* Provider-agnostic sign-in.
   Every provider is one object with endpoints plus a function that turns the
   token response into { subject, email, emailVerified, name }. Google is wired
   with a standard OAuth 2.0 / OIDC code flow and verified id_token; Facebook
   uses the same flow with a userinfo call. A provider with any missing env
   value reports itself disabled with the names it needs, and the client shows
   that instead of a button that fails on tap. Nothing here creates or stores a
   provider credential: it only reads the environment. */
const crypto = require('crypto');
const express = require('express');
const db = require('./db');
const sessions = require('./sessions');

const now = () => new Date().toISOString();

function env(name) { return String(process.env[name] || '').trim(); }

async function verifyJwt(idToken, jwksUrl, audience, issuers) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('id_token is not a JWT');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  const res = await fetch(jwksUrl);
  if (!res.ok) throw new Error('could not read the provider signing keys (HTTP ' + res.status + ')');
  const jwks = await res.json();
  const keys = jwks.keys || [];
  const jwk = keys.find(function (k) { return k.kid && k.kid === header.kid; }) || keys[0];
  if (!jwk) throw new Error('the provider has no signing key for this token');
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'));
  if (!ok) throw new Error('id_token signature is not valid');
  if (payload.aud !== audience) throw new Error('id_token was issued for another client');
  if (issuers && issuers.length && payload.iss && issuers.indexOf(payload.iss) < 0) throw new Error('id_token issuer mismatch');
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw new Error('id_token has expired');
  return payload;
}

const PROVIDERS = {
  google: {
    id: 'google',
    label: 'Google',
    needs: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'],
    missing: function () { return this.needs.filter(function (k) { return !env(k); }); },
    configured: function () { return this.missing().length === 0; },
    authorizeUrl: function () { return env('GOOGLE_AUTH_URL') || 'https://accounts.google.com/o/oauth2/v2/auth'; },
    tokenUrl: function () { return env('GOOGLE_TOKEN_URL') || 'https://oauth2.googleapis.com/token'; },
    scope: 'openid email profile',
    clientId: function () { return env('GOOGLE_CLIENT_ID'); },
    clientSecret: function () { return env('GOOGLE_CLIENT_SECRET'); },
    redirectUri: function () { return env('GOOGLE_REDIRECT_URI'); },
    identity: async function (tokenResponse) {
      const payload = await verifyJwt(
        tokenResponse.id_token,
        env('GOOGLE_JWKS_URL') || 'https://www.googleapis.com/oauth2/v3/certs',
        env('GOOGLE_CLIENT_ID'),
        [env('GOOGLE_ISSUER') || 'https://accounts.google.com', 'accounts.google.com']
      );
      return {
        subject: payload.sub,
        email: payload.email || null,
        emailVerified: payload.email_verified === true || payload.email_verified === 'true',
        name: payload.name || null
      };
    }
  },
  facebook: {
    id: 'facebook',
    label: 'Facebook',
    needs: ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET', 'FACEBOOK_REDIRECT_URI'],
    missing: function () { return this.needs.filter(function (k) { return !env(k); }); },
    configured: function () { return this.missing().length === 0; },
    authorizeUrl: function () { return env('FACEBOOK_AUTH_URL') || 'https://www.facebook.com/v19.0/dialog/oauth'; },
    tokenUrl: function () { return env('FACEBOOK_TOKEN_URL') || 'https://graph.facebook.com/v19.0/oauth/access_token'; },
    scope: 'email public_profile',
    clientId: function () { return env('FACEBOOK_CLIENT_ID'); },
    clientSecret: function () { return env('FACEBOOK_CLIENT_SECRET'); },
    redirectUri: function () { return env('FACEBOOK_REDIRECT_URI'); },
    identity: async function (tokenResponse) {
      const base = env('FACEBOOK_USERINFO_URL') || 'https://graph.facebook.com/v19.0/me';
      const res = await fetch(base + '?fields=id,name,email&access_token=' + encodeURIComponent(tokenResponse.access_token || ''));
      if (!res.ok) throw new Error('Facebook did not return the profile (HTTP ' + res.status + ')');
      const me = await res.json();
      if (!me || !me.id) throw new Error('Facebook did not return a user id');
      return { subject: me.id, email: me.email || null, emailVerified: !!me.email, name: me.name || null };
    }
  }
};

function providerState(p) {
  const configured = p.configured();
  return {
    id: p.id,
    label: p.label,
    enabled: configured,
    startUrl: '/api/auth/oauth/' + p.id + '/start',
    /* The client shows this line next to a disabled button, so it never has to
       guess why nothing happened. */
    reason: configured ? null : (p.id === 'facebook'
      ? 'Facebook sign-in is not available yet: it needs a Meta developer app. Email, Google and guest all work now.'
      : 'Google sign-in is not set up on this server yet. It switches on as soon as the three GOOGLE_* values are set.')
  };
}

function listProviders() {
  return Object.keys(PROVIDERS).map(function (k) { return providerState(PROVIDERS[k]); });
}

function safeNext(next) {
  const v = String(next || '/').trim();
  if (!v || v.charAt(0) !== '/' || v.charAt(1) === '/' || v.charAt(1) === '\\') return '/';
  return v;
}

function uniqueHandle(base) {
  let h = String(base || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  if (h.length < 3) h = 'Player';
  let cand = h, n = 1;
  while (db.prepare('SELECT id FROM users WHERE handle_lc = ?').get(cand.toLowerCase())) {
    n += 1;
    cand = h.slice(0, 16) + n;
  }
  return cand;
}

function insertUser(fields) {
  const handle = uniqueHandle(fields.handle);
  const uid = 'u_' + crypto.randomBytes(9).toString('base64url');
  db.prepare('INSERT INTO users (id, handle, handle_lc, email, email_lc, pass_hash, rating, rated_games, created_at, last_seen_at, role, is_guest) VALUES (?,?,?,?,?,?,1200,0,?,?,?,?)')
    .run(uid, handle, handle.toLowerCase(), fields.email || null, fields.email ? fields.email.toLowerCase() : null,
      fields.passHash || '', now(), now(), 'player', fields.isGuest ? 1 : 0);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
}

/* Find the account this identity belongs to, link it, or make one.
   An account with the same verified email is the same person: link, never duplicate. */
function accountForIdentity(providerId, ident) {
  const existing = db.prepare('SELECT * FROM identities WHERE provider = ? AND subject = ?').get(providerId, String(ident.subject));
  if (existing) {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(existing.user_id);
    if (u) return { user: u, created: false, linked: false };
  }
  const email = ident.email && ident.emailVerified ? ident.email : null;
  if (email) {
    const byEmail = db.prepare('SELECT * FROM users WHERE email_lc = ?').get(email.toLowerCase());
    if (byEmail) {
      db.prepare('INSERT OR REPLACE INTO identities (provider, subject, user_id, email, created_at) VALUES (?,?,?,?,?)')
        .run(providerId, String(ident.subject), byEmail.id, email, now());
      if (!byEmail.email) db.prepare('UPDATE users SET email = ?, email_lc = ? WHERE id = ?').run(email, email.toLowerCase(), byEmail.id);
      return { user: db.prepare('SELECT * FROM users WHERE id = ?').get(byEmail.id), created: false, linked: true };
    }
  }
  const user = insertUser({
    handle: ident.name ? ident.name.replace(/\s+/g, '_') : (email ? email.split('@')[0] : 'Player'),
    email: email,
    passHash: '',
    isGuest: false
  });
  db.prepare('INSERT INTO identities (provider, subject, user_id, email, created_at) VALUES (?,?,?,?,?)')
    .run(providerId, String(ident.subject), user.id, email, now());
  return { user: user, created: true, linked: false };
}

function router() {
  const r = express.Router();

  r.get('/:provider/start', function (req, res) {
    const p = PROVIDERS[String(req.params.provider || '').toLowerCase()];
    if (!p) return res.status(404).json({ error: 'unknown sign-in provider' });
    if (!p.configured()) {
      return res.status(503).json({ error: p.label + ' sign-in is not configured on this server', missing: p.missing() });
    }
    const state = crypto.randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO oauth_states (state, provider, next, created_at) VALUES (?,?,?,?)')
      .run(state, p.id, safeNext(req.query.next), now());
    const params = new URLSearchParams({
      client_id: p.clientId(),
      redirect_uri: p.redirectUri(),
      response_type: 'code',
      scope: p.scope,
      state: state
    });
    res.redirect(302, p.authorizeUrl() + '?' + params.toString());
  });

  r.get('/:provider/callback', async function (req, res) {
    const pid = String(req.params.provider || '').toLowerCase();
    const p = PROVIDERS[pid];
    const fail = function (msg) {
      res.status(400).send('<!doctype html><meta charset="utf-8"><title>Sign-in failed</title>' +
        '<body style="font-family:system-ui;background:#0b0d10;color:#f2efe6;padding:32px;line-height:1.5">' +
        '<h2 style="color:#ff8d8d">Sign-in did not finish</h2><p>' + String(msg).replace(/[<>&]/g, '') + '</p>' +
        '<p style="color:#8b949e">Close this tab and try again from the app.</p></body>');
    };
    if (!p) return fail('unknown provider');
    if (!p.configured()) return fail(p.label + ' sign-in is not configured on this server');
    const row = req.query.state ? db.prepare('SELECT * FROM oauth_states WHERE state = ?').get(String(req.query.state)) : null;
    if (!row || row.provider !== pid) return fail('this sign-in link has expired or was not started here');
    db.prepare('DELETE FROM oauth_states WHERE state = ?').run(row.state);
    if (Date.now() - Date.parse(row.created_at) > 10 * 60 * 1000) return fail('this sign-in link took too long');
    if (req.query.error) return fail('the provider said: ' + String(req.query.error));
    const code = String(req.query.code || '');
    if (!code) return fail('the provider did not return a code');

    try {
      const body = new URLSearchParams({
        code: code,
        client_id: p.clientId(),
        client_secret: p.clientSecret(),
        redirect_uri: p.redirectUri(),
        grant_type: 'authorization_code'
      });
      const tokRes = await fetch(p.tokenUrl(), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: body.toString() });
      const text = await tokRes.text();
      let tokens = null;
      try { tokens = JSON.parse(text); } catch (e) { tokens = null; }
      if (!tokRes.ok || !tokens) return fail('the provider refused the code exchange (HTTP ' + tokRes.status + ')');
      if (tokens.error) return fail('the provider said: ' + tokens.error);
      const ident = await p.identity(tokens);
      const found = accountForIdentity(pid, ident);
      const token = sessions.newSession(res, found.user.id);
      const next = safeNext(row.next);
      const sep = next.indexOf('#') >= 0 ? '&' : '#';
      res.redirect(302, next + sep + 'token=' + encodeURIComponent(token) + '&signedin=' + (found.linked ? 'linked' : found.created ? 'created' : 'in'));
    } catch (e) {
      fail((e && e.message) || 'sign-in failed');
    }
  });

  return r;
}

module.exports = { PROVIDERS, listProviders, router, safeNext, accountForIdentity, insertUser, uniqueHandle, verifyJwt };

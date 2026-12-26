(function (VC) {
  'use strict';
  /* ---------- local profiles: device-local, hashed PIN, no server ---------- */
  var PKEY = 'vc.profiles.v1', SKEY = 'vc.session.v1';

  function hex(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += ('0' + bytes[i].toString(16)).slice(-2); return s; }
  function randHex(n) {
    var a = new Uint8Array(n);
    var filled = false;
    try {
      if (window.crypto && window.crypto.getRandomValues) { window.crypto.getRandomValues(a); filled = true; }
    } catch (e) { filled = false; }
    if (!filled) { for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
    return hex(a);
  }
  function hexToBytes(h) { var b = new Uint8Array(h.length / 2); for (var i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16); return b; }

  function fallbackHash(salt, pin) {
    var h1 = 0x811c9dc5, h2 = 0x9e3779b9, s = salt + ':' + pin;
    for (var r = 0; r < 4000; r++) {
      for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
        h2 = Math.imul(h2 + c, 2246822519) >>> 0;
      }
    }
    return 'fb:' + h1.toString(16) + h2.toString(16);
  }
  function hashPin(pin, saltHex) {
    var subtle = window.crypto && window.crypto.subtle;
    if (subtle && subtle.importKey && window.TextEncoder) {
      try {
        return crypto.subtle.importKey('raw', new TextEncoder().encode(pin), { name: 'PBKDF2' }, false, ['deriveBits'])
          .then(function (key) { return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: 120000, hash: 'SHA-256' }, key, 256); })
          .then(function (bits) { return hex(new Uint8Array(bits)); })
          .catch(function () { return fallbackHash(saltHex, pin); });
      } catch (e) { /* fall through */ }
    }
    return Promise.resolve(fallbackHash(saltHex, pin));
  }

  var Profiles = {
    list: function () { return VC.store.get(PKEY, []); },
    saveList: function (l) { VC.store.set(PKEY, l); },
    current: function () {
      var id = VC.store.get(SKEY, null);
      if (!id) return null;
      var l = this.list();
      for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
      return null;
    },
    byId: function (id) { var l = this.list(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; },
    save: function (p) {
      var l = this.list(), found = false;
      for (var i = 0; i < l.length; i++) if (l[i].id === p.id) { l[i] = p; found = true; }
      if (!found) l.push(p);
      this.saveList(l);
    },
    create: function (name, pin) {
      var self = this;
      name = (name || '').trim().slice(0, 20) || 'Player';
      var salt = randHex(16);
      return hashPin(pin, salt).then(function (h) {
        var p = {
          id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          name: name,
          initial: name.charAt(0).toUpperCase(),
          salt: salt,
          hash: h,
          createdAt: new Date().toISOString(),
          data: { elo: { rating: 1200, games: 0, history: [] }, puzzles: [], lessons: [] }
        };
        /* carry over anything played before profiles existed */
        var legacyPuzzles = VC.store.get('vc.puzzles', []);
        if (legacyPuzzles && legacyPuzzles.length && !self.list().length) p.data.puzzles = legacyPuzzles;
        self.save(p);
        VC.store.set(SKEY, p.id);
        return p;
      });
    },
    verify: function (p, pin) { return hashPin(pin, p.salt).then(function (h) { return h === p.hash; }); },
    signIn: function (id) { VC.store.set(SKEY, id); },
    signOut: function () { VC.store.del(SKEY); },
    update: function (fn) {
      var p = this.current();
      if (!p) return null;
      fn(p.data);
      this.save(p);
      return p;
    }
  };

  /* ---------- Elo ---------- */
  var Elo = {
    K_PROVISIONAL: 40, K_ESTABLISHED: 20, PROVISIONAL_GAMES: 10, FLOOR: 100,
    expected: function (myR, oppR) { return 1 / (1 + Math.pow(10, (oppR - myR) / 400)); },
    score: function (result) { return result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5; },
    apply: function (elo, result, level) {
      if (!elo) { elo = { rating: 1200, games: 0, history: [] }; }
      var before = elo.rating;
      var k = elo.games < Elo.PROVISIONAL_GAMES ? Elo.K_PROVISIONAL : Elo.K_ESTABLISHED;
      var e = Elo.expected(before, level.rating);
      var s = Elo.score(result);
      var after = Math.max(Elo.FLOOR, Math.round(before + k * (s - e)));
      elo.rating = after;
      elo.games = (elo.games || 0) + 1;
      elo.history = elo.history || [];
      elo.history.unshift({
        at: new Date().toISOString(), level: level.key, levelLabel: level.label, levelRating: level.rating,
        result: result, before: before, after: after, delta: after - before, k: k,
        expected: Math.round(e * 100) / 100
      });
      elo.history = elo.history.slice(0, 50);
      return { before: before, after: after, delta: after - before, k: k, expected: e };
    },
    sparkline: function (hist, w, h) {
      var pts = (hist || []).slice(0, 20).reverse();
      if (pts.length < 2) return '';
      var vals = pts.map(function (p) { return p.after; });
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      if (max === min) { max = min + 1; }
      var step = w / (pts.length - 1);
      var d = pts.map(function (p, i) {
        var x = Math.round(i * step);
        var y = Math.round(h - 4 - ((p.after - min) / (max - min)) * (h - 8));
        return (i ? 'L' : 'M') + x + ' ' + y;
      }).join(' ');
      return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="' + d + '" fill="none" stroke="#c9f24d" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    }
  };

  VC.Profiles = Profiles;
  VC.Elo = Elo;
})(window.VC);

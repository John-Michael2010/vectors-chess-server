(function (VC) {
  'use strict';
  var BASE = 'https://lichess.org';
  var MIN_GAP = 430;
  var lastAt = 0;
  var chain = Promise.resolve();

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function cacheKey(url) { return 'vc.lc.' + url; }
  function readCache(url, ttl) {
    var c = VC.store.get(cacheKey(url), null);
    if (c && (Date.now() - c.at) < ttl) return c.data;
    return null;
  }
  function writeCache(url, data) { VC.store.set(cacheKey(url), { at: Date.now(), data: data }); }

  function queue(fn) {
    var p = chain.then(fn, fn);
    chain = p.then(function () {}, function () {});
    return p;
  }

  function request(url, ttl, asText) {
    var hit = readCache(url, ttl);
    if (hit !== null && hit !== undefined) return Promise.resolve(hit);
    return queue(function () {
      var gap = Math.max(0, MIN_GAP - (Date.now() - lastAt));
      return sleep(gap).then(function () {
        lastAt = Date.now();
        var opts = { headers: { 'Accept': asText ? 'text/plain' : 'application/json' }, cache: 'no-store' };
        return fetch(url, opts).then(function (r) {
          if (r.status === 429) {
            return sleep(2600).then(function () {
              lastAt = Date.now();
              return fetch(url, opts);
            });
          }
          return r;
        }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return asText ? r.text() : r.json();
        }).then(function (data) {
          writeCache(url, data);
          return data;
        });
      });
    });
  }

  function normTournaments(raw) {
    var list = [].concat((raw && raw.started) || [], (raw && raw.created) || []);
    return list.map(function (t) {
      return {
        id: t.id,
        name: t.fullName || t.name || 'Tournament',
        system: t.system || 'arena',
        rated: !!t.rated,
        clock: t.clock ? Math.round(t.clock.limit / 60) + '+' + t.clock.increment : '',
        players: t.nbPlayers || 0,
        startsAt: t.startsAt || null,
        status: t.status,
        perf: (t.perf && t.perf.name) || '',
        url: BASE + '/tournament/' + t.id
      };
    });
  }
  function parsePgnTags(text) {
    var out = {};
    String(text).split('\n').slice(0, 30).forEach(function (line) {
      var m = /^\[(\w+)\s+"([^"]*)"\]/.exec(line.trim());
      if (m) out[m[1]] = m[2];
    });
    return out;
  }

  VC.Lichess = {
    tournaments: function () { return request(BASE + '/api/tournament', 120000).then(normTournaments); },
    user: function (name) { return request(BASE + '/api/user/' + encodeURIComponent(name), 60000); },
    statuses: function (ids) { return request(BASE + '/api/users/status?ids=' + encodeURIComponent(ids.join(',')), 30000); },
    tvChannels: function () { return request(BASE + '/api/tv/channels', 20000); },
    gameInfo: function (id) { return request(BASE + '/api/game/' + encodeURIComponent(id), 45000).then(function (g) {
      var p = g.players || {};
      function side(x) { return { name: (x && x.userId) || '?', rating: (x && x.rating) || null }; }
      return { id: g.id, speed: g.speed, status: g.status, rated: !!g.rated, white: side(p.white), black: side(p.black) };
    }); },
    tournamentUrl: function (id) { return BASE + '/tournament/' + id; },
    userUrl: function (name) { return BASE + '/@/' + encodeURIComponent(name); },
    gameUrl: function (id) { return BASE + '/' + id; },
    tvUrl: function (channel) { return BASE + '/tv' + (channel ? '/' + channel : ''); }
  };
})(window.VC);

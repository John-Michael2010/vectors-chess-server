(function (VC) {
  'use strict';
  var $ = VC.$, $$ = VC.$$;
  var S = VC.S;
  var O = {
    base: VC.store.get('vc.server', (location.protocol === 'file:' ? 'http://localhost:8080' : location.origin)),
    me: null, ws: null, game: null, board: null, lobby: null, busy: false, offline: location.protocol === 'file:',
    token: VC.store.get('vc.token', null), providers: null
  };
  VC.Online = O;
  O.startMatch = function () { startMatch(); };
  O.api = function (path, method, body) { return api(path, method, body); };
  O.err = function (m) { err(m); };

  function noServerMsg() {
    return 'No server connected at ' + O.base + '. ' + (O.offline
      ? 'This copy was opened as a file, so online accounts and games are off. Open the hosted copy to use them.'
      : 'Start the chess server or paste its address above. The rest of the app works offline.');
  }
  function storeToken(t) {
    if (!t) return;
    O.token = t;
    VC.store.set('vc.token', t);
  }
  function clearToken() {
    O.token = null;
    VC.store.del('vc.token');
  }
  function api(path, method, body) {
    var headers = { 'content-type': 'application/json' };
    if (O.token) headers.authorization = 'Bearer ' + O.token;
    return fetch(O.base.replace(/\/$/, '') + path, {
      method: method || 'GET',
      credentials: 'include',
      headers: headers,
      body: body ? JSON.stringify(body) : undefined
    }).catch(function () { throw new Error(noServerMsg()); }).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
        return j;
      });
    });
  }
  function setState(text, cls) { var el = $('#srvState'); el.textContent = text; el.className = 'chip ' + (cls || ''); }
  function err(msg) { $('#onErr').textContent = msg || ''; }

  function checkServer(ms) {
    var p = fetch(O.base.replace(/\/$/, '') + '/api/health', { credentials: 'include' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    var t = new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timed out')); }, ms || 3000); });
    return Promise.race([p, t]);
  }
  function serverDown() {
    setState('no server', 'red');
    var note = $('#srvNote');
    if (note) note.textContent = noServerMsg();
    var w = $('#onServerWarn');
    if (w) { w.hidden = false; w.textContent = 'Create account and Sign in need the server, and nothing here can reach it right now. The bot game, puzzles, lessons and players are all offline and work without it.'; }
  }
  function serverUp() {
    var note = $('#srvNote');
    if (note) note.textContent = 'Server reachable at ' + O.base + '. Create an account or sign in to play rated games against other people.';
    var w = $('#onServerWarn');
    if (w) w.hidden = true;
  }

  function loadTournaments() {
    api('/api/tournaments').then(function (d) {
      var box = $('#onTourList');
      box.innerHTML = d.tournaments.length ? d.tournaments.map(function (t) {
        return '<div class="pRow"><div><div class="ttl">' + VC.esc(t.name) + '</div><div class="sub">' + t.status + ' · ' + (t.format || 'arena') + ' · ' + t.entries + ' players · ' + (t.clockMs / 60000) + '+' + (t.incrementMs / 1000) + '</div></div>' +
          '<div class="right"><a href="#" data-tour="' + t.id + '">join</a><br><a href="#" data-pair="' + t.id + '">pair</a></div></div>';
      }).join('') : '<div class="dim pad">No tournaments yet. Create one below.</div>';
      $$('#onTourList a[data-tour]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          api('/api/tournaments/' + a.getAttribute('data-tour') + '/join', 'POST').then(function () { VC.toast('Joined'); loadTournaments(); }).catch(function (x) { VC.toast(x.message); });
        };
      });
      $$('#onTourList a[data-pair]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          api('/api/tournaments/' + a.getAttribute('data-pair') + '/pair', 'POST').then(function (r) { openGame(r.game); }).catch(function (x) { VC.toast(x.message); });
        };
      });
    }).catch(function () {});
  }

  function renderLobby() {
    if (!O.lobby) return;
    $('#onOnlineCount').textContent = O.lobby.online.length + ' online';
    var rows = O.lobby.online.map(function (u) {
      var me = O.me && u.id === O.me.id;
      return '<div class="pRow"><div><div class="ttl">' + VC.esc(u.handle) + VC.nameChip(u.plan, u.role) + (me ? ' (you)' : '') + '</div><div class="sub">' + u.rating + '</div></div></div>';
    }).join('');
    if (O.lobby.queue.length) rows += '<div class="dim pad">' + O.lobby.queue.length + ' waiting in the queue</div>';
    var open = (O.lobby.openGames || []).filter(function (g) { return !O.me || g.whiteId !== O.me.id; });
    var cnt = $('#onOpenCount'); if (cnt) cnt.textContent = open.length;
    if (open.length) {
      rows += open.map(function (g) {
        var ownerRec = O.lobby.online.filter(function (u) { return u.id === g.whiteId; })[0] || {};
        var owner = ownerRec.handle || 'a player';
        return '<div class="pRow"><div><div class="ttl">' + VC.esc(owner) + VC.nameChip(ownerRec.plan, ownerRec.role) + ' is waiting</div><div class="sub">' + Math.round(g.clockMs / 60000) + '+' + (g.incrementMs / 1000) + ' · rated</div></div>' +
          '<div class="right"><a href="#" data-join="' + g.id + '">join</a></div></div>';
      }).join('');
    }
    $('#onPlayers').innerHTML = rows || '<div class="dim pad">Nobody else online right now.</div>';
    $$('#onPlayers a[data-join]').forEach(function (a) {
      a.onclick = function (e) {
        e.preventDefault();
        api('/api/games/' + a.getAttribute('data-join') + '/join', 'POST')
          .then(function (r) { openGame(r.game); })
          .catch(function (x) { VC.toast(x.message); });
      };
    });
  }
  function refreshLobby() {
    api('/api/lobby').then(function (d) { O.lobby = d; renderLobby(); }).catch(function () {});
  }

  function connectWs() {
    if (O.ws) { try { O.ws.close(); } catch (e) {} }
    var url = O.base.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws' + (O.token ? '?token=' + encodeURIComponent(O.token) : '');
    var ws = new WebSocket(url);
    O.ws = ws;
    ws.onmessage = function (ev) {
      var m = JSON.parse(ev.data);
      if (m.type === 'hello') { setState('online', 'lime'); }
      else if (m.type === 'lobby') { O.lobby = m; renderLobby(); }
      else if (m.type === 'matched') { openGame(m.game); VC.toast('Match found'); }
      else if (m.type === 'game') { if (O.game && m.game.id === O.game.id) renderGame(m.game); }
      else if (m.type === 'rejected') { VC.toast(m.error); if (m.game) renderGame(m.game); }
    };
    ws.onclose = function () { setState('disconnected', 'red'); };
  }

  function mySide(g) {
    if (!O.me) return null;
    if (g.whiteId === O.me.id) return 'w';
    if (g.blackId === O.me.id) return 'b';
    return null;
  }
  function renderGame(g) {
    O.game = g;
    $('#onlineGame').hidden = false;
    if (g.mode === 'bot') {
      $('#onGameTitle').textContent = 'You vs the bot';
    } else {
      var oppId = (O.me && g.whiteId === O.me.id) ? g.blackId : g.whiteId;
      var oppRec = (O.lobby && O.lobby.online ? O.lobby.online : []).filter(function (u) { return u.id === oppId; })[0];
      $('#onGameTitle').innerHTML = oppRec
        ? 'vs ' + VC.esc(oppRec.handle) + VC.nameChip(oppRec.plan, oppRec.role)
        : 'Online game';
    }
    $('#onGameState').textContent = g.status;
    $('#onMoves').textContent = g.moves.length + ' moves';
    var chess = new Chess(g.fen);
    if (!O.board) {
      O.board = new VC.Board($('#onBoard'), { chess: chess, onMove: onBoardMove });
    } else {
      O.board.setChess(chess);
    }
    O.board.setOrientation(mySide(g) === 'b' ? 'b' : 'w');
    var last = g.moves[g.moves.length - 1];
    if (last) O.board.setLastMove(last.uci.slice(0, 2), last.uci.slice(2, 4));
    var turn = chess.turn();
    var mine = mySide(g);
    var canMove = g.status === 'playing' && mine === turn;
    O.board.setLocked(!canMove);
    if (g.status === 'finished') {
      $('#onStatus').textContent = 'Finished: ' + g.result + ' (' + (g.resultReason || '') + ')';
      if (!g._resultShown) { g._resultShown = true; showOnlineResult(g); }
    }
    else if (canMove) $('#onStatus').textContent = 'Your move';
    else $('#onStatus').textContent = 'Waiting for the opponent';
  }
  function onBoardMove(mv) {
    if (!O.game) return;
    O.board.setLocked(true);
    if (O.ws && O.ws.readyState === 1) {
      O.ws.send(JSON.stringify({ type: 'move', gameId: O.game.id, from: mv.from, to: mv.to, promotion: mv.promotion }));
    } else {
      api('/api/games/' + O.game.id + '/move', 'POST', { from: mv.from, to: mv.to, promotion: mv.promotion })
        .then(function (r) { renderGame(r.game); })
        .catch(function (e) { VC.toast(e.message); O.board.setLocked(false); });
    }
  }
  function showOnlineResult(g) {
    var mine = mySide(g);
    var outcome = g.result === '1/2-1/2' ? 'draw' : ((g.result === '1-0') === (mine === 'w') ? 'won' : 'lost');
    var before = O.ratingBefore;
    function done(after) {
      VC.showResult({
        kicker: 'Online game' + (g.mode === 'bot' ? ' · server bot' : ' · rated'),
        outcome: outcome,
        reason: VC.reasonText(g.resultReason),
        rating: (before != null && after != null) ? { before: before, after: after, note: 'Server rating' } : null,
        primary: { label: 'Play again', fn: function () { backToLobby(); startMatch(); } },
        secondary: { label: 'Back to lobby', fn: function () { backToLobby(); } }
      });
    }
    if (g.mode === 'bot') { done(null); return; }
    api('/api/me').then(function (d) { O.me = d.user; renderMe(); done(d.user.rating); }).catch(function () { done(null); });
  }
  function backToLobby() {
    O.game = null;
    $('#onlineGame').hidden = true;
    $('#onlineLobby').hidden = false;
    refreshLobby();
  }
  function startMatch() {
    api('/api/queue/join', 'POST', { clockMs: 180000, incrementMs: 1000 }).then(function (r) {
      if (r.matched) { var q = $('#onQueueState'); if (q) q.hidden = true; openGame(r.game); }
      else { var q2 = $('#onQueueState'); if (q2) q2.hidden = false; VC.toast('Looking for a player…'); }
    }).catch(function (e) { VC.toast(e.message); });
  }
  function cancelQueue() {
    api('/api/queue/leave', 'POST').then(function () { var q = $('#onQueueState'); if (q) q.hidden = true; VC.toast('Left the queue'); }).catch(function () {});
  }
  /* wait for a friend to take the challenge: the server does not push that yet */
  var challengeTimer = null;
  function watchChallenge(id) {
    if (challengeTimer) clearInterval(challengeTimer);
    var tries = 0;
    challengeTimer = setInterval(function () {
      tries++;
      if (tries > 60 || !O.me) { clearInterval(challengeTimer); challengeTimer = null; return; }
      api('/api/games/' + id).then(function (r) {
        if (r.game && r.game.status === 'playing') { clearInterval(challengeTimer); challengeTimer = null; openGame(r.game); }
        else if (r.game && r.game.status === 'finished') { clearInterval(challengeTimer); challengeTimer = null; }
      }).catch(function () {});
    }, 2500);
  }
  function openGame(g) {
    O.ratingBefore = O.me ? O.me.rating : null;
    g._resultShown = false;
    $('#onlineAuth').hidden = true;
    $('#onlineLobby').hidden = true;
    $('#onlineGame').hidden = false;
    renderGame(g);
    if (O.ws && O.ws.readyState === 1) O.ws.send(JSON.stringify({ type: 'join', gameId: g.id }));
  }

  function accountLine(u) {
    if (u.isGuest) return 'guest account on this server · rating ' + u.rating + ' · ' + (u.ratedGames || 0) + ' rated games';
    if (!u.hasPassword) return (u.email || 'linked account') + ' · rating ' + u.rating + ' · ' + (u.ratedGames || 0) + ' rated games';
    return (u.email || 'server account') + ' · rating ' + u.rating + ' · ' + (u.ratedGames || 0) + ' rated games';
  }
  function renderMe() {
    if (!O.me) return;
    $('#onlineMe').innerHTML = '<div class="pRow"><div class="avatar">' + VC.esc(O.me.handle.charAt(0).toUpperCase()) + '</div><div><div class="ttl">' + VC.esc(O.me.handle) +
      (O.me.isGuest ? ' <span class="chip dim" style="margin-left:6px">guest</span>' : '') + '</div>' +
      VC.nameChip(O.me.plan, O.me.role) + '<div class="sub">' + VC.esc(accountLine(O.me)) + '</div></div><div class="right">' + (O.me.role === 'admin' ? '' : '<a href="#" id="onClaimAdmin">admin</a><br>') + '<a href="#" id="onRename">change name</a><br><a href="#" id="onReport">report</a><br><a href="#" id="onSignout">sign out</a></div></div>' +
      '<div id="renameBox" hidden style="margin-top:10px"><div class="searchRow"><input id="renameInput" type="text" placeholder="new display name" maxlength="20" autocomplete="off" spellcheck="false"><button class="btn" id="renameSave">Save</button></div><div class="authErr" id="renameErr"></div></div>';
    var ca = $('#onClaimAdmin');
    if (ca) ca.onclick = function (e) {
      e.preventDefault();
      var secret = window.prompt('Admin secret for this server (ADMIN_SECRET). It is checked on the server; a wrong one changes nothing.', '');
      if (!secret) return;
      api('/api/auth/admin-claim', 'POST', { secret: secret })
        .then(function (d) { O.me = d.user; renderMe(); if (VC.Features) VC.Features.loadAll(); VC.toast('This account is now admin'); })
        .catch(function (e2) { VC.toast(e2.message); });
    };
    var rn = $('#onRename');
    if (rn) rn.onclick = function (e) {
      e.preventDefault();
      var box = $('#renameBox');
      box.hidden = !box.hidden;
      if (!box.hidden) { $('#renameInput').value = O.me.handle; $('#renameInput').focus(); }
    };
    var rs = $('#renameSave');
    if (rs) rs.onclick = function () {
      var name = ($('#renameInput').value || '').trim();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) { $('#renameErr').textContent = 'The display name must be 3-20 letters, numbers or _.'; return; }
      rs.disabled = true; rs.textContent = 'Saving…';
      api('/api/account/handle', 'POST', { handle: name })
        .then(function (d) { rs.disabled = false; rs.textContent = 'Save'; O.me = d.user; renderMe(); refreshLobby(); if (VC.Features) VC.Features.loadAll(); VC.toast('Display name is now ' + d.user.handle); })
        .catch(function (e2) { rs.disabled = false; rs.textContent = 'Save'; $('#renameErr').textContent = e2.message; });
    };
    var rep = $('#onReport');
    if (rep) rep.onclick = function (e) { e.preventDefault(); if (VC.Features) VC.Features.openReport(''); };
    var out = $('#onSignout');
    if (out) out.onclick = function (e) {
      e.preventDefault();
      api('/api/auth/signout', 'POST').catch(function () {}).then(function () {
        O.me = null;
        clearToken();
        if (O.ws) { try { O.ws.close(); } catch (err) {} }
        location.reload();
      });
    };
  }

  /* Guests and Google-only accounts can become a normal email + password
     account on the same user id, so nothing is lost. */
  function renderClaim() {
    var box = $('#onlineClaim');
    if (!box) return;
    if (!O.me || (!O.me.isGuest && O.me.hasPassword)) { box.hidden = true; box.innerHTML = ''; return; }
    var guest = !!O.me.isGuest;
    box.hidden = false;
    box.innerHTML = '<div class="cardHead"><h3>' + (guest ? 'Keep this account' : 'Add a password') + '</h3><span class="chip dim">' + (guest ? 'guest' : 'linked') + '</span></div>' +
      '<div class="note">' + (guest
        ? 'You are playing as ' + VC.esc(O.me.handle) + '. Add an email and a password and this same account keeps its rating, its games and its role.'
        : 'You signed in with Google. Setting a password lets you sign in without it. Same account, same rating.') + '</div>' +
      '<div class="searchRow" style="margin-top:9px"><input id="claimEmail" type="email" placeholder="you@example.com" autocomplete="email" spellcheck="false" value="' + VC.esc(O.me.email || '') + '">' +
      '<input id="claimPass" type="password" placeholder="password (8+)" autocomplete="new-password"></div>' +
      '<button class="btn primary wide" id="claimGo" style="margin-top:8px">Save this account</button><div class="authErr" id="claimErr"></div>';
    $('#claimGo').onclick = function () {
      var b = $('#claimGo');
      b.disabled = true; b.textContent = 'Saving…';
      api('/api/auth/claim', 'POST', { email: ($('#claimEmail').value || '').trim(), password: $('#claimPass').value })
        .then(function (d) { O.me = d.user; renderMe(); renderClaim(); VC.toast('Account saved: sign in with that email from any device'); })
        .catch(function (e) { b.disabled = false; b.textContent = 'Save this account'; $('#claimErr').textContent = e.message; });
    };
  }

  function signedIn(user, token) {
    O.me = user;
    if (token) storeToken(token);
    serverUp();
    $('#onlineAuth').hidden = true;
    $('#onlineMe').hidden = false;
    $('#onlineLobby').hidden = false;
    $('#onTournaments').hidden = false;
    renderMe();
    renderClaim();
    pullLessons();
    if (VC.Features) VC.Features.loadAll();
    setState('online', 'lime');
    connectWs();
    refreshLobby();
    loadTournaments();
  }

  /* Lessons: the local record is the offline path, the account copy is the one
     that follows him to another device. Best result wins on both sides. */
  function mergeProgress(a, b) {
    var out = {};
    Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function (k) {
      var x = (a && a[k]) || {}, y = (b && b[k]) || {};
      out[k] = { done: !!(x.done || y.done), stars: Math.max(x.stars || 0, y.stars || 0) };
    });
    return out;
  }
  function pullLessons() {
    if (!O.me) return;
    api('/api/lessons/progress').then(function (d) {
      var local = VC.store.get('vc.lessons.v1', {});
      var merged = mergeProgress(local, d.progress || {});
      VC.store.set('vc.lessons.v1', merged);
      api('/api/lessons/progress', 'POST', { progress: merged }).catch(function () {});
      if (VC.Lessons && VC.Lessons.renderList) VC.Lessons.renderList();
    }).catch(function () {});
  }
  VC.Lessons = VC.Lessons || {};
  VC.Lessons.sync = function (p) {
    if (!O.me) return;
    api('/api/lessons/progress', 'POST', { progress: p }).catch(function () {});
  };
  VC.Lessons.pull = pullLessons;

  function boot() {
    $('#srvUrl').value = O.base;
    $('#srvNote').textContent = O.offline
      ? noServerMsg()
      : 'Sign in to play rated games against other people, or against the server bot.';
    $('#srvSave').onclick = function () {
      var v = ($('#srvUrl').value || '').trim();
      if (!v) { setState('no server', 'red'); serverDown(); return; }
      O.base = v.replace(/\/$/, '');
      O.offline = false;
      VC.store.set('vc.server', O.base);
      setState('checking…', '');
      err('');
      checkServer(4000).then(function () {
        serverUp();
        return api('/api/me').then(function (d) { signedIn(d.user); }).catch(function () { setState('reachable', 'lime'); VC.toast('Server reachable'); });
      }).catch(function () { serverDown(); });
    };
    var authClick = function (path, okMsg) {
      err('');
      if (O.offline) { err(noServerMsg()); serverDown(); return; }
      var email = ($('#onHandle').value || '').trim();
      var pass = $('#onPass').value || '';
      var name = ($('#onName') && $('#onName').value || '').trim();
      if (name && !/^[A-Za-z0-9_]{3,20}$/.test(name)) { err('The display name must be 3-20 letters, numbers or _.'); return; }
      if (!/^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$/.test(email)) { err('Type your email address, for example you@example.com. No email? Use Continue as guest below.'); return; }
      if (pass.length < 8) { err('The password needs at least 8 characters.'); return; }
      var btns = [$('#onSignup'), $('#onSignin')];
      btns.forEach(function (b) { if (b) b.disabled = true; });
      var done = function () { btns.forEach(function (b) { if (b) b.disabled = false; }); };
      api(path, 'POST', name ? { email: email, password: pass, handle: name } : { email: email, password: pass })
        .then(function (d) { done(); signedIn(d.user, d.token); if (okMsg) VC.toast(okMsg); })
        .catch(function (e) { done(); err(e.message); if (/No server connected/.test(e.message || '')) serverDown(); });
    };
    $('#onSignup').onclick = function () { authClick('/api/auth/signup', 'Account created'); };
    $('#onSignin').onclick = function () { authClick('/api/auth/signin', 'Signed in'); };

    /* one tap, no form */
    $('#onGuest').onclick = function () {
      err('');
      if (O.offline) { err(noServerMsg()); serverDown(); return; }
      var b = $('#onGuest');
      b.disabled = true; b.textContent = 'Creating a guest account…';
      api('/api/auth/guest', 'POST', {})
        .then(function (d) { b.disabled = false; b.textContent = 'Continue as guest'; signedIn(d.user, d.token); VC.toast('Playing as ' + d.user.handle); })
        .catch(function (e) { b.disabled = false; b.textContent = 'Continue as guest'; err(e.message); if (/No server connected/.test(e.message || '')) serverDown(); });
    };

    /* Google and Facebook come from the server, which knows whether its
       credentials are set. A disabled provider shows its reason instead of
       pretending to work. */
    var loadProviders = function () {
      if (O.offline) {
        ['#onGoogle', '#onFacebook'].forEach(function (sel) {
          var b = $(sel);
          if (b) { b.classList.add('off'); b.setAttribute('aria-disabled', 'true'); b.onclick = function () { err('Google and Facebook sign-in need the server. Open the hosted copy to use them.'); }; }
        });
        var g = $('#onGoogleWhy');
        if (g) { g.hidden = false; g.textContent = 'Google and Facebook sign-in need the server. Open the hosted copy to use them.'; }
        return;
      }
      api('/api/auth/providers').then(function (d) {
        O.providers = d.providers || [];
        O.providers.forEach(function (p) {
          var btn = p.id === 'google' ? $('#onGoogle') : p.id === 'facebook' ? $('#onFacebook') : null;
          var why = p.id === 'google' ? $('#onGoogleWhy') : p.id === 'facebook' ? $('#onFacebookWhy') : null;
          if (!btn) return;
          btn.removeAttribute('disabled');
          btn.setAttribute('aria-disabled', p.enabled ? 'false' : 'true');
          if (p.enabled) btn.classList.remove('off'); else btn.classList.add('off');
          if (why) { why.hidden = !!p.enabled; why.textContent = p.reason || ''; }
          btn.onclick = function () {
            err('');
            if (!p.enabled) { err(p.reason || (p.label + ' sign-in is not available yet')); return; }
            var next = location.protocol === 'file:' ? '/' : (location.pathname + location.search || '/');
            location.href = O.base.replace(/\/$/, '') + p.startUrl + '?next=' + encodeURIComponent(next);
          };
        });
      }).catch(function () {});
    };
    loadProviders();
    /* Coming back from Google: the server hands the session over in the hash. */
    var hashToken = null;
    var hm = /(?:^#|&)token=([^&]+)/.exec(location.hash || '');
    if (hm) {
      hashToken = decodeURIComponent(hm[1]);
      storeToken(hashToken);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    }
    setState('checking…', '');
    checkServer(3500).then(function () {
      serverUp();
      setState('reachable', 'lime');
      /* Stay signed in: the stored token is the session. */
      return api('/api/auth/session').then(function (d) { signedIn(d.user, null); })
        .catch(function () {
          if (hashToken) { clearToken(); err('That sign-in link did not work. Try again.'); }
        });
    }).catch(function () { serverDown(); });
    $('#onQueue').onclick = function () { startMatch(); };
    $('#onQueueCancel').onclick = function () { cancelQueue(); };
    $('#onChallenge').onclick = function () {
      api('/api/games', 'POST', { clockMs: 180000, incrementMs: 1000 }).then(function (r) {
        $('#onChallengeBox').hidden = false;
        $('#onCode').textContent = r.game.id;
        VC.toast('Challenge created');
        refreshLobby();
        watchChallenge(r.game.id);
      }).catch(function (e) { VC.toast(e.message); });
    };
    $('#onCopyCode').onclick = function () {
      var code = $('#onCode').textContent;
      if (!code || code === '—') return;
      VC.copyText(code).then(function () { VC.toast('Code copied'); }).catch(function () { VC.toast('Copy failed'); });
    };
    $('#onJoinCode').onclick = function () { $('#onJoinBox').hidden = !$('#onJoinBox').hidden; };
    $('#onJoinGo').onclick = function () {
      var code = ($('#onJoinInput').value || '').trim();
      if (!code) return;
      api('/api/games/' + encodeURIComponent(code) + '/join', 'POST')
        .then(function (r) { openGame(r.game); })
        .catch(function (e) { VC.toast(e.message); });
    };
    $('#onBot').onclick = function () {
      api('/api/games/bot', 'POST', { level: 'l4' }).then(function (r) { openGame(r.game); }).catch(function (e) { VC.toast(e.message); });
    };
    $('#onResign').onclick = function () {
      if (!O.game) return;
      api('/api/games/' + O.game.id + '/resign', 'POST').then(function (r) { renderGame(r.game); }).catch(function (e) { VC.toast(e.message); });
    };
    $('#onLeave').onclick = function () {
      O.game = null;
      $('#onlineGame').hidden = true;
      $('#onlineLobby').hidden = false;
      refreshLobby();
    };
    $('#tourCreate').onclick = function () {
      var name = ($('#tourName').value || '').trim();
      if (name.length < 3) { VC.toast('Name is too short'); return; }
      var fmt = ($('#tourFormat') && $('#tourFormat').value) || 'arena';
      api('/api/tournaments', 'POST', { name: name, durationMin: 20, clockMs: 180000, incrementMs: 1000, format: fmt })
        .then(function () { VC.toast('Tournament created'); $('#tourName').value = ''; loadTournaments(); })
        .catch(function (e) { VC.toast(e.message); });
    };
    if (O.offline) { serverDown(); return; }  /* a file:// copy cannot reach a server */
    /* the chip keeps whatever the boot probe decided: reachable / no server */
  }

  var lobbyTimer = null;
  function startLobbyPoll() {
    if (lobbyTimer) return;
    lobbyTimer = setInterval(function () {
      if (S.screen === 'online' && O.me && !O.game) refreshLobby();
    }, 5000);
  }
  var _signedIn = signedIn;
  signedIn = function (user, token) { _signedIn(user, token); startLobbyPoll(); };
  VC.Online.signedIn = signedIn;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.VC);

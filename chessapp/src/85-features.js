(function (VC) {
  'use strict';
  /* ============================== FEATURE SCREENS ==============================
     Plan card, game archive with the server's analysis, following, leaderboard,
     the report form, and the moderator / admin panels. Everything here talks to
     the live server; with no server signed in each card says so plainly instead
     of showing an empty box. */
  var $ = VC.$;
  var O = VC.Online;

  function api(path, method, body) { return O.api(path, method, body); }
  function signedIn() { return !!(O.me); }
  function needSignIn(box, what) {
    box.innerHTML = '<div class="dim pad">' + what + ' needs a server account. Sign in on the Online tab, or play as a guest there in one tap.</div>';
  }

  /* ---------- plan ---------- */
  function renderPlans() {
    var box = $('#plansList');
    if (!box) return;
    if (!signedIn()) { needSignIn(box, 'Your plan'); $('#planChip').textContent = 'free'; return; }
    api('/api/plans').then(function (d) {
      $('#planChip').textContent = d.current;
      var rows = d.plans.map(function (p) {
        return '<div class="planRow' + (p.switchedOn ? ' on' : '') + '">' +
          '<div class="planHead"><b>' + VC.esc(p.name) + '</b>' +
          (p.switchedOn ? '<span class="chip lime">switched on for you</span>' : '') + '</div>' +
          '<ul class="planList">' + p.includes.map(function (x) { return '<li>' + VC.esc(x) + '</li>'; }).join('') + '</ul></div>';
      }).join('');
      box.innerHTML = rows + '<div class="note" style="margin-top:10px">' + VC.esc(d.note) + '</div>';
    }).catch(function (e) { needSignIn(box, 'Your plan'); });
  }

  /* ---------- archive ---------- */
  var archiveGames = [];
  function renderArchive() {
    var box = $('#archiveList');
    if (!box) return;
    if (!signedIn()) { needSignIn(box, 'The game archive'); return; }
    api('/api/games/mine').then(function (d) {
      archiveGames = d.games || [];
      $('#archiveCount').textContent = archiveGames.length;
      if (!archiveGames.length) { box.innerHTML = '<div class="dim pad">No finished games yet. Play one on the Online tab and it appears here.</div>'; return; }
      box.innerHTML = archiveGames.map(function (g, i) {
        var cls = g.result === 'won' ? 'w' : g.result === 'lost' ? 'l' : 'd';
        var res = g.result === 'won' ? 'WON' : g.result === 'lost' ? 'LOST' : 'DRAW';
        var when = g.endedAt ? new Date(g.endedAt).toLocaleDateString() : '';
        return '<div class="pRow arcRow" data-arc="' + i + '"><span class="res ' + cls + '">' + res + '</span>' +
          '<div><div class="ttl">' + (g.color === 'white' ? 'White' : 'Black') + ' vs ' + VC.esc(g.opponent) + VC.nameChip(g.opponentPlan, g.opponentRole) + '</div>' +
          '<div class="sub">' + VC.esc(g.reason || '') + ' · ' + g.moves + ' moves · ' + when + '</div></div>' +
          '<div class="right">›</div></div>';
      }).join('');
      VC.$$('#archiveList .arcRow').forEach(function (row) {
        row.onclick = function () { openAnalysis(archiveGames[Number(row.getAttribute('data-arc'))]); };
      });
    }).catch(function () { needSignIn(box, 'The game archive'); });
  }

  /* ---------- analysis screen ---------- */
  var A = { game: null, chess: null, board: null, ply: 0, moves: [], jobId: null, timer: null };
  function openAnalysis(game) {
    A.game = game;
    A.moves = [];
    A.ply = 0;
    A.jobId = null;
    A.chess = new Chess();
    VC.setScreen('analysis');
    $('#analysisTitle').textContent = (game.color === 'white' ? 'White' : 'Black') + ' vs ' + game.opponent;
    $('#analysisStatus').textContent = 'loading';
    $('#anSummary').innerHTML = '';
    $('#anErr').textContent = '';
    if (!A.board) {
      A.board = new VC.Board($('#analysisBoard'), { chess: A.chess, interactive: false });
    }
    A.board.setChess(A.chess);
    api('/api/games/' + encodeURIComponent(game.id)).then(function (d) {
      A.moves = (d.game && d.game.moves) || [];
      $('#anMoveCount').textContent = A.moves.length;
      $('#analysisStatus').textContent = 'ready';
      renderMoveList();
      renderAnalysisSummary(null);
    }).catch(function (e) { $('#analysisStatus').textContent = 'error'; $('#anErr').textContent = e.message; });
  }
  function renderMoveList() {
    var box = $('#anMoves');
    box.innerHTML = A.moves.map(function (m, i) {
      return '<span class="anMove" data-ply="' + (i + 1) + '">' + (i % 2 === 0 ? ((i / 2 + 1) + '. ') : '') + VC.esc(m.san || m.uci) + '</span>';
    }).join(' ');
    VC.$$('#anMoves .anMove').forEach(function (el) {
      el.onclick = function () { gotoPly(Number(el.getAttribute('data-ply'))); };
    });
  }
  function gotoPly(n) {
    A.chess = new Chess();
    for (var i = 0; i < n && i < A.moves.length; i++) {
      var m = A.moves[i];
      try { A.chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] || 'q' }); } catch (e) { break; }
    }
    A.ply = n;
    A.board.setChess(A.chess);
    if (n > 0) {
      var last = A.moves[n - 1];
      A.board.setLastMove(last.uci.slice(0, 2), last.uci.slice(2, 4));
    }
  }
  function renderAnalysisSummary(res) {
    var box = $('#anSummary');
    if (!res) { box.innerHTML = '<div class="note">Request an analysis and the server replays every move with Stockfish: blunders, mistakes, inaccuracies and an accuracy percentage for both sides.</div>'; return; }
    function side(name, s) {
      return '<div class="anSide"><b>' + name + '</b><span class="acc">' + s.accuracy + '%</span>' +
        '<div class="anLine">' + s.blunders + ' blunders · ' + s.mistakes + ' mistakes · ' + s.inaccuracies + ' inaccuracies · ' + s.best + ' best</div></div>';
    }
    box.innerHTML = side('White', res.white) + side('Black', res.black) +
      '<div class="note">' + VC.esc(res.method) + '. Coaching numbers, not a verdict on anyone.</div>';
    /* mark the moves on the list */
    VC.$$('#anMoves .anMove').forEach(function (el) {
      var ply = Number(el.getAttribute('data-ply'));
      var m = res.plies[ply - 1];
      if (!m) return;
      el.className = 'anMove ' + m.quality;
      el.title = m.quality + ' (' + m.loss + ' centipawns)';
    });
  }
  function requestAnalysis() {
    if (!A.game) return;
    var btn = $('#anRequest');
    btn.disabled = true;
    btn.textContent = 'Analysing…';
    $('#anErr').textContent = '';
    api('/api/games/' + encodeURIComponent(A.game.id) + '/analyse', 'POST', {})
      .then(function (d) {
        A.jobId = d.job.id;
        $('#analysisStatus').textContent = 'analysing';
        pollJob();
      })
      .catch(function (e) {
        btn.disabled = false;
        btn.textContent = 'Request analysis';
        $('#anErr').textContent = e.message;
      });
  }
  function pollJob() {
    if (A.timer) clearTimeout(A.timer);
    A.timer = setTimeout(function () {
      api('/api/analysis/' + encodeURIComponent(A.jobId)).then(function (d) {
        if (d.job.status === 'running') { pollJob(); return; }
        var btn = $('#anRequest');
        btn.disabled = false;
        btn.textContent = 'Request analysis';
        if (d.job.status === 'done' && d.job.result) {
          $('#analysisStatus').textContent = 'analysed';
          renderAnalysisSummary(d.job.result);
        } else {
          $('#analysisStatus').textContent = 'failed';
          $('#anErr').textContent = (d.job.result && d.job.result.error) || 'the analysis failed';
        }
      }).catch(function (e) {
        $('#anErr').textContent = e.message;
        $('#analysisStatus').textContent = 'error';
        var btn = $('#anRequest');
        btn.disabled = false;
        btn.textContent = 'Request analysis';
      });
    }, 1500);
  }

  /* ---------- following + leaderboard ---------- */
  function renderFollowing() {
    var box = $('#followingList');
    if (!box) return;
    if (!signedIn()) { needSignIn(box, 'Following'); return; }
    api('/api/following').then(function (d) {
      var list = d.following || [];
      $('#followingCount').textContent = list.length;
      if (!list.length) { box.innerHTML = '<div class="dim pad">You are not following anyone yet. Search a player below and follow them.</div>'; return; }
      box.innerHTML = list.map(function (u) {
        return '<div class="pRow"><div class="avatar">' + VC.esc((u.handle || '?').charAt(0).toUpperCase()) + '</div>' +
          '<div><div class="ttl">' + VC.esc(u.handle) + VC.nameChip(u.plan, u.role) + '</div><div class="sub">rating ' + u.rating + ' · ' + (u.ratedGames || 0) + ' rated games</div></div>' +
          '<div class="right"><a href="#" data-unfollow="' + VC.esc(u.handle) + '">unfollow</a></div></div>';
      }).join('');
      VC.$$('#followingList a[data-unfollow]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          api('/api/follow/' + encodeURIComponent(a.getAttribute('data-unfollow')), 'DELETE')
            .then(function () { VC.toast('Unfollowed'); renderFollowing(); })
            .catch(function (x) { VC.toast(x.message); });
        };
      });
    }).catch(function () { needSignIn(box, 'Following'); });
  }
  function renderLeaderboard() {
    var box = $('#leaderList');
    if (!box) return;
    if (!signedIn()) { needSignIn(box, 'The leaderboard'); return; }
    api('/api/leaderboard').then(function (d) {
      var list = d.leaders || d.leaderboard || d.players || [];
      if (!list.length) { box.innerHTML = '<div class="dim pad">No rated games played yet.</div>'; return; }
      box.innerHTML = list.slice(0, 10).map(function (u, i) {
        return '<div class="pRow"><div class="num">' + (i + 1) + '</div><div><div class="ttl">' + VC.esc(u.handle) + VC.nameChip(u.plan, u.role) + '</div>' +
          '<div class="sub">' + (u.ratedGames || 0) + ' rated games</div></div><div class="right">' + u.rating + '</div></div>';
      }).join('');
    }).catch(function () { needSignIn(box, 'The leaderboard'); });
  }

  /* ---------- report form ---------- */
  function openReport(targetHandle) {
    var box = $('#onlineReportBox');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<div class="cardHead"><h3>Report a problem</h3><span class="chip dim">goes to a moderator</span></div>' +
      '<div class="note">Reports go into the moderator queue on this server. They are read by a person, not by a program.</div>' +
      '<div class="searchRow" style="margin-top:9px"><input id="reportTarget" type="text" placeholder="player handle (optional)" value="' + VC.esc(targetHandle || '') + '"></div>' +
      '<div class="searchRow" style="margin-top:8px"><input id="reportReason" type="text" placeholder="what happened (3+ words)" maxlength="60"></div>' +
      '<button class="btn primary wide" id="reportSend" style="margin-top:9px">Send report</button>' +
      '<div class="authErr" id="reportErr"></div>';
    $('#reportSend').onclick = function () {
      var btn = $('#reportSend');
      btn.disabled = true;
      api('/api/reports', 'POST', {
        targetHandle: ($('#reportTarget').value || '').trim() || null,
        reason: ($('#reportReason').value || '').trim()
      }).then(function () {
        box.hidden = true;
        VC.toast('Report sent to the moderator queue');
      }).catch(function (e) {
        btn.disabled = false;
        $('#reportErr').textContent = e.message;
      });
    };
  }

  /* ---------- moderator + admin ---------- */
  function renderMod() {
    var card = $('#modCard');
    if (!card) return;
    var role = O.me && O.me.role;
    var isMod = role === 'moderator' || role === 'admin';
    card.hidden = !isMod;
    if (!isMod) return;
    api('/api/mod/reports').then(function (d) {
      var list = d.reports || [];
      $('#modCount').textContent = list.length;
      var box = $('#modList');
      if (!list.length) { box.innerHTML = '<div class="dim pad">The queue is empty.</div>'; return; }
      box.innerHTML = list.map(function (r) {
        return '<div class="pRow"><div><div class="ttl">' + VC.esc(r.reason) + VC.nameChip(r.targetPlan, r.targetRole) + '</div>' +
          '<div class="sub">' + VC.esc(r.reporterHandle || 'player') + (r.targetHandle ? ' → ' + VC.esc(r.targetHandle) : '') + ' · ' + VC.esc(r.status) + '</div></div>' +
          '<div class="right"><a href="#" data-review="' + VC.esc(r.id) + '">review</a></div></div>';
      }).join('');
      VC.$$('#modList a[data-review]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          api('/api/mod/reports/' + encodeURIComponent(a.getAttribute('data-review')) + '/review', 'POST', { action: 'dismiss' })
            .then(function () { VC.toast('Report reviewed'); renderMod(); })
            .catch(function (x) { VC.toast(x.message); });
        };
      });
    }).catch(function () { $('#modList').innerHTML = '<div class="dim pad">Could not load the queue.</div>'; });
  }
  function renderAdmin() {
    var card = $('#adminCard');
    if (!card) return;
    var isAdmin = O.me && O.me.role === 'admin';
    card.hidden = !isAdmin;
    if (!isAdmin) return;
    api('/api/admin/users').then(function (d) {
      var box = $('#adminList');
      box.innerHTML = (d.users || []).slice(0, 20).map(function (u) {
        return '<div class="pRow"><div><div class="ttl">' + VC.esc(u.handle) + (u.isGuest ? ' <span class="chip dim">guest</span>' : '') + '</div>' +
          '<div class="sub">' + VC.esc(u.role) + ' · ' + VC.esc(u.plan) + ' · rating ' + u.rating + '</div></div>' +
          '<div class="right"><a href="#" data-role="' + VC.esc(u.id) + '">role</a> <a href="#" data-plan="' + VC.esc(u.id) + '">plan</a></div></div>';
      }).join('');
      VC.$$('#adminList a[data-role]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          var id = a.getAttribute('data-role');
          var next = prompt('Role for this account: player, moderator or admin', 'player');
          if (!next) return;
          api('/api/admin/users/' + encodeURIComponent(id) + '/role', 'POST', { role: next.trim() })
            .then(function () { VC.toast('Role updated'); renderAdmin(); })
            .catch(function (x) { VC.toast(x.message); });
        };
      });
      VC.$$('#adminList a[data-plan]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          var id = a.getAttribute('data-plan');
          var next = prompt('Plan for this account: free or premium', 'premium');
          if (!next) return;
          api('/api/admin/users/' + encodeURIComponent(id) + '/plan', 'POST', { plan: next.trim() })
            .then(function () { VC.toast('Plan updated'); renderAdmin(); renderPlans(); })
            .catch(function (x) { VC.toast(x.message); });
        };
      });
    }).catch(function () { $('#adminList').innerHTML = '<div class="dim pad">Could not load accounts.</div>'; });
  }

  function loadAll() {
    renderPlans();
    renderArchive();
    renderFollowing();
    renderLeaderboard();
    renderMod();
    renderAdmin();
  }

  VC.Features = {
    loadAll: loadAll, renderPlans: renderPlans, renderArchive: renderArchive,
    renderFollowing: renderFollowing, renderLeaderboard: renderLeaderboard,
    openAnalysis: openAnalysis, openReport: openReport, renderMod: renderMod, renderAdmin: renderAdmin,
    gotoPly: gotoPly, requestAnalysis: requestAnalysis
  };

  /* wiring: this file is loaded at the end of the body, so the elements exist */
  (function wire() {
    var b;
    if ((b = $('#analysisBack'))) b.onclick = function () { VC.setScreen('players'); };
    if ((b = $('#anStart'))) b.onclick = function () { gotoPly(0); };
    if ((b = $('#anPrev'))) b.onclick = function () { gotoPly(Math.max(0, A.ply - 1)); };
    if ((b = $('#anNext'))) b.onclick = function () { gotoPly(Math.min(A.moves.length, A.ply + 1)); };
    if ((b = $('#anRequest'))) b.onclick = requestAnalysis;
  })();
})(window.VC);

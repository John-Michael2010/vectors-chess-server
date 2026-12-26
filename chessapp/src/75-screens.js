(function (VC) {
  'use strict';
  var $ = VC.$, $$ = VC.$$;
  var S = VC.S;

  /* ============================== LESSONS ============================== */
  var openLevel = null;
  function stars(n) {
    var out = '';
    for (var i = 0; i < 3; i++) out += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
    return out;
  }
  function renderLessonList() {
    var box = $('#lessonLevels');
    if (!box) return;
    var all = VC.Lesson.counts();
    $('#lessonProgressChip').textContent = all.done + ' of ' + all.total + ' · ' + all.stars + '★';
    box.innerHTML = '';
    VC.CURRICULUM.forEach(function (lv) {
      var c = VC.Lesson.levelCounts(lv);
      var card = document.createElement('div');
      card.className = 'levelCard';
      var open = openLevel === lv.id || (openLevel === null && c.done < c.total);
      card.innerHTML = '<div class="levelHead" data-level="' + lv.id + '">' +
        '<div class="levelNum">' + lv.id + '</div>' +
        '<div><div class="nm">' + VC.esc(lv.name) + '</div><div class="bl">' + VC.esc(lv.blurb) + '</div></div>' +
        '<div class="levelBar">' + c.done + '/' + c.total + '<br>' + c.stars + '★</div></div>' +
        '<div class="levelLessons"' + (open ? '' : ' hidden') + '></div>';
      box.appendChild(card);
      var list = card.querySelector('.levelLessons');
      lv.lessons.forEach(function (ls) {
        var row = document.createElement('div');
        row.className = 'lessonRow' + (VC.Lesson.isDone(ls.id) ? ' done' : '');
        row.innerHTML = '<div><div class="lname">' + VC.esc(ls.title) + '</div><div class="lsub">' + ls.tasks.length +
          (ls.tasks.length === 1 ? ' task' : ' tasks') + '</div></div>' +
          '<div class="stars">' + stars(VC.Lesson.lessonStars(ls.id)) + '</div>';
        row.onclick = function () { openLesson(ls.id); };
        list.appendChild(row);
      });
      card.querySelector('.levelHead').onclick = function () {
        openLevel = (openLevel === lv.id) ? -1 : lv.id;
        renderLessonList();
      };
    });
  }
  function openLesson(lessonId) {
    if (!VC.Lesson.start(lessonId)) return;
    VC.setScreen('lesson');
    VC.Lesson.attachBoard($('#lessonBoard'));
    VC.Lesson.renderTask();
    var fb = $('#lessonFeedback');
    if (fb) { fb.className = 'lessonFeedback'; fb.textContent = 'Your move.'; }
  }
  function lessonHint() { VC.Lesson.hint(); }
  function lessonRetry() { VC.Lesson.retry(); }
  function lessonNext() {
    var r = VC.Lesson.next();
    if (r === 'lessons' || r === 'done') {
      if (r === 'done') VC.toast('Lesson finished');
      renderLessonList();
      VC.setScreen('lessons');
      return;
    }
    VC.Lesson.renderTask();
  }

  /* ============================== PLAYERS ============================== */
  function ago(ts) {
    var d = ts - Date.now();
    if (d <= 0) return 'live now';
    return 'starts in ' + VC.fmtSec(d);
  }
  function renderProfile() {
    var p = VC.Profiles.current();
    var elo = (p && p.data && p.data.elo) ? p.data.elo : { rating: 1200, games: 0, history: [] };
    var prov = (elo.games || 0) < VC.Elo.PROVISIONAL_GAMES;
    var hist = (elo.history || []).slice(0, 5);
    var rows = hist.length ? hist.map(function (h) {
      var cls = h.result === '1-0' ? 'w' : h.result === '0-1' ? 'l' : 'd';
      var res = h.result === '1-0' ? 'W' : h.result === '0-1' ? 'L' : 'D';
      return '<div class="histRow"><span class="res ' + cls + '">' + res + '</span><span>' + VC.esc(h.levelLabel || 'Bot') + ' ' + (h.levelRating || '') + '</span>' +
        '<span class="delta ' + (h.delta >= 0 ? 'up' : 'down') + '">' + (h.delta >= 0 ? '+' : '') + h.delta + '</span></div>';
    }).join('') : '<div class="dim" style="font-size:12px">No rated games yet.</div>';
    $('#profileCard').innerHTML =
      '<div class="pRow"><div class="avatar">' + VC.esc(p ? p.initial : '?') + '</div><div><div class="ttl">' + VC.esc(p ? p.name : 'Not signed in') + '</div>' +
      '<div class="sub">' + (p ? 'Local profile on this device' : 'Guest on this device: nothing is saved') + '</div></div>' +
      '<div class="right">' + (p ? '<a href="#" id="signOutLink">Sign out</a>' : '<a href="#" id="createProfileLink">Create a profile</a>') + '</div></div>' +
      '<div class="ratingRow"><div class="ratingBig">' + (elo.rating || 1200) + '</div><div class="ratingTag">' +
      (prov ? 'provisional ' + (elo.games || 0) + '/' + VC.Elo.PROVISIONAL_GAMES : 'established') + '</div></div>' +
      '<div class="spark">' + VC.Elo.sparkline(elo.history, 300, 44) + '</div>' +
      '<div class="ratingNote">Rating from games against the bot, K ' + ((elo.games || 0) < VC.Elo.PROVISIONAL_GAMES ? 40 : 20) +
      '. It estimates your level against these bots. It is not a Lichess or FIDE rating.</div>' +
      '<div style="margin-top:12px">' + rows + '</div>' +
      (VC.store.persistent ? '' : '<div class="storageWarn">Storage is blocked in this browser. This profile and its rating last only until you close the page, and nothing here can change that from inside the app.</div>');
    var so = $('#signOutLink');
    if (so) so.onclick = function (e) { e.preventDefault(); signOut(); };
    var cp = $('#createProfileLink');
    if (cp) cp.onclick = function (e) {
      e.preventDefault();
      VC.store.del('vc.localGuest');
      renderAuth();
      $('#auth').hidden = false;
    };
  }
  function loadPlayers() {
    renderProfile();
    renderGames();
    loadTournaments();
    loadTV();
  }
  function loadTournaments() {
    var box = $('#tourList');
    box.innerHTML = '<div class="dim pad">Loading tournaments from Lichess…</div>';
    VC.Lichess.tournaments().then(function (list) {
      var now = Date.now();
      list.sort(function (a, b) {
        var al = (a.startsAt || 0) <= now ? 0 : 1, bl = (b.startsAt || 0) <= now ? 0 : 1;
        if (al !== bl) return al - bl;
        if (al === 0) return (b.players || 0) - (a.players || 0);
        return (a.startsAt || 0) - (b.startsAt || 0);
      });
      var live = list.filter(function (t) { return (t.startsAt || 0) <= Date.now(); }).slice(0, 5);
      var soon = list.filter(function (t) { return (t.startsAt || 0) > Date.now(); }).slice(0, 3);
      var shown = live.concat(soon);
      if (!shown.length) { box.innerHTML = '<div class="dim pad">No tournaments listed right now.</div>'; return; }
      box.innerHTML = shown.map(function (t) {
        return '<a class="pRow" href="' + t.url + '" target="_blank" rel="noopener">' +
          '<div><div class="ttl">' + VC.esc(t.name) + '</div>' +
          '<div class="sub">' + VC.esc(t.system) + ' · ' + VC.esc(t.clock) + ' · ' + t.players + ' players' + (t.rated ? ' · rated' : '') + '</div></div>' +
          '<div class="right">' + VC.esc(ago(t.startsAt)) + '<br><span class="live">open on Lichess</span></div></a>';
      }).join('');
      $('#lichessState').textContent = 'Lichess live';
      $('#lichessState').className = 'chip lime';
    }).catch(function (e) {
      $('#lichessState').textContent = 'Lichess offline';
      $('#lichessState').className = 'chip red';
      box.innerHTML = '<div class="dim pad">Could not reach Lichess from this browser (' + VC.esc(e.message) + '). ' +
        '<a href="https://lichess.org/tournament" target="_blank" rel="noopener">Open tournaments on lichess.org</a></div>';
    });
  }
  function loadTV() {
    var box = $('#tvList');
    box.innerHTML = '<div class="dim pad">Loading Lichess TV…</div>';
    VC.Lichess.tvChannels().then(function (ch) {
      var keys = ['blitz', 'bullet', 'rapid', 'best'].filter(function (k) { return ch[k]; });
      if (!keys.length) { box.innerHTML = '<div class="dim pad">No live games right now.</div>'; return; }
      box.innerHTML = keys.map(function (k) {
        var c = ch[k];
        return '<div class="pRow" id="tv-' + k + '"><div><div class="ttl">' + VC.esc(k === 'best' ? 'Top rated' : k) + ' TV</div>' +
          '<div class="sub">' + VC.esc((c.user && c.user.name) || '?') + ' · ' + (c.rating || '') + '</div></div>' +
          '<div class="right"><span class="live">● live</span><br><a href="' + VC.Lichess.tvUrl(k === 'best' ? '' : k) + '" target="_blank" rel="noopener">watch</a></div></div>';
      }).join('');
      keys.slice(0, 3).forEach(function (k) {
        VC.Lichess.gameInfo(ch[k].gameId).then(function (g) {
          var row = document.getElementById('tv-' + k);
          if (!row) return;
          var w = g.white.name + (g.white.rating ? ' (' + g.white.rating + ')' : '');
          var b = g.black.name + (g.black.rating ? ' (' + g.black.rating + ')' : '');
          row.querySelector('.sub').textContent = w + ' vs ' + b;
        }).catch(function () {});
      });
    }).catch(function (e) {
      box.innerHTML = '<div class="dim pad">Lichess TV is not reachable from this browser (' + VC.esc(e.message) + '). ' +
        '<a href="https://lichess.org/tv" target="_blank" rel="noopener">Open Lichess TV</a></div>';
    });
  }
  function doUserSearch() {
    var input = $('#userInput');
    var name = (input.value || '').trim();
    var box = $('#userResult');
    if (!name) { box.innerHTML = '<div class="dim pad">Type a Lichess username.</div>'; return; }
    box.innerHTML = '<div class="dim pad">Looking up ' + VC.esc(name) + '…</div>';
    VC.Lichess.user(name).then(function (u) {
      var ids = [u.username || u.id];
      return VC.Lichess.statuses(ids).then(function (st) {
        var online = !!(st && st[0] && st[0].online);
        var p = u.perfs || {};
        function r(k) { return p[k] ? p[k].rating + (p[k].prov ? '?' : '') : '—'; }
        box.innerHTML =
          '<div class="pRow"><div class="avatar">' + VC.esc((u.username || '?').slice(0, 2).toUpperCase()) + '</div>' +
          '<div><div class="ttl">' + (u.title ? '<span class="tagline">' + VC.esc(u.title) + '</span>' : '') + VC.esc(u.username || u.id) + '</div>' +
          '<div class="sub">' + (online ? '<span class="live">● online</span>' : '<span class="dead">○ offline</span>') + '</div></div>' +
          '<div class="right"><a href="' + VC.Lichess.userUrl(u.username || u.id) + '" target="_blank" rel="noopener">profile</a></div></div>' +
          '<div class="statGrid">' +
          '<div class="stat"><div class="k">Bullet</div><div class="v">' + r('bullet') + '</div></div>' +
          '<div class="stat"><div class="k">Blitz</div><div class="v">' + r('blitz') + '</div></div>' +
          '<div class="stat"><div class="k">Rapid</div><div class="v">' + r('rapid') + '</div></div>' +
          '<div class="stat"><div class="k">Classical</div><div class="v">' + r('classical') + '</div></div>' +
          '</div>';
      });
    }).catch(function (e) {
      box.innerHTML = '<div class="dim pad">No player called "' + VC.esc(name) + '" came back (' + VC.esc(e.message) + '). ' +
        '<a href="https://lichess.org/@/' + encodeURIComponent(name) + '" target="_blank" rel="noopener">Try on lichess.org</a></div>';
    });
  }
  function renderGames() {
    var box = $('#gamesList');
    if (!box) return;
    $('#gamesCount').textContent = S.games.length;
    if (!S.games.length) { box.innerHTML = '<div class="dim pad">No games yet. Play one and it shows up here with its report.</div>'; return; }
    box.innerHTML = S.games.map(function (g, i) {
      var res = g.result === '1-0' ? 'You won' : g.result === '0-1' ? 'Lost' : 'Draw';
      var when = new Date(g.startedAt).toLocaleDateString();
      var chip = g.integrity ? '<span class="chip ' + (g.integrity.score >= 85 ? 'lime' : '') + '">' + g.integrity.score + '/100</span>' : '<span class="chip dim">not analysed</span>';
      return '<div class="pRow" data-game="' + i + '"><div><div class="ttl">' + res + ' vs Stockfish</div>' +
        '<div class="sub">' + when + ' · ' + Math.ceil(g.moves.length / 2) + ' moves</div></div>' +
        '<div class="right">' + chip + '</div></div>';
    }).join('');
    $$('#gamesList .pRow').forEach(function (row) {
      row.onclick = function () {
        var g = S.games[parseInt(row.getAttribute('data-game'), 10)];
        if (g) VC.openReport(g);
      };
    });
  }

  /* ============================== REPORT ============================== */
  function openReport(g) {
    S.report = g;
    renderReport();
    VC.setScreen('report');
  }
  function renderReport() {
    var g = S.report;
    var body = $('#reportBody');
    if (!g) { body.innerHTML = '<div class="card">No game selected.</div>'; return; }
    var ig = g.integrity;
    var head = '<div class="card"><div class="chip ' + (ig ? (ig.score >= 85 ? 'lime' : '') : 'dim') + '">integrity report</div>' +
      '<div style="margin-top:12px;display:flex;align-items:flex-end;gap:12px">' +
      '<div class="scoreBig ' + (ig ? (ig.score >= 85 ? 'good' : ig.score >= 65 ? 'mid' : 'bad') : '') + '">' + (ig ? ig.score : '—') + '</div>' +
      '<div style="padding-bottom:6px"><div style="font-weight:800">' + (ig ? ig.band : 'not analysed') + '</div>' +
      '<div class="dim" style="font-size:11.5px">' + (g.result === '1-0' ? 'You won' : g.result === '0-1' ? 'You lost' : 'Draw') +
      ' · ' + new Date(g.startedAt).toLocaleString() + '</div></div></div>' +
      '<div class="note">This is a signal, not a verdict. It is measured in your browser from one game, and a browser can be tampered with. Nothing here bans anyone.</div></div>';

    if (!ig) {
      body.innerHTML = head + '<div class="card"><h3>Not analysed yet</h3><p class="body">Run Stockfish over your moves to get the numbers.</p>' +
        '<div style="margin-top:12px"><button class="btn primary wide" id="repAnalyse">Analyse this game</button></div></div>';
      var btn = $('#repAnalyse');
      if (btn) btn.onclick = function () {
        btn.disabled = true; btn.textContent = 'Analysing…';
        VC.Integrity.analyze(g, S.engine, function (d, t) { btn.textContent = 'Move ' + d + ' of ' + t; })
          .then(function () { saveReportGame(g); renderReport(); })
          .catch(function (e) { VC.toast('Analysis failed: ' + e.message); btn.disabled = false; btn.textContent = 'Analyse this game'; });
      };
      return;
    }

    var m = ig.metrics;
    var flags = ig.flags.length ? ig.flags.map(function (f) {
      return '<div class="flag"><b>' + VC.esc(f.label) + '</b><br>' + VC.esc(f.detail) + '</div>';
    }).join('') : '<div class="flag ok"><b>No signals found</b><br>Nothing in this game looked out of the ordinary for the checks below.</div>';

    body.innerHTML = head +
      '<div class="card"><h3>Numbers</h3><div class="statGrid">' +
      '<div class="stat"><div class="k">Accuracy est.</div><div class="v">' + m.accuracy + '%</div></div>' +
      '<div class="stat"><div class="k">Top move match</div><div class="v">' + Math.round(m.topMatchRate * 100) + '%<small> ' + m.topMatches + '/' + m.movesAnalyzed + '</small></div></div>' +
      '<div class="stat"><div class="k">Avg cp loss</div><div class="v">' + m.avgCpLoss + '</div></div>' +
      '<div class="stat"><div class="k">Median think</div><div class="v">' + (m.medianMs / 1000).toFixed(1) + '<small>s</small></div></div>' +
      '<div class="stat"><div class="k">Think time spread</div><div class="v">' + m.stdevMs + '<small>ms</small></div></div>' +
      '<div class="stat"><div class="k">Instant strong</div><div class="v">' + m.instantStrong + '</div></div>' +
      '</div></div>' +
      '<div class="card"><h3>Why this score</h3>' + flags + '</div>' +
      '<div class="card"><h3>How it was measured</h3><p class="body">' + VC.esc(ig.method.perPosition) + ' with ' + VC.esc(ig.method.engine) +
      '. Accuracy uses ' + VC.esc(ig.method.accuracyFormula) + '. Computed ' + new Date(ig.computedAt).toLocaleString() + '.</p>' +
      '<div class="note">A server would replay these moves, re-run the engine itself and compare the result with your history before anything happened to an account.</div></div>' +
      '<div class="card"><h3>Export</h3><p class="body">JSON with every move, its think time, the engine\'s answer and the whole report.</p>' +
      '<div class="btnRow two" style="margin-top:10px"><button class="btn" id="repCopy">Copy JSON</button><button class="btn primary" id="repExport">Save JSON</button></div></div>';

    $('#repCopy').onclick = function () {
      VC.copyText(JSON.stringify(VC.Integrity.exportShape(g), null, 2))
        .then(function () { VC.toast('JSON copied'); })
        .catch(function () { VC.toast('Copy failed'); });
    };
    $('#repExport').onclick = function () {
      var ok = VC.download('vectors-chess-' + g.id + '.json', JSON.stringify(VC.Integrity.exportShape(g), null, 2), 'application/json');
      VC.toast(ok ? 'Saved' : 'Could not save');
    };
  }
  function saveReportGame(g) {
    for (var i = 0; i < S.games.length; i++) {
      if (S.games[i].id === g.id) { S.games[i] = JSON.parse(JSON.stringify(g)); break; }
    }
    VC.store.set('vc.games', S.games);
    renderGames();
  }


  /* ============================== RESULT MODAL ============================== */
  function reasonText(r) {
    var map = {
      checkmate: 'Checkmate', resign: 'Resignation', resignation: 'Resignation',
      flag: 'Out of time', timeout: 'Out of time', stalemate: 'Stalemate',
      'insufficient material': 'Insufficient material', 'threefold repetition': 'Threefold repetition',
      'fifty-move rule': 'Fifty-move rule', draw: 'Draw', finished: 'Game over', test: 'Game over'
    };
    return map[String(r || '').toLowerCase()] || (r ? String(r) : 'Game over');
  }
  function showResult(o) {
    var modal = $('#resultModal');
    $('#rmKicker').textContent = o.kicker || 'Game over';
    var res = $('#rmResult');
    res.textContent = o.outcome === 'won' ? 'YOU WON' : o.outcome === 'lost' ? 'YOU LOST' : 'DRAW';
    res.className = 'modalResult ' + o.outcome;
    $('#rmReason').textContent = o.reason || '';
    var rt = $('#rmRating');
    if (o.rating && typeof o.rating.before === 'number') {
      var d = o.rating.after - o.rating.before;
      rt.innerHTML = 'Rating ' + o.rating.before + ' &rarr; ' + o.rating.after +
        ' <span class="' + (d >= 0 ? 'up' : 'down') + '">(' + (d >= 0 ? '+' : '') + d + ')</span>' +
        '<small>' + (o.rating.note || '') + '</small>';
    } else {
      rt.innerHTML = o.rating && o.rating.note ? '<small>' + o.rating.note + '</small>' : '';
    }
    var prim = $('#rmPrimary'), sec = $('#rmSecondary'), close = $('#rmClose');
    prim.textContent = (o.primary && o.primary.label) || 'New game';
    prim.onclick = function () { modal.hidden = true; if (o.primary && o.primary.fn) o.primary.fn(); };
    sec.textContent = (o.secondary && o.secondary.label) || 'Close';
    sec.onclick = function () { modal.hidden = true; if (o.secondary && o.secondary.fn) o.secondary.fn(); };
    close.onclick = function () { modal.hidden = true; };
    modal.hidden = false;
  }
  VC.showResult = showResult;
  VC.reasonText = reasonText;

  /* ============================== LOCAL ACCOUNT ============================== */
  var pendingId = null;
  function authErr(msg, which) { $(which === 2 ? '#authErr2' : '#authErr').textContent = msg || ''; }
  function renderAuth() {
    var list = VC.Profiles.list();
    var box = $('#authList');
    box.innerHTML = '';
    if (list.length) {
      var lbl = document.createElement('div');
      lbl.className = 'authLabel';
      lbl.textContent = 'Sign in';
      box.appendChild(lbl);
      list.forEach(function (p) {
        var row = document.createElement('div');
        row.className = 'authRow';
        var elo = (p.data && p.data.elo) ? p.data.elo : { rating: 1200, games: 0 };
        row.innerHTML = '<div class="av">' + VC.esc(p.initial) + '</div><div><div class="nm">' + VC.esc(p.name) +
          '</div><div class="mt">' + elo.rating + ' · ' + (elo.games || 0) + ' games</div></div><div class="arrow">›</div>';
        row.onclick = function () { showSignIn(p); };
        box.appendChild(row);
      });
    }
    $('#authCreateLabel').textContent = list.length ? 'Create another profile' : 'Create a profile';
    storageWarn();
  }
  function showSignIn(p) {
    pendingId = p.id;
    $('#authWho').textContent = 'Sign in as ' + p.name;
    $('#authSignBox').hidden = false;
    $('#authCreateBox').hidden = true;
    authErr('', 2);
    $('#authPin2').value = '';
    setTimeout(function () { $('#authPin2').focus(); }, 50);
  }
  function backToCreate() {
    pendingId = null;
    $('#authSignBox').hidden = true;
    $('#authCreateBox').hidden = false;
    authErr('', 2);
    authErr('');
  }
  function storageWarn() {
    var box = $('#authStorageWarn');
    if (!box) return;
    box.hidden = VC.store.persistent;
  }
  function doCreate() {
    var name = ($('#authName').value || '').trim();
    var pin = ($('#authPin').value || '').trim();
    if (name.length < 2) { authErr('Give a name with at least 2 letters.'); return; }
    if (!/^[0-9]{4,6}$/.test(pin)) { authErr('The PIN must be 4 to 6 digits.'); return; }
    authErr('');
    var btn = $('#authCreate');
    if (btn) { btn.disabled = true; btn.textContent = 'Creating…'; }
    var reset = function () { if (btn) { btn.disabled = false; btn.textContent = 'Create profile'; } };
    var fail = function (e) {
      reset();
      authErr('Could not create the profile: ' + ((e && e.message) || 'unknown error') + '. Try again.');
    };
    var made;
    try { made = VC.Profiles.create(name, pin); } catch (e) { fail(e); return; }
    Promise.resolve(made).then(function (p) {
      reset();
      if (!p) { fail(new Error('nothing was saved')); return; }
      enterApp(p);
    }).catch(fail);
  }
  function doSignIn() {
    var p = VC.Profiles.byId(pendingId);
    if (!p) { backToCreate(); return; }
    var pin = ($('#authPin2').value || '').trim();
    if (!pin) { authErr('Enter your PIN.', 2); return; }
    var go = $('#authGo');
    if (go) { go.disabled = true; go.textContent = 'Checking…'; }
    var done = function () { if (go) { go.disabled = false; go.textContent = 'Sign in'; } };
    var verified;
    try { verified = VC.Profiles.verify(p, pin); } catch (e) {
      done(); authErr('Could not check the PIN: ' + ((e && e.message) || 'unknown error'), 2); return;
    }
    Promise.resolve(verified).then(function (ok) {
      done();
      if (!ok) { authErr('Wrong PIN. Try again.', 2); return; }
      VC.Profiles.signIn(p.id);
      var cur = VC.Profiles.current();
      if (!cur) { authErr('That profile could not be opened. Create it again.', 2); return; }
      enterApp(cur);
    }).catch(function (e) { done(); authErr('Could not check the PIN: ' + ((e && e.message) || 'unknown error'), 2); });
  }
  function enterAsGuest() {
    VC.store.set('vc.localGuest', true);
    S.puzSolved = VC.store.get('vc.puzzles', []);
    $('#auth').hidden = true;
    $('#authPin').value = '';
    $('#authPin2').value = '';
    VC.puzAPI.grid();
    VC.playAPI.newGame();
    renderProfile();
    renderGames();
    VC.toast('Playing as a guest on this device');
  }
  function enterApp(p) {
    S.puzSolved = ((p && p.data && p.data.puzzles) || []).slice();
    VC.store.set('vc.puzzles', S.puzSolved);
    $('#auth').hidden = true;
    $('#authPin').value = '';
    $('#authPin2').value = '';
    VC.puzAPI.grid();
    VC.playAPI.newGame();
    renderProfile();
    renderGames();
    storageWarn();
    VC.toast(VC.store.persistent ? ('Signed in as ' + p.name)
      : ('Signed in as ' + p.name + ' — this session only, storage is blocked'));
  }
  function signOut() {
    VC.Profiles.signOut();
    location.reload();
  }

  /* ============================== INIT ============================== */
  function bind() {
    $$('#tabbar button').forEach(function (b) {
      b.onclick = function () { VC.setScreen(b.getAttribute('data-go')); };
    });
    $('#btnNew').onclick = function () { VC.playAPI.newGame(); };
    $('#heroPlayPlayer').onclick = function () {
      VC.setScreen('online');
      if (VC.Online && VC.Online.me) {
        VC.toast('Looking for a player…');
        setTimeout(function () { if (VC.Online.startMatch) VC.Online.startMatch(); }, 300);
      } else {
        VC.toast('Sign in to the server below to play a person');
        setTimeout(function () { var i = $('#onHandle'); if (i) i.scrollIntoView({ block: 'center' }); }, 250);
      }
    };
    $('#heroPlayBot').onclick = function () {
      VC.setScreen('play');
      VC.playAPI.newGame();
      VC.toast('New game against the bot');
    };
    $('#btnUndo').onclick = function () { VC.playAPI.undo(); };
    $('#btnHint').onclick = function () { VC.playAPI.hint(); };
    $('#btnFlip').onclick = function () {
      S.orientation = S.orientation === 'w' ? 'b' : 'w';
      VC.store.set('vc.orient', S.orientation);
      S.board.setOrientation(S.orientation);
    };
    $('#puzHint').onclick = function () { VC.puzAPI.hint(); };
    $('#puzRetry').onclick = function () { VC.puzAPI.retry(); };
    $('#puzNext').onclick = function () { VC.puzAPI.next(); };
    $('#lessonBack').onclick = function () { renderLessonList(); VC.setScreen('lessons'); };
    $('#lessonNext').onclick = lessonNext;
    $('#lessonHint').onclick = lessonHint;
    $('#lessonRetry').onclick = lessonRetry;
    $('#userSearch').onclick = doUserSearch;
    $('#userInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doUserSearch(); } });
    $('#reportBack').onclick = function () { VC.setScreen('players'); };
    $('#authCreate').onclick = doCreate;
    $('#authSkip').onclick = enterAsGuest;
    $('#authGo').onclick = doSignIn;
    $('#authBack').onclick = backToCreate;
    $('#authPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doCreate(); } });
    $('#authPin2').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSignIn(); } });
  }

  function start() {
    try { startInner(); }
    catch (e) {
      VC.showError('The app could not start: ' + ((e && e.message) || 'unknown error') + '. Reload the page.');
      var a = $('#auth'); if (a) a.hidden = false;
    }
  }
  function startInner() {
    bind();
    renderLessonList();
    VC.puzAPI.grid();
    VC.puzAPI.load(0);
    renderGames();
    renderProfile();
    VC.playAPI.renderLevels();
    var prof = VC.Profiles.current();
    if (prof) {
      S.puzSolved = ((prof.data && prof.data.puzzles) || []).slice();
      $('#auth').hidden = true;
    } else if (VC.store.get('vc.localGuest', false)) {
      $('#auth').hidden = true;
    } else {
      renderAuth();
      $('#auth').hidden = false;
    }
    VC.playAPI.newGame();
    VC.setScreen('play');
    S.engine = new VC.Engine();
    S.engine.onStatus = function (state, text) {
      var chip = $('#engineChip');
      chip.className = 'engineChip ' + (state === 'ready' ? 'ready' : state === 'off' ? 'off' : '');
      $('#engineChipText').textContent = text;
    };
    $('#engineChipText').textContent = 'starting engine';
    S.engine.init().then(function (kind) {
      if (kind === 'sf') VC.toast('Stockfish ready');
      if (S.game) S.game.engineId = (kind === 'sf') ? 'Stockfish 10 (asm.js, in-browser)' : 'built-in mini engine (fallback)';
    });
  }
  VC.openReport = openReport;
  VC.loadPlayers = loadPlayers;
  VC.playersAPI = { renderGames: renderGames, load: loadPlayers, renderProfile: renderProfile };
  VC.Lessons = VC.Lessons || {};
  VC.Lessons.renderList = renderLessonList;
  VC.authAPI = { render: renderAuth, create: doCreate, signIn: doSignIn, signOut: signOut, enter: enterApp };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window.VC);

(function (VC) {
  'use strict';
  var $ = VC.$, $$ = VC.$$;

  var S = {
    screen: 'play',
    level: VC.levelByKey(VC.LEGACY_LEVELS[VC.store.get('vc.level', 'l3')] || VC.store.get('vc.level', 'l3')),
    ratingChange: null,
    orientation: VC.store.get('vc.orient', 'w'),
    chess: null, board: null, engine: null,
    game: null, turnStart: 0, thinking: false, hintBusy: false,
    puzzleIndex: 0, puzChess: null, puzBoard: null, puzStep: 0, puzBusy: false,
    puzSolved: VC.store.get('vc.puzzles', []),
    lessonIndex: 0, lessonStep: 0, lessonBoard: null,
    games: VC.store.get('vc.games', []),
    report: null,
    playersLoaded: false
  };
  VC.S = S;

  function engineId() {
    return (S.engine && S.engine.kind === 'sf') ? 'Stockfish 10 (asm.js, in-browser)' : 'built-in mini engine (fallback)';
  }
  function setScreen(name) {
    S.screen = name;
    $$('.screen').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-screen') === name); });
    $$('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-go') === name); });
    window.scrollTo(0, 0);
    if (name === 'players' && !S.playersLoaded) { S.playersLoaded = true; VC.loadPlayers(); }
    if (name === 'players' && VC.Features) VC.Features.loadAll();
    if (name === 'fair' && VC.Features) { VC.Features.renderMod(); VC.Features.renderAdmin(); }
  }
  VC.setScreen = setScreen;

  /* ============================== PLAY ============================== */
  function setStatus(text) { $('#playStatus').textContent = text; }
  function materialDiff() {
    var v = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    var d = 0, b = S.chess.board();
    for (var r = 0; r < 8; r++) for (var f = 0; f < 8; f++) {
      var p = b[r][f]; if (!p) continue;
      d += (p.color === 'w' ? 1 : -1) * v[p.type];
    }
    return d;
  }
  function renderMoveList() {
    var el = $('#moveList');
    if (!S.game || !S.game.moves.length) { el.innerHTML = '<span class="dim">No moves yet.</span>'; return; }
    var html = '', num = 1;
    for (var i = 0; i < S.game.moves.length; i += 2) {
      html += '<div class="mvRow"><span class="mn">' + num + '.</span><span class="mv">' + VC.esc(S.game.moves[i].san) + '</span>';
      if (S.game.moves[i + 1]) html += '<span class="mv">' + VC.esc(S.game.moves[i + 1].san) + '</span>';
      html += '</div>';
      num++;
    }
    el.innerHTML = html;
  }
  function renderLevels() {
    var box = $('#levels');
    box.innerHTML = '';
    VC.LEVELS.forEach(function (l) {
      var b = document.createElement('button');
      b.className = (l.key === S.level.key ? 'on' : '');
      b.innerHTML = '<b>' + l.label + '</b>' + l.rating;
      b.onclick = function () {
        S.level = l;
        VC.store.set('vc.level', l.key);
        if (S.game) { S.game.players.black.level = l.key; S.game.players.black.levelRating = l.rating; }
        renderLevels();
        updatePlayUI();
        VC.toast(l.label + ' - about ' + l.rating);
      };
      box.appendChild(b);
    });
  }
  function updatePlayUI() {
    var lvl = S.level;
    $('#oppMeta').textContent = lvl.label + ' · about ' + lvl.rating;
    $('#oppAvatar').textContent = 'SF';
    $('#oppName').textContent = 'Stockfish 10';
    var d = materialDiff();
    $('#matDiff').textContent = (d > 0 ? '+' : '') + d;
    $('#plyCount').textContent = S.game ? Math.ceil(S.game.moves.length / 2) + ' moves' : '0 moves';
    renderMoveList();
    if (!S.thinking && S.chess && !S.chess.game_over()) {
      var t = S.chess.turn();
      setStatus(t === 'w' ? (S.chess.in_check() ? 'You are in check' : 'Your move') : 'Stockfish is thinking');
    }
  }
  function recordMove(mv, side, ms) {
    var before = new Chess(mv.before);
    S.game.moves.push({
      ply: S.game.moves.length + 1,
      side: side,
      uci: mv.from + mv.to + (mv.promotion || ''),
      san: mv.san,
      fenBefore: mv.before,
      fenAfter: mv.after,
      ms: Math.round(ms),
      legal: before.moves().length
    });
  }
  function newGame() {
    if (S.engine) S.engine.newGame();
    S.chess = new Chess();
    if (!S.board) {
      S.board = new VC.Board($('#playBoard'), {
        chess: S.chess, promoEl: $('#promo'), orientation: S.orientation, onMove: onUserMove
      });
    } else {
      S.board.setChess(S.chess);
      S.board.setOrientation(S.orientation);
    }
    S.game = VC.Integrity.makeRecord({
      id: 'g' + Date.now().toString(36),
      startedAt: new Date().toISOString(),
      humanSide: 'w',
      players: {
        white: { name: 'You', kind: 'human', id: 'local-player' },
        black: { name: 'Stockfish 10', kind: 'engine', id: 'stockfish', level: S.level.key, levelLabel: S.level.label, levelRating: S.level.rating }
      },
      engineId: engineId()
    });
    S.turnStart = VC.perf();
    S.thinking = false;
    S.hintBusy = false;
    S.ratingChange = null;
    $('#resultCard').hidden = true;
    S.board.setLocked(false);
    S.board.setLastMove(null, null);
    updatePlayUI();
    setStatus('Your move');
  }
  function onUserMove(mv) {
    if (!S.game) return;
    recordMove(mv, 'w', VC.perf() - S.turnStart);
    updatePlayUI();
    if (checkEnd()) return;
    engineTurn();
  }
  function engineTurn() {
    if (!S.engine || !S.engine.ready) { setStatus('Engine still starting…'); setTimeout(engineTurn, 700); return; }
    S.thinking = true;
    S.board.setLocked(true);
    setStatus('Stockfish is thinking');
    var lvl = S.level;
    var fen = S.chess.fen();
    S.engine.search({ fen: fen, movetime: lvl.movetime, depth: lvl.depth, skill: lvl.skill }).then(function (res) {
      S.thinking = false;
      if (!res.bestmove) { finish('1/2-1/2', 'engine had no move'); return; }
      var made = S.chess.move({ from: res.bestmove.slice(0, 2), to: res.bestmove.slice(2, 4), promotion: res.bestmove[4] });
      if (!made) { setStatus('Engine returned an illegal move'); S.board.setLocked(false); return; }
      recordMove(made, 'b', 0);
      S.board.setLastMove(made.from, made.to);
      S.turnStart = VC.perf();
      S.board.setLocked(false);
      updatePlayUI();
      checkEnd();
    }).catch(function (e) {
      S.thinking = false;
      S.board.setLocked(false);
      setStatus('Engine error: ' + (e && e.message));
    });
  }
  function checkEnd() {
    var c = S.chess;
    if (!c.game_over()) return false;
    var result = '1/2-1/2', reason = 'draw';
    if (c.in_checkmate()) {
      result = c.turn() === 'w' ? '0-1' : '1-0';
      reason = 'checkmate';
    } else if (c.in_stalemate()) reason = 'stalemate';
    else if (c.insufficient_material()) reason = 'insufficient material';
    else if (c.in_threefold_repetition()) reason = 'threefold repetition';
    else reason = 'fifty-move rule';
    finish(result, reason);
    return true;
  }
  function finish(result, reason) {
    S.game.result = result;
    S.game.resultReason = reason;
    S.game.endedAt = new Date().toISOString();
    S.game.pgn = S.chess.pgn();
    S.game.engineId = engineId();
    S.board.setLocked(true);
    S.ratingChange = null;
    if (S.game.moves.length) {
      var prof = VC.Profiles.current();
      if (prof) {
        S.ratingChange = VC.Elo.apply(prof.data.elo, result, S.level);
        VC.Profiles.save(prof);
      }
    }
    saveGame(S.game);
    renderResult(false);
    var outcome = result === '1-0' ? 'won' : result === '0-1' ? 'lost' : 'draw';
    VC.showResult({
      kicker: 'Game over · ' + S.level.label + ' ' + S.level.rating,
      outcome: outcome,
      reason: VC.reasonText(reason),
      rating: S.ratingChange ? { before: S.ratingChange.before, after: S.ratingChange.after, note: 'Local bot rating - an estimate, not a Lichess or FIDE rating' } : null,
      primary: { label: 'Analyse game', fn: function () { analyseCurrent(); } },
      secondary: { label: 'New game', fn: function () { newGame(); } }
    });
  }
  function renderResult(analysed) {
    var card = $('#resultCard');
    var g = S.game;
    card.hidden = false;
    var title, sub;
    if (g.result === '1-0') { title = 'You won'; sub = 'Checkmate. '; }
    else if (g.result === '0-1') { title = 'Stockfish won'; sub = 'Checkmate. '; }
    else { title = 'Draw'; sub = 'By ' + g.resultReason + '. '; }
    sub += 'The game is saved with your move times.';
    if (S.ratingChange) {
      var rc = S.ratingChange;
      sub += ' Rating ' + rc.before + ' to ' + rc.after + ' (' + (rc.delta >= 0 ? '+' : '') + rc.delta + ').';
    }
    var integrity = g.integrity;
    var html = '<div class="resultTitle">' + title + '</div><div class="resultSub">' + sub + '</div>';
    if (analysed && integrity) {
      html += '<div class="statGrid">' +
        '<div class="stat"><div class="k">Integrity</div><div class="v">' + integrity.score + ' <small>/100</small></div></div>' +
        '<div class="stat"><div class="k">Accuracy est.</div><div class="v">' + integrity.metrics.accuracy + '%</div></div>' +
        '<div class="stat"><div class="k">Engine top move</div><div class="v">' + Math.round(integrity.metrics.topMatchRate * 100) + '%</div></div>' +
        '<div class="stat"><div class="k">Median think</div><div class="v">' + (integrity.metrics.medianMs / 1000).toFixed(1) + 's</div></div>' +
        '</div>';
      html += '<div style="margin-top:12px"><button class="btn wide" id="btnReport">Open integrity report</button></div>';
    } else {
      html += '<div style="margin-top:12px"><button class="btn primary wide" id="btnAnalyse">Analyse game (~' + Math.max(4, Math.round((g.moves.length / 2) * 0.55)) + 's)</button></div>';
    }
    card.innerHTML = html;
    var an = $('#btnAnalyse'); if (an) an.onclick = analyseCurrent;
    var rp = $('#btnReport'); if (rp) rp.onclick = function () { VC.openReport(g); };
  }
  function analyseCurrent() {
    var g = S.game;
    var card = $('#resultCard');
    card.innerHTML = '<div class="resultTitle">Analysing your moves</div><div class="resultSub" id="anProg">Starting Stockfish…</div><div class="bar"><i id="anBar" style="width:2%"></i></div>';
    VC.Integrity.analyze(g, S.engine, function (done, total) {
      var p = total ? Math.round((done / total) * 100) : 100;
      var el = $('#anProg'), bar = $('#anBar');
      if (el) el.textContent = 'Move ' + done + ' of ' + total;
      if (bar) bar.style.width = p + '%';
    }).then(function () {
      saveGame(g);
      renderResult(true);
      VC.toast('Integrity report ready');
    }).catch(function (e) {
      VC.toast('Analysis failed: ' + (e && e.message));
      renderResult(false);
    });
  }
  function saveGame(g) {
    var i = -1;
    for (var k = 0; k < S.games.length; k++) if (S.games[k].id === g.id) i = k;
    var copy = JSON.parse(JSON.stringify(g));
    if (i >= 0) S.games[i] = copy; else S.games.unshift(copy);
    S.games = S.games.slice(0, 20);
    VC.store.set('vc.games', S.games);
    renderGamesList();
  }
  function undo() {
    if (S.thinking) { VC.toast('Wait for Stockfish'); return; }
    if (!S.game || !S.game.moves.length) return;
    var plies = (S.game.moves[S.game.moves.length - 1].side === 'b') ? 2 : 1;
    for (var i = 0; i < plies; i++) { S.chess.undo(); S.game.moves.pop(); }
    S.board.setChess(S.chess);
    S.board.setLocked(false);
    $('#resultCard').hidden = true;
    S.turnStart = VC.perf();
    updatePlayUI();
  }
  function hint() {
    if (S.thinking || S.hintBusy || S.chess.game_over()) return;
    S.hintBusy = true;
    setStatus('Looking for a move');
    S.engine.search({ fen: S.chess.fen(), movetime: 700, skill: 20 }).then(function (res) {
      S.hintBusy = false;
      if (res.bestmove) {
        S.board.setHint(res.bestmove.slice(0, 2), res.bestmove.slice(2, 4));
        setStatus('Hint shown in lime');
      } else setStatus('Your move');
    }).catch(function () { S.hintBusy = false; setStatus('Your move'); });
  }

  /* ============================== PUZZLES ============================== */
  function puzMsg(text, cls) {
    var el = $('#puzMsg');
    el.textContent = text;
    el.className = 'puzMsg' + (cls ? ' ' + cls : '');
  }
  function renderPuzGrid() {
    var grid = $('#puzGrid');
    grid.innerHTML = '';
    VC.PUZZLES.forEach(function (p, i) {
      var b = document.createElement('button');
      var solved = S.puzSolved.indexOf(p.id) >= 0;
      b.className = 'puzDot' + (solved ? ' done' : '') + (i === S.puzzleIndex ? ' cur' : '');
      b.textContent = solved ? '✓' : (i + 1);
      b.onclick = function () { loadPuzzle(i); };
      grid.appendChild(b);
    });
    $('#puzProgress').textContent = S.puzSolved.length + ' / ' + VC.PUZZLES.length;
  }
  function loadPuzzle(i) {
    S.puzzleIndex = i;
    S.puzStep = 0;
    S.puzBusy = false;
    var p = VC.PUZZLES[i];
    S.puzChess = new Chess(p.fen);
    if (!S.puzBoard) {
      S.puzBoard = new VC.Board($('#puzBoard'), { chess: S.puzChess, onMove: onPuzzleMove });
    } else {
      S.puzBoard.setChess(S.puzChess);
    }
    S.puzBoard.setLocked(false);
    $('#puzTag').textContent = 'Mate in ' + p.n;
    $('#puzNum').textContent = '#' + (i + 1) + ' · ' + p.theme;
    $('#puzTitle').textContent = p.title;
    puzMsg('White to move. Find mate in ' + p.n + '.', '');
    renderPuzGrid();
  }
  function wrongMove(move, text) {
    S.puzBusy = true;
    S.puzBoard.setLocked(true);
    puzMsg(text, 'bad');
    setTimeout(function () {
      S.puzChess = new Chess(move.before);
      S.puzBoard.setChess(S.puzChess);
      S.puzBoard.setLocked(false);
      S.puzBusy = false;
    }, 950);
  }
  function onPuzzleMove(move) {
    var p = VC.PUZZLES[S.puzzleIndex];
    if (S.puzBusy) return;
    if (S.puzSolved.indexOf(p.id) >= 0) { S.puzBoard.setChess(new Chess(p.fen)); puzMsg('Already solved. Press Next for the next one.', ''); return; }
    if (p.n === 1) {
      if (S.puzChess.in_checkmate()) solvedPuzzle();
      else wrongMove(move, 'Not mate. The king still has a square or the check can be answered.');
      return;
    }
    if (S.puzStep === 0) {
      if (VC.puzzleLogic.moveKeepsMate(S.puzChess, 2)) {
        S.puzStep = 1;
        S.puzBoard.setLocked(true);
        puzMsg('Good move. Now finish it.', 'good');
        setTimeout(function () {
          var reps = S.puzChess.moves({ verbose: true });
          if (!reps.length) { solvedPuzzle(); return; }
          var r = reps[0];
          var made = S.puzChess.move({ from: r.from, to: r.to, promotion: r.promotion });
          S.puzBoard.setLastMove(made.from, made.to);
          S.puzBoard.setLocked(false);
          puzMsg('Now the mate.', '');
        }, 500);
      } else {
        wrongMove(move, 'That lets the king escape the mate. Try again.');
      }
    } else {
      if (S.puzChess.in_checkmate()) solvedPuzzle();
      else wrongMove(move, 'Not mate yet. Look for a check with no escape square.');
    }
  }
  function solvedPuzzle() {
    var p = VC.PUZZLES[S.puzzleIndex];
    if (S.puzSolved.indexOf(p.id) < 0) S.puzSolved.push(p.id);
    VC.store.set('vc.puzzles', S.puzSolved);
    VC.Profiles.update(function (d) { if (!d.puzzles) d.puzzles = []; if (d.puzzles.indexOf(p.id) < 0) d.puzzles.push(p.id); });
    S.puzBoard.setLocked(true);
    puzMsg('Solved. ' + p.why, 'good');
    renderPuzGrid();
    VC.toast('Puzzle solved');
  }
  function puzHint() {
    var p = VC.PUZZLES[S.puzzleIndex];
    puzMsg('Looking…', '');
    setTimeout(function () {
      var key = VC.puzzleLogic.findKeyMove(p.fen, p.n);
      if (key) {
        S.puzBoard.setHint(key.from, key.to);
        puzMsg('The lime squares are the move. Why it works: ' + (p.n === 1 ? 'check with no escape.' : 'it forces mate next move.'), '');
      } else puzMsg('No hint available.', '');
    }, 30);
  }
  function puzNext() { loadPuzzle((S.puzzleIndex + 1) % VC.PUZZLES.length); }

  VC.playAPI = { newGame: newGame, undo: undo, hint: hint, analyse: analyseCurrent, updatePlayUI: updatePlayUI, renderResult: renderResult, renderLevels: renderLevels, finish: finish };
  VC.puzAPI = { load: loadPuzzle, hint: puzHint, next: puzNext, retry: function () { loadPuzzle(S.puzzleIndex); }, onMove: onPuzzleMove, grid: renderPuzGrid };
  VC.renderGamesList = renderGamesList;
  function renderGamesList() { if (VC.playersAPI) VC.playersAPI.renderGames(); }
})(window.VC);

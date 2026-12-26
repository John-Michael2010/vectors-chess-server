(function (VC) {
  'use strict';
  /* Rating labels are approximations: this Stockfish build (10, asm.js) has no
     UCI_LimitStrength / UCI_Elo option, so strength comes from Skill Level plus
     depth and think time. The picker says so. */
  var LEVELS = [
    { key: 'l1', label: 'Pawn',       rating: 800,  skill: 0,  movetime: 120,  depth: 1,  note: 'skill 0, depth 1' },
    { key: 'l2', label: 'Novice',     rating: 1000, skill: 2,  movetime: 150,  depth: 2,  note: 'skill 2, depth 2' },
    { key: 'l3', label: 'Casual',     rating: 1200, skill: 5,  movetime: 220,  depth: 3,  note: 'skill 5, depth 3' },
    { key: 'l4', label: 'Club',       rating: 1400, skill: 8,  movetime: 320,  depth: 5,  note: 'skill 8, 0.3s' },
    { key: 'l5', label: 'Tournament', rating: 1600, skill: 11, movetime: 420,  depth: 7,  note: 'skill 11, 0.4s' },
    { key: 'l6', label: 'Sharp',      rating: 1800, skill: 14, movetime: 520,  depth: 9,  note: 'skill 14, 0.5s' },
    { key: 'l7', label: 'Expert',     rating: 2000, skill: 16, movetime: 650,  depth: 11, note: 'skill 16, 0.65s' },
    { key: 'l8', label: 'Master',     rating: 2300, skill: 19, movetime: 850,  depth: 13, note: 'skill 19, 0.85s' },
    { key: 'l9', label: 'Full power', rating: 2600, skill: 20, movetime: 1100, depth: 16, note: 'skill 20, 1.1s' }
  ];
  VC.LEVELS = LEVELS;
  VC.levelByKey = function (k) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].key === k) return LEVELS[i];
    return LEVELS[2];
  };
  /* old three-level keys, so a saved choice still works */
  VC.LEGACY_LEVELS = { beginner: 'l1', club: 'l4', sharp: 'l6' };

  /* ---------- tiny pure-JS fallback engine (only used if the worker cannot start) ---------- */
  var VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  var PAWN_PST = [0,0,0,0,0,0,0,0, 5,10,10,-20,-20,10,10,5, 5,-5,-10,0,0,-10,-5,5,
                  0,0,0,20,20,0,0,0, 5,5,10,25,25,10,5,5, 10,10,20,30,30,20,10,10,
                  50,50,50,50,50,50,50,50, 0,0,0,0,0,0,0,0];
  var KNIGHT_PST = [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,5,5,0,-20,-40, -30,5,10,15,15,10,5,-30,
                    -30,0,15,20,20,15,0,-30, -30,5,15,20,20,15,5,-30, -30,0,10,15,15,10,0,-30,
                    -40,-20,0,0,0,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50];
  var FILES = 'abcdefgh';

  function evalWhite(c) {
    var s = 0;
    var b = c.board();
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var p = b[r][f];
        if (!p) continue;
        var sign = p.color === 'w' ? 1 : -1;
        var idx = p.color === 'w' ? r * 8 + f : (7 - r) * 8 + f;
        var v = VAL[p.type] || 0;
        if (p.type === 'p') v += PAWN_PST[idx] * 0.6;
        if (p.type === 'n') v += KNIGHT_PST[idx] * 0.6;
        if (p.type === 'k') v += (f >= 2 && f <= 5 ? 15 : -10);
        s += sign * v;
      }
    }
    return s;
  }
  function evalSide(c) { return c.turn() === 'w' ? evalWhite(c) : -evalWhite(c); }

  function order(c) {
    var ms = c.moves({ verbose: true });
    ms.sort(function (a, b) {
      var av = (a.captured ? VAL[a.captured] : 0) + (a.promotion ? 800 : 0);
      var bv = (b.captured ? VAL[b.captured] : 0) + (b.promotion ? 800 : 0);
      return bv - av;
    });
    return ms;
  }
  function negamax(c, depth, alpha, beta, ply) {
    if (c.in_checkmate()) return -100000 + ply * 10;
    if (c.in_draw() || c.in_stalemate()) return 0;
    if (depth <= 0) return evalSide(c);
    var moves = order(c);
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      c.move({ from: moves[i].from, to: moves[i].to, promotion: moves[i].promotion });
      var sc = -negamax(c, depth - 1, -beta, -alpha, ply + 1);
      c.undo();
      if (sc > best) best = sc;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  function miniSearch(chess, depth) {
    var c = new Chess(chess.fen());
    var moves = order(c);
    var best = null, bestScore = -Infinity, alpha = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      c.move({ from: moves[i].from, to: moves[i].to, promotion: moves[i].promotion });
      var sc = -negamax(c, depth - 1, -Infinity, -alpha, 1);
      c.undo();
      if (sc > bestScore) { bestScore = sc; best = moves[i]; }
      if (sc > alpha) alpha = sc;
    }
    return { bestmove: best ? best.from + best.to + (best.promotion || '') : null, score: bestScore };
  }

  /* ---------- engine wrapper ---------- */
  function Engine() {
    this.kind = 'none';
    this.worker = null;
    this.ready = false;
    this.busy = false;
    this.pending = null;
    this.lastScore = null;
    this.onStatus = function () {};
  }
  Engine.prototype.status = function (state, text) { this.onStatus(state, text); };

  Engine.prototype.init = function () {
    var self = this;
    return new Promise(function (resolve) {
      var srcEl = document.getElementById('sf-src');
      if (!srcEl) { self.kind = 'mini'; self.ready = true; self.status('off', 'built-in engine'); resolve(self.kind); return; }
      var settled = false;
      function fallback(why) {
        if (settled) return;
        settled = true;
        self.kind = 'mini'; self.ready = true;
        self.status('off', 'built-in engine');
        console.warn('stockfish unavailable:', why);
        resolve('mini');
      }
      try {
        var blob = new Blob([srcEl.textContent], { type: 'text/javascript' });
        var w = new Worker(URL.createObjectURL(blob));
        self.worker = w;
        var guard = setTimeout(function () { fallback('timeout'); }, 15000);
        w.onmessage = function (ev) {
          var line = typeof ev.data === 'string' ? ev.data : (ev.data && ev.data.data) || '';
          if (line.indexOf('uciok') >= 0 && !self.ready) {
            clearTimeout(guard);
            self.kind = 'sf'; self.ready = true;
            self.post('setoption name Hash value 16');
            self.post('setoption name Skill Level value 20');
            self.post('isready');
            if (!settled) { settled = true; self.status('ready', 'Stockfish 10'); resolve('sf'); }
            return;
          }
          self._line(line);
        };
        w.onerror = function (e) { fallback('worker error ' + (e && e.message)); };
        self.post('uci');
      } catch (e) { fallback(e && e.message); }
    });
  };
  Engine.prototype.post = function (cmd) {
    if (this.worker) { try { this.worker.postMessage(cmd); } catch (e) {} }
  };
  Engine.prototype._line = function (line) {
    if (line.indexOf('bestmove') === 0) {
      var parts = line.split(/\s+/);
      var best = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
      if (this.pending) {
        var p = this.pending; this.pending = null; this.busy = false;
        clearTimeout(p.timer);
        p.resolve({ bestmove: best, score: p.score, pv: p.pv });
      }
      return;
    }
    if (line.indexOf('info') === 0 && this.pending) {
      var m = /score (cp|mate) (-?\d+)/.exec(line);
      if (m) {
        var raw = parseInt(m[2], 10);
        this.pending.score = m[1] === 'mate' ? (raw > 0 ? 100000 - raw * 100 : -100000 - raw * 100) : raw;
      }
      var pm = / pv (\S+)/.exec(line);
      if (pm) this.pending.pv = pm[1];
    }
  };
  Engine.prototype.search = function (opts) {
    var self = this;
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      if (!self.ready) { reject(new Error('engine not ready')); return; }
      /* a position with no legal move has no best move: Stockfish sends nothing for it */
      try {
        var probe = new Chess(opts.fen);
        if (!probe.moves().length) {
          setTimeout(function () { resolve({ bestmove: null, score: probe.in_checkmate() ? -100000 : 0, terminal: true }); }, 0);
          return;
        }
      } catch (e) {}
      if (self.kind === 'mini') {
        var depth = Math.max(1, Math.min(3, opts.depth || 2));
        var r = miniSearch(new Chess(opts.fen), depth);
        setTimeout(function () { resolve({ bestmove: r.bestmove, score: r.score }); }, 20);
        return;
      }
      var waitFor = function () {
        if (self.busy) { setTimeout(waitFor, 60); return; }
        self.busy = true;
        var budget = (opts.movetime || 300) + 12000;
        self.pending = {
          resolve: resolve,
          score: null,
          pv: null,
          timer: setTimeout(function () {
            if (self.pending) { self.pending = null; self.busy = false; reject(new Error('engine timeout')); }
          }, budget)
        };
        if (typeof opts.skill === 'number') self.post('setoption name Skill Level value ' + opts.skill);
        self.post('position fen ' + opts.fen);
        var go = 'go';
        if (opts.movetime) go += ' movetime ' + opts.movetime;
        if (opts.depth) go += ' depth ' + opts.depth;
        self.post(go);
      };
      waitFor();
    });
  };
  Engine.prototype.newGame = function () { this.post('ucinewgame'); this.post('isready'); };
  VC.Engine = Engine;
})(window.VC);

(function (VC) {
  'use strict';
  var SCHEMA = 'vectors-chess.game.v1';

  function makeRecord(opts) {
    return {
      schema: SCHEMA,
      id: opts.id,
      startedAt: opts.startedAt,
      endedAt: null,
      humanSide: opts.humanSide || 'w',
      result: null,
      resultReason: null,
      players: opts.players,
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      pgn: '',
      engineId: opts.engineId || 'unknown',
      client: {
        ua: navigator.userAgent,
        platform: navigator.platform || '',
        screen: (window.screen ? screen.width + 'x' + screen.height : ''),
        build: 'vectors-chess v1'
      },
      analysis: null,
      integrity: null
    };
  }

  /* Lichess-style accuracy: map both evals to a win probability, then measure the drop. */
  function winPct(cp) {
    var c = Math.max(-1500, Math.min(1500, cp || 0));
    return 1 / (1 + Math.exp(-0.00368208 * c));
  }
  function accuracyFromPair(bestCp, playedCp) {
    var drop = Math.abs(winPct(bestCp) - winPct(playedCp)) * 100;
    var a = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
    return Math.max(0, Math.min(100, a));
  }
  function accuracyFromLoss(cpLoss) { return accuracyFromPair(cpLoss, 0); }
  function median(arr) {
    if (!arr.length) return 0;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
  }
  function stdev(arr) {
    if (arr.length < 2) return 0;
    var mean = arr.reduce(function (a, b) { return a + b; }, 0) / arr.length;
    var v = arr.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (arr.length - 1);
    return Math.round(Math.sqrt(v));
  }

  function analyze(record, engine, onProgress) {
    var human = record.humanSide;
    var mine = record.moves.filter(function (m) { return m.side === human; });
    var done = 0;
    var seq = Promise.resolve();
    mine.forEach(function (m) {
      seq = seq.then(function () {
        if (onProgress) onProgress(done, mine.length);
        var afterC = new Chess(m.fenAfter);
        if (afterC.in_checkmate() || afterC.in_stalemate() || afterC.in_draw()) {
          m.analysis = { bestUci: null, bestCp: 0, playedCp: 0, cpLoss: 0, top: afterC.in_checkmate(), terminal: true };
          done++;
          if (onProgress) onProgress(done, mine.length);
          return;
        }
        return engine.search({ fen: m.fenBefore, movetime: 140, skill: 20 }).then(function (best) {
          return engine.search({ fen: m.fenAfter, movetime: 110, skill: 20 }).then(function (played) {
            var bestCp = (best.score == null) ? 0 : best.score;
            var playedCp = (played.score == null) ? 0 : -played.score;
            var loss = Math.max(0, Math.min(1200, bestCp - playedCp));
            m.analysis = {
              bestUci: best.bestmove || null,
              bestCp: Math.round(bestCp),
              playedCp: Math.round(playedCp),
              cpLoss: Math.round(loss),
              top: !!best.bestmove && best.bestmove === m.uci
            };
            done++;
            if (onProgress) onProgress(done, mine.length);
          });
        }).catch(function (e) {
          m.analysis = { error: String((e && e.message) || e) };
          done++;
          if (onProgress) onProgress(done, mine.length);
        });
      });
    });
    return seq.then(function () { return summarize(record); });
  }

  function summarize(record) {
    var human = record.humanSide;
    var mine = record.moves.filter(function (m) { return m.side === human && m.analysis && !m.analysis.error; });
    var n = mine.length;
    var tops = mine.filter(function (m) { return m.analysis.top; }).length;
    var losses = mine.map(function (m) { return m.analysis.cpLoss; });
    var avgLoss = n ? Math.round(losses.reduce(function (a, b) { return a + b; }, 0) / n) : 0;
    var accs = mine.map(function (m) { return accuracyFromPair(m.analysis.bestCp, m.analysis.playedCp); });
    var accuracy = n ? Math.round(accs.reduce(function (a, b) { return a + b; }, 0) / n) : 0;
    var times = record.moves.filter(function (m) { return m.side === human; }).map(function (m) { return m.ms; });
    var med = median(times);
    var sd = stdev(times);
    var instantStrong = mine.filter(function (m) { return m.ms < 900 && m.analysis.top && m.legal >= 15; }).length;
    var level = (record.players.black && record.players.black.level) || 'club';
    var topRate = n ? tops / n : 0;

    var flags = [];
    if (n >= 10 && topRate >= 0.8) flags.push({ code: 'engine-match-high', weight: 30, label: 'Engine match rate ' + Math.round(topRate * 100) + '%', detail: 'You played Stockfish\'s first choice on ' + tops + ' of ' + n + ' moves. Strong players do this too, but it is the strongest single signal.' });
    if (instantStrong >= 3) flags.push({ code: 'instant-strong', weight: 25, label: instantStrong + ' near-instant strong moves', detail: 'Moves under 0.9s that matched the engine top choice in a position with at least 15 legal moves.' });
    if (n >= 8 && sd < 150) flags.push({ code: 'uniform-timing', weight: 15, label: 'Uniform think times', detail: 'The spread of your think times was only ' + sd + 'ms. People are usually less regular than that.' });
    if (n >= 8 && med < 700) flags.push({ code: 'very-fast', weight: 15, label: 'Median think time ' + med + 'ms', detail: 'Half of your moves came faster than 0.7s.' });
    if (n >= 10 && avgLoss < 12 && level === 'beginner') flags.push({ code: 'accuracy-above-level', weight: 20, label: 'Accuracy above the chosen level', detail: 'Average loss of ' + avgLoss + ' centipawns at Beginner level.' });

    var penalty = flags.reduce(function (a, f) { return a + f.weight; }, 0);
    var score = Math.max(0, Math.min(100, 100 - penalty));
    var band = score >= 85 ? 'No signals' : score >= 65 ? 'Minor signals' : 'Strong signals';

    record.integrity = {
      score: score,
      band: band,
      flags: flags,
      metrics: {
        movesAnalyzed: n,
        topMatchRate: Math.round(topRate * 100) / 100,
        topMatches: tops,
        avgCpLoss: avgLoss,
        accuracy: accuracy,
        medianMs: med,
        stdevMs: sd,
        instantStrong: instantStrong,
        fastestMs: times.length ? Math.min.apply(null, times) : 0,
        slowestMs: times.length ? Math.max.apply(null, times) : 0
      },
      method: {
        engine: record.engineId,
        perPosition: 'two searches per move: best line 140ms, played line 110ms',
        accuracyFormula: 'win probability from each eval, then 103.1668*exp(-0.04354*winDrop)-3.1669, clamped 0-100',
        scope: 'client-side measurement of one game. A signal, not a verdict.'
      },
      computedAt: new Date().toISOString()
    };
    record.analysis = { done: true, at: new Date().toISOString() };
    return record.integrity;
  }

  function exportShape(record) {
    return {
      schema: SCHEMA,
      exportedAt: new Date().toISOString(),
      note: 'Client-recorded game. A server must replay the moves, re-run the engine analysis and re-derive every number before trusting it. Nothing here is signed.',
      game: {
        id: record.id,
        startedAt: record.startedAt,
        endedAt: record.endedAt,
        result: record.result,
        resultReason: record.resultReason,
        players: record.players,
        startFen: record.startFen,
        pgn: record.pgn,
        engine: record.engineId,
        client: record.client
      },
      moves: record.moves.map(function (m) {
        return {
          ply: m.ply, side: m.side, uci: m.uci, san: m.san,
          fenBefore: m.fenBefore, fenAfter: m.fenAfter,
          ms: m.ms, legalMoves: m.legal,
          analysis: m.analysis || null
        };
      }),
      integrity: record.integrity,
      recompute: {
        replayFrom: record.startFen,
        rule: 'apply uci moves in order; each fenAfter must match',
        engine: record.engineId,
        settings: 'skill 20; 140ms best-line search, 110ms played-line search per move'
      }
    };
  }

  VC.Integrity = { SCHEMA: SCHEMA, makeRecord: makeRecord, analyze: analyze, summarize: summarize, exportShape: exportShape, accuracyFromPair: accuracyFromPair, accuracyFromLoss: accuracyFromLoss, median: median, stdev: stdev };
})(window.VC);

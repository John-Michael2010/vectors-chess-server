(function (VC) {
  'use strict';
  /* ============================== LESSON ENGINE ==============================
     A lesson is a set of tasks. A task is a position plus a job. The board takes
     real input, chess.js rules every move, and the engine-verified answer decides
     whether it worked. Nothing here plays a canned animation: the move you make
     is the move that is judged. */
  var S = VC.S;
  var KEY = 'vc.lessons.v1';

  var L = {
    lesson: null, levelId: null, taskIndex: 0, chess: null, board: null,
    hintStep: 0, mistakes: 0, solvedTasks: 0, busy: false, follow: null
  };
  VC.Lesson = L;

  /* ---------- progress: local always, server when signed in ---------- */
  L.progress = function () { return VC.store.get(KEY, {}); };
  L.setProgress = function (p) { VC.store.set(KEY, p); if (VC.Lessons && VC.Lessons.sync) VC.Lessons.sync(p); };
  L.lessonStars = function (id) { var p = L.progress()[id]; return p && p.stars ? p.stars : 0; };
  L.isDone = function (id) { var p = L.progress()[id]; return !!(p && p.done); };
  L.counts = function () {
    var total = 0, done = 0, stars = 0;
    VC.CURRICULUM.forEach(function (lv) {
      lv.lessons.forEach(function (ls) {
        total++;
        var p = L.progress()[ls.id];
        if (p && p.done) { done++; stars += p.stars || 1; }
      });
    });
    return { total: total, done: done, stars: stars };
  };
  L.levelCounts = function (level) {
    var done = 0, stars = 0;
    level.lessons.forEach(function (ls) {
      var p = L.progress()[ls.id];
      if (p && p.done) { done++; stars += p.stars || 1; }
    });
    return { done: done, total: level.lessons.length, stars: stars, max: level.lessons.length * 3 };
  };
  L.find = function (lessonId) {
    for (var i = 0; i < VC.CURRICULUM.length; i++) {
      var lv = VC.CURRICULUM[i];
      for (var j = 0; j < lv.lessons.length; j++) if (lv.lessons[j].id === lessonId) return { level: lv, lesson: lv.lessons[j] };
    }
    return null;
  };

  /* ---------- running a lesson ---------- */
  L.start = function (lessonId) {
    var found = L.find(lessonId);
    if (!found) return false;
    L.lesson = found.lesson;
    L.levelId = found.level.id;
    L.taskIndex = 0;
    L.mistakes = 0;
    L.solvedTasks = 0;
    L.hintStep = 0;
    L.follow = null;
    L.busy = false;
    loadTask();
    return true;
  };

  function currentTask() {
    if (!L.lesson) return null;
    var t = L.lesson.tasks[L.taskIndex];
    if (!t) return null;
    return L.follow || t;
  }

  function loadTask() {
    var task = currentTask();
    if (!task) return;
    L.chess = new Chess(task.fen);
    L.hintStep = 0;
    L.busy = false;
    if (L.board) {
      L.board.setChess(L.chess);
      L.board.setLocked(false);
      L.board.setLastMove(null, null);
    }
    L.renderTask();
  }

  L.renderTask = function () {
    var task = currentTask();
    if (!task) return;
    var $ = VC.$;
    var total = L.lesson.tasks.length;
    $('#lessonStep').textContent = (L.taskIndex + 1) + ' / ' + total;
    $('#lessonKicker').textContent = 'Level ' + L.levelId + ' · lesson ' + L.lesson.id;
    $('#lessonTitle').textContent = L.lesson.title;
    $('#lessonConcept').textContent = L.lesson.concept || '';
    $('#taskPrompt').textContent = task.prompt;
    $('#taskSide').textContent = 'You play ' + (L.chess.turn() === 'w' ? 'White' : 'Black') + '. Drag a piece or tap two squares.';
    var fb = $('#lessonFeedback');
    fb.className = 'lessonFeedback';
    fb.innerHTML = L.hintStep ? '' : 'Your move.';
    $('#lessonHint').textContent = L.hintStep ? ('Hint ' + (L.hintStep) + '/' + task.hints.length) : 'Hint';
    $('#lessonNext').textContent = (L.taskIndex >= total - 1 && !L.follow) ? 'Finish' : 'Next';
    $('#lessonRetry').hidden = false;
  };

  function sameMove(made, expectUci) {
    return (made.from + made.to + (made.promotion || '')) === expectUci;
  }

  function judge(task, made) {
    if (task.kind === 'mate') return L.chess.in_checkmate();
    if (task.kind === 'san') return made.san.replace(/[+#]$/, '') === String(task.expect).replace(/[+#]$/, '');
    return sameMove(made, task.expect);
  }

  L.onMove = function (made) {
    var task = currentTask();
    if (!task || L.busy) return;
    var fb = VC.$('#lessonFeedback');
    if (judge(task, made)) {
      L.busy = true;
      L.solvedTasks++;
      fb.className = 'lessonFeedback good';
      fb.innerHTML = 'Correct. ' + made.san + '<span class="why">' + VC.esc(task.why || '') + '</span>';
      L.board.setLocked(true);
      if (task.replies && task.replies.length) {
        setTimeout(function () {
          task.replies.forEach(function (r) {
            try { L.chess.move(r); } catch (e) {}
          });
          L.board.setChess(L.chess);
          L.board.setLocked(true);
          if (task.follow) {
            L.follow = task.follow;
            setTimeout(function () { L.follow = task.follow; loadFollow(); }, 500);
          } else {
            L.busy = false;
          }
        }, 650);
      } else if (task.follow) {
        setTimeout(function () { loadFollow(); }, 650);
      } else {
        L.busy = false;
      }
      return;
    }
    /* wrong: put the piece back and say why */
    try { L.chess.undo(); } catch (e) {}
    L.mistakes++;
    L.board.setChess(L.chess);
    L.board.setLocked(false);
    var custom = task.wrong && task.wrong[made.from + made.to];
    fb.className = 'lessonFeedback bad';
    fb.innerHTML = VC.esc(custom || ('That move is legal, but it does not do the job here. ' + (task.kind === 'mate' ? 'Look for a check that leaves the king no square.' : 'Read the task again and look for a forcing move.')));
  };

  function loadFollow() {
    var task = currentTask();
    L.chess = new Chess(task.fen);
    L.hintStep = 0;
    L.busy = false;
    if (L.board) { L.board.setChess(L.chess); L.board.setLocked(false); }
    L.renderTask();
  }

  L.hint = function () {
    var task = currentTask();
    if (!task) return;
    if (L.hintStep < task.hints.length) L.hintStep++;
    var fb = VC.$('#lessonFeedback');
    fb.className = 'lessonFeedback';
    fb.textContent = task.hints[Math.min(L.hintStep, task.hints.length) - 1];
    if (L.hintStep >= task.hints.length) {
      var uci = task.solutionUci;
      L.board.setHint(uci.slice(0, 2), uci.slice(2, 4));
    }
    VC.$('#lessonHint').textContent = 'Hint ' + L.hintStep + '/' + task.hints.length;
  };

  L.retry = function () {
    L.follow = null;
    L.chess = new Chess(currentTask().fen);
    L.hintStep = 0;
    L.busy = false;
    L.board.setChess(L.chess);
    L.board.setLocked(false);
    L.renderTask();
  };

  L.next = function () {
    if (!L.lesson) return 'lessons';
    var total = L.lesson.tasks.length;
    L.follow = null;
    if (L.taskIndex >= total - 1) {
      return finish() ? 'done' : 'lesson';
    }
    L.taskIndex++;
    L.mistakes = Math.max(0, L.mistakes);
    loadTask();
    return 'lesson';
  };

  function finish() {
    var stars = 3;
    if (L.mistakes > 0) stars--;
    if (L.hintStep > 0) stars--;
    stars = VC.clamp(stars, 1, 3);
    var p = L.progress();
    var prev = p[L.lesson.id];
    if (!prev || (prev.stars || 0) < stars) {
      p[L.lesson.id] = { done: true, stars: stars, at: new Date().toISOString(), tasks: L.lesson.tasks.length };
      L.setProgress(p);
    } else if (!prev.done) {
      prev.done = true;
      p[L.lesson.id] = prev;
      L.setProgress(p);
    }
    var fb = VC.$('#lessonFeedback');
    fb.className = 'lessonFeedback good';
    fb.innerHTML = 'Lesson complete: ' + '★★★'.slice(0, stars) + '★★★'.slice(0, 0) +
      '<span class="why">' + (stars === 3 ? 'Every task solved with no hint.' : stars === 2 ? 'Solved. Use no hints next time for three stars.' : 'Solved with a hint or a wrong move. Try it again clean for more stars.') + '</span>';
    VC.toast('Lesson complete');
    return true;
  }

  L.attachBoard = function (rootEl) {
    if (L.board) return L.board;
    L.board = new VC.Board(rootEl, {
      chess: L.chess || new Chess(),
      interactive: true,
      onMove: function (made) { L.onMove(made); }
    });
    return L.board;
  };
})(window.VC);

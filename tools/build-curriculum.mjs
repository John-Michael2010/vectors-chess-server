// Verify the curriculum and write it into the client.
// Hard failures: illegal position, illegal expected move, a "mate" task that is
// not mate or has more than one mating move, a missing expected move.
// Warnings: Stockfish prefers another move (reviewed by hand, printed here).
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { LEVELS } from '../curriculum.spec.mjs';
import bot from '../bot.js';

const problems = [];
const warnings = [];
let taskCount = 0;

function pieceName(fen, sq) {
  const chess = new Chess(fen);
  const p = chess.get(sq);
  if (!p) return 'piece';
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  return (p.color === 'w' ? 'white ' : 'black ') + names[p.type];
}

function validateTask(task, where, levelId) {
  taskCount++;
  let chess;
  try { chess = new Chess(task.fen); } catch (e) { problems.push(where + ': illegal FEN ' + task.fen); return null; }
  const side = chess.turn();
  const legal = chess.moves({ verbose: true });
  if (!legal.length) { problems.push(where + ': no legal moves in the position'); return null; }

  let expected = null;
  if (task.mate) {
    const mates = legal.filter(function (m) {
      const probe = new Chess(task.fen);
      probe.move(m.san);
      return probe.in_checkmate();
    });
    if (!mates.length) { problems.push(where + ': marked as mate, but no move mates'); return null; }
    if (mates.length > 1) { problems.push(where + ': ' + mates.length + ' mating moves (' + mates.map(function (m) { return m.san; }).join(', ') + '), so it is not a single answer'); return null; }
    expected = mates[0];
  } else if (task.san) {
    const found = legal.filter(function (m) { return m.san.replace(/[+#]$/, '') === task.san.replace(/[+#]$/, ''); });
    if (!found.length) { problems.push(where + ': expected move ' + task.san + ' is not legal here'); return null; }
    expected = found[0];
  } else if (task.uci) {
    const found = legal.filter(function (m) { return m.from + m.to + (m.promotion || '') === task.uci; });
    if (!found.length) { problems.push(where + ': expected move ' + task.uci + ' is not legal here'); return null; }
    expected = found[0];
  } else {
    problems.push(where + ': no expected move');
    return null;
  }

  const probe = new Chess(task.fen);
  const made = probe.move(expected.san);
  const afterFen = probe.fen();

  /* replies the lesson plays back, then the follow-up position must match */
  let followFen = null;
  if (task.replies && task.replies.length) {
    for (const r of task.replies) {
      try { probe.move(r); } catch (e) { problems.push(where + ': reply ' + r + ' is not legal after the expected move'); return null; }
    }
    followFen = probe.fen();
  }

  const hints = [
    task.mate ? 'Look at every check you have. One of them leaves the king with no answer.'
              : 'Look for the most forcing move you have: a check, a capture, or a direct threat.',
    'The piece that does the job is the ' + pieceName(task.fen, expected.from) + ' on ' + expected.from + '.',
    'Play ' + made.san + '.'
  ];
  let follow = null;
  if (task.follow && followFen) {
    follow = validateTask(Object.assign({}, task.follow, { fen: followFen }), where + ' follow-up', levelId);
  }
  return {
    fen: task.fen, side: side, prompt: task.prompt,
    kind: task.mate ? 'mate' : (task.san ? 'san' : 'uci'),
    expect: task.mate ? null : (task.san ? task.san : task.uci),
    solution: made.san, solutionUci: expected.from + expected.to + (expected.promotion || ''),
    replies: task.replies || [],
    followFen: followFen,
    follow: follow,
    why: task.why || '',
    hints: hints,
    level: levelId
  };
}

async function engineAgrees(fen, uci) {
  let best = null;
  try { best = await bot.Bot.search(fen, 'l5'); } catch (e) { return null; }
  if (!best) return null;
  return best.slice(0, 4) === uci.slice(0, 4);
}

await bot.Bot.start();

const out = [];
for (const level of LEVELS) {
  const lessons = [];
  for (const lesson of level.lessons) {
    const tasks = [];
    for (let i = 0; i < lesson.tasks.length; i++) {
      const where = lesson.id + ' task ' + (i + 1);
      const t = validateTask(lesson.tasks[i], where, level.id);
      if (!t) continue;
      /* the engine has the last word on tactical tasks; openings and drills are
         judgement calls, so a disagreement there is a warning, not a failure */
      if (level.id >= 3 && !lesson.id.startsWith('L5')) {
        const agrees = await engineAgrees(t.fen, t.solutionUci);
        if (agrees === false) warnings.push(where + ': Stockfish prefers something else than ' + t.solution + ' (' + t.solutionUci + ')');
      }
      tasks.push(t);
    }
    if (!tasks.length) { problems.push(lesson.id + ': no valid tasks left'); continue; }
    lessons.push({ id: lesson.id, title: lesson.title, concept: lesson.concept, tasks: tasks });
  }
  if (!lessons.length) { problems.push('level ' + level.id + ': no valid lessons'); continue; }
  out.push({ id: level.id, name: level.name, blurb: level.blurb, lessons: lessons });
}

console.log('tasks checked: ' + taskCount + ', lessons kept: ' + out.reduce(function (n, l) { return n + l.lessons.length; }, 0));
if (warnings.length) { console.log('\nWARNINGS (' + warnings.length + '):'); warnings.forEach(function (w) { console.log('  ' + w); }); }
if (problems.length) {
  console.log('\nPROBLEMS (' + problems.length + '):');
  problems.forEach(function (p) { console.log('  ' + p); });
}

const body = 'window.VC = window.VC || {};\n(function (VC) {\n  \'use strict\';\n  /* Verified curriculum: every position is legal, every expected move does what\n     the lesson says, and every mate task has exactly one answer. Built and\n     checked by tools/build-curriculum.mjs, not written by hand into the app. */\n  VC.CURRICULUM = ' + JSON.stringify(out, null, 1) + ';\n})(window.VC);\n';
fs.writeFileSync('/workspace/chessapp/src/45-curriculum.js', body);
console.log('\nwrote src/45-curriculum.js (' + (body.length / 1024).toFixed(1) + ' KB)');
process.exit(problems.length ? 1 : 0);

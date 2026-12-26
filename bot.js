'use strict';
const { Worker } = require('node:worker_threads');
const path = require('path');
const LEVELS = {
  l1: { label: 'Pawn', rating: 800, skill: 0, movetime: 120 },
  l2: { label: 'Novice', rating: 1000, skill: 2, movetime: 150 },
  l3: { label: 'Casual', rating: 1200, skill: 5, movetime: 220 },
  l4: { label: 'Club', rating: 1400, skill: 8, movetime: 320 },
  l5: { label: 'Tournament', rating: 1600, skill: 11, movetime: 420 },
  l6: { label: 'Sharp', rating: 1800, skill: 14, movetime: 520 },
  l7: { label: 'Expert', rating: 2000, skill: 16, movetime: 650 },
  l8: { label: 'Master', rating: 2300, skill: 19, movetime: 850 },
  l9: { label: 'Full power', rating: 2600, skill: 20, movetime: 1100 }
};
function Bot() { this.worker = null; this.ready = false; this.listeners = []; }
Bot.prototype.start = function () {
  const self = this;
  if (this.ready) return Promise.resolve();
  return new Promise(function (resolve, reject) {
    const w = new Worker(path.join(__dirname, 'engine-worker.js'));
    self.worker = w;
    w.on('message', function (line) {
      if (typeof line !== 'string') return;
      if (line === 'uciok') { self.ready = true; resolve(); }
      self.listeners.forEach(function (fn) { fn(line); });
    });
    w.on('error', function (e) { reject(e); });
    w.postMessage('uci');
    setTimeout(function () { if (!self.ready) reject(new Error('engine did not start')); }, 15000);
  });
};
Bot.prototype.search = function (fen, levelKey) {
  const self = this;
  const lvl = LEVELS[levelKey] || LEVELS.l4;
  return new Promise(function (resolve, reject) {
    if (!self.ready) { reject(new Error('engine not ready')); return; }
    let done = false;
    const timer = setTimeout(function () { if (!done) { done = true; self.listeners = []; reject(new Error('engine timeout')); } }, lvl.movetime + 8000);
    self.listeners = [function (line) {
      if (done) return;
      if (line.indexOf('bestmove') === 0) {
        done = true; clearTimeout(timer); self.listeners = [];
        const parts = line.split(' ');
        resolve(parts[1] && parts[1] !== '(none)' ? parts[1] : null);
      }
    }];
    self.worker.postMessage('setoption name Skill Level value ' + lvl.skill);
    self.worker.postMessage('position fen ' + fen);
    self.worker.postMessage('go movetime ' + lvl.movetime);
  });
};
/* One search that also reports the engine's own evaluation, for game analysis. */
Bot.prototype.searchEval = function (fen, levelKey) {
  const self = this;
  const lvl = LEVELS[levelKey] || LEVELS.l3;
  return new Promise(function (resolve, reject) {
    if (!self.ready) { reject(new Error('engine not ready')); return; }
    let done = false, cp = null, mate = null, best = null;
    const timer = setTimeout(function () {
      if (!done) { done = true; self.listeners = []; resolve({ best: best, cp: cp, mate: mate }); }
    }, lvl.movetime + 8000);
    self.listeners = [function (line) {
      if (line.indexOf('info ') === 0) {
        const m = /score (cp|mate) (-?\d+)/.exec(line);
        if (m) { if (m[1] === 'cp') cp = Number(m[2]); else mate = Number(m[2]); }
        return;
      }
      if (line.indexOf('bestmove') === 0) {
        done = true; clearTimeout(timer); self.listeners = [];
        const parts = line.split(' ');
        best = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
        resolve({ best: best, cp: cp, mate: mate });
      }
    }];
    self.worker.postMessage('setoption name Skill Level value 20');
    self.worker.postMessage('position fen ' + fen);
    self.worker.postMessage('go movetime ' + lvl.movetime);
  });
};

module.exports = { Bot: new Bot(), create: function () { return new Bot(); }, LEVELS: LEVELS };

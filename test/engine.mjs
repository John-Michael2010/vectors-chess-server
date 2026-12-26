import { Worker } from 'node:worker_threads';
const w = new Worker('/workspace/chess-server/engine-worker.js');
const lines = [];
const done = new Promise((resolve) => {
  w.on('message', (m) => {
    lines.push(m);
    if (String(m).startsWith('bestmove')) resolve(String(m));
  });
  w.on('error', e => { console.log('WORKER ERROR', e.message); resolve(null); });
});
w.postMessage('uci');
await new Promise(r => setTimeout(r, 800));
w.postMessage('position fen 6k1/5ppp/8/8/8/8/8/R6K w - - 0 1');
w.postMessage('go movetime 300');
const best = await Promise.race([done, new Promise(r => setTimeout(() => r(null), 8000))]);
console.log('engine said:', best);
console.log('uciok seen:', lines.some(l => String(l) === 'uciok'));
console.log('options:', lines.filter(l => String(l).includes('Skill Level')).length);
await w.terminate();
process.exit(best ? 0 : 1);

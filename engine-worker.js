'use strict';
const { parentPort } = require('node:worker_threads');
global.self = global;
global.postMessage = function (m) { parentPort.postMessage(m); };
parentPort.on('message', function (m) { if (typeof global.onmessage === 'function') global.onmessage({ data: m }); });
try { require('./vendor/stockfish.js'); } catch (e) { parentPort.postMessage('worker-error: ' + e.message); }

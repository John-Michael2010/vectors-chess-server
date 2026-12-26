import { spawn } from 'node:child_process';
const env = Object.assign({}, process.env, { PORT: '8731', DB_FILE: '/tmp/dbg2.db', ADMIN_SECRET: 'x' });
delete env.MODS;
const p = spawn(process.execPath, ['server.js'], { cwd: '/workspace/chess-server', env, stdio: ['ignore','pipe','pipe'] });
let log=''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
p.on('exit', c => console.log('exit', c, log.slice(-500)));
setTimeout(async () => { try { const r = await fetch('http://127.0.0.1:8731/api/health'); console.log('health', r.status); } catch (e) { console.log('fail', e.message); } console.log('LOG:', log.slice(-500)); p.kill(); process.exit(0); }, 5000);

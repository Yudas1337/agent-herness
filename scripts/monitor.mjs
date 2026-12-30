import { stateDir } from './environment.mjs';
import { openSync, readFileSync, writeFileSync, closeSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { root, environment } from './environment.mjs';
environment();
const lock = path.join(stateDir, 'monitor.pid');
try {
  const pid = Number(readFileSync(lock, 'utf8'));
  if (pid > 0) { try { process.kill(pid, 0); process.exit(0); } catch (e) { if (e.code !== 'ESRCH') process.exit(0); } }
} catch (e) { if (e.code !== 'ENOENT') throw e; }
try { unlinkSync(lock); } catch (e) { if (e.code !== 'ENOENT') throw e; }
let fd;
try { fd = openSync(lock, 'wx'); } catch { process.exit(0); }
writeFileSync(fd, String(process.pid)); closeSync(fd);
const cleanup = () => { try { if (readFileSync(lock, 'utf8') === String(process.pid)) unlinkSync(lock); } catch {} };
process.on('exit', cleanup);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
function tick() {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'desk.mjs'), 'tick'], { env: environment(), cwd: root, encoding: 'utf8', windowsHide: true, timeout: 100000 });
  if (r.status !== 0) console.error(new Date().toISOString(), r.stderr || r.error?.message || 'monitor failed');
}
tick(); setInterval(tick, 4000);

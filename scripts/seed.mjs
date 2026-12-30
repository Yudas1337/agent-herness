import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { environment, root } from './environment.mjs';
const cli = (command, payload = {}) => {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'desk.mjs'), command, JSON.stringify(payload)], { env: environment(), encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status !== 0) throw Error(r.stderr || r.stdout);
  return JSON.parse(r.stdout);
};
const project = cli('add-project', { name: 'Ruang kendali', path: path.join(root, 'control-room') });
for (const spec of [
  { name: 'Koordinator', role: 'coordinator', provider: 'claude', focus: true },
  { name: 'Worker Codex', role: 'worker', provider: 'codex', focus: false },
]) {
  const existing = cli('snapshot').workers.find(w => w.name === spec.name);
  if (existing) { console.log(`${spec.name}: already registered (${existing.status})`); continue; }
  console.log(JSON.stringify(cli('start-worker', { project: project.id, ...spec })));
}

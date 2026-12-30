import { spawnSync } from 'node:child_process';
import { app, core, environment, root } from './environment.mjs';
const [target, ...args] = process.argv.slice(2);
const result = spawnSync(target === 'hc' ? core : app, args, { env: environment(), cwd: root, stdio: 'inherit', windowsHide: true });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);

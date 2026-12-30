import { spawn } from 'node:child_process';
import { environment, runtimeConfig } from './environment.mjs';
import { providerCommand } from './providers.mjs';
import { instructions } from './workflow.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './environment.mjs';
const [provider, role, workerId] = process.argv.slice(2);
if (!['claude', 'codex'].includes(provider) || !['worker', 'coordinator'].includes(role) || !workerId) throw Error('Worker arguments invalid');
const prompt = instructions(role, workerId);
const providerLaunch = providerCommand(provider, runtimeConfig());
const executable = providerLaunch.command;
const settings = path.join(root, 'data', 'statusline-' + workerId + '.json');
if (provider === 'claude') {
  mkdirSync(path.dirname(settings), { recursive: true });
  const quote = value => '"' + value.replaceAll('\\', '/') + '"';
  writeFileSync(settings, JSON.stringify({ statusLine: { type: 'command', command: [process.execPath, path.join(root, 'scripts', 'statusline.mjs'), workerId].map(quote).join(' ') } }));
}
const args = provider === 'claude'
  ? [...providerLaunch.args, '--append-system-prompt', prompt, '--settings', settings]
  : [...providerLaunch.args, '--no-daemon', '-s', 'workspace-write', '-a', 'on-request', '-c', `developer_instructions=${JSON.stringify(prompt)}`];
const child = spawn(executable, args, { env: environment(), stdio: 'inherit', windowsHide: true });
child.on('error', error => { console.error('Agent gagal dimulai:', error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child.kill(signal); });

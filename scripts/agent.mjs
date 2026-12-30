import { spawn } from 'node:child_process';
import { environment } from './environment.mjs';
import { instructions } from './workflow.mjs';
const [provider, role, workerId] = process.argv.slice(2);
if (!['claude', 'codex'].includes(provider) || !['worker', 'coordinator'].includes(role) || !workerId) throw Error('Worker arguments invalid');
const prompt = instructions(role, workerId);
const profile = environment().USERPROFILE;
const executable = provider === 'claude' ? `${profile}\\.local\\bin\\claude.exe` : process.execPath;
const args = provider === 'claude'
  ? ['--append-system-prompt', prompt]
  : [`${profile}\\AppData\\Roaming\\npm\\node_modules\\@openai\\codex\\bin\\codex.js`, '--no-daemon', '-s', 'workspace-write', '-a', 'on-request', '-c', `developer_instructions=${JSON.stringify(prompt)}`];
const child = spawn(executable, args, { env: environment(), stdio: 'inherit', windowsHide: true });
child.on('error', error => { console.error('Agent gagal dimulai:', error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child.kill(signal); });

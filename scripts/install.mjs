import { createHash } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { root, app, core } from './environment.mjs';
export function initializeAppConfig(workspace) {
  const config = path.join(workspace, 'config'); mkdirSync(config, { recursive: true });
  const defaults = {
    'shared.json': { layout: 'agent-desk', 'frame.welcomed': 'skipped' },
    'settings.json': { appearance: 'dark', theme_dark: 'agent-desk-charcoal-lime', telemetry: false, updates: 'off' }
  };
  for (const [file, value] of Object.entries(defaults)) {
    const target = path.join(config, file);
    if (!existsSync(target)) writeFileSync(target, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  }
}

export function verifyArchive(bytes, expected) {
  if (!/^[a-f0-9]{64}$/i.test(expected || '') || createHash('sha256').update(bytes).digest('hex') !== expected.toLowerCase()) throw Error('Release checksum mismatch');
}
export function validateArchivePaths(list) {
  for (const entry of list.split(/\r?\n/).filter(Boolean)) if (/^[\\/]|^[a-z]:/i.test(entry) || entry.split(/[\\/]/).includes('..')) throw Error('Unsafe archive path');
}
const execute = (exe, args, options = {}) => {
  const r = spawnSync(exe, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 60000, ...options });
  if (r.status !== 0) throw Error(r.stderr || r.error?.message || `${exe} failed`);
  return r.stdout.trim();
};
async function getRelease(kind) {
  const manifestResponse = await fetch(`https://releases.herdr.dev/${kind}/latest.json`, { signal: AbortSignal.timeout(30000) });
  if (!manifestResponse.ok) throw Error(`Cannot fetch ${kind} release manifest (${manifestResponse.status})`);
  const manifest = await manifestResponse.json();
  const target = manifest.targets?.['windows-x86_64'];
  if (!target?.url?.startsWith('https://') || !target.sha256) throw Error('No verified Windows x64 release found');
  console.log(`Downloading Herdr ${kind} ${manifest.version}…`);
  const response = await fetch(target.url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw Error(`Cannot download ${kind} (${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer()); verifyArchive(bytes, target.sha256);
  const archive = path.join(root, 'downloads', `${kind}-${manifest.version}${kind === 'app' ? '.tar.gz' : '.zip'}`);
  mkdirSync(path.dirname(archive), { recursive: true }); writeFileSync(archive, bytes);
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  validateArchivePaths(execute(tar, ['-tf', archive]));
  const destination = path.join(root, 'runtime', ...(kind === 'core' ? ['core'] : []));
  mkdirSync(destination, { recursive: true });
  execute(tar, ['-xf', archive, '-C', destination]);
  console.log(`${kind} ${manifest.version}: SHA-256 verified and extracted`);
}
async function main() {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('This setup currently supports Windows x64.');
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Node.js 24 or newer is required.');
  const checkOnly = process.argv.includes('--check');
  const state = { app: existsSync(app), core: existsSync(core), profile: existsSync(path.join(root, 'config-base', 'runtime.json')) };
  if (checkOnly) { console.log(JSON.stringify({ ...state, ready: Object.values(state).every(Boolean) })); return; }
  execute('git', ['--version']);
  initializeAppConfig(root);
  mkdirSync(path.join(root, 'config-base'), { recursive: true });
  if (!state.profile) writeFileSync(path.join(root, 'config-base', 'runtime.json'), JSON.stringify({ ownerProfile: os.homedir(), providers: {} }, null, 2));
  if (!state.app) await getRelease('app');
  const coreExe = path.join(root, 'runtime', 'core', 'herdr-core.exe');
  if (!existsSync(coreExe) || !existsSync(path.join(root, 'runtime', 'core', 'conpty', 'conpty.dll'))) await getRelease('core');
  if (!existsSync(core)) copyFileSync(coreExe, core);
  if (!existsSync(app) || !existsSync(core)) throw Error('Herdr executables are incomplete');
  const starter = path.join(root, 'control-room'); mkdirSync(starter, { recursive: true });
  for (const file of ['README.md', 'AGENTS.md']) if (!existsSync(path.join(starter, file))) copyFileSync(path.join(root, 'templates', 'control-room', file), path.join(starter, file));
  if (!existsSync(path.join(starter, '.git'))) {
    execute('git', ['init', '-b', 'main', starter]);
    execute('git', ['-C', starter, 'add', '--', 'README.md', 'AGENTS.md']);
    execute('git', ['-C', starter, '-c', 'user.name=Agent Desk', '-c', 'user.email=agent-desk@local.invalid', 'commit', '-m', 'Initialize Agent Desk control room']);
  }
  const { DeskStore } = await import('./store.mjs'); const { Desk } = await import('./workflow.mjs');
  const store = new DeskStore(path.join(root, 'data', 'desk.sqlite'));
  try { new Desk(store, { invoke() { throw Error('Setup does not start agents'); } }).addProject({ path: starter, name: 'Ruang kendali' }); } finally { store.close(); }
  console.log('Setup complete. Open "Buka Agent Desk.cmd" from Windows Explorer, or run npm start.');
  console.log('Install/login to Claude Code and Codex separately, then create a worker in the dashboard.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });

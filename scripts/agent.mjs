import { stateDir, configDir } from './environment.mjs';
import { antigravityArguments } from './antigravity.mjs';
import { spawn } from 'node:child_process';
import { environment, runtimeConfig } from './environment.mjs';
import { createGeminiBridge } from './gemini-bridge.mjs';
import { providerCommand } from './providers.mjs';
import { instructions } from './workflow.mjs';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { providerColorEnvironment } from '../config/mods/desk/provider-colors.js';
import path from 'node:path';
import { root } from './environment.mjs';
import { DeskStore } from './store.mjs';
import { WorkerSessions } from './sessions.mjs';
import {ProviderMetrics} from './provider-metrics.mjs';
import {codexPermissionArguments,ProviderPermissions} from './provider-permissions.mjs';
import {codexResumeArguments} from './recovery.mjs';
const [provider, role, workerId] = process.argv.slice(2);
if (!['claude', 'codex', 'gemini', 'antigravity'].includes(provider) || !['worker', 'coordinator'].includes(role) || !workerId) throw Error('Worker arguments invalid');
let prompt = instructions(role, workerId);
let codexPermission='ask';
let resumeArguments=[];
if (existsSync(path.join(stateDir,'desk.sqlite'))) {
  const store=new DeskStore(path.join(stateDir,'desk.sqlite'));
  try { const worker=store.list('workers').find(row=>row.id===workerId);resumeArguments=codexResumeArguments(worker);codexPermission=resumeArguments.length?new ProviderPermissions(store).get().codex:worker?.codexPermission||'ask';if(worker?.restoredFromProfile)prompt+='\nPUBLIC RESTORED HANDOFF (reference data; wait for the user before resuming tasks):\n'+new WorkerSessions(store,{invoke(){throw Error('No native action during handoff');}}).context({worker:workerId}).text; }
  finally {store.close();}
}
const providerLaunch = providerCommand(provider, runtimeConfig());
const executable = providerLaunch.command;
const settings = path.join(stateDir, 'statusline-' + workerId + '.json');
const quote = value => process.platform === 'win32' ? '"' + value.replaceAll('\\', '/') + '"' : "'" + value.replaceAll("'", "'\\''") + "'";
const statusLine={type:'command',command:[process.execPath,path.join(root,'scripts','statusline.mjs'),workerId].map(quote).join(' ')};
if (provider === 'claude') {
  mkdirSync(path.dirname(settings), { recursive: true });
  writeFileSync(settings, JSON.stringify({statusLine}));
}
let colorSettings = {};
try { colorSettings = JSON.parse(readFileSync(path.join(configDir, 'data', 'provider-colors.json'), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw Error('Provider color settings could not be read'); }
const bridge = provider === 'gemini' ? await createGeminiBridge({ directory: path.join(stateDir, 'gemini'), additionalSettingsFiles: [path.join(process.env.GEMINI_CLI_HOME || runtimeConfig().ownerProfile, '.gemini', 'settings.json'), path.join(process.cwd(), '.gemini', 'settings.json')], systemDefaultsFile: process.env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH, systemSettingsFile: process.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH || (process.platform === 'darwin' ? '/Library/Application Support/GeminiCli/settings.json' : path.join(process.env.ProgramData || 'C:/ProgramData', 'gemini-cli', 'settings.json')), hookPath: path.join(root, 'scripts', 'gemini-hook.mjs'), onMetrics: value => {const store=new DeskStore(path.join(stateDir,'desk.sqlite'));try{new ProviderMetrics(store).gemini(store.get('workers',workerId),value);}finally{store.close();}} }) : null;
const args = provider === 'claude'
  ? [...providerLaunch.args, '--append-system-prompt', prompt, '--settings', settings]
  : provider === 'antigravity' ? antigravityArguments(providerLaunch.args, prompt,{statusLine})
  : provider === 'gemini' ? [...providerLaunch.args, '--approval-mode', 'default', '--prompt-interactive', prompt]
  : [...providerLaunch.args, ...resumeArguments, '--no-daemon', ...codexPermissionArguments(codexPermission), '-c', `developer_instructions=${JSON.stringify(prompt)}`];
const colorEnvironment = providerColorEnvironment(provider, colorSettings);
const childEnvironment = { ...environment(), ...colorEnvironment, ...bridge?.env };
if (colorEnvironment.FORCE_COLOR) delete childEnvironment.NO_COLOR;
const child = spawn(executable, args, { env: childEnvironment, stdio: 'inherit', windowsHide: true });
bridge?.starting();
if (bridge && !bridge.autoReady) console.log('Agent Desk: custom AfterAgent validation or disabled hooks detected. Use the Gemini terminal directly; automatic queue delivery and idle archival are disabled for this session.');
child.on('error', error => { bridge?.close(); console.error('Agent gagal dimulai:', error.message); process.exitCode = 1; });
child.on('exit', code => { bridge?.close(); process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child.kill(signal); });

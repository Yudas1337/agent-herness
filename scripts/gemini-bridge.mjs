import { createServer, connect } from 'node:net';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, unlinkSync, mkdtempSync, rmdirSync } from 'node:fs';
import path from 'node:path';
import {cleanGeminiMetrics} from './metrics-core.mjs';
export const GEMINI_EVENTS = { SessionStart: 'working', BeforeAgent: 'working', BeforeModel: 'working', AfterAgent: 'idle', BeforeTool: 'working', AfterTool: 'working', Notification: 'blocked' };
export function parseGeminiSettings(raw) {
  let output = '', quoted = false, escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i], next = raw[i + 1];
    if (quoted) { output += char; if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; continue; }
    if (char === '"') { quoted = true; output += char; continue; }
    if (char === '/' && next === '/') { while (i < raw.length && raw[i] !== '\n') i++; output += '\n'; continue; }
    if (char === '/' && next === '*') { i += 2; while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++; if (i >= raw.length) throw Error('Unclosed settings comment'); i++; output += ' '; continue; }
    output += char;
  }
  return JSON.parse(output.replace(/^\uFEFF/, ''));
}
function readSettings(file) { try { return parseGeminiSettings(readFileSync(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return {}; throw Error('Cannot read Gemini settings; existing policies were preserved'); } }
const commandPath = value => {
  if (/[\r\n\0]/.test(value)) throw Error('Gemini hook paths contain unsupported shell characters');
  if (process.platform !== 'win32') return "'" + value.replaceAll("'", "'\\''") + "'";
  if (/["%!?]/.test(value)) throw Error('Gemini hook paths contain unsupported shell characters');
  return '"' + value + '"';
};
export function geminiSettings(existing, node, hook) {
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) throw Error('Invalid Gemini system settings');
  if (existing.hooksConfig?.enabled === false) throw Error('Gemini hooks are disabled by system policy. Enable them through your administrator before using dashboard task delivery.');
  const hooks = { ...(existing.hooks || {}) };
  for (const event of Object.keys(GEMINI_EVENTS)) {
    if (hooks[event] !== undefined && !Array.isArray(hooks[event])) throw Error('Invalid Gemini hook configuration');
    hooks[event] = [...(hooks[event] || []), { hooks: [{ name: 'agent-desk-status-' + event, type: 'command', timeout: 4000, command: commandPath(node) + ' ' + commandPath(hook) + ' ' + event }] }];
  }
  return { ...existing, hooks };
}
export function statusSequence(event, autoReady = true) {
  const state = event === 'AfterAgent' && !autoReady ? 'blocked' : GEMINI_EVENTS[event];
  if (!state) throw Error('Unknown Gemini lifecycle event');
  return '\x1b]7501;state=' + state + ':app=gemini' + (state === 'blocked' ? ':kind=permission' : '') + '\x1b\\';
}
export async function createGeminiBridge({ directory, systemSettingsFile, systemDefaultsFile, additionalSettingsFiles = [], node = process.execPath, hookPath, emit = value => process.stdout.write(value),onMetrics=()=>{} }) {
  const existing = systemSettingsFile ? readSettings(systemSettingsFile) : {};
  const defaults = systemDefaultsFile || (systemSettingsFile ? path.join(path.dirname(systemSettingsFile), 'system-defaults.json') : null);
  const sources = [existing, ...[...additionalSettingsFiles, defaults].filter(Boolean).map(readSettings)];
  const autoReady = !sources.some(settings => settings.hooks?.AfterAgent?.length || settings.hooksConfig?.enabled === false);
  const settings = geminiSettings(existing, node, hookPath);
  mkdirSync(directory, { recursive: true });
  const id = randomUUID(), file = path.join(directory, id + '.json');
  const socketDir = process.platform === 'win32' ? null : mkdtempSync('/tmp/agent-desk-');
  const pipe = socketDir ? path.join(socketDir, 'status.sock') : '\\\\.\\pipe\\agent-desk-gemini-' + id;
  const cleanupSocket = () => { if (socketDir) { try { unlinkSync(pipe); } catch {} try { rmdirSync(socketDir); } catch {} } };
  const sockets = new Set();
  const server = createServer(socket => {
    sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.on('error', () => {}); socket.setTimeout(2000, () => socket.destroy());
    let raw = '';
    socket.on('data', chunk => { raw += chunk.toString('utf8'); if (raw.length > 4096) socket.destroy(); });
    socket.on('end', () => {if(raw.length>4096)return;let event=raw.trim(),metrics;try{if(event.startsWith('{')){const message=JSON.parse(event);event=message.event;metrics=cleanGeminiMetrics(message.metrics);}}catch{return;}if (Object.hasOwn(GEMINI_EVENTS, event)){emit(statusSequence(event, autoReady));if(metrics&&Object.keys(metrics).length)try{onMetrics(metrics);}catch{}} });
  });
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(pipe, resolve); }); }
  catch (error) { cleanupSocket(); throw error; }
  try { writeFileSync(file, JSON.stringify(settings), { mode: 0o600 }); }
  catch (error) { server.close(cleanupSocket); throw error; }
  return {
    autoReady,
    env: { GEMINI_CLI_SYSTEM_SETTINGS_PATH: file, ...(defaults ? { GEMINI_CLI_SYSTEM_DEFAULTS_PATH: defaults } : {}), AGENT_DESK_GEMINI_PIPE: pipe },
    starting: () => emit(statusSequence('BeforeAgent')),
    close() { for (const socket of sockets) socket.destroy(); server.close(cleanupSocket); try { unlinkSync(file); } catch {} }
  };
}
export async function sendGeminiEvent(pipe, event,metrics) {
  if (!pipe || !Object.hasOwn(GEMINI_EVENTS, event)) return;
  await new Promise(resolve => {
    const socket = connect(pipe); const timer = setTimeout(() => { socket.destroy(); resolve(); }, 1500);
    socket.on('error', () => { clearTimeout(timer); resolve(); });
    socket.on('close', () => { clearTimeout(timer); resolve(); });
    socket.on('connect', () => socket.end((metrics?JSON.stringify({event,metrics:cleanGeminiMetrics(metrics)}):event) + '\n'));
  });
}

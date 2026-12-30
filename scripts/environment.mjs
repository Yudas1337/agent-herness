import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { runtimePaths } from './platform.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const { app, core } = runtimePaths(root);
const initialProfile = os.homedir();
export function runtimeConfig() {
  try { return JSON.parse(readFileSync(path.join(root, 'config-base', 'runtime.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return { ownerProfile: initialProfile }; throw error; }
}
export function environment() {
  const env = { ...process.env };
  const runtime = runtimeConfig();
  env.HERDR_APP_HOME = path.join(root, 'config');
  env.XDG_CONFIG_HOME = path.join(root, 'config-base');
  env.XDG_STATE_HOME = path.join(root, 'data');
  env.HC_SESSION = 'agent-desk';
  env.HERDR_APP_NO_UPDATE = '1';
  env.HERDR_TELEMETRY = '0';
  if (process.platform === 'win32') {
    env.USERPROFILE = runtime.ownerProfile;
    env.HOMEDRIVE = path.parse(runtime.ownerProfile).root.replace(/\\$/, '');
    env.HOMEPATH = runtime.ownerProfile.slice(env.HOMEDRIVE.length);
  } else {
    env.HOME = runtime.ownerProfile;
    for (const key of ['USERPROFILE', 'HOMEDRIVE', 'HOMEPATH']) delete env[key];
  }
  env.CODEX_HOME = path.join(runtime.ownerProfile, '.codex');
  const pathKey = Object.keys(env).find(k => k.toLowerCase() === 'path') || 'Path';
  env[pathKey] = [path.join(root, 'bin'), path.dirname(core), path.dirname(app), path.join(runtime.ownerProfile, '.local', 'bin'), ...(process.platform === 'win32' ? ['C:\\Program Files\\Git\\bin'] : ['/opt/homebrew/bin', '/usr/local/bin']), env[pathKey]].join(path.delimiter);
  for (const dir of [env.HERDR_APP_HOME, env.XDG_CONFIG_HOME, env.XDG_STATE_HOME]) mkdirSync(dir, { recursive: true });
  return env;
}

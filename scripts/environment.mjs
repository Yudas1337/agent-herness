import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { runtimePaths } from './platform.mjs';
import { selectedProfile, profilePaths } from './profile-paths.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const { app, core } = runtimePaths(root);
export const workspaceProfile = selectedProfile(root);
export const currentPaths = profilePaths(root, workspaceProfile);
export const stateDir = currentPaths.data;
export const worktreeDir = currentPaths.worktrees;
export const configDir = currentPaths.config;
const initialProfile = os.homedir();
export function runtimeConfig() {
  try { return JSON.parse(readFileSync(path.join(root, 'config-base', 'runtime.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return { ownerProfile: initialProfile }; throw error; }
}
export function environment(profile = workspaceProfile) {
  const env = { ...process.env };
  const runtime = runtimeConfig();
  const paths = profilePaths(root, profile);
  env.AGENT_DESK_PROFILE = profile;
  env.HERDR_APP_HOME = paths.config;
  env.XDG_CONFIG_HOME = paths.configBase;
  env.XDG_STATE_HOME = paths.data;
  env.HC_SESSION = paths.session;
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

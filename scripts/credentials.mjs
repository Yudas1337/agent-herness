import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { protectMacSecret, unprotectMacSecret } from './macos-secrets.mjs';
import { pathKey } from './platform.mjs';

export function normalizeHost(host) {
  if (typeof host !== 'string' || !host || /[\s/@?#\\]/.test(host)) throw Error('Isi hostname saja, misalnya github.com atau gitlab.perusahaan.id');
  const u = new URL('https://' + host);
  if (u.pathname !== '/' || u.username || u.password || !u.hostname) throw Error('Host tidak valid');
  return u.host.toLowerCase();
}
export function validateToken(token) {
  if (typeof token !== 'string' || !token || token.length > 16000 || /[^\x21-\x7e]/.test(token)) throw Error('Token koneksi tidak valid');
  return token;
}
function dpapi(value, decrypt) {
  const operation = decrypt ? 'Unprotect' : 'Protect';
  const script = `Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $o=[Security.Cryptography.ProtectedData]::${operation}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($o))`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { input: decrypt ? value : Buffer.from(value).toString('base64'), encoding: 'utf8', windowsHide: true, timeout: 15000 });
  if (r.status !== 0 || !r.stdout.trim()) throw Error('Penyimpanan kredensial Windows tidak dapat diakses. Buka dashboard dari akun Windows pemilik koneksi.');
  return decrypt ? Buffer.from(r.stdout.trim(), 'base64').toString('utf8') : r.stdout.trim();
}
export const protectSecret = value => {
  if (process.platform === 'darwin') return protectMacSecret(value);
  if (process.platform !== 'win32') throw Error('Secure credentials require Windows DPAPI or macOS Keychain');
  return dpapi(value, false);
};
export const unprotectSecret = value => {
  if (process.platform === 'darwin') return unprotectMacSecret(value);
  if (process.platform !== 'win32' || String(value).startsWith('keychain-v1:')) throw Error('Re-enter this credential on the current operating system');
  return dpapi(value, true);
};
export function normalizeProfile(value = 'default') {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value.trim())) throw Error('Use an account profile name with letters, numbers, dots, dashes or underscores');
  return value.trim().toLowerCase();
}
export class Credentials {
  constructor(file, crypto = {}) { this.file = file; this.protect = crypto.protect || protectSecret; this.unprotect = crypto.unprotect || unprotectSecret; }
  read() { try { return JSON.parse(readFileSync(this.file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw Error('Konfigurasi koneksi tidak bisa dibaca'); } }
  list() { return Object.entries(this.read()).map(([key, row]) => ({ host: row.host || key.split('#')[0], profile: row.profile || 'default', provider: row.provider, authType: row.authType || 'pat', username: row.username || '', configured: true })); }
  get(host, profile) {
    host = normalizeHost(host); const explicit = profile !== undefined;
    profile = normalizeProfile(profile);
    const row = this.read()[host + (profile === 'default' ? '' : '#' + profile)];
    if (!row && (explicit || this.list().some(item => item.host === host))) throw Error('Select a saved account profile for this repository and host');
    return row ? { provider: row.provider, authType: row.authType || 'pat', username: row.username || '', [row.authType === 'password' ? 'password' : 'token']: this.unprotect(row.protected) } : null;
  }
  save(p) {
    const host = normalizeHost(p.host);
    if (host === 'github.com' && p.provider !== 'github' || host === 'gitlab.com' && p.provider !== 'gitlab') throw Error('Provider tidak cocok dengan host yang dipilih');
    if (!['github', 'gitlab'].includes(p.provider)) throw Error('Provider tidak valid');
    const authType = p.authType || 'pat';
    if (!['pat', 'password'].includes(authType) || authType === 'password' && p.provider !== 'gitlab') throw Error('Password authentication is available only for GitLab HTTPS. GitHub requires a token.');
    const username = typeof p.username === 'string' ? p.username.trim() : '';
    if (username.length > 200 || /[:\r\n\0]/.test(username) || authType === 'password' && !username) throw Error('Enter a valid username without colons or line breaks');
    let secret = p.token;
    if (authType === 'password') {
      secret = p.password;
      if (typeof secret !== 'string' || !secret || secret.length > 16000 || /[\r\n\0]/.test(secret)) throw Error('Invalid password');
    } else validateToken(secret);
    const profile = normalizeProfile(p.profile);
    const values = this.read(); values[host + (profile === 'default' ? '' : '#' + profile)] = { host, profile, provider: p.provider, authType, username, protected: this.protect(secret) };
    mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = this.file + '.' + randomUUID() + '.tmp';
    writeFileSync(temporary, JSON.stringify(values), { mode: 0o600 }); renameSync(temporary, this.file);
    return { host, profile, provider: p.provider, authType, username, configured: true };
  }
}
function connectionFile(file, directory) {
  const target = path.resolve(file);
  if (pathKey(path.dirname(target)) !== pathKey(directory) || !/^pending-connection-[a-zA-Z0-9-]+\.json$/.test(path.basename(target))) throw Error('File koneksi sementara tidak valid');
  return target;
}
export function discardConnectionFile(file, directory) {
  const target = connectionFile(file, directory);
  try { unlinkSync(target); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return { discarded: true };
}
export function consumeConnectionFile(file, directory, consume) {
  const target = connectionFile(file, directory);
  if (pathKey(realpathSync(target)) !== pathKey(target)) throw Error('File koneksi tidak boleh berupa tautan');
  let raw;
  try { raw = readFileSync(target, 'utf8'); } finally { unlinkSync(target); }
  return consume(JSON.parse(raw));
}
export function resolveAuth(remote, credentials, env = process.env, runCli = spawnSync) {
  const saved = credentials.get(remote.host, remote.profile);
  if (saved?.authType === 'password') throw Error('This profile uses a GitLab HTTPS password. PR/Issue API sync requires a PAT profile; no password was sent to the API.');
  if (saved) return { ...saved, token: validateToken(saved.token), source: 'saved' };
  const boundHost = (value, fallback) => {
    if (!value) return fallback;
    try { const u = new URL(value.includes('://') ? value : 'https://' + value); return u.protocol === 'https:' && u.pathname === '/' && !u.username && !u.password ? normalizeHost(u.host) : null; } catch { return null; }
  };
  const githubHost = boundHost(env.GH_HOST || env.GITHUB_HOST, 'github.com');
  const gitlabHost = boundHost(env.GITLAB_HOST, 'gitlab.com');
  const token = remote.provider === 'github' && remote.host === githubHost
    ? remote.host === 'github.com' ? env.GH_TOKEN || env.GITHUB_TOKEN : env.GH_ENTERPRISE_TOKEN || env.GITHUB_ENTERPRISE_TOKEN
    : remote.provider === 'gitlab' && remote.host === gitlabHost ? env.GITLAB_TOKEN || env.GITLAB_ACCESS_TOKEN || env.GITLAB_OAUTH_TOKEN : null;
  if (token) return { token: validateToken(token), provider: remote.provider, source: 'environment' };
  const cli = remote.provider === 'github' ? 'gh' : 'glab';
  const childEnv = { ...env };
  for (const key of Object.keys(childEnv)) if (/^(?:GH|GITHUB|GITLAB|GLAB|CI_JOB)_.*TOKEN$/i.test(key) || /^OAUTH_TOKEN$/i.test(key)) delete childEnv[key];
  const args = remote.provider === 'github' ? ['auth', 'token', '--hostname', remote.host] : ['auth', 'status', '--hostname', remote.host, '--show-token'];
  const r = runCli(cli, args, { env: childEnv, encoding: 'utf8', windowsHide: true, timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] });
  let cliToken = null;
  if (r.status === 0) {
    if (remote.provider === 'github') cliToken = r.stdout?.trim() || null;
    else {
      const output = `${r.stdout || ''}\n${r.stderr || ''}`.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
      cliToken = output.match(/(?:token(?:\s+found)?|access\s+token)\s*:\s*(\S+)/i)?.[1] || null;
      if (cliToken && /^\*+$/.test(cliToken)) cliToken = null;
    }
  }
  return { token: cliToken ? validateToken(cliToken) : null, provider: remote.provider, source: cliToken ? 'cli' : 'public' };
}

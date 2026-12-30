import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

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
export class Credentials {
  constructor(file, crypto = {}) { this.file = file; this.protect = crypto.protect || (v => dpapi(v, false)); this.unprotect = crypto.unprotect || (v => dpapi(v, true)); }
  read() { try { return JSON.parse(readFileSync(this.file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw Error('Konfigurasi koneksi tidak bisa dibaca'); } }
  list() { return Object.entries(this.read()).map(([host, row]) => ({ host, provider: row.provider, configured: true })); }
  get(host) { const row = this.read()[normalizeHost(host)]; return row ? { provider: row.provider, token: this.unprotect(row.protected) } : null; }
  save(p) {
    const host = normalizeHost(p.host);
    if (host === 'github.com' && p.provider !== 'github' || host === 'gitlab.com' && p.provider !== 'gitlab') throw Error('Provider tidak cocok dengan host yang dipilih');
    if (!['github', 'gitlab'].includes(p.provider)) throw Error('Provider tidak valid');
    validateToken(p.token);
    const values = this.read(); values[host] = { provider: p.provider, protected: this.protect(p.token) };
    mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = this.file + '.' + randomUUID() + '.tmp';
    writeFileSync(temporary, JSON.stringify(values), { mode: 0o600 }); renameSync(temporary, this.file);
    return { host, provider: p.provider, configured: true };
  }
}
function connectionFile(file, directory) {
  const target = path.resolve(file);
  if (path.dirname(target).toLowerCase() !== path.resolve(directory).toLowerCase() || !/^pending-connection-[a-zA-Z0-9-]+\.json$/.test(path.basename(target))) throw Error('File koneksi sementara tidak valid');
  return target;
}
export function discardConnectionFile(file, directory) {
  const target = connectionFile(file, directory);
  try { unlinkSync(target); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return { discarded: true };
}
export function consumeConnectionFile(file, directory, consume) {
  const target = connectionFile(file, directory);
  if (realpathSync(target).toLowerCase() !== target.toLowerCase()) throw Error('File koneksi tidak boleh berupa tautan');
  let raw;
  try { raw = readFileSync(target, 'utf8'); } finally { unlinkSync(target); }
  return consume(JSON.parse(raw));
}
export function resolveAuth(remote, credentials, env = process.env, runCli = spawnSync) {
  const saved = credentials.get(remote.host);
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

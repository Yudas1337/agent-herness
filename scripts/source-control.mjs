import { pathKey } from './platform.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync, lstatSync, readlinkSync, openSync, readSync, closeSync } from 'node:fs';
import path from 'node:path';

export const redactGit = text => String(text || '').replace(/(https?:\/\/)[^\s/@]+@/gi, '$1[redacted]@').replace(/\b(?:gh[pousr]_[\w]{20,}|github_pat_[\w]{30,}|glpat-[\w-]{15,})\b/g, '[redacted]').replace(/(authorization:\s*(?:basic|bearer)\s+)\S+/gi, '$1[redacted]');
const safeURL = raw => { try { const u = new URL(raw); u.username = ''; u.password = ''; u.search = ''; u.hash = ''; return u.href; } catch { return redactGit(raw); } };
const conflicts = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);
export function parseStatus(raw) {
  return raw.split('\0').filter(Boolean).map(row => ({ path: row.slice(3), code: row.slice(0, 2), staged: ![' ', '?', '!'].includes(row[0]), unstaged: row[1] !== ' ', untracked: row.slice(0, 2) === '??', conflict: conflicts.has(row.slice(0, 2)) }));
}
export class SourceControl {
  constructor(store, options = {}) { this.store = store; this.credentials = options.credentials; this.networkRun = options.networkRun; }
  run(cwd, args, options = {}) {
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', ...options.env };
    for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_NAMESPACE']) delete env[name];
    for (const name of Object.keys(env)) if (name.startsWith('GIT_TRACE') || name === 'GIT_CURL_VERBOSE') delete env[name];
    const r = spawnSync('git', ['--literal-pathspecs', '-c', 'core.fsmonitor=false', ...args], { cwd, env, encoding: 'utf8', windowsHide: true, timeout: options.timeout || 30000, maxBuffer: 8 * 1024 * 1024, input: options.input });
    if (r.status !== 0 && !options.allowFailure) throw Error(redactGit(r.error?.code === 'ETIMEDOUT' ? 'Git operation timed out. Check authentication and refresh before retrying.' : r.stderr || r.stdout || 'Git operation failed').slice(0, 4000));
    return r;
  }
  resolve(target) {
    if (!target || Boolean(target.project) === Boolean(target.worker)) throw Error('Select exactly one registered project or worker worktree');
    const row = this.store.get(target.worker ? 'workers' : 'projects', target.worker || target.project);
    const cwd = realpathSync(target.worker ? row.cwd : row.path);
    const root = realpathSync(this.run(cwd, ['rev-parse', '--show-toplevel']).stdout.trim());
    if (pathKey(root) !== pathKey(cwd)) throw Error('Registered repository root no longer matches this folder');
    const project = target.worker ? this.store.get('projects', row.project) : row;
    if (project.archived || project.removing) throw Error('Repository is archived or closing');
    return { cwd, label: row.name, target, accountProfiles: project.accountProfiles || {} };
  }
  status(p) {
    const repo = this.resolve(p.target); const cwd = repo.cwd;
    const branch = this.run(cwd, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { allowFailure: true }).stdout.trim() || null;
    const head = this.run(cwd, ['rev-parse', '--verify', 'HEAD'], { allowFailure: true }).stdout.trim() || null;
    const rawIndex = this.run(cwd, ['diff', '--cached', '--raw', '--no-abbrev', '-z', '--no-renames']).stdout;
    const version = { branch, head, index: createHash('sha256').update((head || '') + '\0' + rawIndex).digest('hex') };
    const all = parseStatus(this.run(cwd, ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all']).stdout);
    const names = this.run(cwd, ['remote']).stdout.trim().split('\n').filter(Boolean);
    const rawRemotes = names.map(name => ({ name, url: this.run(cwd, ['remote', 'get-url', name]).stdout.trim(), pushUrls: this.run(cwd, ['remote', 'get-url', '--push', '--all', name]).stdout.trim().split('\n') }));
    const remotes = rawRemotes.map(remote => ({ name: remote.name, url: safeURL(remote.url), pushUrls: remote.pushUrls.map(safeURL) }));
    let upstream = null, ahead = 0, behind = 0;
    if (branch) {
      const info = this.run(cwd, ['for-each-ref', '--format=%(upstream:remotename)%00%(upstream:remoteref)%00%(upstream:short)', 'refs/heads/' + branch]).stdout.trim().split('\0');
      if (info[0] && info[1]) {
        upstream = { remote: info[0], ref: info[1], name: info[2] };
        const counts = this.run(cwd, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}'], { allowFailure: true });
        if (counts.status === 0) [ahead, behind] = counts.stdout.trim().split(/\s+/).map(Number);
      }
    }
    version.network = createHash('sha256').update(JSON.stringify({ remotes: rawRemotes, upstream, accountProfiles: repo.accountProfiles })).digest('hex');
    return { ...repo, branch, head, version, remotes, upstream, ahead, behind, files: all.slice(0, 1000), limited: all.length > 1000, fileCount: all.length, stagedCount: all.filter(f => f.staged).length, conflicts: all.some(f => f.conflict) };
  }
  checked(p, index = true) {
    const state = this.status(p);
    if (!p.expected || p.expected.branch !== state.version.branch || p.expected.head !== state.version.head || (index ? p.expected.index !== state.version.index : p.expected.network !== state.version.network)) throw Error('Repository or staged content changed; refresh and review before retrying');
    return state;
  }
  paths(state, paths) {
    if (!Array.isArray(paths) || !paths.length || paths.length > 1000) throw Error('Select files first');
    const known = new Set(state.files.map(f => f.path));
    if (paths.some(file => typeof file !== 'string' || /[\0\r\n]/.test(file) || path.isAbsolute(file) || file.split(/[\\/]/).includes('..') || !known.has(file))) throw Error('Invalid or stale file path; refresh the file list');
    return [...new Set(paths)];
  }
  stage(p) {
    const state = this.checked(p); const paths = this.paths(state, p.paths);
    this.run(state.cwd, ['add', '--pathspec-from-file=-', '--pathspec-file-nul'], { input: paths.join('\0') + '\0' });
    return this.status(p);
  }
  unstage(p) {
    const state = this.checked(p); const paths = this.paths(state, p.paths);
    if (state.head) this.run(state.cwd, ['restore', '--staged', '--pathspec-from-file=-', '--pathspec-file-nul'], { input: paths.join('\0') + '\0' });
    else this.run(state.cwd, ['rm', '--cached', '--force', '--', ...paths]);
    return this.status(p);
  }
  commit(p) {
    const state = this.checked(p);
    if (typeof p.message !== 'string' || !p.message.trim() || p.message.length > 16000 || p.message.includes('\0')) throw Error('Enter a valid commit message');
    if (!state.branch) throw Error('Check out a branch before committing');
    if (state.conflicts) throw Error('Resolve and stage conflicted files before committing');
    if (!state.stagedCount) throw Error('Stage files before committing');
    this.run(state.cwd, ['commit', '--file=-'], { input: p.message.trim() + '\n', timeout: 90000 });
    return this.status(p);
  }
  network(state, remote, args) {
    if (!state.remotes.some(r => r.name === remote)) throw Error('Select a configured remote');
    const urls = this.run(state.cwd, ['remote', 'get-url', ...(args[0] === 'push' ? ['--push', '--all'] : []), remote]).stdout.trim().split('\n');
    if (urls.length !== 1 || !urls[0]) throw Error('Multiple push URLs require explicit handling outside this view');
    const env = {}; const config = [['http.followRedirects', 'false'], ['protocol.ext.allow', 'never']];
    let url, secret = '', encoded = '';
    try { url = new URL(urls[0]); } catch {}
    const sshHost = urls[0].match(/^(?:[^/@\s]+@)?([^/:\s]+):[^/].*$/)?.[1];
    const host = url?.host?.toLowerCase() || sshHost?.toLowerCase();
    if (host && (state.accountProfiles?.[host] || state.accountProfiles?.[url?.hostname?.toLowerCase()]) && url?.protocol !== 'https:') throw Error('This repository has a saved HTTPS account profile. Change this remote to HTTPS to use that account; SSH identities are managed separately.');
    if (url) {
      if (url.protocol === 'https:' && this.credentials) {
        const auth = this.credentials.get(url.host, state.accountProfiles?.[url.host.toLowerCase()]);
        if (auth?.token || auth?.password) {
          if (url.username || url.password) throw Error('Remove embedded credentials from the remote URL before using saved credentials');
          const user = auth.username || (auth.provider === 'gitlab' ? 'oauth2' : 'x-access-token');
          secret = auth.authType === 'password' ? auth.password : auth.token; encoded = Buffer.from(user + ':' + secret).toString('base64');
          config.push(['credential.helper', ''], [`http.${url.origin}/.extraHeader`, 'Authorization: Basic ' + encoded]);
          env.GCM_INTERACTIVE = '0';
        }
      }
    }
    env.GIT_CONFIG_COUNT = String(config.length);
    config.forEach(([key, value], i) => { env['GIT_CONFIG_KEY_' + i] = key; env['GIT_CONFIG_VALUE_' + i] = value; });
    try {
      if (this.networkRun) return this.networkRun(state.cwd, args, { env, timeout: 90000 });
      return this.run(state.cwd, args, { env, timeout: 90000 });
    } catch (error) {
      let message = redactGit(error.message);
      for (const value of [secret, encoded]) if (value) message = message.replaceAll(value, '[redacted]');
      throw Error(message);
    }
  }
  fetch(p) {
    const state = this.checked(p, false);
    this.network(state, p.remote, ['fetch', '--no-tags', '--', p.remote]); return this.status(p);
  }
  push(p) {
    const state = this.checked(p, false);
    if (!state.branch || !state.head) throw Error('Select an attached branch with a commit before pushing');
    const remote = p.remote; const tracking = state.upstream?.remote === remote ? state.upstream : null;
    const ref = tracking?.ref || 'refs/heads/' + state.branch;
    if (!ref.startsWith('refs/heads/') || this.run(state.cwd, ['check-ref-format', ref], { allowFailure: true }).status !== 0) throw Error('Invalid destination branch');
    if (this.run(state.cwd, ['config', '--bool', 'remote.' + remote + '.mirror'], { allowFailure: true }).stdout.trim() === 'true') throw Error('Mirror remotes are not supported by this branch-only push');
    this.network(state, remote, ['push', '--porcelain', '--no-follow-tags', '--recurse-submodules=no', ...(!tracking ? ['--set-upstream'] : []), '--', remote, 'HEAD:' + ref]);
    return this.status(p);
  }
  diff(p) {
    const state = this.status(p); this.paths(state, [p.path]);
    const file = state.files.find(file => file.path === p.path);
    let text;
    if (file.untracked && !p.staged) {
      const full = path.join(state.cwd, file.path); const stat = lstatSync(full);
      if (stat.isSymbolicLink()) text = 'Symlink: ' + readlinkSync(full);
      else if (!stat.isFile()) text = 'Preview unavailable for this entry';
      else {
        const buffer = Buffer.alloc(Math.min(stat.size, 256 * 1024)); const fd = openSync(full, 'r');
        try { readSync(fd, buffer, 0, buffer.length, 0); } finally { closeSync(fd); }
        text = buffer.includes(0) ? 'Binary file' : buffer.toString('utf8');
      }
    } else text = this.run(state.cwd, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', ...(p.staged ? ['--cached'] : []), '--', p.path]).stdout;
    const lines = text.split('\n'); return { path: p.path, staged: Boolean(p.staged), text: lines.slice(0, 1000).join('\n').slice(0, 256 * 1024), limited: lines.length > 1000 || text.length > 256 * 1024 };
  }
}

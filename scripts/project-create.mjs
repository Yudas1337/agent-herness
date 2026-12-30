import path from 'node:path';
import { mkdirSync, lstatSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { gitCommand } from './git-command.mjs';
import { pathKey } from './platform.mjs';
import { redactGit } from './source-control.mjs';
import { normalizeProfile } from './credentials.mjs';
import { projectRemote } from '../config/mods/desk/project-fields.js';

export class NewProjects {
  constructor(store, { desk, credentials, runGit = spawnSync }) { this.store = store; this.desk = desk; this.credentials = credentials; this.runGit = runGit; }
  create(p) {
    if (!['init', 'clone'].includes(p.mode)) throw Error('Choose From scratch or Clone repository');
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!name || name.length > 80 || /[<>:"/\\|?*\x00-\x1f\x7f]/.test(name) || /[. ]$/.test(name) || /^\.|^-/u.test(name) || /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) throw Error('Enter a project name that is also a valid folder name');
    if (typeof p.baseFolder !== 'string' || !path.isAbsolute(p.baseFolder) || /[\x00-\x1f]/.test(p.baseFolder)) throw Error('Select an existing absolute base folder');
    let base;
    try { base = realpathSync(p.baseFolder); if (!statSync(base).isDirectory()) throw Error(); } catch { throw Error('Base folder does not exist or is inaccessible'); }
    const destination = path.join(base, name);
    if (pathKey(path.dirname(destination)) !== pathKey(base)) throw Error('Project folder must be directly inside the base folder');
    try { lstatSync(destination); throw Error('Destination already exists. Open the existing project or choose another name.'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (p.url !== undefined && typeof p.url !== 'string') throw Error('Use a valid HTTPS or SSH repository URL');
    const remote = projectRemote(p.url || '');
    if (p.mode === 'clone' && !remote) throw Error('Enter the repository URL to clone');
    if (p.group) this.store.get('groups', p.group);
    const profile = p.profile ? normalizeProfile(p.profile) : undefined;
    if (profile && (!remote || !remote.https)) throw Error('Saved account profiles require an HTTPS repository URL; SSH uses your SSH configuration');
    const configs = [['protocol.ext.allow', 'never'], ['http.followRedirects', 'false']];
    const secrets = [];
    if (profile && !this.credentials?.list().some(row => row.host === remote.host && row.profile === profile)) throw Error('Saved account profile is unavailable for this host');
    if (p.mode === 'clone' && remote?.https && this.credentials) {
      const saved = this.credentials.get(remote.host, profile);
      if (saved?.token || saved?.password) {
        const secret = saved.password || saved.token;
        const encoded = Buffer.from((saved.username || (saved.provider === 'gitlab' ? 'oauth2' : 'x-access-token')) + ':' + secret).toString('base64');
        secrets.push(secret, encoded);
        configs.push(['credential.helper', ''], ['http.' + new URL(remote.url).origin + '/.extraHeader', 'Authorization: Basic ' + encoded]);
      }
    }
    const sanitize = message => secrets.reduce((text, secret) => text.replaceAll(secret, '[redacted]'), redactGit(message));
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: '0' };
    for (const key of Object.keys(env)) if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|NAMESPACE|CONFIG(?:_(?:COUNT|PARAMETERS|KEY_.*|VALUE_.*))?|TRACE.*|CURL_VERBOSE)$/.test(key)) delete env[key];
    configs.forEach(([key, value], index) => { env['GIT_CONFIG_KEY_' + index] = key; env['GIT_CONFIG_VALUE_' + index] = value; });
    env.GIT_CONFIG_COUNT = String(configs.length);
    const run = (cwd, args, allowFailure = false) => {
      const result = this.runGit(gitCommand(), ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=' + path.join(destination, '.git', 'agent-desk-empty-hooks'), ...args], { cwd, env, encoding: 'utf8', windowsHide: true, timeout: args[0] === 'clone' ? 90000 : 30000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
      if (result.status !== 0 && !allowFailure) throw Error(sanitize(result.error?.code === 'ETIMEDOUT' ? 'Git operation timed out. Check your connection and account profile.' : result.stderr || result.error?.message || 'Git operation failed').slice(0, 2000));
      return result;
    };
    let created = false;
    try {
      mkdirSync(destination); created = true;
      if (p.mode === 'clone') run(base, ['clone', '--', remote.url, destination]);
      else { run(destination, ['init', '-b', 'main']); if (remote) run(destination, ['remote', 'add', 'origin', remote.url]); }
      let initialized = false;
      if (run(destination, ['rev-parse', '--verify', 'HEAD'], true).status !== 0) {
        if (run(destination, ['for-each-ref', '--format=%(refname)']).stdout.trim()) throw Error('Remote has history but no valid default branch. Set the default branch on the Git server, then open this folder.');
        run(destination, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
        writeFileSync(path.join(destination, 'README.md'), '# ' + name + '\n', { flag: 'wx' });
        run(destination, ['add', '--', 'README.md']);
        const identity = [];
        if (!run(destination, ['config', '--get', 'user.name'], true).stdout.trim()) identity.push('-c', 'user.name=Agent Desk');
        if (!run(destination, ['config', '--get', 'user.email'], true).stdout.trim()) identity.push('-c', 'user.email=agent-desk@local.invalid');
        run(destination, [...identity, '-c', 'commit.gpgSign=false', 'commit', '-m', 'Initialize project']); initialized = true;
      }
      const project = this.store.write(() => {
        if (p.group) this.store.get('groups', p.group);
        const row = this.desk.addProject({ path: destination, name });
        return this.store.update('projects', row.id, { ...(p.group ? { group: p.group } : {}), ...(profile ? { accountProfiles: { ...row.accountProfiles, [remote.host]: profile } } : {}) });
      });
      return { ...project, initialized, cloned: p.mode === 'clone' };
    } catch (error) {
      throw Error(sanitize(error.message) + (created ? '\nCreated folder was preserved: ' + destination : ''));
    }
  }
}

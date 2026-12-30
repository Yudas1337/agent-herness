import { worktreeDir } from './environment.mjs';
import { pathKey } from './platform.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync, lstatSync, readlinkSync, openSync, readSync, closeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { root } from './environment.mjs';
import { gitCommand } from './git-command.mjs';
const same = (a, b) => pathKey(a) === pathKey(b);
const alive = pid => { try { process.kill(pid, 0); return true; } catch(error) { return error.code !== 'ESRCH'; } };
export class ArchiveDeletion {
  constructor(store, { invoke, worktreeRoot = worktreeDir }) { this.store = store; this.invoke = invoke; this.worktreeRoot = path.resolve(worktreeRoot); }
  target(id) {
    const worker = this.store.list('workers').find(row => row.id === id) || this.store.get('sessionHistory', id);
    if (!worker.archived) throw Error('Only archived sessions can be permanently deleted');
    if (this.store.list('tasks').some(task => task.worker === id && ['queued','sending','assigned','awaiting_submit','running'].includes(task.status))) throw Error('Active tasks block permanent deletion');
    return worker;
  }
  native(worker) {
    if (!worker.terminal) return false;
    if (!/^t[a-z0-9]+$/.test(worker.terminal)) throw Error('Invalid registered terminal');
    const listed = this.invoke('hc', ['ls', '--all']);
    if (!Array.isArray(listed.terminals)) throw Error('Cannot inspect native terminal history safely');
    if (!listed.terminals.some(row => row.address === worker.terminal)) return false;
    const terminal = this.invoke('hc', ['get', worker.terminal]);
    if (terminal.state !== 'finished') throw Error('The native terminal is still live; close and archive it first');
    if (this.store.list('workers').some(row => row.id !== worker.id && row.terminal === worker.terminal)) throw Error('Another session references this native terminal');
    return true;
  }
  git(cwd, args) {
    const env = { ...process.env };
    for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_NAMESPACE']) delete env[key];
    const result = spawnSync(gitCommand(), ['-c', 'safe.directory=' + path.resolve(cwd).replaceAll('\\','/'), '-c', 'core.fsmonitor=false', ...args], { cwd, env, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
    if (result.error?.code === 'ENOENT') throw Error('Git executable was not found. Install Git for Windows and reopen Agent Desk.');
    if (result.status !== 0) {
      const hint = /dubious ownership/i.test(result.stderr || '') ? 'Git reports a repository ownership mismatch. Open it from the owning Windows account.' : /not a git repository/i.test(result.stderr || '') ? 'The registered folder is no longer a Git repository.' : 'Check repository availability, uncommitted files, submodules, and worktree locks.';
      throw Error('Git worktree check failed (' + (result.error?.code || result.status) + '). ' + hint);
    }
    return result.stdout;
  }
  folder(worker) {
    if(worker.imported&&!worker.cwd)return {path:'',exists:false,dirty:false,status:'',head:''};
    const expected = worker.cwd ? path.resolve(worker.cwd) : '';
    if (!expected || !same(path.dirname(expected), this.worktreeRoot) || !/^[a-f0-9]{8}$/i.test(path.basename(expected))) throw Error('Only the original managed worker worktree folder can be deleted');
    if (this.store.list('projects').some(project => project.path && (same(project.path, expected) || existsSync(project.path) && same(realpathSync(project.path), expected)))) throw Error('This folder is registered as a repository; its code cannot be deleted here');
    if (this.store.list('workers').some(row => row.id !== worker.id && row.cwd && same(row.cwd, expected) && !row.worktreeRemovedAt)) throw Error('Another worker references this folder');
    if (!existsSync(expected)) return { path: expected, exists: false, dirty: false, status: '', head: '' };
    if (lstatSync(expected).isSymbolicLink() || !same(realpathSync(expected), expected)) throw Error('Linked or redirected worktree folders cannot be deleted');
    const project = this.store.get('projects', worker.project), cwd = realpathSync(project.path);
    const rows = this.git(cwd, ['worktree', 'list', '--porcelain', '-z']).split('\0');
    if (!rows.some(row => row.startsWith('worktree ') && same(row.slice(9), expected))) throw Error('Folder is not a registered worktree of its original repository');
    const status = this.git(expected, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
    const head = this.git(expected, ['rev-parse', 'HEAD']).trim();
    const identity = this.contentIdentity(expected);
    return { path: expected, repository: cwd, exists: true, dirty: Boolean(status), status, head, identity };
  }
  contentIdentity(cwd) {
    const hash = createHash('sha256');
    for (const args of [['diff','HEAD'],['diff','--cached','HEAD']]) hash.update(this.git(cwd, [...args, '--binary', '--no-ext-diff', '--no-textconv']));
    const files = this.git(cwd, ['ls-files','--others','--exclude-standard','-z']).split('\0').filter(Boolean);
    if (files.length > 50000) throw Error('Too many untracked files to review safely. Commit/stash them or keep the folder.');
    let bytes = 0; const buffer = Buffer.alloc(65536);
    for (const relative of files.sort()) {
      const file = path.resolve(cwd, relative);
      if (!pathKey(file).startsWith(pathKey(cwd) + path.sep)) throw Error('Untracked path leaves the managed worktree');
      const before = lstatSync(file); hash.update(relative + '\0');
      if (before.isSymbolicLink()) { hash.update(readlinkSync(file)); continue; }
      if (!before.isFile() || !pathKey(realpathSync(file)).startsWith(pathKey(realpathSync(cwd)) + path.sep)) throw Error('Linked or nested untracked directories require manual review');
      bytes += before.size;
      if (bytes > 128 * 1024 * 1024) throw Error('Untracked content exceeds the review limit. Commit/stash it or keep the folder.');
      const fd = openSync(file, 'r');
      try { for (;;) { const count = readSync(fd, buffer); if (!count) break; hash.update(buffer.subarray(0,count)); } } finally { closeSync(fd); }
      const after = lstatSync(file);
      if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) throw Error('Worktree changed during review. Refresh deletion details.');
    }
    return hash.digest('hex');
  }
  version(worker, nativeExists, folder) { return createHash('sha256').update(JSON.stringify({ id: worker.id, archivedAt: worker.archivedAt, terminal: worker.terminal, nativeExists, folder })).digest('hex'); }
  info(p) {
    const worker = this.target(p.worker), nativeExists = this.native(worker);
    let folder;
    try { folder = this.folder(worker); } catch(error) { folder = { path: worker.cwd || '', exists: Boolean(worker.cwd && existsSync(worker.cwd)), error: error.message }; }
    const version = this.version(worker, nativeExists, folder);
    const { status, repository, ...publicFolder } = folder;
    return { worker: { id: worker.id, name: worker.name, provider: worker.provider, created: worker.created, archivedAt: worker.archivedAt, sessionDeleted: Boolean(worker.sessionDeleted) }, folder: publicFolder, nativeExists, version };
  }
  remove(p) {
    if (['session','history','folder','discardChanges'].some(key => p[key] !== undefined && typeof p[key] !== 'boolean')) throw Error('Deletion choices must be true or false');
    if (!['session','history','folder'].some(key => p[key] === true)) throw Error('Select at least one item to delete');
    const worker = this.target(p.worker), info = this.info(p);
    if (p.confirmName !== worker.name || p.expected !== info.version) throw Error('Confirm the session name and refresh changed deletion details before retrying');
    if (p.folder && info.folder.error) throw Error(info.folder.error);
    if (p.folder && info.folder.dirty && p.discardChanges !== true) throw Error('Worktree has uncommitted files. Commit/stash them or explicitly select discard changes.');
    const table = worker.sessionDeleted ? 'sessionHistory' : 'workers';
    this.store.write(() => {
      const current = this.store.get(table, worker.id);
      if (current.deletingPid && alive(current.deletingPid)) throw Error('Deletion is already in progress');
      this.store.update(table, worker.id, { deletingPid: process.pid });
    });
    let folderRemoved = false, terminalRemoved = false;
    try {
      if (p.folder) {
        const folder = this.folder(worker);
        const nativeExists = this.native(worker);
        if (this.version(worker, nativeExists, folder) !== p.expected) throw Error('Worktree changed after review. Refresh deletion details before retrying.');
        if (folder.exists) this.git(folder.repository, ['worktree', 'remove', ...(p.discardChanges === true ? ['--force'] : []), '--', folder.path]);
        folderRemoved = true;
        this.store.update(table, worker.id, { worktreeRemovedAt: new Date().toISOString() });
      }
      if (p.session && this.native(worker)) { this.invoke('hc', ['rm', worker.terminal]); terminalRemoved = true; }
      this.store.write(() => {
        if (p.session) {
          if (!p.history) {
            const retained = Object.fromEntries(['name','provider','role','coordinator','project','created','archivedAt','report','next','cwd','worktreeRemovedAt'].filter(key => worker[key] !== undefined).map(key => [key, worker[key]]));
            this.store.put('sessionHistory', worker.id, { ...retained, historyTerminal: worker.historyTerminal || worker.terminal || null, archived: true, sessionDeleted: true, terminal: null, ...(folderRemoved ? { worktreeRemovedAt: new Date().toISOString() } : {}) });
          }
          this.store.remove('workers', worker.id);
          if (p.history) this.store.remove('sessionHistory', worker.id);
        } else this.store.update(table, worker.id, { deletingPid: null, ...(p.history ? { report: null, next: null, error: null } : {}) });
        if (p.history) {
          this.store.remove('providerMetrics',worker.id);this.store.db.prepare('DELETE FROM desk_meta WHERE key=?').run('metrics-source:'+worker.id);
          const taskIds = new Set(this.store.list('tasks').filter(task => task.worker === worker.id).map(task => task.id));
          const historyTerminal = worker.historyTerminal || worker.terminal;
          const decisionIds = new Set(this.store.list('decisions').filter(decision => decision.proposal?.worker === worker.id || historyTerminal && decision.to === historyTerminal).map(decision => decision.id));
          const messageIds=new Set(this.store.list('messages').filter(item=>item.from===worker.id||item.to===worker.id).map(item=>item.id));
          for (const id of taskIds) this.store.remove('tasks', id);
          for (const id of decisionIds) this.store.remove('decisions', id);
          for(const id of messageIds)this.store.remove('messages',id);
          for (const row of this.store.list('events')) if (row.workerId === worker.id || row.entityId === worker.id || taskIds.has(row.entityId) || decisionIds.has(row.entityId)||messageIds.has(row.entityId)) this.store.remove('events', row.id);
          for (const row of this.store.list('usage')) if (row.worker === worker.id || row.workerId === worker.id) this.store.remove('usage', row.id);
        }
      });
      return { deleted: true, folderRemoved, terminalRemoved, retainedHistory: p.session && !p.history };
    } catch(error) {
      try { this.store.update(table, worker.id, { deletingPid: null }); } catch {}
      throw Error((folderRemoved || terminalRemoved ? 'Some selected resources were removed. Refresh before retrying. ' : '') + error.message);
    }
  }
}

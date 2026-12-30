import { shellKind } from './platform.mjs';
import { nativeStatus, isProvider } from './native-status.mjs';
import { Tracker } from './tracking.mjs';
const terminalID = value => { if (typeof value !== 'string' || !/^t[a-z0-9]+$/.test(value)) throw Error('Invalid registered terminal'); return value; };
export class WorkerSessions {
  constructor(store, options) {
    this.store = store; this.invoke = options.invoke;
    this.ownerAlive = options.ownerAlive || (pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; } });
  }
  removeProject(p) {
    const project = this.store.write(() => {
      const project = this.store.get('projects', p.project);
      if (project.removing && this.ownerAlive(project.removing)) throw Error('Repository removal is already in progress');
      if (this.store.list('tasks').some(task => task.project === project.id && ['queued', 'sending', 'assigned', 'awaiting_submit', 'running'].includes(task.status))) throw Error('Stop or finish active repository tasks first');
      return this.store.update('projects', project.id, { removing: process.pid });
    });
    let count = 0;
    try {
      for (const worker of this.store.list('workers').filter(worker => worker.project === project.id && !worker.archived)) { this.archive({ worker: worker.id }); count++; }
      return this.store.update('projects', project.id, { archived: true, archivedAt: new Date().toISOString(), group: null, removing: null });
    } catch (error) {
      this.store.update('projects', project.id, { removing: null });
      throw Error((count ? 'Some idle sessions were archived; repository remains visible. ' : '') + error.message);
    }
  }
  archive(p) {
    if (p.stopAgent !== undefined && typeof p.stopAgent !== 'boolean') throw Error('stopAgent must be a boolean');
    const worker = this.store.write(() => {
      const current = this.store.get('workers', p.worker);
      if (current.archived) return current;
      if (current.status === 'starting' && current.launchPid && (this.ownerAlive(current.launchPid) || Date.now() - Date.parse(current.launchStartedAt || current.created) < 30000)) throw Error('Session launch is in progress; wait before closing it');
      if (current.archiving && (!Number.isInteger(current.archivingPid) || this.ownerAlive(current.archivingPid))) throw Error('Session close is already in progress');
      if (this.store.list('tasks').some(task => task.worker === current.id && ['queued', 'sending', 'assigned', 'awaiting_submit', 'running'].includes(task.status))) throw Error('Stop or finish active tasks before closing this session');
      if (current.terminal && this.store.list('workers').some(row => row.id !== current.id && !row.archived && row.terminal === current.terminal)) throw Error('Another session references this native terminal');
      return this.store.update('workers', current.id, { archiving: true, archivingPid: process.pid, archivingAt: new Date().toISOString() });
    });
    if (worker.archived) return worker;
    try {
      if (worker.terminal) {
        const terminal = terminalID(worker.terminal); const listed = this.invoke('hc', ['ls', '--all']);
        if (!Array.isArray(listed.terminals)) throw Error('Cannot inspect native sessions safely');
        const descendants = new Set([terminal]); let changed = true;
        while (changed) { changed = false; for (const row of listed.terminals) if (row.parent && descendants.has(row.parent) && !descendants.has(row.address)) { descendants.add(row.address); changed = true; } }
        if (listed.terminals.some(row => row.address !== terminal && descendants.has(row.address) && row.state === 'live')) throw Error('Close live child/subagent sessions first');
        if (listed.terminals.some(row => row.address === terminal)) {
          const state = this.invoke('hc', ['get', terminal]);
          if (state.state === 'live') {
            const idleProvider = isProvider(state) && ['idle', 'done'].includes(nativeStatus(state));
            const idleShell = (shellKind(state.foreground?.name) || state.foreground?.name?.toLowerCase() === 'cmd.exe') && !nativeStatus(state);
            if (!idleProvider && !idleShell && !p.stopAgent) throw Error('Session is working, busy or waiting for permission. Select Stop agent before archiving to explicitly terminate this session.');
            this.invoke('hc', ['kill', terminal]);
            const after = this.invoke('hc', ['get', terminal]);
            if (after.state === 'live') throw Error('Session close is not confirmed; refresh before retrying');
          }
        }
      }
      return this.store.update('workers', worker.id, { archived: true, archivedAt: new Date().toISOString(), archiving: false, archivingPid: null, status: 'archived', observed: 'offline' });
    } catch (e) { this.store.update('workers', worker.id, { archiving: false, archivingPid: null }); throw e; }
  }
  context(p) {
    const detail = new Tracker(this.store).worker(p); const worker = detail.worker;
    const tasks = detail.tasks.slice(-8).map(task => '- ' + task.title + ' [' + task.status + ']' + (task.summary ? '\n  ' + task.summary.slice(0, 2000) : '')).join('\n');
    return { text: [
      'PUBLIC HANDOFF · ' + worker.name + ' (' + worker.provider + ')',
      'Project: ' + worker.project, 'Worktree: ' + worker.cwd,
      'Branch: ' + (detail.git?.branch || 'unavailable'), 'HEAD: ' + (detail.git?.head || 'unavailable'),
      'Public report:\n' + (worker.report || 'No public report recorded'),
      'Next: ' + (worker.next || 'Not specified'), 'Recorded tasks:\n' + (tasks || 'None'),
      'This handoff contains public reports, not private chat history. Worktrees have separate uncommitted files; verify the referenced path/commit before applying changes.'
    ].join('\n\n') };
  }
}

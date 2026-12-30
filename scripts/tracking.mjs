import { execFileSync } from 'node:child_process';
const stages = new Set(['backlog', 'ready', 'doing', 'review', 'done']);
const phases = new Set(['build', 'review', 'ship', 'docs', 'other']);
const priorities = new Set(['normal', 'today', 'urgent']);
const text = (v, max = 12000) => { if (typeof v !== 'string' || !v.trim() || v.length > max || v.includes('\0')) throw Error('Teks tidak valid'); return v.trim(); };
export class Tracker {
  constructor(store) { this.store = store; }
  createTask(p) {
    const project = this.store.get('projects', p.project);
    if (project.archived || project.removing) throw Error('Repository is archived or closing');
    if (p.worker) {
      const worker = this.store.get('workers', p.worker);
      if (worker.archived || worker.archiving) throw Error('Worker is archived or closing');
    }
    if (p.worker && this.store.get('workers', p.worker).project !== p.project) throw Error('Worker harus berada di proyek yang sama');
    if (p.priority && !priorities.has(p.priority)) throw Error('Prioritas tidak valid');
    if (p.category && !phases.has(p.category)) throw Error('Kategori tidak valid');
    return this.store.add('tasks', { title: text(p.title, 500), description: p.description ? text(p.description) : '', project: p.project, worker: p.worker || null, priority: p.priority || 'normal', category: p.category || 'build', stage: 'backlog', status: 'backlog' });
  }
  moveTask(p) {
    if (!stages.has(p.stage)) throw Error('Tahap tidak valid');
    return this.store.update('tasks', p.task, { stage: p.stage });
  }
  progress(p) {
    const worker = p.worker || this.store.list('workers').find(w => w.terminal === process.env.HC_TERMINAL_ID)?.id;
    if (!worker) throw Error('Worker tidak ditemukan');
    if (p.phase && !phases.has(p.phase)) throw Error('Fase tidak valid');
    const patch = {};
    for (const key of ['phase', 'next', 'report']) if (p[key] !== undefined) patch[key] = text(p[key]);
    if (!Object.keys(patch).length) throw Error('Isi phase, next, atau report');
    return this.store.update('workers', worker, patch);
  }
  worker(p) {
    const worker = this.store.list('workers').find(worker => worker.id === p.worker) || this.store.get('sessionHistory', p.worker);
    const git = args => { try { return execFileSync('git', ['-C', worker.cwd, ...args], { encoding: 'utf8', timeout: 10000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return null; } };
    return { worker, history: this.store.history({ worker: worker.id }), tasks: this.store.list('tasks').filter(t => t.worker === worker.id), decisions: this.store.list('decisions').filter(q => q.worker === worker.id || (worker.historyTerminal || worker.terminal) && q.to === (worker.historyTerminal || worker.terminal) || q.proposal?.worker === worker.id), git: worker.cwd ? { branch: git(['branch', '--show-current']), head: git(['rev-parse', '--short', 'HEAD']), status: git(['status', '--short']), diff: git(['diff', '--stat']), commits: git(['log', '-5', '--format=%h %s']) } : null };
  }
}

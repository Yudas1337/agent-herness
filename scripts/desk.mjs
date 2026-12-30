import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DeskStore } from './store.mjs';
import { Desk } from './workflow.mjs';
import { root, app, core, environment } from './environment.mjs';
import { Tracker } from './tracking.mjs';
import { ProjectGroups } from './groups.mjs';
import { summarize } from './summary.mjs';
import { Credentials, consumeConnectionFile, discardConnectionFile } from './credentials.mjs';
import { repositoryRemote, syncRepository } from './repository.mjs';

const [command = 'help', input = '{}'] = process.argv.slice(2);
const help = {
  snapshot: {}, tick: {}, 'add-project': { path: 'absolute git repo', name: 'project name' },
  'start-worker': { project: 'id', provider: 'claude|codex', name: 'worker name', role: 'worker|coordinator', focus: false },
  propose: { kind: 'start|dispatch', project: 'id for start', provider: 'claude|codex for start', name: 'name for start', worker: 'id for dispatch', task: 'scope' },
  ask: { question: 'question', choices: ['A', 'B'], to: 'terminal-id (defaults HC_TERMINAL_ID)' },
  answer: { id: 'decision-id', answer: 'one of the choices' },
  dispatch: { worker: 'worker-id', task: 'scope' }, stop: { worker: 'worker-id' }, restart: { worker: 'worker-id' },
  done: { task: 'task-id', summary: 'result and checks' }, fail: { task: 'task-id', summary: 'blocker' },
  progress: { worker: 'worker-id', phase: 'build|review|ship|docs|other', next: 'next action', report: 'public progress/report' },
  'task-create': { project: 'project-id', worker: 'optional worker-id', title: 'task title', description: 'scope', priority: 'normal|today|urgent', category: 'build|review|ship|docs|other' },
  'task-move': { task: 'task-id', stage: 'backlog|ready|doing|review|done' }, 'task-queue': { task: 'task-id', worker: 'worker-id' },
  'worker-detail': { worker: 'worker-id' }, summary: { days: '7|14|30' }, connections: {}, connect: 'Use @temporary-file only',
  'discard-connection': { file: 'temporary connection file' },
  'repo-info': { project: 'project-id' }, 'repo-sync': { project: 'optional project-id, otherwise all' },
  'open-remote': { project: 'project-id', kind: 'pr|issue', number: 'integer' },
  'group-save': { id: 'optional existing group-id', name: 'group name', projects: ['project-id'] },
  'group-assign': { project: 'project-id', group: 'group-id or null to ungroup' },
  'group-remove': { id: 'group-id; only removes grouping, preserves all projects/workers' },
};
if (command === 'help') { console.log(JSON.stringify({ usage: 'desk COMMAND JSON or @JSON_FILE', commands: help }, null, 2)); }
else {
  let store;
  try {
    if (!Object.hasOwn(help, command)) throw Error('Command tidak dikenal. Jalankan desk help');
    const credentials = new Credentials(path.join(root, 'data', 'connections.json'));
    let payload;
    if (command === 'connect') {
      if (!input.startsWith('@')) throw Error('Gunakan file koneksi sementara agar token tidak masuk argumen proses');
      payload = consumeConnectionFile(input.slice(1), path.join(root, 'config', 'data'), value => ({ connection: credentials.save(value) }));
    } else payload = JSON.parse(input.startsWith('@') ? readFileSync(path.resolve(input.slice(1)), 'utf8').replace(/^\uFEFF/, '') : input);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('Input harus object JSON');
    store = new DeskStore(path.join(root, 'data', 'desk.sqlite'));
    const desk = new Desk(store, { invoke(target, args) {
      const result = spawnSync(target === 'hc' ? core : app, args, { env: environment(), cwd: root, encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 4 * 1024 * 1024 });
      if (result.error || result.status !== 0) throw Error(result.error?.message || result.stderr.trim() || result.stdout.trim() || 'Command gagal');
      const out = result.stdout.trim();
      try { return out ? JSON.parse(out) : {}; } catch { return { output: out }; }
    }});
    const tracker = new Tracker(store);
    const groups = new ProjectGroups(store);
    const handlers = {
      snapshot: () => desk.snapshot(), tick: () => desk.tick(), 'add-project': () => desk.addProject(payload),
      'group-save': () => groups.save(payload), 'group-assign': () => groups.assign(payload), 'group-remove': () => groups.remove(payload),
      'start-worker': () => desk.startWorker(payload), propose: () => desk.propose(payload), ask: () => desk.ask(payload),
      answer: () => desk.answer(payload), dispatch: () => desk.dispatch(payload), stop: () => desk.stop(payload), restart: () => desk.restart(payload),
      done: () => desk.finish(payload, 'completed'), fail: () => desk.finish(payload, 'error'),
      progress: () => tracker.progress(payload), 'task-create': () => tracker.createTask(payload), 'task-move': () => tracker.moveTask(payload), 'task-queue': () => desk.queueTask(payload),
      'worker-detail': () => tracker.worker(payload), summary: () => summarize({ ...store.snapshot(), events: store.eventsSince(new Date(Date.now() - 32 * 86400000).toISOString()) }, Number(payload.days || 7)),
      connections: () => credentials.list(), connect: () => payload.connection,
      'discard-connection': () => discardConnectionFile(payload.file, path.join(root, 'config', 'data')),
      'repo-info': () => { const p = store.get('projects', payload.project); try { return { project: p.id, remote: repositoryRemote(p.path, credentials) }; } catch (e) { return { project: p.id, error: e.message, remote: null }; } },
      'repo-sync': async () => {
        const projects = payload.project ? [store.get('projects', payload.project)] : store.list('projects');
        const result = []; for (const p of projects) result.push(await syncRepository(store, credentials, p.id));
        return result;
      },
      'open-remote': async () => {
        if (!['pr', 'issue'].includes(payload.kind) || !Number.isSafeInteger(payload.number) || payload.number < 1) throw Error('Item repository tidak valid');
        const repo = store.get('repos', payload.project);
        const item = repo[payload.kind === 'pr' ? 'prs' : 'issues']?.find(i => i.number === payload.number);
        if (!item || !item.url?.startsWith(repo.remote.webUrl + '/')) throw Error('Item belum tersinkronisasi');
        await new Promise((resolve, reject) => { const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', item.url], { stdio: 'ignore', detached: true, windowsHide: true }); child.on('error', reject); child.on('spawn', () => { child.unref(); resolve(); }); });
        return { opened: true };
      },
    };
    console.log(JSON.stringify(await handlers[command]()));
  } catch (e) { console.error(JSON.stringify({ error: e.message })); process.exitCode = 1; }
  finally { store?.close(); }
}

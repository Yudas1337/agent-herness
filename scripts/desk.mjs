import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DeskStore } from './store.mjs';
import { Desk } from './workflow.mjs';
import { root, app, core, environment } from './environment.mjs';

const [command = 'help', input = '{}'] = process.argv.slice(2);
const help = {
  snapshot: {}, tick: {}, 'add-project': { path: 'absolute git repo', name: 'project name' },
  'start-worker': { project: 'id', provider: 'claude|codex', name: 'worker name', role: 'worker|coordinator', focus: false },
  propose: { kind: 'start|dispatch', project: 'id for start', provider: 'claude|codex for start', name: 'name for start', worker: 'id for dispatch', task: 'scope' },
  ask: { question: 'question', choices: ['A', 'B'], to: 'terminal-id (defaults HC_TERMINAL_ID)' },
  answer: { id: 'decision-id', answer: 'one of the choices' },
  dispatch: { worker: 'worker-id', task: 'scope' }, stop: { worker: 'worker-id' }, restart: { worker: 'worker-id' },
  done: { task: 'task-id', summary: 'result and checks' }, fail: { task: 'task-id', summary: 'blocker' },
};
if (command === 'help') { console.log(JSON.stringify({ usage: 'desk COMMAND JSON or @JSON_FILE', commands: help }, null, 2)); }
else {
  let store;
  try {
    if (!(command in help)) throw Error('Command tidak dikenal. Jalankan desk help');
    const payload = JSON.parse(input.startsWith('@') ? readFileSync(path.resolve(input.slice(1)), 'utf8').replace(/^\uFEFF/, '') : input);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('Input harus object JSON');
    store = new DeskStore(path.join(root, 'data', 'desk.sqlite'));
    const desk = new Desk(store, { invoke(target, args) {
      const result = spawnSync(target === 'hc' ? core : app, args, { env: environment(), cwd: root, encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 4 * 1024 * 1024 });
      if (result.error || result.status !== 0) throw Error(result.error?.message || result.stderr.trim() || result.stdout.trim() || 'Command gagal');
      const out = result.stdout.trim();
      try { return out ? JSON.parse(out) : {}; } catch { return { output: out }; }
    }});
    const handlers = {
      snapshot: () => desk.snapshot(), tick: () => desk.tick(), 'add-project': () => desk.addProject(payload),
      'start-worker': () => desk.startWorker(payload), propose: () => desk.propose(payload), ask: () => desk.ask(payload),
      answer: () => desk.answer(payload), dispatch: () => desk.dispatch(payload), stop: () => desk.stop(payload), restart: () => desk.restart(payload),
      done: () => desk.finish(payload, 'completed'), fail: () => desk.finish(payload, 'error'),
    };
    console.log(JSON.stringify(handlers[command]()));
  } catch (e) { console.error(JSON.stringify({ error: e.message })); process.exitCode = 1; }
  finally { store?.close(); }
}

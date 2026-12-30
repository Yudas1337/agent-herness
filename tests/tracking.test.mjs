import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DeskStore } from '../scripts/store.mjs';
import { Tracker } from '../scripts/tracking.mjs';
const fixture = () => new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(), 'desk-tracker-')), 'desk.sqlite'));

test('worker reports and task transitions create durable public history, never reasoning fields', () => {
  const s = fixture(); const p = s.add('projects', { name: 'Repo', path: 'C:/repo' });
  const w = s.add('workers', { name: 'FE', project: p.id, terminal: 't1' });
  const tracker = new Tracker(s);
  tracker.progress({ worker: w.id, phase: 'build', next: 'Run tests', report: 'Login form updated', thinking: 'private' });
  const t = tracker.createTask({ title: 'Fix login', project: p.id, worker: w.id, priority: 'today' });
  tracker.moveTask({ task: t.id, stage: 'review' });
  assert.equal(s.get('tasks', t.id).status, 'backlog');
  assert.equal(s.get('tasks', t.id).stage, 'review');
  assert.equal(s.get('workers', w.id).report, 'Login form updated');
  const history = s.history({ worker: w.id });
  assert.ok(history.some(e => e.type === 'worker.report'));
  assert.ok(history.some(e => e.type === 'task.stage'));
  assert.doesNotMatch(JSON.stringify(history), /private|thinking/);
  assert.throws(() => tracker.moveTask({ task: t.id, stage: 'execute-shell' }));
  assert.throws(() => tracker.progress({ worker: w.id, phase: 'invalid' })); s.close();
});

test('event migration is idempotent across connections and cancelled claims create no false events', () => {
  const s = fixture(); const file = s.file;
  const w = s.add('workers', { name: 'One' });
  const t = s.add('tasks', { worker: w.id, status: 'queued', title: 'T' });
  s.claimTask(t.id);
  s.updateTaskIf(t.id, 'sending', { status: 'interrupted' });
  const count = s.list('events').length;
  assert.equal(s.updateTaskIf(t.id, 'sending', { status: 'running' }), null);
  assert.equal(s.list('events').length, count); s.close();
  const again = new DeskStore(file);
  assert.equal(again.list('events').length, count); again.close();
});

test('tasks cannot be assigned across projects or marked executed by moving their cards', () => {
  const s = fixture(); const tracker = new Tracker(s);
  const p = s.add('projects', { name: 'A' }); const q = s.add('projects', { name: 'B' });
  const w = s.add('workers', { project: q.id });
  assert.throws(() => tracker.createTask({ title: 'T', project: p.id, worker: w.id }), /proyek/);
  const t = tracker.createTask({ title: 'T', project: p.id });
  tracker.moveTask({ task: t.id, stage: 'done' });
  assert.equal(s.get('tasks', t.id).status, 'backlog'); s.close();
});

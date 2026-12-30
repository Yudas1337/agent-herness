import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DeskStore } from '../scripts/store.mjs';

test('tasks and decisions survive restart; a decision can only be claimed once', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk-state-'));
  let store = new DeskStore(path.join(dir, 'desk.sqlite'));
  const task = store.add('tasks', { title: 'Fix login', status: 'assigned' });
  const decision = store.add('decisions', { question: 'Run worker?', status: 'pending', task: task.id });
  store.close();
  store = new DeskStore(path.join(dir, 'desk.sqlite'));
  assert.equal(store.get('tasks', task.id).title, 'Fix login');
  assert.equal(store.claimDecision(decision.id).status, 'resolving');
  assert.throws(() => store.claimDecision(decision.id), /already|pending/i);
  store.finishDecision(decision.id, 'resolved', 'yes');
  assert.equal(store.get('decisions', decision.id).answer, 'yes');
  store.close();
});

test('interrupted decision execution is not automatically repeated after restart', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk-recovery-'));
  let s = new DeskStore(path.join(dir, 'desk.sqlite'));
  const q = s.add('decisions', { question: 'Start?', status: 'pending' });
  s.claimDecision(q.id); s.close();
  s = new DeskStore(path.join(dir, 'desk.sqlite'));
  assert.equal(s.get('decisions', q.id).status, 'resolving');
  assert.throws(() => s.claimDecision(q.id));
  assert.throws(() => s.list('unknown'), /table/i);
  s.close();
});

test('independent connections cannot claim the same delivery or exceed two active tasks', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk-slots-'));
  const file = path.join(dir, 'desk.sqlite');
  const a = new DeskStore(file), b = new DeskStore(file);
  const tasks = [1, 2, 3].map(i => a.add('tasks', { worker: 'worker-' + i, status: 'queued' }));
  a.claimTask(tasks[0].id);
  assert.throws(() => b.claimTask(tasks[0].id));
  b.claimTask(tasks[1].id);
  assert.throws(() => a.claimTask(tasks[2].id));
  assert.equal(a.get('tasks', tasks[2].id).status, 'queued');
  a.close(); b.close();
});

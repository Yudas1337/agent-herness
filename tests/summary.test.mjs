import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../scripts/summary.mjs';
test('summary uses Jakarta day boundaries and completion events rather than last edits', () => {
  const data = { projects: [], workers: [{ id: 'w', created: '2026-12-29T17:30:00Z' }],
    tasks: [{ id: 't', created: '2026-12-28T18:00:00Z', status: 'completed', updated: '2026-12-30T02:00:00Z', category: 'build' }],
    decisions: [{ id: 'd', created: '2026-12-29T17:00:00Z', status: 'resolved' }], usage: [],
    events: [
      { type: 'task.status', entityId: 't', entityType: 'tasks', at: '2026-12-29T16:00:00Z', fields: { status: 'completed' } },
      { type: 'decision.resolved', entityId: 'd', at: '2026-12-29T18:00:00Z', fields: { status: 'resolved' } },
      { type: 'worker.launch', workerId: 'w', at: '2026-12-29T17:30:00Z', fields: {} },
    ] };
  const result = summarize(data, 7, new Date('2026-12-30T03:00:00Z'));
  assert.equal(result.daily.length, 7);
  assert.equal(result.daily.at(-1).date, '2026-12-30');
  assert.equal(result.daily.at(-1).completed, 0);
  assert.equal(result.daily.at(-2).completed, 1);
  assert.equal(result.daily.at(-1).inbox, 1);
  assert.equal(result.daily.at(-1).resolved, 1);
  assert.equal(result.totals.completed, 1);
  assert.equal(result.totals.workersLaunched, 1);
  assert.equal(result.costAvailable, false);
  assert.equal(result.totals.costUSD, null);
});
test('empty and 30-day ranges show zero activity with no invented cost data', () => {
  const r = summarize({ tasks: [], workers: [], decisions: [], events: [], usage: [] }, 30, new Date('2026-12-30T03:00:00Z'));
  assert.equal(r.daily.length, 30);
  assert.ok(r.daily.every(d => d.incoming === 0 && d.completed === 0));
  assert.equal(r.totals.costUSD, null);
  assert.throws(() => summarize({}, 999));
});

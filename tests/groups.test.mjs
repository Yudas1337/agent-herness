import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DeskStore } from '../scripts/store.mjs';
import { ProjectGroups } from '../scripts/groups.mjs';
const fixture = () => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'desk-groups-')), 'desk.sqlite');
  const store = new DeskStore(file); const groups = new ProjectGroups(store);
  const a = store.add('projects', { name: 'adminpanel-be', path: 'C:/Airpay/adminpanel-be', branch: 'main' });
  const b = store.add('projects', { name: 'auth-service', path: 'D:/services/auth-service' });
  return { file, store, groups, a, b };
};

test('group order persists after reopening, rejects stale permutations and appends new groups', () => {
  const { file, store, groups } = fixture();
  const a = groups.save({name:'First'}), b = groups.save({name:'Second'}), c = groups.save({name:'Third'});
  groups.reorder({groups:[c.id,a.id,b.id]});
  assert.deepEqual(store.snapshot().groups.map(g=>g.id),[c.id,a.id,b.id]);
  for(const ids of [[a.id,b.id],[a.id,a.id,c.id],['missing',a.id,b.id]]) assert.throws(()=>groups.reorder({groups:ids}),/refresh/);
  const d=groups.save({name:'Fourth'});store.close();
  const reopened=new DeskStore(file);
  try {assert.deepEqual(reopened.snapshot().groups.map(g=>g.id),[c.id,a.id,b.id,d.id]);}finally{reopened.close();}
});
test('named groups persist across restarts without changing repositories, workers or tasks', () => {
  const { file, store, groups, a, b } = fixture();
  const worker = store.add('workers', { name: 'Backend', project: a.id, cwd: 'C:/worktrees/backend', terminal: 't1' });
  const task = store.add('tasks', { title: 'Add login', project: a.id, worker: worker.id, status: 'running' });
  const group = groups.save({ name: ' Airpay ', projects: [a.id, b.id] });
  assert.equal(group.name, 'Airpay'); assert.equal(store.snapshot().groups.length, 1);
  assert.equal(store.get('projects', a.id).group, group.id);
  assert.equal(store.get('projects', b.id).path, b.path);
  assert.deepEqual(store.get('workers', worker.id), worker); assert.deepEqual(store.get('tasks', task.id), task);
  store.close(); const reopened = new DeskStore(file);
  assert.equal(reopened.get('groups', group.id).name, 'Airpay');
  assert.equal(reopened.get('projects', a.id).group, group.id); reopened.close();
});
test('group renaming and membership changes are atomic and support moving between groups', () => {
  const { store, groups, a, b } = fixture();
  const airpay = groups.save({ name: 'Airpay', projects: [a.id, b.id] });
  const other = groups.save({ name: 'Other', projects: [] });
  assert.throws(() => groups.assign({ project: a.id }), /grup/);
  assert.equal(store.get('projects', a.id).group, airpay.id);
  groups.assign({ project: b.id, group: other.id });
  groups.save({ id: airpay.id, name: 'Airpay Services', projects: [a.id, b.id] });
  assert.equal(store.get('projects', b.id).group, airpay.id);
  const before = store.get('groups', airpay.id);
  assert.throws(() => groups.save({ id: airpay.id, name: 'Changed', projects: ['missing'] }));
  assert.deepEqual(store.get('groups', airpay.id), before);
  assert.throws(() => groups.save({ name: ' AIRPAY SERVICES ', projects: [] }), /digunakan/);
  for (const name of ['', '   ', 'x\ny', 'x'.repeat(81)]) assert.throws(() => groups.save({ name, projects: [] }));
  assert.throws(() => groups.save({ name: 'Invalid', projects: 'not-an-array' }));
  groups.assign({ project: b.id, group: null }); assert.equal(store.get('projects', b.id).group, null);
  store.close();
});
test('removing a group only ungroups projects and leaves all other data intact', () => {
  const { store, groups, a, b } = fixture();
  const group = groups.save({ name: 'Airpay', projects: [a.id, b.id] });
  const worker = store.add('workers', { project: a.id, terminal: 't2' });
  groups.remove({ id: group.id });
  assert.deepEqual(store.list('groups'), []); assert.equal(store.list('projects').length, 2);
  assert.equal(store.get('projects', a.id).group, null); assert.equal(store.get('projects', b.id).path, b.path);
  assert.deepEqual(store.get('workers', worker.id), worker);
  assert.throws(() => groups.assign({ project: a.id, group: group.id }));
  assert.throws(() => groups.assign({ project: 'missing', group: null })); store.close();
});

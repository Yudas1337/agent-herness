import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DeskStore } from '../scripts/store.mjs';
import { Desk } from '../scripts/workflow.mjs';
import { WorkerSessions } from '../scripts/sessions.mjs';
const fixture = () => {
  const store = new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(), 'desk-sessions-')), 'desk.sqlite'));
  store.put('projects','p1',{name:'Control room',path:path.dirname(store.file)});
  const worker = store.add('workers', { name: 'Source Claude', provider: 'claude', project: 'p1', terminal: 't1', report: 'Public result', next: 'Run tests', thinking: 'private fixture', cwd: path.join(os.tmpdir(), 'no-such-handoff-repo') });
  const calls = []; let live = { address: 't1', state: 'live', reported: true, status: 'idle', foreground: { name: 'claude.exe' } };
  let children = [];
  const invoke = (target, args) => { calls.push({ target, args }); if (args[0] === 'ls') return { terminals: [live, ...children] }; if (args[0] === 'get') return live; if (args[0] === 'kill') { live = { ...live, state: 'finished', foreground: null }; return live; } throw Error('Unexpected command'); };
  return { store, worker, calls, invoke, sessions: new WorkerSessions(store, { invoke }), setState: value => live = { ...live, ...value }, setChildren: value => children = value };
};
test('closing a registered idle session archives metadata and preserves its worktree/tasks/reports', () => {
  const f = fixture(); const task = f.store.add('tasks', { worker: f.worker.id, project: 'p1', title: 'Completed', status: 'completed' });
  f.sessions.archive({ worker: f.worker.id });
  assert.equal(f.store.get('workers', f.worker.id).archived, true);
  assert.equal(f.store.get('workers', f.worker.id).cwd, f.worker.cwd);
  assert.deepEqual(f.store.get('tasks', task.id), task);
  assert.equal(f.calls.filter(call => call.args[0] === 'kill').length, 1);
  assert.equal(f.calls.find(call => call.args[0] === 'kill').args[1], 't1');
  const desk = new Desk(f.store, { invoke: f.invoke });
  assert.throws(() => desk.dispatch({ worker: f.worker.id, task: 'New work' }), /archiv|closing/i);
  assert.equal(f.store.list('tasks').length, 1); f.store.close();
});
test('busy sessions, active/queued tasks and live child sessions block archival without a kill', () => {
  const f = fixture(); f.setState({ status: 'working' });
  assert.throws(() => f.sessions.archive({ worker: f.worker.id }), /working|busy|Stop/i);
  f.setState({ status: 'idle' }); f.setChildren([{ address: 't2', parent: 't1', state: 'live' }]);
  assert.throws(() => f.sessions.archive({ worker: f.worker.id }), /child|subagent/i);
  f.setChildren([]); f.store.add('tasks', { worker: f.worker.id, status: 'queued' });
  assert.throws(() => f.sessions.archive({ worker: f.worker.id }), /task|Stop/i);
  assert.equal(f.calls.filter(call => call.args[0] === 'kill').length, 0);
  assert.notEqual(f.store.get('workers', f.worker.id).archived, true); f.store.close();
});
test('public handoff is provider neutral and excludes private fields and chat transcripts', () => {
  const f = fixture(); const context = f.sessions.context({ worker: f.worker.id });
  assert.match(context.text, /Public result/); assert.match(context.text, /Source Claude/);
  assert.doesNotMatch(context.text, /private fixture|thinking/); assert.equal(f.calls.length, 0); f.store.close();
});

test('abandoned archive claims are recoverable without overriding a living owner', () => {
 const f=fixture(); f.store.update('workers',f.worker.id,{archiving:true,archivingPid:12345});
 const active=new WorkerSessions(f.store,{invoke:f.invoke,ownerAlive:()=>true});
 assert.throws(()=>active.archive({worker:f.worker.id}),/in progress/);assert.equal(f.calls.length,0);
 const stale=new WorkerSessions(f.store,{invoke:f.invoke,ownerAlive:()=>false});
 f.setState({status:'working'}); assert.throws(()=>stale.archive({worker:f.worker.id}),/busy|working/);
 assert.equal(f.calls.some(call=>call.args[0]==='kill'),false);
 f.setState({status:'idle'});stale.archive({worker:f.worker.id});
 assert.equal(f.store.get('workers',f.worker.id).archived,true);f.store.close();
});

test('repository removal archives idle sessions and preserves code and history', () => {
 const f=fixture();const marker=path.join(path.dirname(f.store.file),'keep-code.txt');writeFileSync(marker,'preserved');
 f.sessions.removeProject({project:'p1'});
 assert.equal(f.store.snapshot().projects.length,0);assert.equal(f.store.get('projects','p1').archived,true);
 assert.equal(f.store.get('workers',f.worker.id).archived,true);assert.equal(existsSync(marker),true);f.store.close();
});
test('busy repository removal keeps the project visible and restart respects the removal fence', () => {
 const f=fixture();f.setState({status:'working'});assert.throws(()=>f.sessions.removeProject({project:'p1'}),/working|busy/);
 assert.equal(f.store.snapshot().projects.length,1);assert.equal(f.calls.some(call=>call.args[0]==='kill'),false);
 f.store.update('projects','p1',{removing:process.pid});const calls=f.calls.length;
 const desk=new Desk(f.store,{invoke:f.invoke});assert.throws(()=>desk.restart({worker:f.worker.id}),/closing|archived/);assert.equal(f.calls.length,calls);
 f.store.update('projects','p1',{removing:null});f.store.update('workers',f.worker.id,{status:'starting',launchPid:process.pid});
 assert.throws(()=>f.sessions.archive({worker:f.worker.id}),/launch/);f.store.close();
});

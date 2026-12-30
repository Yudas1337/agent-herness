import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { DeskStore } from '../scripts/store.mjs';
import { ArchiveDeletion } from '../scripts/archive-deletion.mjs';
import { Tracker } from '../scripts/tracking.mjs';
import { archiveRange, archivedInRange } from '../config/mods/desk/archive-dates.js';
function fixture() {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'desk-archive-delete-'))), repo = path.join(base, 'repo'), worktrees = path.join(base, 'worktrees'); mkdirSync(repo); mkdirSync(worktrees);
  const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', windowsHide: true, stdio: 'pipe' });
  git(['init','-b','main']); git(['config','user.name','Fixture']); git(['config','user.email','fixture@local.invalid']); git(['config','commit.gpgSign','false']);
  writeFileSync(path.join(repo,'code.txt'),'preserve original code\n'); git(['add','.']); git(['commit','-m','initial']);
  const store = new DeskStore(path.join(base,'state.sqlite')), project = store.add('projects',{name:'Original',path:repo});
  let worker = store.add('workers',{name:'Archived worker',project:project.id,provider:'codex',archived:true,archivedAt:'2026-12-30T10:00:00Z',terminal:'t1',report:'Public result'});
  // Legacy starter worktree names need not match the later worker record UUID.
  const cwd = path.join(worktrees,'a1b2c3d4'); git(['worktree','add','--detach',cwd]); worker=store.update('workers',worker.id,{cwd});
  const task = store.add('tasks',{title:'Completed task',worker:worker.id,project:project.id,status:'completed'});
  const decision = store.add('decisions',{question:'Keep this question',to:'t1',status:'resolved'});
  const calls=[]; let nativeExists=true, nativeState='finished', failRemove=false;
  const invoke=(_target,args)=>{calls.push(args);if(args[0]==='ls')return {terminals:nativeExists?[{address:'t1',state:nativeState}]:[]};if(args[0]==='get')return {address:'t1',state:nativeState};if(args[0]==='rm'){if(failRemove)throw Error('Fixture native removal failed');nativeExists=false;return {removed:true};}throw Error('Unexpected native command');};
  const deletion = new ArchiveDeletion(store,{invoke,worktreeRoot:worktrees});
  const payload = extra => ({worker:worker.id,session:true,history:true,folder:true,discardChanges:false,confirmName:worker.name,expected:deletion.info({worker:worker.id}).version,...extra});
  return {base,repo,cwd,git,store,worker,task,decision,calls,deletion,payload,setLive:()=>nativeState='live',failRemove:value=>failRemove=value};
}
test('permanent deletion removes only the selected managed worktree and its own records',()=>{
  const f=fixture();const other=f.store.add('workers',{name:'Other',archived:true,project:f.worker.project});const keep=f.store.add('tasks',{worker:other.id,title:'Keep',status:'completed'});
  try {f.deletion.remove(f.payload());assert.equal(existsSync(f.cwd),false);assert.match(readFileSync(path.join(f.repo,'code.txt'),'utf8'),/preserve original/);assert.throws(()=>f.store.get('workers',f.worker.id));assert.throws(()=>f.store.get('tasks',f.task.id));assert.throws(()=>f.store.get('decisions',f.decision.id));assert.equal(f.store.get('tasks',keep.id).title,'Keep');assert.deepEqual(f.calls.filter(args=>args[0]==='rm'),[['rm','t1']]);}finally{f.store.close();}
});
test('session-only deletion preserves public history and later history deletion removes terminal-addressed decisions',()=>{
  const f=fixture();try{f.deletion.remove(f.payload({history:false,folder:false}));assert.equal(existsSync(f.cwd),true);assert.throws(()=>f.store.get('workers',f.worker.id));assert.equal(f.store.get('sessionHistory',f.worker.id).historyTerminal,'t1');assert.equal(new Tracker(f.store).worker({worker:f.worker.id}).decisions.length,1);const calls=f.calls.length;f.deletion.remove(f.payload({session:false,folder:false,history:true}));assert.throws(()=>f.store.get('decisions',f.decision.id));assert.throws(()=>f.store.get('tasks',f.task.id));assert.equal(f.calls.length,calls);}finally{f.store.close();}
});
test('dirty content requires explicit discard and changing already-dirty or untracked bytes invalidates confirmation',()=>{
  const f=fixture();try{writeFileSync(path.join(f.cwd,'code.txt'),'dirty v1');writeFileSync(path.join(f.cwd,'new.txt'),'untracked v1');const first=f.payload();assert.throws(()=>f.deletion.remove(first),/uncommitted/);writeFileSync(path.join(f.cwd,'code.txt'),'dirty v2');assert.throws(()=>f.deletion.remove({...first,discardChanges:true}),/refresh|changed/i);const second=f.payload({discardChanges:true});writeFileSync(path.join(f.cwd,'new.txt'),'untracked v2');assert.throws(()=>f.deletion.remove(second),/refresh|changed/i);assert.equal(existsSync(f.cwd),true);assert.equal(f.calls.some(args=>args[0]==='rm'),false);}finally{f.store.close();}
});
test('primary repository paths and live terminals cannot be deleted even after archive metadata exists',()=>{
  const f=fixture();try{f.store.update('workers',f.worker.id,{cwd:f.repo});assert.throws(()=>f.deletion.remove(f.payload()),/managed/);assert.equal(existsSync(f.repo),true);f.store.update('workers',f.worker.id,{cwd:f.cwd});f.setLive();assert.throws(()=>f.deletion.info({worker:f.worker.id}),/live/);assert.equal(f.calls.some(args=>args[0]==='rm'),false);}finally{f.store.close();}
});
test('partial native failure preserves the archive and can be retried without deleting another folder',()=>{
  const f=fixture();try{f.failRemove(true);assert.throws(()=>f.deletion.remove(f.payload()),/Some selected resources/);assert.equal(existsSync(f.cwd),false);assert.ok(f.store.get('workers',f.worker.id).worktreeRemovedAt);f.failRemove(false);f.deletion.remove(f.payload());assert.throws(()=>f.store.get('workers',f.worker.id));assert.equal(existsSync(f.repo),true);}finally{f.store.close();}
});
test('archive date ranges use inclusive Jakarta calendar days and reject invalid dates',()=>{
  const workers=[{id:'a',archived:true,archivedAt:'2026-12-29T17:00:00Z'},{id:'b',archived:true,archivedAt:'2026-12-29T16:59:59Z'},{id:'c',archived:true}];
  assert.deepEqual(archivedInRange(workers,'2026-12-30','2026-12-30').map(row=>row.id),['a']);assert.equal(archivedInRange(workers).length,3);assert.deepEqual(archiveRange(7,Date.parse('2026-12-30T18:00:00Z')),{from:'2026-12-25',to:'2026-12-31'});assert.throws(()=>archivedInRange(workers,'2026-02-31'));assert.throws(()=>archivedInRange(workers,'2026-12-31','2026-12-30'));
});

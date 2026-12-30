import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {DeskStore} from '../scripts/store.mjs';
import {SessionRecovery,disconnectTasks,codexResumeArguments} from '../scripts/recovery.mjs';
import {taskPrompt} from '../scripts/task-delivery.mjs';
const session='019b71a0-2233-7444-8555-123456789abc';
function fixture(){
  const cwd=mkdtempSync(path.join(os.tmpdir(),'desk-recovery-')),store=new DeskStore(path.join(cwd,'desk.sqlite'));
  const project=store.add('projects',{name:'Recovery fixture',path:cwd});
  const lead=store.add('workers',{name:'Lead',role:'coordinator',provider:'codex',project:project.id,cwd,terminal:'t1',status:'ready',providerSessionId:session,providerSessionCwd:cwd});
  const worker=store.add('workers',{name:'Worker',role:'worker',provider:'codex',project:project.id,coordinator:lead.id,cwd,terminal:'t2',status:'ready',providerSessionId:session,providerSessionCwd:cwd});
  const calls=[],states=new Map();let count=2;
  const live=()=>({state:'live',reported:true,status:'idle',turn:1,foreground:{name:'codex.exe'}});
  const invoke=(target,args)=>{calls.push({target,args});if(args[0]==='ls')return {terminals:[...states].map(([address,state])=>({address,...state}))};if(args[0]==='get')return states.get(args[1]);if(target==='app'&&args[1]==='space.new'){const terminal='t'+(++count);states.set(terminal,live());return {terminal,space:'space-'+terminal,tab:'tab-'+terminal};}if(args[0]==='send'){states.set(args[1],live());return {started:true};}throw Error('Unexpected native action');};
  return {store,lead,worker,calls,states,live,recovery:new SessionRecovery(store,{invoke,actorTerminal:''})};
}
test('startup restores only coordinators using exact Codex IDs and never sends a continue prompt',()=>{
  const f=fixture();try{
    const rows=f.recovery.startup();assert.equal(rows.length,1);assert.equal(rows[0].restarted,true);
    const saved=f.store.get('workers',f.lead.id);assert.deepEqual(codexResumeArguments(saved),['resume',session]);
    assert.equal(f.store.get('workers',f.worker.id).terminal,'t2');assert.equal(f.calls.filter(c=>c.args[0]==='send').length,0);
    f.recovery.startup();assert.equal(f.calls.filter(c=>c.target==='app').length,1);
  }finally{f.store.close();}
});
test('resume team continues disconnected tasks once with the same IDs and preserves completed or user-stopped work',()=>{
  const f=fixture();try{
    const running=f.store.add('tasks',{worker:f.worker.id,status:'running',stage:'doing',title:'Continue existing'});
    const done=f.store.add('tasks',{worker:f.worker.id,status:'completed'}),stopped=f.store.add('tasks',{worker:f.worker.id,status:'interrupted',interruptedBy:'user'});
    disconnectTasks(f.store,f.worker);assert.equal(f.store.get('tasks',running.id).interruptedBy,'disconnect');
    const result=f.recovery.team({coordinator:f.lead.id});assert.deepEqual(result.results[0].tasks,[running.id]);
    const resumed=f.store.get('tasks',running.id);assert.equal(resumed.status,'queued');assert.equal(resumed.resumeCount,1);assert.match(taskPrompt(resumed),/CONTINUE this existing task/);
    f.recovery.team({coordinator:f.lead.id});assert.equal(f.calls.filter(c=>c.target==='app').length,1);assert.equal(f.store.get('tasks',running.id).resumeCount,1);
    assert.equal(f.store.get('tasks',done.id).status,'completed');assert.equal(f.store.get('tasks',stopped.id).status,'interrupted');
  }finally{f.store.close();}
});
test('live work is left running; missing conversation IDs, unavailable worktrees and foreign coordinators fail without replacement sessions',()=>{
  const f=fixture();try{
    f.states.set('t2',{...f.live(),status:'working'});const task=f.store.add('tasks',{worker:f.worker.id,status:'running'});
    f.recovery.team({coordinator:f.lead.id});assert.equal(f.store.get('tasks',task.id).status,'running');assert.equal(f.calls.filter(c=>c.target==='app').length,0);
    f.states.clear();f.store.update('workers',f.worker.id,{providerSessionId:null});assert.ok(f.recovery.team({coordinator:f.lead.id}).results[0].error);
    f.store.update('workers',f.worker.id,{providerSessionId:session,cwd:path.join(f.worker.cwd,'missing')});assert.ok(f.recovery.team({coordinator:f.lead.id}).results[0].error);
    f.recovery.actorTerminal='t999';assert.throws(()=>f.recovery.team({coordinator:f.lead.id}));assert.throws(()=>f.recovery.startup(),/dashboard/);
    assert.equal(f.calls.filter(c=>c.target==='app').length,0);assert.deepEqual(codexResumeArguments({resumeRequested:true,providerSessionId:'--last'}),[]);
  }finally{f.store.close();}
});
test('a new OS boot marks old active tasks recoverable even when native providers have already reopened',()=>{
  const f=fixture();try{
    const task=f.store.add('tasks',{worker:f.worker.id,status:'running'});
    f.recovery.bootAt=100000;assert.equal(f.recovery.recordBoot().rebootDetected,false);
    f.recovery.bootAt=100001;assert.equal(f.recovery.recordBoot().rebootDetected,false);assert.equal(f.store.get('tasks',task.id).status,'running');
    f.recovery.bootAt=200000;assert.equal(f.recovery.recordBoot().rebootDetected,true);assert.equal(f.store.get('tasks',task.id).interruptedBy,'disconnect');
    f.states.set('t2',f.live());const result=f.recovery.team({coordinator:f.lead.id});assert.deepEqual(result.results[0].tasks,[task.id]);assert.equal(f.calls.filter(c=>c.target==='app').length,0);
    assert.deepEqual(codexResumeArguments(f.worker),['resume',session]);
  }finally{f.store.close();}
});
test('a recovered shell with stale provider status is replaced through native argv without typing into its composer',()=>{
  const f=fixture();try{
    f.states.set('t1',{state:'live',reported:false,status:{state:'working',app:'codex'},foreground:{name:'powershell.exe'}});
    assert.equal(f.recovery.restore(f.lead.id).restarted,true);
    const launches=f.calls.filter(c=>c.target==='app');assert.equal(launches.length,1);assert.equal(f.calls.filter(c=>c.args[0]==='send'||c.args[0]==='keys').length,0);
    assert.ok(JSON.parse(launches[0].args[2]).argv.includes(f.lead.id));
  }finally{f.store.close();}
});

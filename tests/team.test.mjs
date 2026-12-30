import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DeskStore} from '../scripts/store.mjs';
import {AgentTeam} from '../scripts/team.mjs';
function fixture(){
  const store=new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(),'desk team ')),'desk.sqlite'));
  const a=store.add('workers',{name:'Coordinator A',role:'coordinator',terminal:'t1'}),b=store.add('workers',{name:'Coordinator B',role:'coordinator',terminal:'t2'}),worker=store.add('workers',{name:'Worker',role:'worker',terminal:'t3'});
  const calls=[];let ready=false;
  const team=new AgentTeam(store,{invoke:(_target,args)=>{calls.push(args);return args[0]==='get'?{state:'live',reported:true,status:ready?'idle':'working',foreground:{name:'codex.exe'}}:{started:true};}});
  return {store,a,b,worker,team,calls,ready:()=>ready=true};
}
test('workers have an explicit coordinator; invalid hierarchy and archived endpoints are refused',()=>{
  const f=fixture();try{
    assert.equal(f.team.assign({worker:f.worker.id,coordinator:f.a.id}).coordinator,f.a.id);
    assert.throws(()=>f.team.assign({worker:f.a.id,coordinator:f.b.id}),/worker/i);
    assert.throws(()=>f.team.assign({worker:f.worker.id,coordinator:f.worker.id}),/coordinator/i);
    f.store.update('workers',f.b.id,{archived:true});assert.throws(()=>f.team.assign({worker:f.worker.id,coordinator:f.b.id}),/archived/i);
    assert.equal(f.team.assign({worker:f.worker.id,coordinator:null}).coordinator,null);
  }finally{f.store.close();}
});

test('coordinator assignment is limited to repositories in the same sidebar group',()=>{
  const f=fixture();try{
    const g1=f.store.add('groups',{name:'Work'}),g2=f.store.add('groups',{name:'Personal'}),p1=f.store.add('projects',{name:'API',group:g1.id}),p2=f.store.add('projects',{name:'Auth',group:g1.id}),p3=f.store.add('projects',{name:'Other',group:g2.id});
    f.store.update('workers',f.worker.id,{project:p1.id});f.store.update('workers',f.a.id,{project:p2.id});f.store.update('workers',f.b.id,{project:p3.id});
    f.team.assign({worker:f.worker.id,coordinator:f.a.id});assert.throws(()=>f.team.assign({worker:f.worker.id,coordinator:f.b.id}),/same group/i);
  }finally{f.store.close();}
});
test('coordinator messages queue until idle, send once, retain reply links and never create tasks',()=>{
  const f=fixture();try{
    const item=f.team.message({from:f.a.id,to:f.b.id,text:'Please review the API contract.'},{terminal:'t1'});
    assert.equal(item.status,'queued');f.team.pump();assert.equal(f.calls.filter(args=>args[0]==='send').length,0);
    f.ready();f.team.pump();f.team.pump();assert.equal(f.calls.filter(args=>args[0]==='send').length,1);
    assert.equal(f.store.get('messages',item.id).status,'sent');assert.equal(f.store.list('tasks').length,0);
    const reply=f.team.message({from:f.b.id,to:f.a.id,text:'Contract reviewed.',replyTo:item.id},{terminal:'t2'});assert.equal(reply.replyTo,item.id);
    assert.throws(()=>f.team.message({from:f.a.id,to:f.b.id,text:'impersonate'},{terminal:'t3'}),/sender/i);
    assert.throws(()=>f.team.message({from:f.a.id,to:f.b.id,text:'bad link',replyTo:'missing'},{terminal:'t1'}));
  }finally{f.store.close();}
});
test('workers report to their own coordinator and approval history can recover existing relationships',()=>{
  const f=fixture();try{
    f.store.add('decisions',{status:'resolved',to:'t1',kind:'proposal',proposal:{kind:'dispatch',worker:f.worker.id}});
    f.team.recoverRelations();assert.equal(f.store.get('workers',f.worker.id).coordinator,f.a.id);
    f.team.message({from:f.worker.id,to:f.a.id,text:'Public result.'},{terminal:'t3'});
    assert.throws(()=>f.team.message({from:f.worker.id,to:f.b.id,text:'Other team'},{terminal:'t3'}),/own coordinator/i);
  }finally{f.store.close();}
});

test('archiving a recipient interrupts queued messages and uncertain deliveries are never replayed',()=>{
  const f=fixture();try{
    const item=f.team.message({from:f.a.id,to:f.b.id,text:'Public handoff'},{terminal:'t1'});f.store.update('workers',f.b.id,{archived:true});f.team.pump();assert.equal(f.store.get('messages',item.id).status,'interrupted');
    f.store.update('workers',f.b.id,{archived:false});const stuck=f.team.message({from:f.a.id,to:f.b.id,text:'Another handoff'},{terminal:'t1'});
    f.store.put('messages',stuck.id,{...stuck,status:'sending',updated:'2020-01-01T00:00:00Z'});
    // put updates its timestamp; set a deliberately old persisted record.
    f.store.db.prepare('UPDATE messages SET data=? WHERE id=?').run(JSON.stringify({...stuck,status:'sending',updated:'2020-01-01T00:00:00Z'}),stuck.id);
    f.ready();f.team.pump();assert.equal(f.store.get('messages',stuck.id).status,'error');assert.equal(f.calls.filter(args=>args[0]==='send').length,0);
  }finally{f.store.close();}
});

test('stalled coordinator messages recover only their own draft and record one sent event',()=>{
  const f=fixture();let prompt='',state='idle',sends=0;try{
    f.team.invoke=(_target,args)=>{
      if(args[0]==='get')return {state:'live',reported:true,status:state,turn:2,foreground:{name:'codex.exe'}};
      if(args[0]==='send'){prompt=args[2];sends++;return {started:false,turn:2};}
      if(args[0]==='read')return {text:'› <hc from="t1">'+prompt+'</hc>\n\n footer'};
      if(args[0]==='keys'){state='working';return {status:'working'};}
    };
    const item=f.team.message({from:f.a.id,to:f.b.id,text:'Review the contract'},{terminal:'t1'});f.team.pump();assert.equal(f.store.get('messages',item.id).status,'awaiting_submit');
    f.team.pump();f.team.pump();assert.equal(f.store.get('messages',item.id).status,'sent');assert.equal(sends,1);assert.equal(f.store.list('events').filter(event=>event.entityId===item.id&&event.fields.status==='sent').length,1);
  }finally{f.store.close();}
});

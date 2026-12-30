import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { root } from '../scripts/environment.mjs';
import { DeskStore } from '../scripts/store.mjs';
import { Desk } from '../scripts/workflow.mjs';
import { Tracker } from '../scripts/tracking.mjs';

function fixture() {
  const s = new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(), 'desk-flow-')), 'state.sqlite'));
  const calls = [];
  const desk = new Desk(s, { invoke: (target, args) => {
    calls.push({ target, args });
    return args[0] === 'get' ? { state: 'live', reported: true, status: 'idle', foreground: { name: 'codex.exe' } } : { sent: true };
  } });
  return { s, desk, calls };
}
test('a proposal runs no command until approved; repeated approval cannot duplicate a dispatch', () => {
  const { s, desk, calls } = fixture();
  const w = s.add('workers', { name: 'FE', provider: 'codex', terminal: 't7', role: 'worker' });
  const q = desk.propose({ kind: 'dispatch', worker: w.id, task: 'Fix "login"; keep literal text' });
  assert.equal(calls.length, 0);
  desk.answer({ id: q.id, answer: 'approve' });
  assert.equal(calls.filter(c => c.args[0] === 'send').length, 1);
  assert.equal(calls.at(-1).target, 'hc');
  assert.match(calls.at(-1).args.at(-1), /task-info/);
  assert.equal(s.list('tasks')[0].title,'Fix "login"; keep literal text');
  assert.throws(() => desk.answer({ id: q.id, answer: 'approve' }));
  assert.equal(calls.filter(c => c.args[0] === 'send').length, 1);
  s.close();
});
test('a rejection cannot dispatch a worker and invalid proposals are rejected', () => {
  const { s, desk, calls } = fixture();
  assert.throws(() => desk.propose({ kind: 'start', project: 'missing', provider: 'shell', name: 'x' }));
  const w = s.add('workers', { name: 'BE', provider: 'claude', terminal: 't8' });
  const q = desk.propose({ kind: 'dispatch', worker: w.id, task: 'Build endpoint' });
  desk.answer({ id: q.id, answer: 'reject' });
  assert.equal(calls.length, 0);
  assert.equal(s.get('decisions', q.id).status, 'rejected'); s.close();
});

test('approved coordinator proposals assign the worker and queue the coordinator result without a raw paste',()=>{
  const {s,desk,calls}=fixture();try{
    const coordinator=s.add('workers',{name:'Lead',role:'coordinator',terminal:'t1'}),worker=s.add('workers',{name:'Architect',role:'worker',terminal:'t2'});
    const proposal=desk.propose({kind:'dispatch',worker:worker.id,task:'Write the plan',to:'t1'});assert.equal(proposal.proposal.coordinator,coordinator.id);
    desk.answer({id:proposal.id,answer:'approve'});assert.equal(s.get('workers',worker.id).coordinator,coordinator.id);
    assert.equal(calls.filter(call=>call.args[0]==='send').length,1);assert.equal(s.list('messages')[0].kind,'notice');
  }finally{s.close();}
});

test('opted-in coordinators delegate their own task proposals automatically while questions still require a person',()=>{
  const {s,calls}=fixture();try{
    const coordinator=s.add('workers',{name:'Lead',role:'coordinator',terminal:'t1',autoDelegate:true}),worker=s.add('workers',{name:'Worker',role:'worker',terminal:'t2'});
    const desk=new Desk(s,{actorTerminal:'t1',invoke:(_target,args)=>{calls.push(args);return args[0]==='get'?{state:'live',reported:true,status:'idle',foreground:{name:'codex.exe'}}:{started:true};}});
    const result=desk.propose({kind:'dispatch',worker:worker.id,task:'Write tests'});assert.equal(result.status,'resolved');assert.equal(result.automatic,true);assert.equal(s.list('tasks').length,1);
    assert.equal(desk.ask({question:'Choose deployment environment',choices:['staging','production']}).status,'pending');
    assert.throws(()=>desk.delegatePolicy({coordinator:coordinator.id,enabled:false}),/dashboard/i);
  }finally{s.close();}
});

test('automatic delegation never trusts a spoofed sender, imported authority or a coordinator from another group',()=>{
  const {s,desk}=fixture();try{
    const coordinator=s.add('workers',{name:'Lead',role:'coordinator',terminal:'t1'}),worker=s.add('workers',{name:'Worker',role:'worker',terminal:'t2'});
    desk.delegatePolicy({coordinator:coordinator.id,enabled:true});
    const result=desk.propose({kind:'dispatch',worker:worker.id,task:'Review',to:'t1'});assert.equal(result.status,'pending');assert.equal(s.list('tasks').length,0);
    const g1=s.add('groups',{name:'Work'}),g2=s.add('groups',{name:'Personal'}),p1=s.add('projects',{group:g1.id}),p2=s.add('projects',{group:g2.id});s.update('workers',coordinator.id,{project:p1.id});s.update('workers',worker.id,{project:p2.id});
    const actor=new Desk(s,{actorTerminal:'t1',invoke:()=>{throw Error('No delivery allowed');}});assert.equal(actor.propose({kind:'dispatch',worker:worker.id,task:'Other group'}).status,'pending');
    desk.delegatePolicy({coordinator:coordinator.id,enabled:false});assert.equal(s.get('workers',coordinator.id).autoDelegate,false);
  }finally{s.close();}
});

test('existing pending proposals run only after an explicit dashboard batch action and cannot run twice',()=>{
  const {s,desk}=fixture();try{
    const coordinator=s.add('workers',{name:'Lead',role:'coordinator',terminal:'t1'}),worker=s.add('workers',{name:'Worker',role:'worker',terminal:'t2'}),proposal=desk.propose({kind:'dispatch',worker:worker.id,task:'Review',to:'t1'});
    desk.delegatePolicy({coordinator:coordinator.id,enabled:true});assert.equal(s.get('decisions',proposal.id).status,'pending');
    assert.equal(desk.delegatePending({coordinator:coordinator.id}).processed,1);assert.equal(desk.delegatePending({coordinator:coordinator.id}).processed,0);assert.equal(s.list('tasks').length,1);
  }finally{s.close();}
});
test('failed delivery is visible, never retried by replaying the approval', () => {
  const { s } = fixture();
  const desk = new Desk(s, { invoke: (target, args) => {
    if (args[0] === 'get') return { state: 'live', reported: true, status: 'idle', foreground: { name: 'codex.exe' } };
    throw Error('provider offline');
  } });
  const w = s.add('workers', { terminal: 't9', role: 'worker' });
  const q = desk.propose({ kind: 'dispatch', worker: w.id, task: 'Test' });
  assert.throws(() => desk.answer({ id: q.id, answer: 'approve' }), /offline/);
  assert.equal(s.get('decisions', q.id).status, 'error');
  assert.equal(s.list('tasks')[0].status, 'error');
  assert.throws(() => desk.answer({ id: q.id, answer: 'approve' })); s.close();
});

test('a task waits in the queue while the terminal is a shell, then sends only after the agent is ready', () => {
  const { s } = fixture(); let ready = false; const sends = [];
  const desk = new Desk(s, { invoke: (target, args) => {
    if (args[0] === 'get') return { state: 'live', reported: ready, status: ready ? 'idle' : null, foreground: { name: ready ? 'codex.exe' : 'powershell.exe' } };
    if (args[0] === 'send') sends.push(args); return { sent: true };
  }});
  const w = s.add('workers', { terminal: 't12', role: 'worker' });
  const task = desk.dispatch({ worker: w.id, task: 'Create README' });
  assert.equal(task.status, 'queued'); assert.equal(sends.length, 0);
  desk.pump(); assert.equal(sends.length, 0);
  ready = true; desk.pump();
  assert.equal(sends.length, 1); assert.equal(s.get('tasks', task.id).status, 'running');
  desk.pump(); assert.equal(sends.length, 1); s.close();
});

test('a stalled send stays pending and finishes only its exact composer draft without pasting twice',()=>{
  const {s}=fixture();const calls=[];let prompt='',state='idle';
  const desk=new Desk(s,{invoke:(_target,args)=>{
    calls.push(args);
    if(args[0]==='get')return {state:'live',reported:true,status:state,turn:4,foreground:{name:'codex.exe'}};
    if(args[0]==='send'){prompt=args[2];return {started:false,turn:4};}
    if(args[0]==='read')return {text:'Previous output\n\n› <hc from="t7">'+prompt+'</hc>\n\n  gpt-6 · 99% context left'};
    if(args[0]==='keys'){state='working';return {turn:4,status:'working'};}
  }});
  const worker=s.add('workers',{terminal:'t23',provider:'codex',role:'worker'});
  const task=desk.dispatch({worker:worker.id,task:'Write the API plan'});
  assert.equal(task.status,'awaiting_submit');desk.pump();
  assert.equal(calls.filter(args=>args[0]==='send').length,1);
  assert.deepEqual(calls.find(args=>args[0]==='keys'),['keys','t23','right','enter']);
  assert.equal(s.get('tasks',task.id).status,'running');desk.pump();
  assert.equal(calls.filter(args=>args[0]==='keys').length,1);s.close();
});

test('stalled delivery never presses keys into edited drafts, permissions, shells or an already started turn',()=>{
  for(const reason of ['edited','blocked','shell','working']){
    const {s}=fixture();let sent=false,prompt='';const keys=[];
    const desk=new Desk(s,{invoke:(_target,args)=>{
      if(args[0]==='get')return {state:'live',reported:true,status:sent&&reason==='blocked'?'blocked':sent&&reason==='working'?'working':'idle',turn:1,foreground:{name:sent&&reason==='shell'?'powershell.exe':'codex.exe'}};
      if(args[0]==='send'){sent=true;prompt=args[2];return {started:false,turn:1};}
      if(args[0]==='read')return {text:'› '+prompt+(reason==='edited'?' user edit':'')+'\n\n gpt-6 · 90% context left'};
      if(args[0]==='keys')keys.push(args);
    }});
    const worker=s.add('workers',{terminal:'t24',provider:'codex',role:'worker'});
    const task=desk.dispatch({worker:worker.id,task:'Review'});desk.pump();assert.equal(keys.length,0);
    assert.equal(s.get('tasks',task.id).status,reason==='working'?'running':'awaiting_submit');s.close();
  }
});

test('questions and coordinator notifications never paste text into an idle shell', () => {
  const { s } = fixture(); const sends = [];
  const desk = new Desk(s, { invoke: (target, args) => {
    if (args[0] === 'get') return { state: 'live', reported: false, foreground: { name: 'powershell.exe' } };
    sends.push(args); return {};
  }});
  const q = desk.ask({ question: 'Pick', choices: ['A'], to: 't13' });
  assert.throws(() => desk.answer({ id: q.id, answer: 'A' }), /agent|terminal/i);
  assert.equal(sends.length, 0);
  assert.ok(desk.notifyOwner('t13', 'message')); assert.equal(sends.length, 0); s.close();
});

test('people can answer a question with custom multiline text without weakening task approvals',()=>{
  const {s,desk}=fixture();try{
    const coordinator=s.add('workers',{name:'Lead',role:'coordinator',terminal:'t1'}),question=desk.ask({to:'t1',question:'How should onboarding work?',choices:['Option A','Option B']});
    const answer='Invite-only first.\nAdd self-registration after the pilot.';
    const result=desk.answer({id:question.id,answer,custom:true});assert.equal(result.answer,answer);assert.equal(result.customAnswer,true);assert.equal(result.status,'resolved');assert.match(s.list('messages')[0].text,/self-registration/);
    assert.throws(()=>desk.answer({id:question.id,answer:'another',custom:true}));
    const proposal=desk.propose({kind:'dispatch',worker:coordinator.id,task:'Example'});assert.throws(()=>desk.answer({id:proposal.id,answer:'do something else',custom:true}));assert.equal(s.get('decisions',proposal.id).status,'pending');
    const other=desk.ask({to:'t1',question:'Other?',choices:['A']});assert.throws(()=>desk.answer({id:other.id,answer:'   ',custom:true}));assert.equal(s.get('decisions',other.id).status,'pending');
  }finally{s.close();}
});
test('busy workers cannot receive overlapping tasks; stop only targets a registered terminal', () => {
  const { s, desk, calls } = fixture();
  const w = s.add('workers', { terminal: 't10', role: 'worker' });
  desk.dispatch({ worker: w.id, task: 'Task 1' });
  assert.throws(() => desk.dispatch({ worker: w.id, task: 'Task 2' }), /masih|aktif/);
  desk.stop({ worker: w.id });
  assert.deepEqual(calls.at(-1).args, ['interrupt', 't10']);
  assert.equal(s.list('tasks')[0].status, 'interrupted');
  assert.throws(() => desk.stop({ worker: 'unknown' })); s.close();
});

test('restart refuses a live agent and only starts a verified idle PowerShell', () => {
  const { s } = fixture(); const calls = [];
  let foreground = 'claude.exe';
  const desk = new Desk(s, { invoke: (target, args) => {
    calls.push(args); if (args[0] === 'get') return { state: 'live', foreground: { name: foreground }, status: foreground === 'claude.exe' ? 'idle' : null };
    return { sent: true };
  }});
  const w = s.add('workers', { terminal: 't11', provider: 'claude', role: 'worker' });
  assert.throws(() => desk.restart({ worker: w.id }), /shell|masih/);
  assert.equal(calls.filter(c => c[0] === 'send').length, 0);
  foreground = 'powershell.exe';
  desk.restart({ worker: w.id });
  assert.match(calls.at(-1).at(-1), /^& '/);
  assert.match(calls.at(-1).at(-1), /agent.mjs/);
  foreground = 'zsh'; desk.restart({ worker: w.id });
  assert.match(calls.at(-1).at(-1), /^'/); assert.doesNotMatch(calls.at(-1).at(-1), /^&/);
  foreground = 'node'; assert.throws(() => desk.restart({ worker: w.id }), /idle shell/);
  s.close();
});

test('offline queue cancellation persists even when native interrupt fails', () => {
  const { s } = fixture();
  const desk = new Desk(s, { invoke: (target, args) => {
    if (args[0] === 'get') return { state: 'live', reported: false, foreground: { name: 'powershell.exe' } };
    throw Error('core offline');
  }});
  const w = s.add('workers', { terminal: 't14', role: 'worker' });
  const task = desk.dispatch({ worker: w.id, task: 'Queued task' });
  const result = desk.stop({ worker: w.id });
  assert.equal(s.get('tasks', task.id).status, 'interrupted');
  assert.match(result.warning, /offline/); s.close();
});

test('cancellation during outstanding delivery cannot be changed back to running', () => {
  const { s } = fixture(); let desk; let interrupted = 0;
  desk = new Desk(s, { invoke: (target, args) => {
    if (args[0] === 'get') return { state: 'live', reported: true, status: 'idle', foreground: { name: 'codex.exe' } };
    if (args[0] === 'send') desk.stop({ worker: w.id });
    if (args[0] === 'interrupt') interrupted++;
    return { sent: true };
  }});
  const w = s.add('workers', { terminal: 't15', role: 'worker' });
  const task = desk.dispatch({ worker: w.id, task: 'Task with delayed delivery' });
  assert.equal(task.status, 'interrupted');
  assert.ok(interrupted >= 1); desk.pump();
  assert.equal(s.get('tasks', task.id).status, 'interrupted'); s.close();
});

test('the real wrapped hc status shape waits for native permission, then delivers at idle', () => {
  const { s } = fixture(); let status = 'blocked'; let sends = 0;
  const desk = new Desk(s, { invoke: (target, args) => {
    if (args[0] === 'get') return {
      state: 'live', reported: true,
      status: { app: 'claude-code', state: status, kind: status === 'blocked' ? 'permission' : undefined },
      foreground: { name: 'node.exe', argv: [process.execPath, path.join(root, 'scripts', 'agent.mjs'), 'claude', 'worker', w.id] },
    };
    if (args[0] === 'send') sends++; return { started: null, status: null, turn: 0 };
  }});
  const w = s.add('workers', { terminal: 't16', role: 'worker', provider: 'claude' });
  const task = desk.dispatch({ worker: w.id, task: 'Protocol contract fixture' });
  assert.equal(task.status, 'queued'); assert.equal(sends, 0);
  status = 'idle'; desk.pump();
  assert.equal(s.get('tasks', task.id).status, 'running'); assert.equal(sends, 1); s.close();
});

test('Kanban queue includes scope, runs once, and completion updates the public worker report', () => {
  const { s, desk, calls } = fixture();
  const p = s.add('projects', { name: 'Test' });
  const w = s.add('workers', { project: p.id, role: 'worker', terminal: 't17' });
  const t = new Tracker(s).createTask({ project: p.id, title: 'Build login', description: 'Preserve access rules and run tests' });
  desk.queueTask({ task: t.id, worker: w.id });
  assert.match(calls.find(c => c.args[0] === 'send').args.at(-1), /task-info/);
  assert.equal(s.get('tasks',t.id).description,'Preserve access rules and run tests');
  assert.throws(() => desk.queueTask({ task: t.id, worker: w.id }));
  assert.equal(calls.filter(c => c.args[0] === 'send').length, 1);
  desk.finish({ task: t.id, summary: 'Done; checks passed' }, 'completed');
  assert.equal(s.get('workers', w.id).report, 'Done; checks passed');
  assert.equal(s.get('tasks', t.id).stage, 'done');
  assert.ok(s.list('events').some(e => e.type === 'task.status' && e.fields.status === 'completed'));
  s.close();
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, cpSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { DeskStore } from '../scripts/store.mjs';
import { Desk } from '../scripts/workflow.mjs';
import { WorkspaceProfiles } from '../scripts/profiles.mjs';
import { profilePaths, readProfiles, selectedProfile } from '../scripts/profile-paths.mjs';
import { portableProfile, validatePortable } from '../scripts/profile-portable.mjs';
import { SessionRestorer } from '../scripts/restore-session.mjs';
import { Tracker } from '../scripts/tracking.mjs';
import { root as sourceRoot } from '../scripts/environment.mjs';

const git=(cwd,args)=>execFileSync('git',args,{cwd,encoding:'utf8',windowsHide:true,stdio:'pipe'}).trim();
function fixture(){
  const root=mkdtempSync(path.join(os.tmpdir(),'desk profiles '));
  for(const folder of ['config/mods/desk','config/themes','config/layouts','data'])mkdirSync(path.join(root,folder),{recursive:true});
  writeFileSync(path.join(root,'config/mods/desk/main.js'),'export default {};');
  cpSync(path.join(sourceRoot,'config/mods/desk/project-fields.js'),path.join(root,'config/mods/desk/project-fields.js'));
  cpSync(path.join(sourceRoot,'config/mods/desk/team-options.js'),path.join(root,'config/mods/desk/team-options.js'));
  writeFileSync(path.join(root,'config/layouts/agent-desk.json'),'{"children":[]}');writeFileSync(path.join(root,'config/layouts/agent-desk.svg'),'<svg/>');
  const repo=path.join(root,'source-repo');mkdirSync(repo);git(repo,['init','-b','main']);git(repo,['config','user.name','Fixture']);git(repo,['config','user.email','fixture@local.invalid']);git(repo,['config','commit.gpgSign','false']);
  writeFileSync(path.join(repo,'code.txt'),'original source\n');git(repo,['add','.']);git(repo,['commit','-m','initial']);git(repo,['remote','add','origin','https://fixture-embedded-credential@github.com/example/app.git']);
  const store=new DeskStore(path.join(root,'data/desk.sqlite'));
  const group=store.add('groups',{name:'Workspace',order:0}),project=store.add('projects',{name:'App',path:repo,group:group.id});
  const worker=store.add('workers',{name:'Worker',provider:'codex',role:'worker',project:project.id,cwd:repo,terminal:'t1',status:'working',report:'Public checkpoint',thinking:'private-fixture-value'});
  store.add('tasks',{project:project.id,worker:worker.id,title:'Finish task',description:'Public task scope',status:'running',stage:'doing'});
  store.add('decisions',{to:'t1',question:'Continue?',choices:['yes','no'],status:'pending'});
  store.add('sessionHistory',{name:'Old session',provider:'gemini',role:'worker',project:project.id,archived:true,sessionDeleted:true,archivedAt:'2026-12-30T10:00:00Z'});
  writeFileSync(path.join(root,'data/connections.json'),'{"never-export":"fixture-vault-value"}');
  const desk=new Desk(store,{invoke(){throw Error('No real native action allowed');}}),profiles=new WorkspaceProfiles(root,{store,desk});
  return {root,repo,store,project,worker,profiles};
}
test('profile export includes session metadata and public history while excluding credentials, paths and execution handles',()=>{
  const f=fixture();try{
    const result=f.profiles.export({directory:f.root}),raw=readFileSync(result.file,'utf8'),payload=JSON.parse(raw);
    assert.equal(result.sessions,2);assert.equal(result.projects,1);
    for(const secret of ['fixture-vault-value','fixture-embedded-credential','private-fixture-value','"terminal"','"cwd"','"path"'])assert.ok(!raw.includes(secret));
    assert.ok(raw.includes('Public checkpoint'));assert.ok(raw.includes('Public task scope'));
    assert.equal(payload.records.projects[0].remote,'https://github.com/example/app.git');assert.equal(payload.records.workers[0].head,git(f.repo,['rev-parse','HEAD']));
    assert.equal(payload.records.decisions[0].worker,f.worker.id);assert.equal(payload.records.events.length,f.store.list('events').length);
  }finally{f.store.close();}
});
test('import creates a separate profile, remaps matching repos and keeps running work paused',()=>{
  const f=fixture();try{
    const before=f.store.list('workers'),file=f.profiles.export({directory:f.root}).file;
    const row=f.profiles.import({file,name:'Laptop two',baseFolder:f.root}),paths=profilePaths(f.root,row.id),imported=new DeskStore(path.join(paths.data,'desk.sqlite'));
    try{
      assert.equal(imported.get('projects',f.project.id).needsSetup,false);
      const worker=imported.get('workers',f.worker.id);assert.equal(worker.terminal,null);assert.equal(worker.cwd,null);assert.equal(worker.needsRestore,true);
      assert.equal(imported.list('tasks')[0].status,'backlog');assert.equal(imported.list('decisions')[0].status,'interrupted');
      assert.equal(new Tracker(imported).worker({worker:f.worker.id}).decisions.length,1);
      assert.equal(existsSync(path.join(paths.data,'connections.json')),false);assert.deepEqual(f.store.list('workers'),before);
      assert.notEqual(paths.config,profilePaths(f.root).config);assert.notEqual(paths.session,profilePaths(f.root).session);
    }finally{imported.close();}
  }finally{f.store.close();}
});

test('portable profiles preserve team ownership and messages but never replay pending deliveries',()=>{
  const f=fixture();try{
    const parent=f.store.add('workers',{name:'Lead',role:'coordinator',provider:'claude',project:f.project.id,autoDelegate:true});f.store.update('workers',f.worker.id,{coordinator:parent.id});
    f.store.add('messages',{from:f.worker.id,to:parent.id,text:'Public result',status:'queued'});
    f.store.update('tasks',f.store.list('tasks')[0].id,{status:'awaiting_submit'});
    const row=f.profiles.import({file:f.profiles.export({directory:f.root}).file,name:'Team copy'}),paths=profilePaths(f.root,row.id),store=new DeskStore(path.join(paths.data,'desk.sqlite'));
    try{assert.equal(store.get('workers',f.worker.id).coordinator,parent.id);assert.equal(store.get('workers',parent.id).autoDelegate,undefined);assert.equal(store.list('messages')[0].status,'interrupted');assert.equal(store.list('tasks')[0].status,'backlog');}finally{store.close();}
  }finally{f.store.close();}
});
test('profiles switch only after the target launcher succeeds and legacy processes stay pinned to Default',async()=>{
  const f=fixture();try{
    const row=f.profiles.create({name:'Personal'}),calls=[];f.profiles.launch=async id=>calls.push(id);
    await f.profiles.activate({id:row.id});assert.deepEqual(calls,[row.id]);assert.equal(readProfiles(f.root).active,row.id);
    assert.equal(selectedProfile(f.root,{}),'default');assert.equal(selectedProfile(f.root,{AGENT_DESK_PROFILE:row.id}),row.id);
    const other=f.profiles.create({name:'Other'});f.profiles.launch=async()=>{throw Error('fixture launch failure');};
    await assert.rejects(()=>f.profiles.activate({id:other.id}),/failure/);assert.equal(readProfiles(f.root).active,row.id);
    assert.throws(()=>f.profiles.create({name:'PERSONAL'}),/already exists/);assert.throws(()=>profilePaths(f.root,'../escape'));
  }finally{f.store.close();}
});
test('profile validation refuses traversal folders, invalid remotes, executable config and dangling session links',()=>{
  const f=fixture();try{
    const original=portableProfile(f.store,'Export');
    for(const mutate of [p=>p.records.projects[0].folderName='../outside',p=>p.records.projects[0].remote='ext::run-something',p=>p.records.workers[0].project='missing']){
      const payload=structuredClone(original);mutate(payload);assert.throws(()=>validatePortable(payload));
    }
    const payload=structuredClone(original);payload.credentials={token:'fixture-token'};payload.preferences={command:'malicious-command',appearance:'light'};
    const clean=validatePortable(payload);assert.equal(clean.credentials,undefined);assert.equal(clean.preferences.command,undefined);
  }finally{f.store.close();}
});
test('restoring an imported session creates a local worktree and preserves its identity without replaying tasks',()=>{
  const f=fixture();try{
    const row=f.profiles.import({file:f.profiles.export({directory:f.root}).file,name:'Restore',baseFolder:f.root}),paths=profilePaths(f.root,row.id),store=new DeskStore(path.join(paths.data,'desk.sqlite')),calls=[];
    try{
      const restore=new SessionRestorer(store,{worktrees:paths.worktrees,invoke:(target,args)=>{calls.push({target,args});return {terminal:'t99',space:'s99',tab:'tab99'};}});
      const result=restore.restore({worker:f.worker.id});assert.equal(result.id,f.worker.id);assert.equal(result.needsRestore,false);assert.equal(result.terminal,'t99');
      assert.equal(git(result.cwd,['rev-parse','HEAD']),git(f.repo,['rev-parse','HEAD']));assert.equal(calls.length,1);assert.equal(store.list('tasks')[0].status,'backlog');
    }finally{store.close();}
  }finally{f.store.close();}
});
test('unavailable source commits require an explicit current-HEAD restore choice',()=>{
  const f=fixture();try{
    const row=f.profiles.import({file:f.profiles.export({directory:f.root}).file,name:'Missing ref',baseFolder:f.root}),paths=profilePaths(f.root,row.id),store=new DeskStore(path.join(paths.data,'desk.sqlite'));let calls=0;
    try{
      store.update('workers',f.worker.id,{head:'f'.repeat(40)});
      const restore=new SessionRestorer(store,{worktrees:paths.worktrees,invoke:()=>{calls++;return {terminal:'t99'};}});
      assert.throws(()=>restore.restore({worker:f.worker.id}),/unavailable/);assert.equal(calls,0);
      restore.restore({worker:f.worker.id,useProjectHead:true});assert.equal(calls,1);
    }finally{store.close();}
  }finally{f.store.close();}
});
test('real CLI invocations keep each profile database isolated after switching',async()=>{
  const f=fixture();try{
    cpSync(path.join(sourceRoot,'scripts'),path.join(f.root,'scripts'),{recursive:true});writeFileSync(path.join(f.root,'package.json'),'{"type":"module"}');
    const row=f.profiles.create({name:'Empty workspace'});f.profiles.launch=async()=>{};await f.profiles.activate({id:row.id});
    for(const [id,count]of [['default',1],[row.id,0]]){
      const result=spawnSync(process.execPath,[path.join(f.root,'scripts/desk.mjs'),'snapshot'],{env:{...process.env,AGENT_DESK_PROFILE:id},encoding:'utf8',windowsHide:true,timeout:10000});
      assert.equal(result.status,0,result.stderr);const data=JSON.parse(result.stdout);assert.equal(data.profile.id,id);assert.equal(data.projects.length,count);
    }
  }finally{f.store.close();}
});

test('profile API helper pins its collection database to that profile',()=>{
  const f=fixture();try{
    cpSync(path.join(sourceRoot,'scripts'),path.join(f.root,'scripts'),{recursive:true});writeFileSync(path.join(f.root,'package.json'),'{"type":"module"}');
    const row=f.profiles.create({name:'API workspace'}),paths=profilePaths(f.root,row.id),file=path.join(paths.config,'data','pending-http-profile-fixture.json');
    writeFileSync(file,JSON.stringify({operation:'list',scope:'project:fixture'}));
    const result=spawnSync(process.execPath,[path.join(paths.home,'scripts','http-client-cli.mjs'),'@'+file],{env:{...process.env,AGENT_DESK_PROFILE:'default'},encoding:'utf8',windowsHide:true,timeout:10000});
    assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).environments.length,2);assert.equal(existsSync(file),false);assert.equal(existsSync(path.join(paths.data,'api-client.sqlite')),true);assert.equal(existsSync(path.join(f.root,'data','api-client.sqlite')),false);
  }finally{f.store.close();}
});

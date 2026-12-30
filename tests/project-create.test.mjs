import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { DeskStore } from '../scripts/store.mjs';
import { Desk } from '../scripts/workflow.mjs';
import { NewProjects } from '../scripts/project-create.mjs';
import { createWorktree } from '../scripts/git.mjs';
import { projectRemote } from '../config/mods/desk/project-fields.js';

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding:'utf8', windowsHide:true, stdio:'pipe' }).trim();
function fixture(options = {}) {
  const baseFolder=mkdtempSync(path.join(os.tmpdir(),'desk new project & '));
  const store=new DeskStore(path.join(baseFolder,'state.sqlite'));
  const desk=new Desk(store,{invoke(){throw Error('Project setup must not start an agent');}});
  const service=new NewProjects(store,{desk,...options});
  return {baseFolder,store,service};
}
function localClone(empty = false) {
  const base=mkdtempSync(path.join(os.tmpdir(),'desk clone fixture ')),source=path.join(base,'source'),bare=path.join(base,'remote.git');mkdirSync(source);
  git(source,['init','-b','main']);git(source,['config','user.name','Fixture']);git(source,['config','user.email','fixture@local.invalid']);git(source,['config','commit.gpgSign','false']);
  if(!empty){writeFileSync(path.join(source,'hello.txt'),'original remote content\n');git(source,['add','.']);git(source,['commit','-m','Remote initial']);}
  git(base,['clone','--bare','--',source,bare]);
  const calls=[];
  const runGit=(command,args,options)=>{
    calls.push({args,env:options.env});
    const index=args.indexOf('clone');if(index<0)return spawnSync(command,args,options);
    const changed=args.slice(),urlIndex=index+2,url=changed[urlIndex];changed[urlIndex]=bare;
    const result=spawnSync(command,changed,options);
    if(result.status===0)git(changed.at(-1),['remote','set-url','origin',url]);
    return result;
  };
  return {runGit,calls,bare};
}

test('scratch projects create a local first commit, origin and group without starting agents or pushing', () => {
  const f=fixture();const group=f.store.add('groups',{name:'Workspace'});
  try {
    const project=f.service.create({mode:'init',name:'New app & API',baseFolder:f.baseFolder,url:'https://gitlab.example.invalid/team/new.git',group:group.id});
    assert.equal(project.name,'New app & API');assert.equal(project.group,group.id);assert.equal(project.initialized,true);
    assert.equal(git(project.path,['branch','--show-current']),'main');assert.match(git(project.path,['rev-parse','HEAD']),/^[a-f0-9]{40,64}$/);
    assert.equal(git(project.path,['remote','get-url','origin']),'https://gitlab.example.invalid/team/new.git');
    assert.equal(readFileSync(path.join(project.path,'README.md'),'utf8'),'# New app & API\n');
    assert.equal(f.store.snapshot().projects.length,1);assert.equal(f.store.list('workers').length,0);
    const tree=path.join(f.baseFolder,'worker-tree');createWorktree(project.path,tree,'desk/first-worker');assert.equal(existsSync(path.join(tree,'README.md')),true);
  }finally{f.store.close();}
});

test('populated clones retain remote history and empty clones receive their first local commit', () => {
  for(const empty of [false,true]) {
    const clone=localClone(empty),f=fixture({runGit:clone.runGit});
    try{
      const project=f.service.create({mode:'clone',name:'Cloned app',baseFolder:f.baseFolder,url:'https://github.com/example/project.git'});
      assert.equal(project.initialized,empty);assert.equal(project.cloned,true);
      assert.equal(git(project.path,['log','-1','--format=%s']),empty?'Initialize project':'Remote initial');
      if(!empty)assert.equal(readFileSync(path.join(project.path,'hello.txt'),'utf8').replaceAll('\r\n','\n'),'original remote content\n');
      assert.equal(clone.calls.some(call=>call.args.includes('push')),false);
    }finally{f.store.close();}
  }
});

test('clone profile selection binds the project and keeps secrets out of argv, URLs and stored metadata', () => {
  const clone=localClone(),secret='fixture-project-token',credentials={list:()=>[{host:'gitlab.example.invalid',profile:'work'}],get(host,profile){assert.equal(host,'gitlab.example.invalid');assert.equal(profile,'work');return {provider:'gitlab',username:'fixture-user',token:secret};}};
  const f=fixture({runGit:clone.runGit,credentials});
  try {
    const project=f.service.create({mode:'clone',name:'Private app',baseFolder:f.baseFolder,url:'https://gitlab.example.invalid/team/app.git',profile:'work'});
    assert.equal(project.accountProfiles['gitlab.example.invalid'],'work');assert.ok(!JSON.stringify(project).includes(secret));
    const call=clone.calls.find(call=>call.args.includes('clone'));assert.ok(!JSON.stringify(call.args).includes(secret));
    const header=Object.entries(call.env).find(([key,value])=>key.startsWith('GIT_CONFIG_VALUE_')&&value.startsWith('Authorization: Basic '));assert.ok(header);
    assert.equal(git(project.path,['remote','get-url','origin']),'https://gitlab.example.invalid/team/app.git');
  }finally{f.store.close();}
});

test('init with a saved profile only configures origin and never decrypts credentials or contacts a server', () => {
  const calls=[],credentials={list:()=>[{host:'gitlab.example.invalid',profile:'work'}],get(){throw Error('Local init must not decrypt credentials');}};
  const f=fixture({credentials,runGit:(command,args,options)=>{calls.push(args);return spawnSync(command,args,options);}});
  try {
    const project=f.service.create({mode:'init',name:'Local only',baseFolder:f.baseFolder,url:'https://gitlab.example.invalid/team/new.git',profile:'work'});
    assert.equal(project.accountProfiles['gitlab.example.invalid'],'work');
    assert.ok(!calls.some(args=>args.some(arg=>['clone','fetch','push','ls-remote'].includes(arg))));
  }finally{f.store.close();}
});

test('a populated remote with a missing default branch is preserved for recovery without inventing history', () => {
  const clone=localClone();git(clone.bare,['symbolic-ref','HEAD','refs/heads/missing']);
  const f=fixture({runGit:clone.runGit});
  try {
    assert.throws(()=>f.service.create({mode:'clone',name:'No default branch',baseFolder:f.baseFolder,url:'https://github.com/example/project.git'}),/default branch/);
    const folder=path.join(f.baseFolder,'No default branch');assert.equal(existsSync(folder),true);assert.equal(existsSync(path.join(folder,'README.md')),false);
    assert.equal(f.store.list('projects').length,0);
  }finally{f.store.close();}
});

test('existing destinations, unsafe names, invalid remotes and missing groups are refused before folder writes', () => {
  const f=fixture();mkdirSync(path.join(f.baseFolder,'Existing'));writeFileSync(path.join(f.baseFolder,'Existing','keep.txt'),'keep');
  try {
    for(const name of ['Existing','../outside','x/y','NUL','app.','-option','.git'])assert.throws(()=>f.service.create({mode:'init',name,baseFolder:f.baseFolder}));
    for(const url of ['https://user:password@github.com/a/b.git','http://github.com/a/b','ext::command','file:///tmp/repo','https://github.com/a/b?token=secret'])assert.throws(()=>f.service.create({mode:'clone',name:'Unsafe',baseFolder:f.baseFolder,url}));
    assert.throws(()=>f.service.create({mode:'init',name:'Missing group',baseFolder:f.baseFolder,group:'missing'}));
    assert.equal(existsSync(path.join(f.baseFolder,'Unsafe')),false);assert.equal(existsSync(path.join(f.baseFolder,'Missing group')),false);
    assert.equal(readFileSync(path.join(f.baseFolder,'Existing','keep.txt'),'utf8'),'keep');assert.equal(f.store.list('projects').length,0);
  }finally{f.store.close();}
});

test('failed clones preserve the created folder and redact selected credentials from errors', () => {
  const secret='fixture-clone-secret',encoded=Buffer.from('oauth2:'+secret).toString('base64');
  const f=fixture({credentials:{get(){return {provider:'gitlab',token:secret};}},runGit(){return {status:1,stderr:'Denied '+secret+' '+encoded,stdout:''};}});
  try {
    assert.throws(()=>f.service.create({mode:'clone',name:'Failed',baseFolder:f.baseFolder,url:'https://gitlab.example.invalid/team/app.git'}),error=>!error.message.includes(secret)&&!error.message.includes(encoded)&&error.message.includes('preserved'));
    assert.equal(existsSync(path.join(f.baseFolder,'Failed')),true);assert.equal(f.store.list('projects').length,0);
  }finally{f.store.close();}
});

test('repository URL validation supports SSH and rejects tokens before the UI launches a process', () => {
  assert.equal(projectRemote('git@gitlab.example.invalid:team/app.git').https,false);
  assert.equal(projectRemote('ssh://git@gitlab.example.invalid:2222/team/app.git').host,'gitlab.example.invalid:2222');
  assert.equal(projectRemote(''),null);
});

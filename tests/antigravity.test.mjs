import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { providerCommand } from '../scripts/providers.mjs';
import { antigravityArguments } from '../scripts/antigravity.mjs';
import { nativeStatus, isProvider } from '../scripts/native-status.mjs';
import { root } from '../scripts/environment.mjs';
import { DeskStore } from '../scripts/store.mjs';
import { Desk } from '../scripts/workflow.mjs';

test('Antigravity discovery supports the official install location and configured executables', () => {
  const profile=mkdtempSync(path.join(os.tmpdir(),'desk-agy-'));
  const entry=process.platform==='win32'?path.join(profile,'AppData','Local','agy','bin','agy.exe'):path.join(profile,'.local','bin','agy');
  mkdirSync(path.dirname(entry),{recursive:true});writeFileSync(entry,'fixture');
  assert.deepEqual(providerCommand('antigravity',{ownerProfile:profile}),{command:entry,args:[]});
  assert.deepEqual(providerCommand('antigravity',{providers:{antigravity:{command:'custom-agy',args:['literal & value']}}}),{command:'custom-agy',args:['literal & value']});
});

test('Antigravity starts an isolated interactive session without bypassing permissions or overriding the model', () => {
  const args=antigravityArguments([], 'public worker instructions');
  assert.equal(args.at(-1),'public worker instructions');assert.ok(args.includes('--prompt-interactive'));assert.ok(args.includes('--no-server'));
  assert.deepEqual(JSON.parse(args[args.indexOf('--settings')+1]),{agentMode:''});
  for(const flag of ['--dangerously-skip-permissions','--remote-agent','--model','--hub','--print'])assert.ok(!args.includes(flag));
});

test('the real agent wrapper starts a configured Antigravity executable without invoking Gemini', () => {
  const fixture=mkdtempSync(path.join(os.tmpdir(),'desk-agy-wrapper-'));
  cpSync(path.join(root,'scripts'),path.join(fixture,'scripts'),{recursive:true});
  const ui=path.join(fixture,'config','mods','desk');mkdirSync(ui,{recursive:true});cpSync(path.join(root,'config','mods','desk','provider-colors.js'),path.join(ui,'provider-colors.js'));
  cpSync(path.join(root,'config','mods','desk','team-options.js'),path.join(ui,'team-options.js'));
  writeFileSync(path.join(fixture,'package.json'),'{"type":"module"}');
  const stub=path.join(fixture,'fake-agy.mjs');writeFileSync(stub,"console.log(JSON.stringify({args:process.argv.slice(2),providerHome:process.env.CODEX_HOME}));");
  mkdirSync(path.join(fixture,'config-base'));writeFileSync(path.join(fixture,'config-base','runtime.json'),JSON.stringify({ownerProfile:fixture,providers:{antigravity:{command:process.execPath,args:[stub]}}}));
  const result=spawnSync(process.execPath,[path.join(fixture,'scripts','agent.mjs'),'antigravity','worker','fixture-worker'],{cwd:fixture,encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(result.status,0,result.stderr);const payload=JSON.parse(result.stdout.trim());
  assert.ok(payload.args.includes('--prompt-interactive'));assert.match(payload.args.at(-1),/fixture-worker/);assert.ok(!payload.args.includes('--approval-mode'));
});

test('Antigravity native readiness gates queued tasks and permission prompts remain blocked', () => {
  const store=new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(),'desk-agy-queue-')),'state.sqlite'));
  let status='blocked';const sends=[];
  const record=()=>({state:'live',reported:true,status:{state:status,app:'antigravity-cli'},foreground:{name:'node.exe',argv:[process.execPath,path.join(root,'scripts','agent.mjs'),'antigravity','worker','w1']}});
  const desk=new Desk(store,{invoke:(_target,args)=>{if(args[0]==='get')return record();if(args[0]==='send'){sends.push(args);return {sent:true};}throw Error('Unexpected command');}});
  try {
    store.put('projects','p1',{name:'Project'});store.put('workers','w1',{provider:'antigravity',role:'worker',project:'p1',terminal:'t1'});
    assert.equal(nativeStatus(record()),'blocked');assert.equal(isProvider(record()),true);
    const task=desk.dispatch({worker:'w1',task:'Assigned public task'});assert.equal(task.status,'queued');assert.equal(sends.length,0);
    status='idle';desk.pump();assert.equal(sends.length,1);assert.equal(store.get('tasks',task.id).status,'running');desk.pump();assert.equal(sends.length,1);
    const wrong=record();wrong.status.app='codex';assert.equal(isProvider(wrong),false);
  }finally{store.close();}
});

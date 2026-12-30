import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {DeskStore} from '../scripts/store.mjs';
import {ResponseCenter} from '../scripts/response-center.mjs';
import {ProviderPermissions,codexPermissionArguments} from '../scripts/provider-permissions.mjs';
function fixture(){
  const store=new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(),'desk-response-')),'desk.sqlite'));
  const worker=store.add('workers',{name:'Waiting agent',provider:'codex',terminal:'t1'});
  const calls=[];let screen='Would you like to run this command?\n› Yes\nNo';
  let state={state:'live',reported:true,status:'blocked',turn:3,foreground:{name:'codex.exe'}};
  const invoke=(_target,args)=>{calls.push(args);if(args[0]==='get')return state;if(args[0]==='read')return {text:screen};if(args[0]==='keys')return {};throw Error('Unexpected command');};
  return {store,worker,calls,center:new ResponseCenter(store,{invoke,actorTerminal:''}),setScreen:text=>screen=text,setState:patch=>state={...state,...patch}};
}
test('a reviewed native dialog receives one explicit key without focusing or changing another agent',()=>{
  const f=fixture();try{
    const info=f.center.inspect({worker:f.worker.id});assert.ok(info.screen.includes('Would you'));assert.equal(f.calls.some(args=>args[0]==='keys'),false);
    assert.deepEqual(f.center.key({worker:f.worker.id,key:'enter',expected:info.version}),{sent:true,worker:f.worker.id});
    assert.deepEqual(f.calls.filter(args=>args[0]==='keys'),[['keys','t1','enter']]);
    assert.ok(f.calls.filter(args=>args[0]==='read').every(args=>args.includes('--lines')&&args.at(-1)==='0'));
  }finally{f.store.close();}
});
test('changed dialogs, started agents, shells and agent-originated permission responses are rejected',()=>{
  for(const reason of ['changed','working','shell','actor','archived','key']){
    const f=fixture();try{
      const info=f.center.inspect({worker:f.worker.id});
      if(reason==='changed')f.setScreen('Different command');
      if(reason==='working')f.setState({status:'working'});
      if(reason==='shell')f.setState({foreground:{name:'powershell.exe'}});
      if(reason==='actor')f.center.actorTerminal='t2';
      if(reason==='archived')f.store.update('workers',f.worker.id,{archived:true});
      assert.throws(()=>f.center.key({worker:f.worker.id,key:reason==='key'?'ctrl+c':'enter',expected:info.version}));
      assert.equal(f.calls.filter(args=>args[0]==='keys').length,0);
    }finally{f.store.close();}
  }
});
test('permission defaults require dashboard selection and do not rewrite existing workers',()=>{
  const f=fixture();try{
    const settings=new ProviderPermissions(f.store,{actorTerminal:''});assert.deepEqual(settings.get(),{codex:'ask'});
    settings.save({codex:'full-access'});assert.deepEqual(settings.get(),{codex:'full-access'});assert.equal(f.store.get('workers',f.worker.id).codexPermission,undefined);
    assert.deepEqual(codexPermissionArguments(settings.get().codex),['-s','danger-full-access','-a','never']);
    assert.deepEqual(codexPermissionArguments(undefined),['-s','workspace-write','-a','on-request']);
    assert.throws(()=>new ProviderPermissions(f.store,{actorTerminal:'t1'}).save({codex:'ask'}),/dashboard/);
    assert.throws(()=>settings.save({codex:'typo'}));
  }finally{f.store.close();}
});

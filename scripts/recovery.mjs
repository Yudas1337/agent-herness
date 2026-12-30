import path from 'node:path';
import {existsSync} from 'node:fs';
import os from 'node:os';
import {root} from './environment.mjs';
import {pathKey,shellKind,shellCommand} from './platform.mjs';
import {nativeStatus,isProvider} from './native-status.mjs';
import {sessionTabName} from './ui-language.mjs';
import {ProviderPermissions} from './provider-permissions.mjs';

const uuid=value=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value||'');
const active=task=>['assigned','sending','awaiting_submit','running'].includes(task.status);
export function codexResumeArguments(worker){
  const sameFolder=worker?.cwd&&worker.providerSessionCwd&&pathKey(worker.cwd)===pathKey(worker.providerSessionCwd);
  return (worker?.resumeRequested||sameFolder)&&uuid(worker.providerSessionId)?['resume',worker.providerSessionId]:[];
}
export function disconnectTasks(store,worker){
  if(worker.status==='starting'&&Date.now()-Date.parse(worker.launchStartedAt||'')<60000)return;
  for(const task of store.list('tasks').filter(t=>t.worker===worker.id&&active(t)))store.updateTaskIf(task.id,task.status,{status:'interrupted',interruptedBy:'disconnect',previousStatus:task.status,summary:'Agent disconnected. Saved task can be continued by the coordinator after session recovery.'});
}
export class SessionRecovery {
  constructor(store,{invoke,actorTerminal=process.env.HC_TERMINAL_ID,bootAt=Date.now()-os.uptime()*1000}={}){this.store=store;this.invoke=invoke;this.actorTerminal=actorTerminal;this.bootAt=bootAt;}
  recordBoot(){
    return this.store.write(()=>{
      const previous=Number(this.store.db.prepare("SELECT value FROM desk_meta WHERE key='recovery-boot-at'").get()?.value);
      const changed=Number.isFinite(previous)&&previous>0&&Math.abs(previous-this.bootAt)>10000;
      if(changed)for(const worker of this.store.list('workers').filter(w=>!w.archived)){
        disconnectTasks(this.store,{...worker,status:'offline'});
        this.store.update('workers',worker.id,{status:'offline',recoveryPid:null,launchPid:null,launchStartedAt:null});
      }
      this.store.db.prepare("INSERT INTO desk_meta(key,value) VALUES('recovery-boot-at',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(String(this.bootAt));
      return {rebootDetected:changed};
    });
  }
  restore(id){
    let worker=this.store.get('workers',id);
    if(worker.archived||worker.archiving||worker.needsRestore)throw Error('Session is archived, closing or imported');
    const project=this.store.get('projects',worker.project);
    if(project.archived||project.removing||project.needsSetup||!worker.cwd||!existsSync(worker.cwd))throw Error('The original worktree is unavailable. Reconnect it before resuming.');
    // A successful listing distinguishes a missing terminal from an unreachable core.
    const list=this.invoke('hc',['ls','--all']);if(!Array.isArray(list.terminals))throw Error('Could not inspect existing sessions');
    let state=list.terminals.find(t=>t.address===worker.terminal);
    if(state)state=this.invoke('hc',['get',worker.terminal]);
    if(isProvider(state))return {worker,restarted:false,status:nativeStatus(state)};
    if(worker.status==='starting'&&Date.now()-Date.parse(worker.launchStartedAt||'')<60000)return {worker,restarted:false,status:'starting'};
    if(state?.state==='live'&&(!shellKind(state.foreground?.name)||state.status))throw Error('The existing terminal is busy or unrecognized; it was left untouched');
    if(worker.provider!=='codex'||!uuid(worker.providerSessionId)||!worker.providerSessionCwd||pathKey(worker.providerSessionCwd)!==pathKey(worker.cwd))throw Error('An exact saved Codex session is required for conversation recovery');
    this.store.write(()=>{
      const current=this.store.get('workers',id);
      if(current.recoveryPid){try{process.kill(current.recoveryPid,0);throw Error('Session recovery is already in progress');}catch(error){if(error.code!=='ESRCH')throw error;}}
      worker=this.store.update('workers',id,{recoveryPid:process.pid,resumeRequested:true,codexPermission:new ProviderPermissions(this.store).get().codex,status:'starting',launchPid:process.pid,launchStartedAt:new Date().toISOString()});
    });
    try{
      const argv=[process.execPath,path.join(root,'scripts','agent.mjs'),worker.provider,worker.role||'worker',worker.id];
      let reply;
      if(state?.state==='live'){
        this.invoke('hc',['send',worker.terminal,shellCommand(state.foreground.name,argv)]);
        reply={terminal:worker.terminal,space:worker.space,tab:worker.tab};
      }else reply=this.invoke('app',['do','space.new',JSON.stringify({name:worker.name,folder:worker.cwd,tab:sessionTabName(worker.role),argv,focus:false})]);
      if(!/^t[a-z0-9]+$/.test(reply.terminal||''))throw Error('Session recovery was not confirmed');
      return this.store.write(()=>{
        if(reply.terminal!==worker.terminal)for(const q of this.store.list('decisions').filter(q=>q.status==='pending'&&q.to===worker.terminal))this.store.update('decisions',q.id,{to:reply.terminal});
        const result=this.store.update('workers',id,{terminal:reply.terminal,space:reply.space,tab:reply.tab,recoveryPid:null,error:null,recoveredAt:new Date().toISOString()});
        return {worker:result,restarted:true,status:'starting'};
      });
    }catch(error){this.store.update('workers',id,{status:'error',recoveryPid:null,error:error.message});throw error;}
  }
  startup(){
    if(this.actorTerminal)throw Error('Startup recovery can only be requested from the dashboard');
    this.recordBoot();
    const results=[];
    for(const worker of this.store.list('workers').filter(w=>w.role==='coordinator'&&!w.archived&&!w.needsRestore&&w.providerSessionId)){
      try{results.push({id:worker.id,...this.restore(worker.id)});}catch(error){results.push({id:worker.id,error:error.message});}
    }
    return results;
  }
  team(p){
    const lead=this.store.get('workers',p.coordinator||this.store.list('workers').find(w=>w.terminal===this.actorTerminal)?.id);
    if(lead.role!=='coordinator'||lead.archived||this.actorTerminal&&lead.terminal!==this.actorTerminal)throw Error('Choose your own active coordinator');
    const results=[];
    for(const worker of this.store.list('workers').filter(w=>w.coordinator===lead.id&&!w.archived&&!w.needsRestore)){
      try{
        const result=this.restore(worker.id),tasks=[];
        for(const task of this.store.list('tasks').filter(t=>t.worker===worker.id&&(t.status==='interrupted'&&t.interruptedBy==='disconnect'||result.restarted&&active(t)))){
          // Continue the same task ID; completed, cancelled and failed tasks stay untouched.
          const status=result.status==='working'?'running':'queued';
          this.store.updateTaskIf(task.id,task.status,{status,stage:status==='running'?'doing':'ready',resumeCount:(task.resumeCount||0)+1,submitAttempted:false,sendTurn:null,interruptedBy:null});tasks.push(task.id);
        }
        results.push({worker:worker.id,restarted:result.restarted,tasks});
      }catch(error){results.push({worker:worker.id,error:error.message});}
    }
    const failed=results.filter(row=>row.error).length;
    return {coordinator:lead.id,results,...(failed?{warning:`${failed} session(s) could not be resumed. Inspect the recovery results before assigning replacement work.`}:{})};
  }
}

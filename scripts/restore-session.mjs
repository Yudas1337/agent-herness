import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { root, worktreeDir } from './environment.mjs';
import { inspectRepo, createWorktree } from './git.mjs';
import { gitCommand } from './git-command.mjs';
import { pathKey } from './platform.mjs';
import {sessionTabName} from './ui-language.mjs';
export class SessionRestorer {
  constructor(store,{invoke,worktrees=worktreeDir}={}){this.store=store;this.invoke=invoke;this.worktrees=worktrees;}
  restore(p){
    if(p.useProjectHead!==undefined&&typeof p.useProjectHead!=='boolean')throw Error('Invalid restore choice');
    const worker=this.store.get('workers',p.worker);if(!worker.needsRestore||worker.archived)throw Error('This session does not need restoration');
    const project=this.store.get('projects',worker.project);if(project.needsSetup||!project.path||project.archived)throw Error('Connect or clone this project before restoring its session');
    if(this.store.list('tasks').some(task=>task.worker===worker.id&&['queued','sending','assigned','awaiting_submit','running'].includes(task.status)))throw Error('Resolve active tasks before restoring this session');
    const repo=inspectRepo(project.path);
    const git=args=>spawnSync(gitCommand(),['-c','core.fsmonitor=false','-C',repo.path,...args],{encoding:'utf8',windowsHide:true,timeout:10000,stdio:['ignore','pipe','pipe']});
    let reference='HEAD';
    if(!p.useProjectHead){
      if(worker.head){if(!/^[a-f0-9]{40,64}$/i.test(worker.head)||git(['cat-file','-e',worker.head+'^{commit}']).status!==0)throw Error('Saved session commit is unavailable. Fetch its branch or explicitly use the current project HEAD.');reference=worker.head;}
      else if(worker.branch){const candidate='refs/remotes/origin/'+worker.branch;if(git(['check-ref-format',candidate]).status!==0||git(['rev-parse','--verify',candidate+'^{commit}']).status!==0)throw Error('Saved session branch is unavailable. Fetch it or explicitly use the current project HEAD.');reference=candidate;}
    }
    this.store.write(()=>{const current=this.store.get('workers',worker.id);if(current.restorePid){try{process.kill(current.restorePid,0);throw Error('Session restoration is already in progress');}catch(error){if(error.code!=='ESRCH')throw error;}}this.store.update('workers',worker.id,{restorePid:process.pid,status:'starting',launchPid:process.pid,launchStartedAt:new Date().toISOString()});});
    let cwd=worker.cwd;
    try{
      const reuse=worker.restorePrepared&&cwd&&existsSync(cwd)&&pathKey(path.dirname(cwd))===pathKey(this.worktrees)&&git(['worktree','list','--porcelain','-z']).stdout.split('\0').some(row=>row.startsWith('worktree ')&&pathKey(row.slice(9))===pathKey(cwd));
      if(!reuse){const suffix=randomUUID().slice(0,8);cwd=path.join(this.worktrees,suffix);createWorktree(repo.path,cwd,'desk/restore-'+suffix,reference);}
      this.store.update('workers',worker.id,{cwd,restorePrepared:true,restoredFromProfile:true});
      const reply=this.invoke('app',['do','space.new',JSON.stringify({name:worker.name,folder:cwd,tab:sessionTabName(worker.role),argv:[process.execPath,path.join(root,'scripts','agent.mjs'),worker.provider,worker.role||'worker',worker.id],focus:true})]);
      if(!/^t[a-z0-9]+$/.test(reply.terminal||''))throw Error('Native session start was not confirmed');
      return this.store.update('workers',worker.id,{terminal:reply.terminal,space:reply.space,tab:reply.tab,status:'ready',observed:'offline',needsRestore:false,imported:false,restorePid:null,error:null});
    }catch(error){this.store.update('workers',worker.id,{status:'error',restorePid:null,error:error.message});throw error;}
  }
}

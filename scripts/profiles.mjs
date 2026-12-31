import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, openSync, closeSync, existsSync, statSync, readdirSync, copyFileSync, realpathSync } from 'node:fs';
import { DeskStore } from './store.mjs';
import { readProfiles, profilePaths, profileID } from './profile-paths.mjs';
import { portableProfile, validatePortable, importRecords } from './profile-portable.mjs';
import { inspectRepo } from './git.mjs';
import { parseRemote } from './forge.mjs';
import { NewProjects } from './project-create.mjs';
import { spawnSync } from 'node:child_process';
import { gitCommand } from './git-command.mjs';
import { pathKey } from './platform.mjs';

function nameOf(value) { if(typeof value!=='string'||!value.trim()||value.trim().length>80||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter a profile name (1-80 characters)');return value.trim(); }
function modifyRegistry(root, mutate) {
  const data=path.join(root,'data');mkdirSync(data,{recursive:true});const lock=path.join(data,'profiles.lock');let fd;
  try{fd=openSync(lock,'wx',0o600);}catch(error){
    if(error.code!=='EEXIST')throw error;
    let alive=true;try{const pid=Number(readFileSync(lock,'utf8'));if(Number.isInteger(pid)&&pid>0){try{process.kill(pid,0);}catch(e){alive=e.code!=='ESRCH';}}}catch{}
    if(alive)throw Error('Another profile operation is in progress; retry shortly');
    unlinkSync(lock);fd=openSync(lock,'wx',0o600);
  }
  try{
    writeFileSync(fd,String(process.pid));const registry=readProfiles(root),result=mutate(registry);
    const temporary=path.join(data,'profiles-'+randomUUID()+'.tmp');writeFileSync(temporary,JSON.stringify(registry),{mode:0o600,flag:'wx'});renameSync(temporary,path.join(data,'profiles.json'));return result;
  }finally{closeSync(fd);unlinkSync(lock);}
}
function copyCode(source,target){
  mkdirSync(target,{recursive:true});
  for(const entry of readdirSync(source,{withFileTypes:true})){
    const from=path.join(source,entry.name),to=path.join(target,entry.name);
    if(entry.isDirectory())copyCode(from,to);else if(/\.(?:js|json|svg)$/.test(entry.name)&&!['jsconfig.json'].includes(entry.name))copyFileSync(from,to);
  }
}
export function prepareProfile(root,id,preferences={}) {
  const paths=profilePaths(root,id);for(const folder of [paths.data,paths.config,paths.configBase,paths.worktrees,path.join(paths.config,'data')])mkdirSync(folder,{recursive:true});
  if(id==='default')return paths;
  copyCode(path.join(root,'config','mods','desk'),path.join(paths.config,'mods','desk'));
  copyCode(path.join(root,'config','themes'),path.join(paths.config,'themes'));
  mkdirSync(path.join(paths.config,'layouts'),{recursive:true});
  copyFileSync(path.join(root,'config','layouts','agent-desk.svg'),path.join(paths.config,'layouts','agent-desk.svg'));
  const layoutFile=path.join(paths.config,'layouts','agent-desk.json');let oldLayout={};try{oldLayout=JSON.parse(readFileSync(layoutFile,'utf8'));}catch{}
  const layout=JSON.parse(readFileSync(path.join(root,'config','layouts','agent-desk.json'),'utf8'));
  for(const key of ['colors','window_blur'])if(Object.hasOwn(oldLayout,key))layout[key]=oldLayout[key];
  writeFileSync(layoutFile,JSON.stringify(layout));
  const settings=path.join(paths.config,'settings.json'),shared=path.join(paths.config,'shared.json');
  const {locale,...appearance}=preferences;
  if(!existsSync(settings))writeFileSync(settings,JSON.stringify({appearance:'dark',theme_dark:'agent-desk-charcoal-lime',telemetry:false,updates:'off',...appearance}));
  if(!existsSync(shared))writeFileSync(shared,JSON.stringify({layout:'agent-desk','frame.welcomed':'skipped','desk.locale':preferences.locale||'en'}));
  const scripts=path.join(paths.home,'scripts');mkdirSync(scripts,{recursive:true});
  writeFileSync(path.join(scripts,'desk.mjs'),'process.env.AGENT_DESK_PROFILE='+JSON.stringify(id)+';\nawait import('+JSON.stringify(pathToFileURL(path.join(root,'scripts','desk.mjs')).href)+');\n');
  writeFileSync(path.join(scripts,'http-client-cli.mjs'),'process.env.AGENT_DESK_PROFILE='+JSON.stringify(id)+';\nawait import('+JSON.stringify(pathToFileURL(path.join(root,'scripts','http-client-cli.mjs')).href)+');\n');
  return paths;
}
function remoteAt(cwd) {
  const r=spawnSync(gitCommand(),['-C',cwd,'remote','get-url','origin'],{encoding:'utf8',windowsHide:true,timeout:5000});
  return r.status===0?r.stdout.trim():'';
}
function sameRemote(a,b){try{const x=parseRemote(a),y=parseRemote(b);return x.host===y.host&&x.repoPath===y.repoPath;}catch{return false;}}
export class WorkspaceProfiles {
  constructor(root,{current='default',store,desk,credentials,launch}={}){this.root=root;this.current=current;this.store=store;this.desk=desk;this.credentials=credentials;this.launch=launch;}
  list(){return readProfiles(this.root).profiles.map(row=>({...row,current:row.id===this.current}));}
  info(){return this.list().find(row=>row.current)||{id:this.current,name:'Default'};}
  create(p){
    const name=nameOf(p.name);
    return modifyRegistry(this.root,registry=>{
      if(registry.profiles.some(row=>row.name.toLowerCase()===name.toLowerCase()))throw Error('A profile with that name already exists');
      const row={id:randomUUID(),name,created:new Date().toISOString()};const paths=prepareProfile(this.root,row.id);new DeskStore(path.join(paths.data,'desk.sqlite')).close();registry.profiles.push(row);return row;
    });
  }
  async activate(p){
    const id=profileID(p.id);if(!this.list().some(row=>row.id===id))throw Error('Profile not found');if(id===this.current)return {id,switched:false};
    prepareProfile(this.root,id);if(!this.launch)throw Error('Profile launcher is unavailable');await this.launch(id);
    modifyRegistry(this.root,registry=>{registry.active=id;});return {id,switched:true};
  }
  export(p){
    const directory=realpathSync(p.directory);if(!statSync(directory).isDirectory())throw Error('Choose an export folder');
    const config=profilePaths(this.root,this.current).config;let settings={},shared={};
    try{settings=JSON.parse(readFileSync(path.join(config,'settings.json'),'utf8'));}catch{}
    try{shared=JSON.parse(readFileSync(path.join(config,'shared.json'),'utf8'));}catch{}
    const payload=portableProfile(this.store,this.info().name,{appearance:settings.appearance,theme_dark:settings.theme_dark,theme_light:settings.theme_light,locale:shared['desk.locale']});
    const file=path.join(directory,'agent-desk-'+this.info().name.replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,40)+'-'+Date.now()+'.json');
    const json=JSON.stringify(payload,null,2);if(Buffer.byteLength(json)>50*1024*1024)throw Error('Profile exceeds the 50 MB portable-file limit');
    writeFileSync(file,json,{mode:0o600,flag:'wx'});return {file,projects:payload.records.projects.length,sessions:payload.records.workers.length+payload.records.sessionHistory.length};
  }
  import(p){
    if(typeof p.file!=='string'||!path.isAbsolute(p.file)||statSync(p.file).size>50*1024*1024)throw Error('Choose an Agent Desk profile JSON file under 50 MB');
    let payload;try{payload=validatePortable(JSON.parse(readFileSync(p.file,'utf8').replace(/^\uFEFF/,'')));}catch(error){throw Error(error instanceof SyntaxError?'Profile JSON is invalid':error.message);}
    const name=nameOf(p.name||payload.name);let baseFolder;
    if(p.baseFolder){baseFolder=realpathSync(p.baseFolder);if(!statSync(baseFolder).isDirectory())throw Error('Choose an existing base folder');}
    return modifyRegistry(this.root,registry=>{
      if(registry.profiles.some(row=>row.name.toLowerCase()===name.toLowerCase()))throw Error('A profile with that name already exists');
      const row={id:randomUUID(),name,created:new Date().toISOString(),...(baseFolder?{baseFolder}:{})};const paths=prepareProfile(this.root,row.id,payload.preferences);const store=new DeskStore(path.join(paths.data,'desk.sqlite'));
      try{
        importRecords(store,payload);
        if(baseFolder)for(const project of store.list('projects')){
          const candidate=path.join(baseFolder,project.folderName);
          try{const repo=inspectRepo(candidate);if(pathKey(repo.path)===pathKey(candidate)&&project.remote&&sameRemote(project.remote,remoteAt(repo.path)))store.update('projects',project.id,{...repo,needsSetup:false});}catch{}
        }
      }finally{store.close();}
      registry.profiles.push(row);return {...row,projects:payload.records.projects.length,sessions:payload.records.workers.length+payload.records.sessionHistory.length};
    });
  }
  attach(p){
    const project=this.store.get('projects',p.project);if(!project.needsSetup)throw Error('This project is already connected');
    const repo=inspectRepo(p.path);
    if(this.store.list('projects').some(row=>row.id!==project.id&&row.path&&pathKey(row.path)===pathKey(repo.path)))throw Error('This folder is already connected to another project');
    if(project.remote&&!sameRemote(project.remote,remoteAt(repo.path)))throw Error('This folder has a different origin repository');
    return this.store.update('projects',project.id,{...repo,needsSetup:false});
  }
  clone(p){
    const project=this.store.get('projects',p.project);if(!project.needsSetup)throw Error('This project is already connected');
    const url=project.remote||p.url;if(!url)throw Error('This project has no saved remote URL. Connect a local repository or enter its Git URL.');
    return new NewProjects(this.store,{credentials:this.credentials,desk:{addProject:({path:folder})=>this.attach({project:project.id,path:folder})}}).create({mode:'clone',baseFolder:p.baseFolder,name:project.folderName,url,profile:p.profile});
  }
}

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { gitCommand } from './git-command.mjs';
import { projectRemote } from '../config/mods/desk/project-fields.js';

const columns = {
  groups: ['id','name','order','created','updated'],
  projects: ['id','name','group','created','updated','archived','archivedAt','folderName','remote'],
  workers: ['id','name','provider','role','coordinator','project','phase','report','next','created','updated','archived','archivedAt','branch','head'],
  sessionHistory: ['id','name','provider','role','coordinator','project','phase','report','next','created','updated','archived','archivedAt','branch','head','sessionDeleted'],
  messages: ['id','from','to','kind','text','status','replyTo','created','updated'],
  tasks: ['id','project','worker','title','description','status','stage','priority','category','summary','created','updated','completedAt'],
  decisions: ['id','kind','question','detail','status','choices','answer','customAnswer','created','updated','proposal','worker'],
  events: ['id','type','entityType','entityId','workerId','projectId','at','fields'],
  usage: ['id','worker','provider','session','costUSD','inputTokens','outputTokens','at','created','updated','totalCostUSD','firstObserved','baselineCostUSD']
};
const publicFields = ['name','provider','role','status','observed','title','phase','next','report','summary','priority','category','stage','question','answer','error','costUSD','inputTokens','outputTokens'];
const pick = (row, fields) => Object.fromEntries(fields.filter(key => Object.hasOwn(row,key)&&row[key]!==undefined).map(key => [key,row[key]]));
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,160}$/.test(value);
const scalar = value => value === null || typeof value === 'string' && value.length <= 64000 || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value);
export const folderName = value => typeof value === 'string' && value.length > 0 && value.length <= 80 && !/[<>:"/\\|?*\x00-\x1f\x7f]/.test(value) && !/^[.-]|[. ]$/.test(value) && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value);
export function safeRemote(raw) {
  try {
    let value = raw.trim();
    if (value.includes('://')) { const url = new URL(value); if(url.protocol === 'https:') url.username=''; url.password=''; url.search=''; url.hash=''; value=url.href; }
    return projectRemote(value)?.url || null;
  } catch { return null; }
}
function git(cwd, args) {
  if (!cwd) return '';
  const result=spawnSync(gitCommand(),['-c','core.fsmonitor=false','-C',cwd,...args],{encoding:'utf8',windowsHide:true,timeout:5000,stdio:['ignore','pipe','pipe']});
  return result.status===0?result.stdout.trim():'';
}
export function portableProfile(store, name, preferences = {}) {
  const rows=store.write(()=>Object.fromEntries(Object.keys(columns).map(table=>[table,store.list(table)])));
  const used=new Set();
  rows.projects=rows.projects.map(row=>{
    let folder=row.folderName || (row.path ? path.basename(row.path) : row.name);
    if(!folderName(folder))folder='project-'+row.id.slice(0,8);
    if(used.has(folder.toLowerCase()))folder=folder.slice(0,70)+'-'+row.id.slice(0,8);
    used.add(folder.toLowerCase());
    return {...row,folderName:folder,remote:safeRemote(git(row.path,['remote','get-url','origin']) || row.remote || '')};
  });
  for(const table of ['workers','sessionHistory'])rows[table]=rows[table].map(row=>({...row,branch:git(row.cwd,['branch','--show-current']) || row.branch || '',head:git(row.cwd,['rev-parse','HEAD']) || row.head || ''}));
  const sessionIDs=new Set([...rows.workers,...rows.sessionHistory].map(worker=>worker.id));
  for(const table of ['workers','sessionHistory'])rows[table]=rows[table].map(worker=>({...worker,...(worker.coordinator&&!sessionIDs.has(worker.coordinator)?{coordinator:null}:{})}));
  rows.messages=rows.messages.filter(item=>sessionIDs.has(item.from)&&sessionIDs.has(item.to));
  rows.decisions=rows.decisions.map(row=>({...row,worker:row.worker||[...rows.workers,...rows.sessionHistory].find(worker=>row.to&&(worker.terminal===row.to||worker.historyTerminal===row.to))?.id}));
  const payload={format:'agent-desk-profile',version:1,name,exportedAt:new Date().toISOString(),preferences,records:rows};
  return validatePortable(payload);
}
export function validatePortable(value) {
  if(value?.format!=='agent-desk-profile'||value.version!==1||!value.records||typeof value.name!=='string'||!value.name.trim()||value.name.length>80)throw Error('Unsupported or invalid Agent Desk profile file');
  const records={};let total=0;
  for(const [table,fields] of Object.entries(columns)){
    const rows=value.records[table]||[];
    if(!Array.isArray(rows)||(total+=rows.length)>100000)throw Error('Profile contains too many records');
    const ids=new Set();
    records[table]=rows.map(row=>{
      if(!row||typeof row!=='object'||!identifier(row.id)||ids.has(row.id))throw Error('Profile contains invalid or duplicate record IDs');
      ids.add(row.id);const clean=pick(row,fields);
      for(const [key,item] of Object.entries(clean))if(!['choices','proposal','fields'].includes(key)&&item!==null&&!['string','number','boolean'].includes(typeof item)||typeof item==='string'&&item.length>64000)throw Error('Profile contains an invalid field');
      if(table==='events'){clean.fields=pick(row.fields||{},publicFields);if(Object.values(clean.fields).some(item=>!scalar(item)))throw Error('Invalid public history field');}
      if(table==='decisions'){
        if(row.choices!==undefined&&(!Array.isArray(row.choices)||row.choices.length>5||row.choices.some(choice=>typeof choice!=='string'||choice.length>200)))throw Error('Invalid profile decision choices');
        if(row.proposal){clean.proposal=pick(row.proposal,['kind','project','worker','name','provider','task']);if(Object.values(clean.proposal).some(item=>!scalar(item)))throw Error('Invalid saved proposal');}
      }
      return clean;
    });
  }
  const projects=new Set(records.projects.map(row=>row.id)),workers=new Set([...records.workers,...records.sessionHistory].map(row=>row.id));
  if(new Set([...records.workers,...records.sessionHistory].map(row=>row.id)).size!==records.workers.length+records.sessionHistory.length)throw Error('Duplicate session IDs');
  const folders=new Set();
  for(const project of records.projects){
    if(typeof project.name!=='string'||!folderName(project.folderName)||folders.has(project.folderName.toLowerCase()))throw Error('Invalid or duplicate project folder names');
    folders.add(project.folderName.toLowerCase());
    if(project.remote){const parsed=projectRemote(project.remote);if(!parsed)throw Error('Invalid project remote');}
  }
  for(const worker of [...records.workers,...records.sessionHistory]){
    if(!projects.has(worker.project)||!['claude','codex','gemini','antigravity'].includes(worker.provider)||!['worker','coordinator'].includes(worker.role||'worker')||typeof worker.name!=='string')throw Error('Invalid profile session');
    if(worker.head&&!/^[a-f0-9]{40,64}$/i.test(worker.head))throw Error('Invalid saved session commit');
    if(worker.branch&&(worker.branch.length>240||/[\x00-\x20~^:?*\[\\]/.test(worker.branch)||worker.branch.includes('..')||worker.branch.startsWith('-')))throw Error('Invalid saved session branch');
    if(worker.coordinator&&(worker.role==='coordinator'||![...records.workers,...records.sessionHistory].some(row=>row.id===worker.coordinator&&row.role==='coordinator')))throw Error('Invalid session coordinator');
  }
  for(const item of records.messages)if(!workers.has(item.from)||!workers.has(item.to)||typeof item.text!=='string')throw Error('Invalid public message');
  for(const task of records.tasks)if(!projects.has(task.project)||task.worker&&!workers.has(task.worker))throw Error('Profile task references an unknown project or session');
  const preferences={};
  if(['en','id'].includes(value.preferences?.locale))preferences.locale=value.preferences.locale;
  if(['light','dark'].includes(value.preferences?.appearance))preferences.appearance=value.preferences.appearance;
  for(const field of ['theme_dark','theme_light'])if(/^agent-desk-[a-z0-9-]+$/.test(value.preferences?.[field]||''))preferences[field]=value.preferences[field];
  return {format:value.format,version:1,name:value.name.trim(),exportedAt:typeof value.exportedAt==='string'?value.exportedAt:new Date().toISOString(),preferences,records};
}
export function importRecords(store, payload) {
  store.write(()=>{
    for(const [table,rows]of Object.entries(payload.records))for(const row of rows){
      let data={...row};
      if(table==='projects')data={...data,path:null,needsSetup:true};
      if(table==='workers'||table==='sessionHistory')data={...data,role:data.role||'worker',cwd:null,terminal:null,space:null,tab:null,status:data.archived?'archived':'offline',observed:'offline',imported:true,needsRestore:!data.archived};
      if(table==='tasks'&&['queued','sending','assigned','awaiting_submit','running'].includes(data.status))data={...data,previousStatus:data.status,status:'backlog',stage:'backlog'};
      if(table==='decisions'&&['pending','resolving'].includes(data.status))data={...data,status:'interrupted'};
      if(table==='messages'&&['queued','sending','awaiting_submit'].includes(data.status))data={...data,status:'interrupted'};
      if(!Object.hasOwn(columns,table))throw Error('Invalid profile table');
      store.db.prepare(`INSERT INTO ${table} VALUES (?, ?)`).run(data.id,JSON.stringify(data));
    }
  });
}

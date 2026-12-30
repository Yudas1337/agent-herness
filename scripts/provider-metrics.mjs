import {openSync,readSync,closeSync,readdirSync,statSync,existsSync} from 'node:fs';
import path from 'node:path';
import {runtimeConfig} from './environment.mjs';
import {pathKey} from './platform.mjs';
import {codexEventMetrics,cleanGeminiMetrics} from './metrics-core.mjs';
function readBytes(file,start,size){const fd=openSync(file,'r');try{const buffer=Buffer.alloc(size),count=readSync(fd,buffer,0,size,start);return buffer.subarray(0,count);}finally{closeSync(fd);}}
function sessionHeader(file){try{const size=Math.min(statSync(file).size,1024*1024),raw=readBytes(file,0,size).toString('utf8'),line=raw.slice(0,raw.indexOf('\n')<0?undefined:raw.indexOf('\n'));const row=JSON.parse(line);return row.type==='session_meta'?row:null;}catch{return null;}}
function candidates(home){
  const files=[];function walk(dir,depth=0){if(depth>4||files.length>=1000||!existsSync(dir))return;for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>b.name.localeCompare(a.name))){if(files.length>=1000)break;const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file,depth+1);else if(entry.isFile()&&entry.name.endsWith('.jsonl'))try{files.push({file,mtime:statSync(file).mtimeMs});}catch{}}}walk(path.join(home,'sessions'));return files.sort((a,b)=>b.mtime-a.mtime).slice(0,300);
}
export class ProviderMetrics {
  constructor(store,{codexHome=process.env.CODEX_HOME||path.join(runtimeConfig().ownerProfile,'.codex')}={}){this.store=store;this.codexHome=codexHome;this.files=null;}
  save(worker,metrics){
    this.store.get('workers',worker.id);
    const observedAt=metrics.observedAt||new Date().toISOString();
    return this.store.put('providerMetrics',worker.id,{...metrics,provider:worker.provider,observedAt});
  }
  gemini(worker,value){
    const old=this.store.list('providerMetrics').find(row=>row.id===worker.id)||{provider:'gemini',source:'hook',context:null,limits:[]};
    const clean=cleanGeminiMetrics(value);
    return this.save(worker,{...old,...(clean.model&&old.model!==clean.model?{context:null}:{}),...clean,observedAt:new Date().toISOString()});
  }
  refresh(worker){
    if(worker.provider!=='codex'||worker.archived||!worker.cwd)return;
    const key='metrics-source:'+worker.id;
    let cached;try{cached=JSON.parse(this.store.db.prepare('SELECT value FROM desk_meta WHERE key=?').get(key)?.value||'null');}catch{}
    const now=Date.now();
    if(!cached||now-cached.discovered>30000||!existsSync(cached.file)){
      this.files ||= candidates(this.codexHome);
      const match=this.files.find(({file})=>{const header=sessionHeader(file),source=header?.payload?.source;return header?.payload?.cwd&&pathKey(header.payload.cwd)===pathKey(worker.cwd)&&!(source&&typeof source==='object'&&source.subagent);});
      if(!match)return;
      if(!cached||cached.file!==match.file)cached={file:match.file,offset:0,discovered:now};else cached.discovered=now;
    }
    try{
      const header=sessionHeader(cached.file);
      if(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(header?.payload?.id||'')&&header?.payload?.cwd&&pathKey(header.payload.cwd)===pathKey(worker.cwd)&&worker.providerSessionId!==header.payload.id){
        this.store.update('workers',worker.id,{providerSessionId:header.payload.id,providerSessionCwd:worker.cwd});
      }
      const size=statSync(cached.file).size;if(size<cached.offset)cached.offset=0;
      const fresh=cached.offset===0;
      let metrics=fresh?codexEventMetrics(sessionHeader(cached.file)):this.store.list('providerMetrics').find(row=>row.id===worker.id);
      metrics ||= {provider:'codex',source:'local-session',context:null,limits:[]};
      // On first discovery, inspect a bounded tail; never store raw JSONL text.
      let start=cached.offset;
      if(fresh&&size>8*1024*1024){start=size-8*1024*1024;cached.skip=true;}
      const buffer=readBytes(cached.file,start,Math.min(size-start,8*1024*1024));
      let consumed=0;
      for(let end=buffer.indexOf(10);end>=0;end=buffer.indexOf(10,consumed)){
        const raw=buffer.subarray(consumed,end).toString('utf8');consumed=end+1;
        if(cached.skip){cached.skip=false;continue;}
        if(raw.length>1024*1024||!/(?:"type"\s*:\s*"turn_context"|"type"\s*:\s*"token_count")/.test(raw))continue;
        try{metrics=codexEventMetrics(JSON.parse(raw),metrics);}catch{}
      }
      cached.offset=start+consumed;
      if(!consumed&&buffer.length===8*1024*1024){cached.offset=start+buffer.length;cached.skip=true;}
      if(fresh||consumed)this.save(worker,{...metrics,observedAt:metrics.observedAt||new Date(statSync(cached.file).mtimeMs).toISOString()});
      this.store.db.prepare('INSERT INTO desk_meta VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(cached));
    }catch{ /* A provider may rotate or partially write a file; retain last known data. */ }
  }
  refreshAll(){for(const worker of this.store.list('workers'))try{this.refresh(worker);}catch{ /* Optional telemetry must not interrupt task delivery. */ }}
}

import http from 'node:http';
import https from 'node:https';
import {createGunzip,createInflate,createBrotliDecompress} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,unlinkSync,realpathSync,statSync} from 'node:fs';
import path from 'node:path';
import {protectSecret,unprotectSecret} from './credentials.mjs';
import {pathKey} from './platform.mjs';

export const HTTP_METHODS=['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];
const MAX_INPUT=1024*1024, MAX_RESPONSE=2*1024*1024;
function object(value,label){if(!value||typeof value!=='object'||Array.isArray(value))throw Error(label+' must be a JSON object');return value;}
function variablesObject(value){object(value,'Environment');if(Object.entries(value).some(([key,item])=>!key||typeof item!=='string'))throw Error('Environment values must be strings');return value;}
function substitute(value,variables){return String(value??'').replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(_match,name)=>{if(!Object.hasOwn(variables,name))throw Error('Missing environment variable: '+name);return variables[name];});}
function pairs(value,label){
  if(Array.isArray(value))return value.flatMap(row=>{
    object(row,label+' row');if(row.enabled===false)return [];
    if(typeof row.key!=='string'||typeof row.value!=='string')throw Error(label+' rows require text keys and values');
    const key=row.key.trim();if(!key&&!row.value)return [];if(!key)throw Error(label+' row needs a key');
    return [[key,row.value]];
  });
  object(value||{},label);return Object.entries(value||{}).flatMap(([key,items])=>(Array.isArray(items)?items:[items]).map(item=>{if(!['string','number','boolean'].includes(typeof item))throw Error(label+' values must be text, numbers or booleans');return [key,String(item)];}));
}
export function prepareRequest(input,variables={}){
  object(input,'Request');variablesObject(variables);
  const method=input.method||'GET';if(!HTTP_METHODS.includes(method))throw Error('Unsupported HTTP method');
  let url;try{url=new URL(substitute(input.url,variables));}catch(error){if(error.message.startsWith('Missing environment'))throw error;throw Error('Enter a valid HTTP or HTTPS URL');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Use HTTP or HTTPS without credentials in the URL');
  for(const [key,value] of pairs(input.params,'Query parameters'))url.searchParams.append(substitute(key,variables),substitute(value,variables));
  const headers=Object.create(null);
  for(const [key,value] of pairs(input.headers,'Headers')){
    const name=substitute(key,variables).toLowerCase(),text=substitute(value,variables);
    if(!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name)||/[\r\n\0]/.test(text)||['host','content-length','transfer-encoding'].includes(name))throw Error('Invalid or reserved HTTP header');
    headers[name]=Object.hasOwn(headers,name)?[].concat(headers[name],text):text;
  }
  const auth=input.auth||{type:'none'};
  if(auth.type==='bearer'){const token=substitute(auth.token,variables);if(!token||/[\r\n\0]/.test(token))throw Error('Enter a valid Bearer token');headers.authorization='Bearer '+token;}
  else if(auth.type==='basic'){const username=substitute(auth.username,variables),password=substitute(auth.password,variables);if(username.includes(':'))throw Error('Basic username cannot contain a colon');headers.authorization='Basic '+Buffer.from(username+':'+password).toString('base64');}
  else if(auth.type&&auth.type!=='none')throw Error('Unsupported auth type');
  const mode=input.bodyMode||'none';let body='';
  if(!['none','json','text','form'].includes(mode))throw Error('Unsupported body type');
  if(mode!=='none'){
    body=substitute(input.body,variables);
    if(mode==='json'){try{body=JSON.stringify(JSON.parse(body));}catch{throw Error('Body must be valid JSON');}headers['content-type']??='application/json';}
    if(mode==='form'){let values;try{values=JSON.parse(body);}catch{throw Error('Form body must be a JSON object');}body=new URLSearchParams(pairs(values,'Form body')).toString();headers['content-type']??='application/x-www-form-urlencoded';}
    if(mode==='text')headers['content-type']??='text/plain; charset=utf-8';
  }
  if(['GET','HEAD'].includes(method)&&body)throw Error(method+' requests cannot have a body');
  if(Buffer.byteLength(body)>MAX_INPUT)throw Error('Request body exceeds 1 MiB');
  return {url,method,headers,body};
}
export async function sendRequest(input,variables={},options={}){
  const prepared=prepareRequest(input,variables),started=performance.now();
  const timeoutMs=Math.min(30000,Math.max(1,options.timeoutMs??30000)),maxBytes=Math.min(MAX_RESPONSE,Math.max(1,options.maxBytes??MAX_RESPONSE));
  return new Promise((resolve,reject)=>{
    let done=false,timer;const finish=(error,result)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(result);};
    let request;
    try{request=(prepared.url.protocol==='https:'?https:http).request(prepared.url,{method:prepared.method,headers:prepared.headers},response=>{
      const noBody=prepared.method==='HEAD'||[204,304].includes(response.statusCode);
      const encoding=noBody?'identity':String(response.headers['content-encoding']||'identity').trim().toLowerCase();
      const decoders={gzip:createGunzip,deflate:createInflate,br:createBrotliDecompress};
      const decoder=Object.hasOwn(decoders,encoding)?decoders[encoding]:null;
      if(encoding!=='identity'&&!decoder){finish(Error('Unsupported response compression'));response.destroy();return;}
      const source=decoder?response.pipe(decoder()):response;
      const chunks=[];let bytes=0;
      const complete=truncated=>{
        const buffer=Buffer.concat(chunks),contentType=String(response.headers['content-type']||'');
        const binary=/^(?:image|audio|video)\/|application\/(?:octet-stream|pdf|zip|gzip)/i.test(contentType)||buffer.some(byte=>byte<32&&![9,10,13].includes(byte)||byte===127);
        finish(null,{status:response.statusCode,statusText:response.statusMessage||'',headers:response.headers,body:binary?'[Binary response — preview unavailable]':buffer.toString('utf8'),binary,truncated,bytes,durationMs:Math.round(performance.now()-started)});
      };
      source.on('data',chunk=>{const left=maxBytes-bytes;chunks.push(chunk.subarray(0,left));bytes+=Math.min(left,chunk.length);if(chunk.length>left){complete(true);source.destroy();response.destroy();}});
      source.on('end',()=>complete(false));
      source.on('error',()=>{finish(Error('HTTP response could not be decoded'));response.destroy();});
      response.on('error',()=>finish(Error('HTTP response interrupted')));
      response.on('aborted',()=>finish(Error('HTTP response interrupted')));
    });}catch{finish(Error('Invalid HTTP request configuration'));return;}
    timer=setTimeout(()=>{finish(Error('HTTP request timed out'));request.destroy();},timeoutMs);
    request.on('error',error=>{const code=['ENOTFOUND','ECONNREFUSED','ECONNRESET','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE'].includes(error.code)?' ('+error.code+')':'';finish(Error('HTTP request failed'+code));});
    request.end(prepared.body||undefined);
  });
}
function scopeKey(scope){if(typeof scope!=='string'||!/^(project|group):[a-zA-Z0-9_-]{1,100}$/.test(scope))throw Error('Select a project or group');return scope;}
const emptyCollection=()=>({requests:[],environments:[{id:'local',name:'local',variables:{}},{id:'dev',name:'dev',variables:{}}]});
export class ApiCollections{
  constructor(file,crypto={}){mkdirSync(path.dirname(file),{recursive:true});this.db=new DatabaseSync(file);this.db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS api_collections (scope TEXT PRIMARY KEY, sealed TEXT NOT NULL)');this.protect=crypto.protect||protectSecret;this.unprotect=crypto.unprotect||unprotectSecret;}
  read(scope){scopeKey(scope);const row=this.db.prepare('SELECT sealed FROM api_collections WHERE scope=?').get(scope);if(!row)return emptyCollection();try{return JSON.parse(this.unprotect(row.sealed));}catch{throw Error('Saved API collection could not be unlocked on this account');}}
  change(scope,fn){scopeKey(scope);this.db.exec('BEGIN IMMEDIATE');try{const collection=this.read(scope),result=fn(collection),text=JSON.stringify(collection);if(Buffer.byteLength(text)>4*MAX_INPUT)throw Error('Saved API collection exceeds 4 MiB');this.db.prepare('INSERT INTO api_collections VALUES (?,?) ON CONFLICT(scope) DO UPDATE SET sealed=excluded.sealed').run(scope,this.protect(text));this.db.exec('COMMIT');return result;}catch(error){this.db.exec('ROLLBACK');throw error;}}
  saveRequest(scope,request){object(request,'Request');if(typeof request.name!=='string'||!request.name.trim()||request.name.length>100)throw Error('Enter a request name (1–100 characters)');if(typeof request.url!=='string'||!request.url.trim())throw Error('Enter a request URL');return this.change(scope,collection=>{const index=collection.requests.findIndex(row=>row.id===request.id);if(request.id&&index<0)throw Error('Saved request no longer exists');const saved={...request,name:request.name.trim(),id:request.id||randomUUID()};if(index<0)collection.requests.push(saved);else collection.requests[index]=saved;return saved;});}
  deleteRequest(scope,id){return this.change(scope,collection=>{if(!collection.requests.some(row=>row.id===id))throw Error('Saved request no longer exists');collection.requests=collection.requests.filter(row=>row.id!==id);return {deleted:true};});}
  saveEnvironment(scope,environment){object(environment,'Environment');if(!/^[a-zA-Z0-9_-]{1,64}$/.test(environment.id)||typeof environment.name!=='string'||!environment.name.trim()||environment.name.length>100)throw Error('Enter a valid environment name');variablesObject(environment.variables);return this.change(scope,collection=>{const index=collection.environments.findIndex(row=>row.id===environment.id);if(index<0)collection.environments.push(environment);else collection.environments[index]=environment;return environment;});}
  close(){this.db.close();}
}
export function consumeHttpInput(file,directory){
  const resolved=path.resolve(file),parent=realpathSync(directory),actual=realpathSync(resolved);
  if(pathKey(path.dirname(actual))!==pathKey(parent)||pathKey(actual)!==pathKey(resolved)||!/^pending-http-[a-zA-Z0-9-]+\.json$/.test(path.basename(resolved)))throw Error('Invalid HTTP input file');
  try{if(statSync(resolved).size>MAX_INPUT)throw Error('HTTP input exceeds 1 MiB');try{return JSON.parse(readFileSync(resolved,'utf8'));}catch{throw Error('Invalid HTTP input JSON');}}finally{unlinkSync(resolved);}
}

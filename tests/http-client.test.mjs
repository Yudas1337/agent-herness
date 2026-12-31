import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {mkdtempSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {prepareRequest,sendRequest,ApiCollections,consumeHttpInput} from '../scripts/http-client.mjs';

async function server(fn){const instance=http.createServer(fn);await new Promise(resolve=>instance.listen(0,'127.0.0.1',resolve));return {url:`http://127.0.0.1:${instance.address().port}`,close:()=>new Promise(resolve=>{instance.closeAllConnections();instance.close(resolve);})};}
test('HTTP client resolves variables, query arrays, headers and Bearer JSON bodies and preserves error responses',async()=>{
  const fixture=await server(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;res.writeHead(422,{'content-type':'application/json','x-fixture':'yes'});res.end(JSON.stringify({url:req.url,method:req.method,auth:req.headers.authorization,custom:req.headers['x-custom'],body:JSON.parse(body)}));});
  try{const result=await sendRequest({method:'POST',url:'{{baseUrl}}/echo?keep=1',params:{q:['a b','c']},headers:{'X-Custom':'{{label}}'},bodyMode:'json',body:'{"value":"{{label}}"}',auth:{type:'bearer',token:'{{token}}'}},{baseUrl:fixture.url,label:'hello',token:'fixture-secret'});assert.equal(result.status,422);assert.equal(result.headers['x-fixture'],'yes');const body=JSON.parse(result.body);assert.equal(body.url,'/echo?keep=1&q=a+b&q=c');assert.equal(body.auth,'Bearer fixture-secret');assert.equal(body.method,'POST');assert.deepEqual(body.body,{value:'hello'});assert.ok(result.durationMs>=0);assert.equal(result.truncated,false);}finally{await fixture.close();}
});
test('HTTP client validates before sending and supports Basic auth and URL-encoded bodies',async()=>{
  for(const request of [{url:'file:///secret'},{url:'http://user:password@localhost/'},{url:'{{missing}}'},{url:'http://localhost',method:'CONNECT'},{url:'http://localhost',headers:{'Content-Length':'100'}},{url:'http://localhost',method:'POST',bodyMode:'json',body:'{broken fixture-secret'}])assert.throws(()=>prepareRequest(request,{}));
  const prepared=prepareRequest({method:'POST',url:'http://localhost',bodyMode:'form',body:'{"name":"a b"}',auth:{type:'basic',username:'u',password:'p'}},{});assert.equal(prepared.body,'name=a+b');assert.equal(prepared.headers.authorization,'Basic dTpw');
  assert.throws(()=>prepareRequest({method:'GET',url:'http://localhost',bodyMode:'text',body:'oops'},{}),/body/i);
});

test('table rows preserve repeated parameters and headers while unchecked and empty rows are not sent',async()=>{
  const fixture=await server((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({url:req.url,headers:req.rawHeaders}));});
  try{
    const rows=[{key:'tag',value:'one',enabled:true,description:'First tag'},{key:'tag',value:'two',enabled:true},{key:'skip',value:'{{missing}}',enabled:false},{key:'',value:'',enabled:true}];
    const headers=[{key:'X-Repeat',value:'first',enabled:true},{key:'x-repeat',value:'second',enabled:true},{key:'Authorization',value:'{{missing}}',enabled:false}];
    const result=await sendRequest({url:fixture.url+'/echo',params:rows,headers},{}),body=JSON.parse(result.body);
    assert.equal(body.url,'/echo?tag=one&tag=two');const repeats=[];for(let index=0;index<body.headers.length;index+=2)if(body.headers[index].toLowerCase()==='x-repeat')repeats.push(body.headers[index+1]);assert.deepEqual(repeats,['first','second']);
    assert.throws(()=>prepareRequest({url:fixture.url,headers:[{key:'',value:'orphan'}]},{}),/key/i);
  }finally{await fixture.close();}
});
test('HTTP client bounds response previews, times out, and leaves redirects visible',async()=>{
  let redirected=false;const fixture=await server((req,res)=>{if(req.url==='/slow')return;if(req.url==='/redirect'){res.writeHead(302,{location:'/target'});return res.end();}if(req.url==='/target')redirected=true;res.end('x'.repeat(200));});
  try{const capped=await sendRequest({url:fixture.url},{},{maxBytes:32});assert.equal(capped.body.length,32);assert.equal(capped.truncated,true);const redirect=await sendRequest({url:fixture.url+'/redirect'},{});assert.equal(redirect.status,302);assert.equal(redirected,false);await assert.rejects(sendRequest({url:fixture.url+'/slow'},{},{timeoutMs:30}),/timed out/i);}finally{await fixture.close();}
});

test('binary and control-byte responses cannot overflow the native helper output limit',async()=>{
  const fixture=await server((req,res)=>{res.setHeader('content-type',req.url==='/text'?'text/plain':'application/octet-stream');res.end(Buffer.alloc(2*1024*1024,1));});
  try{for(const suffix of ['/binary','/text']){const result=await sendRequest({url:fixture.url+suffix},{});assert.equal(result.binary,true);assert.ok(Buffer.byteLength(JSON.stringify(result))<8*1024*1024);assert.match(result.body,/Binary response/);}}finally{await fixture.close();}
});

test('compressed JSON responses are decoded with the same preview size limit',async()=>{
  const fixture=await server((req,res)=>{const br=req.url==='/br';res.writeHead(200,{'content-type':'application/json','content-encoding':req.url==='/unknown'?'constructor':br?'br':'gzip'});res.end((br?brotliCompressSync:gzipSync)(JSON.stringify({message:'x'.repeat(200)})));});
  try{for(const suffix of ['/gzip','/br']){const result=await sendRequest({url:fixture.url+suffix},{});assert.equal(JSON.parse(result.body).message.length,200);const limited=await sendRequest({url:fixture.url+suffix},{},{maxBytes:32});assert.equal(limited.bytes,32);assert.equal(limited.truncated,true);const head=await sendRequest({url:fixture.url+suffix,method:'HEAD'},{});assert.equal(head.status,200);assert.equal(head.body,'');}await assert.rejects(sendRequest({url:fixture.url+'/unknown'},{}),/compression/);}finally{await fixture.close();}
});
test('collections encrypt data, isolate scopes, support updates and persist environments',()=>{
  const file=path.join(mkdtempSync(path.join(os.tmpdir(),'herdr-api-')),'api.sqlite');const crypto={protect:value=>Buffer.from(value).toString('base64'),unprotect:value=>Buffer.from(value,'base64').toString()};
  let store=new ApiCollections(file,crypto);let id;
  try{assert.equal(store.read('project:p1').environments.length,2);const saved=store.saveRequest('project:p1',{name:'Login',url:'{{baseUrl}}/login',auth:{type:'bearer',token:'fixture-secret'},headers:[{key:'X-Fixture',value:'fixture-secret',description:'Retained note',enabled:false}]});id=saved.id;store.saveRequest('project:p1',{...saved,name:'Login updated'});store.saveEnvironment('project:p1',{id:'local',name:'local',variables:{baseUrl:'http://localhost',token:'fixture-secret'}});assert.equal(store.read('group:g1').requests.length,0);assert.equal(store.read('project:p1').requests.length,1);assert.deepEqual(store.read('project:p1').requests[0].headers,saved.headers);assert.throws(()=>store.saveRequest('invalid',{name:'x'}));}finally{store.close();}
  assert.ok(!readFileSync(file).includes(Buffer.from('fixture-secret')));store=new ApiCollections(file,crypto);try{assert.equal(store.read('project:p1').requests[0].name,'Login updated');assert.equal(store.read('project:p1').environments[0].variables.token,'fixture-secret');store.deleteRequest('project:p1',id);assert.equal(store.read('project:p1').requests.length,0);}finally{store.close();}
});
test('disposable HTTP inputs are consumed on parse errors and outside paths are refused',()=>{
  const directory=mkdtempSync(path.join(os.tmpdir(),'herdr-api-input-'));const file=path.join(directory,'pending-http-fixture.json');writeFileSync(file,'{"operation":"send"}');assert.deepEqual(consumeHttpInput(file,directory),{operation:'send'});assert.equal(existsSync(file),false);writeFileSync(file,'{');assert.throws(()=>consumeHttpInput(file,directory));assert.equal(existsSync(file),false);const other=path.join(directory,'other.json');writeFileSync(other,'{}');assert.throws(()=>consumeHttpInput(other,directory));assert.ok(existsSync(other));
});

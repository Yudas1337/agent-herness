import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,appendFileSync,readFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {DeskStore} from '../scripts/store.mjs';
import {statuslineMetrics,codexEventMetrics,geminiHookMetrics,geminiRecordedMetrics} from '../scripts/metrics-core.mjs';
import {ProviderMetrics} from '../scripts/provider-metrics.mjs';

test('Codex metadata uses the latest context snapshot, handles weekly-only limits and excludes conversation content',()=>{
  let result=codexEventMetrics({type:'turn_context',timestamp:'2026-12-31T01:00:00Z',payload:{model:'gpt-example',effort:'medium',summary:'private-fixture',developer_instructions:'private-fixture'}});
  result=codexEventMetrics({type:'event_msg',timestamp:'2026-12-31T01:01:00Z',payload:{type:'token_count',info:{last_token_usage:{total_tokens:71100},total_token_usage:{total_tokens:999999},model_context_window:475000},rate_limits:{primary:{used_percent:6,window_minutes:10080,resets_at:1800000000},secondary:null,credits:{private:'private-fixture'}}}},result);
  assert.equal(result.model,'gpt-example');assert.equal(result.context.usedTokens,71100);assert.equal(result.context.remainingPercent,87);
  assert.equal(result.limits[0].windowMinutes,10080);assert.equal(result.limits[0].remainingPercent,94);
  assert.ok(!JSON.stringify(result).includes('private-fixture'));
  const unchanged=codexEventMetrics({type:'event_msg',payload:{type:'agent_reasoning',text:'private-fixture'}},result);assert.deepEqual(unchanged,result);
  const updated=codexEventMetrics({type:'event_msg',payload:{type:'token_count',info:null,rate_limits:{primary:{used_percent:7,window_minutes:10080,resets_at:1800000000}}}},result);
  assert.equal(updated.context.usedTokens,71100);assert.equal(updated.limits[0].remainingPercent,93);
});

test('status line adapters accept missing cost, preserve reported percentages and never invent unknown quotas',()=>{
  const claude=statuslineMetrics('claude',{model:{id:'claude-example',display_name:'Claude Example'},context_window:{context_window_size:200000,total_input_tokens:40000,used_percentage:25},rate_limits:{five_hour:{used_percentage:20,resets_at:1800000000}},email:'private-fixture',transcript_path:'private-fixture'});
  assert.equal(claude.context.usedTokens,40000);assert.equal(claude.context.remainingPercent,75);assert.equal(claude.limits.length,1);assert.equal(claude.limits[0].windowMinutes,300);
  const agy=statuslineMetrics('antigravity',{model:{id:'gemini-example',effort:'high'},context_window:{used_percentage:10,context_window_size:100000},quota:{weekly:{remaining_fraction:0.94,reset_time:'2027-01-01T00:00:00Z'},unknown:{remaining_amount:99}},email:'private-fixture'});
  assert.equal(agy.limits[0].remainingPercent,94);assert.equal(agy.limits.length,1);assert.ok(!JSON.stringify([claude,agy]).includes('private-fixture'));
  assert.equal(statuslineMetrics('claude',{}).context,null);assert.deepEqual(statuslineMetrics('claude',{}).limits,[]);
  assert.equal(statuslineMetrics('claude',{context_window:{used_percentage:-4}}).context,null);
});

test('Gemini hooks strip prompts and response parts before metadata leaves the hook process',()=>{
  const before=geminiHookMetrics('BeforeModel',{llm_request:{model:'gemini-example',messages:[{content:'private-fixture'}]}});
  const after=geminiHookMetrics('AfterModel',{llm_response:{usageMetadata:{promptTokenCount:1234,totalTokenCount:1500},candidates:[{content:{parts:['private-fixture']}}]}});
  assert.equal(before.model,'gemini-example');assert.equal(after.context.usedTokens,1234);assert.equal(after.context.windowTokens,undefined);
  assert.equal(after.context.remainingPercent,undefined);assert.ok(!JSON.stringify([before,after]).includes('private-fixture'));
  const recorded=geminiRecordedMetrics({messages:[{type:'gemini',model:'gemini-example',tokens:{input:1234,total:1500},thoughts:'private-fixture',content:'private-fixture'}]});assert.equal(recorded.context.usedTokens,1234);assert.ok(!JSON.stringify(recorded).includes('private-fixture'));
});

test('Codex collection binds exact worktree identities and resumes partial JSONL writes without persisting text',()=>{
  const home=mkdtempSync(path.join(os.tmpdir(),'desk metrics ')),sessions=path.join(home,'sessions');mkdirSync(sessions);
  const store=new DeskStore(path.join(home,'desk.sqlite'));try{
    const worker=store.add('workers',{provider:'codex',cwd:path.join(home,'worktree'),name:'Worker'}),other=store.add('workers',{provider:'codex',cwd:path.join(home,'other'),name:'Other'});
    const file=path.join(sessions,'rollout-test.jsonl');
    writeFileSync(file,[{type:'session_meta',payload:{id:'019b71a0-2233-7444-8555-123456789abc',cwd:worker.cwd,cli_version:'0.180.0'}},{type:'turn_context',payload:{model:'gpt-example'}},{type:'response_item',payload:{text:'private-fixture'}}].map(row=>JSON.stringify(row)).join('\n')+'\n');
    const collector=new ProviderMetrics(store,{codexHome:home});collector.refresh(worker);assert.equal(store.get('providerMetrics',worker.id).model,'gpt-example');assert.equal(store.get('workers',worker.id).providerSessionId,'019b71a0-2233-7444-8555-123456789abc');assert.equal(store.get('workers',worker.id).providerSessionCwd,worker.cwd);collector.refresh(other);assert.equal(store.list('providerMetrics').some(row=>row.id===other.id),false);assert.equal(store.get('workers',other.id).providerSessionId,undefined);
    const line=JSON.stringify({type:'event_msg',payload:{type:'token_count',info:{last_token_usage:{total_tokens:24000},model_context_window:200000}}});appendFileSync(file,line.slice(0,40));collector.refresh(worker);appendFileSync(file,line.slice(40)+'\n');collector.refresh(worker);
    assert.equal(store.get('providerMetrics',worker.id).context.usedTokens,24000);
    assert.ok(!JSON.stringify(store.list('providerMetrics')).includes('private-fixture'));
    assert.ok(!store.db.prepare('SELECT value FROM desk_meta').all().some(row=>row.value.includes('private-fixture')));
  }finally{store.close();}
});

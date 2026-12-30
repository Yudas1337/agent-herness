import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardResources} from '../config/mods/desk/board-resources.js';
const now=Date.parse('2026-12-31T10:00:00Z');
const worker=(id,provider='codex')=>({id,name:id,provider});
const metric=(id,remaining,observedAt='2026-12-31T09:00:00Z')=>({id,provider:'codex',observedAt,context:{remainingPercent:87},limits:[{name:'primary',windowMinutes:10080,remainingPercent:remaining,resetAt:'2027-01-06T09:21:00Z'}]});

test('the board uses the selected worker quota without averaging unrelated sessions or treating context as quota',()=>{
  const state={workers:[worker('selected'),worker('other')],providerMetrics:[metric('selected',94),metric('other',25,'2026-12-31T09:59:00Z')]};
  const result=boardResources(state,'selected',now);assert.equal(result.quota.remainingPercent,94);assert.equal(result.quota.workerID,'selected');assert.equal(result.quota.windowMinutes,10080);assert.equal(result.costUSD,null);
  state.providerMetrics[0].limits=[];assert.equal(boardResources(state,'selected',now).quota.workerID,'other');
  state.providerMetrics[1].limits=[];assert.equal(boardResources(state,'selected',now).quota,null);
});

test('without a selected quota the board chooses the newest valid session and preserves a real zero limit',()=>{
  const state={workers:[worker('a'),worker('b'),{...worker('archived'),archived:true}],providerMetrics:[metric('a',94),metric('b',0,'2026-12-31T09:59:00Z'),metric('archived',100,'2026-12-31T10:00:00Z')]};
  assert.equal(boardResources(state,null,now).quota.workerID,'b');assert.equal(boardResources(state,null,now).quota.remainingPercent,0);
});

test('expired or malformed limits are unavailable and tracked Claude cost excludes historical baseline',()=>{
  const state={workers:[worker('a')],providerMetrics:[{...metric('a',94),limits:[{remainingPercent:94,resetAt:'2026-12-30T00:00:00Z'}]}],usage:[{provider:'claude',totalCostUSD:11.75,baselineCostUSD:10},{provider:'claude',totalCostUSD:5,baselineCostUSD:5},{provider:'codex',totalCostUSD:999,baselineCostUSD:0}]};
  const result=boardResources(state,'a',now);assert.equal(result.quota,null);assert.equal(result.quotaState,'expired');assert.equal(result.costUSD,1.75);
  state.providerMetrics[0].limits=[{remainingPercent:-2},{remainingPercent:101},{remainingPercent:94,resetAt:'invalid'}];assert.equal(boardResources(state,'a',now).quota,null);
  state.usage=[{provider:'claude',totalCostUSD:10,baselineCostUSD:10}];assert.equal(boardResources(state,null,now).costUSD,0);
  assert.equal(boardResources({},null,now).costUSD,null);assert.equal(boardResources({},null,now).quota,null);
});

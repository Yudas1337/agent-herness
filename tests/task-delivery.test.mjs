import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exactComposer,taskPrompt} from '../scripts/task-delivery.mjs';

const prompt=taskPrompt({id:'task-123'});
test('native hc envelopes are recognized only around the exact pending task',()=>{
  const wrapped=`<hc from="t7">${prompt}</hc>`;
  const screen=`Earlier output\n\n› ${wrapped.slice(0,95)}\n  ${wrapped.slice(95)}\n\n  gpt-6 · context left`;
  assert.equal(exactComposer(screen,prompt),true);
  assert.equal(exactComposer(`› ${wrapped}\n\n`,prompt),true);
  assert.equal(exactComposer(`› ${prompt}\n\n`,prompt),true);
  for(const draft of [wrapped+' user edit',`<hc from="t7">${prompt} modified</hc>`,`<hc from="t7">${prompt}`,`<hc from="t7" extra="yes">${prompt}</hc>`]){
    assert.equal(exactComposer(`› ${draft}\n\n`,prompt),false);
  }
  assert.equal(exactComposer(`› ${wrapped}\n\nDone\n› Different draft\n\n`,prompt),false);
});

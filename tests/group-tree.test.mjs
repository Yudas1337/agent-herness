import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupTree } from '../config/mods/desk/group-tree.js';

test('group editor previews every repository exactly once beneath its effective parent', () => {
  const snapshot={groups:[{id:'work',name:'Work'},{id:'side',name:'Side project'}],projects:[{id:'a',name:'Mobile',group:'work'},{id:'b',name:'Backend',group:'work'},{id:'c',name:'Docs',group:'side'},{id:'d',name:'Loose'},{id:'e',name:'Legacy',group:'missing'}]};
  const original=JSON.stringify(snapshot),selected=new Set(['b','c']);
  let tree=groupTree(snapshot,'side',selected,'Renamed side project');
  assert.equal(tree[0].name,'Renamed side project');assert.deepEqual(tree[0].projects.map(p=>p.id),['b','c']);
  assert.deepEqual(tree.find(node=>node.id==='work').projects.map(p=>p.id),['a']);assert.deepEqual(tree.at(-1).projects.map(p=>p.id),['d','e']);
  selected.delete('c');tree=groupTree(snapshot,'side',selected,'Side project');assert.deepEqual(tree.at(-1).projects.map(p=>p.id),['c','d','e']);
  assert.equal(new Set(tree.flatMap(node=>node.projects.map(p=>p.id))).size,5);assert.equal(JSON.stringify(snapshot),original);
});

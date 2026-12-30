import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DeskStore } from '../scripts/store.mjs';
import { ProjectGroups } from '../scripts/groups.mjs';
import { startProjectDrag, startGroupDrag, moveProjectDrag, trackProjectDrop, finishProjectDrag } from '../config/mods/desk/project-drag.js';

test('group drag inserts before or after a header without assigning repositories', () => {
  const calls=[],cx={notify(){}},groups=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}];
  const view={handle:{focus(){}},projectDropViewport:{x:0,y:0,width:300,height:500},action(_cx,command,payload){calls.push({command,...payload});}};
  startGroupDrag(view,groups[2],{button:'left',position:{x:10,y:200}});
  const event={position:{x:30,y:5},pressed_button:'left',bounds:{x:0,y:0,width:300,height:40}};
  moveProjectDrag(view,event,cx);trackProjectDrop(view,'a',event,cx);finishProjectDrag(view,{groups,projects:[]},event,cx);
  assert.deepEqual(calls,[{command:'group-reorder',groups:['c','a','b']}]);assert.equal(view.suppressGroupClick,'c');
  startGroupDrag(view,groups[0],{button:'left',position:{x:10,y:200}});
  const lower={...event,position:{x:30,y:35}};moveProjectDrag(view,lower,cx);trackProjectDrop(view,'c',lower,cx);view.projectDropBounds={c:view.projectDropBounds.c};finishProjectDrag(view,{groups,projects:[]},lower,cx);
  assert.deepEqual(calls[1],{command:'group-reorder',groups:['b','c','a']});
});
test('dragging a repository into a group or Ungrouped persists membership and preserves active workers', () => {
  const store = new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(),'desk-drag-')),'state.sqlite'));
  try {
    const project = store.add('projects',{name:'Backend',path:'C:/Demo/backend'}), group = store.add('groups',{name:'Workspace'});
    const worker = store.add('workers',{project:project.id,cwd:'C:/Demo/separate-worktree',status:'working'});
    const groups = new ProjectGroups(store), cx = {notify(){}}, view = {handle:{focus(){}},projectDropViewport:{x:0,y:0,width:300,height:500},action(_cx,command,payload){assert.equal(command,'group-assign');groups.assign(payload);}};
    const drag = destination => {
      startProjectDrag(view,project,{button:'left',position:{x:10,y:100}});
      const event={position:{x:30,y:20},pressed_button:'left',bounds:{x:0,y:0,width:300,height:40}};
      moveProjectDrag(view,event,cx);view.projectDropBounds={};trackProjectDrop(view,destination,event,cx);finishProjectDrag(view,store.snapshot(),event,cx);
    };
    drag(group.id); assert.equal(store.get('projects',project.id).group,group.id);
    drag(null); assert.equal(store.get('projects',project.id).group,null);
    assert.equal(store.get('projects',project.id).path,project.path);assert.deepEqual(store.get('workers',worker.id),worker);
  } finally {store.close();}
});
test('clicks, releases outside the sidebar, and abandoned drags cannot regroup a repository', () => {
  let calls=0;const cx={notify(){}}, project={id:'p1',name:'Repo'},view={handle:{focus(){}},projectDropViewport:{x:0,y:0,width:300,height:500},action(){calls++;}},snapshot={projects:[project],groups:[{id:'g1'}]};
  startProjectDrag(view,project,{button:'left',position:{x:10,y:10}});moveProjectDrag(view,{position:{x:12,y:12},pressed_button:'left'},cx);finishProjectDrag(view,snapshot,{position:{x:12,y:12}},cx);
  startProjectDrag(view,project,{button:'left',position:{x:10,y:100}});moveProjectDrag(view,{position:{x:30,y:20},pressed_button:'left'},cx);trackProjectDrop(view,'g1',{position:{x:30,y:20},bounds:{x:0,y:0,width:300,height:40}},cx);finishProjectDrag(view,snapshot,{position:{x:500,y:20}},cx);
  startProjectDrag(view,project,{button:'left',position:{x:10,y:100}});moveProjectDrag(view,{position:{x:30,y:20}},cx);finishProjectDrag(view,snapshot,{position:{x:30,y:20}},cx);
  assert.equal(calls,0);
});
test('deleted group bounds cannot shadow a valid group occupying the same position', () => {
  const assignments=[],cx={notify(){}},project={id:'p1',name:'Repo'},bounds={x:0,y:0,width:300,height:40};
  const view={handle:{focus(){}},projectDropViewport:{x:0,y:0,width:300,height:500},projectDropBounds:{deleted:{group:'deleted',bounds}},action(_cx,_command,payload){assignments.push(payload);}};
  startProjectDrag(view,project,{button:'left',position:{x:10,y:100}});
  const event={position:{x:30,y:20},pressed_button:'left',bounds};moveProjectDrag(view,event,cx);trackProjectDrop(view,'current',event,cx);
  finishProjectDrag(view,{projects:[project],groups:[{id:'current'}]},event,cx);
  assert.deepEqual(assignments,[{project:'p1',group:'current'}]);
});

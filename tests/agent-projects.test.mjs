import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNGROUPED, agentGroups, agentProjects, initAgentProjectChoice, chooseAgentGroup, selectedAgentProject } from '../config/mods/desk/agent-projects.js';

const snapshot={groups:[{id:'g2',name:'Side projects'},{id:'g1',name:'Workspace'}],projects:[
  {id:'p1',name:'Mobile',path:'/work/mobile',group:'g1'}, {id:'p2',name:'API',path:'/work/backend',group:'g1'},
  {id:'p3',name:'Personal',group:'g2'}, {id:'p4',name:'Loose'}, {id:'p5',name:'Orphan',group:'removed'},
  {id:'p6',name:'Archived',group:'g1',archived:true}, {id:'p7',name:'Closing',group:'g1',removing:123}
]};
test('group-first choices retain Explorer order and keep legacy projects under Ungrouped', () => {
  assert.deepEqual(agentGroups(snapshot).map(group=>[group.id,group.count]),[['g2',1],['g1',2],[UNGROUPED,2]]);
  assert.deepEqual(agentProjects(snapshot,null),[]);
  assert.deepEqual(agentProjects(snapshot,UNGROUPED).map(project=>project.id),['p4','p5']);
  const view={project:'p1'};initAgentProjectChoice(view,snapshot);assert.equal(view.agentGroup,null);assert.equal(view.project,'');assert.equal(selectedAgentProject(view,snapshot),null);
});
test('searches stay within the chosen group and match project names or paths without changing source data', () => {
  const before=JSON.stringify(snapshot);
  assert.deepEqual(agentGroups(snapshot,' SIDE ').map(group=>group.id),['g2']);
  assert.deepEqual(agentProjects(snapshot,'g1','MOBILE').map(project=>project.id),['p1']);
  assert.deepEqual(agentProjects(snapshot,'g1','backend').map(project=>project.id),['p2']);
  assert.deepEqual(agentProjects(snapshot,'g1','Personal'),[]);assert.equal(JSON.stringify(snapshot),before);
});
test('sidebar project context preselects its group; changing groups invalidates the old project', () => {
  const view={agentProjectSearch:{set_value(value){this.value=value;}}};
  initAgentProjectChoice(view,snapshot,'p1');assert.equal(view.agentGroup,'g1');assert.equal(selectedAgentProject(view,snapshot).id,'p1');
  chooseAgentGroup(view,'g2');assert.equal(view.project,'');assert.equal(view.agentProjectSearch.value,'');assert.equal(selectedAgentProject(view,snapshot),null);
  view.project='p1';assert.equal(selectedAgentProject(view,snapshot),null);
  view.project='p3';assert.equal(selectedAgentProject(view,snapshot).id,'p3');
  view.agentChoosingGroup=true;assert.equal(selectedAgentProject(view,snapshot),null);
  initAgentProjectChoice(view,snapshot,'p5');assert.equal(view.agentGroup,UNGROUPED);
});
test('deleted or moved selections cannot start an agent under an outdated group', () => {
  const view={agentGroup:'g1',project:'p1'};
  assert.equal(selectedAgentProject(view,{...snapshot,projects:snapshot.projects.filter(project=>project.id!=='p1')}),null);
  assert.equal(selectedAgentProject(view,{...snapshot,groups:[]}),null);
  assert.equal(selectedAgentProject(view,{...snapshot,projects:snapshot.projects.map(project=>project.id==='p1'?{...project,group:'g2'}:project)}),null);
});

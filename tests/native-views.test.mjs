// Run real screen functions with a minimal fluent-element host. No native core,
// model, network request, or click callback is executed by this test host.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const host = `
export const context = { props: {}, shared: {}, text: [] };
export function element() { let node; node = new Proxy({}, {get(_t,key) {
  if (key === 'when') return (condition, callback) => { if(condition) callback(node); return node; };
  if (key === 'child') return value => { if(typeof value === 'string') context.text.push(value); return node; };
  return () => node;
}}); return node; }
export const div=element, v_flex=element, h_flex=element;
export const Input={new:element}, Textarea={new:element};
export const props=()=>context.props, shared=key=>context.shared[key], setShared=(key,value)=>context.shared[key]=value;
export const agents=()=>[], theme=()=>new Proxy({}, {get:()=> '#aabbcc'});
export const run=()=>{}, closeOverlay=()=>{}, openOverlay=()=>{};
`;
const hostURL = 'data:text/javascript,' + encodeURIComponent(host);
registerHooks({ resolve(specifier, context, next) {
  if (['herdr', 'gpui-kit', 'gpui-base'].includes(specifier)) return { url: hostURL, shortCircuit: true };
  return next(specifier, context);
} });
const { context } = await import(hostURL);
const { extraForm, kanbanScreen } = await import('../config/mods/desk/screens.js');
const { sidebar, groupForm } = await import('../config/mods/desk/groups.js');
const { element } = await import(hostURL);
const snapshot = {
  projects: [{ id: 'p1', name: 'Koordinator' }],
  workers: [{ id: 'w1', project: 'p1', name: 'Backend', provider: 'claude', role: 'worker' }],
  tasks: [{ id: 'task1', project: 'p1', worker: 'w1', title: 'Ringkasan', description: 'My original task', stage: 'backlog', status: 'backlog' }]
};
const view = () => ({ project: 'p1', assignedWorker: '', priority: 'normal', category: 'build', handle: {}, name: {}, task: {}, tokenInput: {}, hostInput: {}, searchInput: { value: () => 'Ringkasan' }, connectionProvider: 'github' });
const reset = (language = 'en') => { context.props = {}; context.shared = { 'desk.snapshot': snapshot, 'desk.locale': language }; context.text = []; };
test('task forms render with existing tasks in both languages without changing user titles', () => {
  for (const language of ['en', 'id']) for (const mode of ['new-task', 'queue-task', 'move-task', 'connect']) {
    reset(language); context.props = { mode, task: 'task1' };
    const current = view(); current.hostInput.value = () => 'github.com';
    assert.doesNotThrow(() => extraForm(current, {}));
    if (mode === 'queue-task' || mode === 'move-task') assert.ok(context.text.includes('Ringkasan'));
    if (mode === 'new-task') assert.ok(context.text.includes(language === 'en' ? 'NEW TASK' : 'TUGAS BARU'));
  }
});
test('Kanban project/search filters work in both languages and preserve project/task names', () => {
  for (const language of ['en', 'id']) {
    reset(language); const current = view(); current.projectFilter = 'p1';
    assert.doesNotThrow(() => kanbanScreen(current, {}));
    assert.ok(context.text.includes('Koordinator')); assert.ok(context.text.includes('Ringkasan'));
    assert.ok(context.text.includes(language === 'en' ? 'ALL PROJECTS' : 'SEMUA PROYEK'));
    assert.ok(context.text.includes(language === 'en' ? 'SELECT WORKER & RUN' : 'PILIH WORKER & JALANKAN'));
  }
});
test('sidebar renders named groups, ungrouped legacy projects and persistent collapse state', () => {
  reset();
  const state = { ...snapshot, groups: [{ id: 'g1', name: 'Ringkasan' }], projects: [
    { id: 'p1', name: 'adminpanel-be', group: 'g1' }, { id: 'p2', name: 'auth-service', group: 'g1' },
    { id: 'p3', name: 'Legacy repo' }, { id: 'p4', name: 'Orphan repo', group: 'missing' }
  ] };
  const card = project => element().child(project.name);
  sidebar(state, [], card);
  for (const name of ['Ringkasan', 'adminpanel-be', 'auth-service', 'Legacy repo', 'Orphan repo', 'UNGROUPED']) assert.ok(context.text.includes(name));
  context.shared['desk.collapsedGroups'] = { g1: true }; context.text = [];
  sidebar(state, [], card);
  assert.ok(context.text.includes('Ringkasan')); assert.ok(context.text.includes('Legacy repo'));
  assert.ok(!context.text.includes('adminpanel-be')); assert.ok(!context.text.includes('auth-service'));
  context.text = []; sidebar(snapshot, [], card);
  assert.ok(context.text.includes('Koordinator')); assert.ok(!context.text.includes('UNGROUPED'));
});
test('group editor and project group picker render in English and Indonesian with empty/legacy data', () => {
  for (const language of ['en', 'id']) for (const mode of ['group', 'project-group']) {
    reset(language); context.props = { mode, project: 'p1' };
    assert.doesNotThrow(() => groupForm(view(), {}));
    if (mode === 'group') assert.ok(context.text.includes(language === 'en' ? 'NEW GROUP' : 'GRUP BARU'));
    context.shared['desk.snapshot'] = { ...snapshot, groups: [{ id: 'g1', name: 'Airpay' }] };
    context.props.group = 'g1'; context.text = [];
    assert.doesNotThrow(() => groupForm(view(), {}));
    assert.ok(context.text.includes(mode === 'group' ? language === 'en' ? 'MANAGE GROUP' : 'KELOLA GRUP' : 'Airpay'));
  }
});

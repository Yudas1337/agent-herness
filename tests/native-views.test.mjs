// Run real screen functions with a minimal fluent-element host. No native core,
// model, network request, or click callback is executed by this test host.
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const host = `
export const context = { props: {}, shared: {}, text: [] };
export function element() { let node,elementId; node = new Proxy({}, {get(_t,key) {
  if (key === 'id') return value => { elementId=value; return node; };
  if (key === 'on_click') return callback => { (context.clicks ||= {})[elementId]=callback; return node; };
  if (key === 'when') return (condition, callback) => { if(condition) callback(node); return node; };
  if (key === 'child') return value => { if(typeof value === 'string') context.text.push(value); return node; };
  return () => node;
}}); return node; }
export const svg=element, div=element, v_flex=element, h_flex=element;
export const Input={new:element}, Textarea={new:element}, Slider={new:element}, SliderTrack={new:element}, SliderIndicator={new:element}, SliderThumb={new:element};
const state=options=>{if(context.rendering)throw Error('Cannot create state during render');let value=options?.value||'';return {on(){},value:()=>value,set_value(next){value=next;},set_masked(){},focus(){}};};
export const InputState={new:state}, TextareaState={new:state},EditorState={new:state},Editor={new:element}, checking=()=>context.checking ?? true, pickFolder=async()=>context.pickFolder?.()??null, pickFiles=async()=>null;
export class View {}
export const ScrollHandle={new:()=>({})}, terminals=()=>[],spaces=()=>[],focused=()=>({}),setAgentOrder=()=>{},exec=(...args)=>context.exec?.(...args),window=()=>({}),setWindowTitle=()=>{},nextCommand=()=>{};
export const SliderState={new:()=>({on(){},set_value(){}})};
export const props=()=>context.props, shared=key=>context.shared[key], setShared=(key,value)=>context.shared[key]=value;
export const agents=()=>[], theme=()=>new Proxy({}, {get:()=> '#aabbcc'});
export const appHome=()=>'', readTextFile=async path=>context.files?.[path]??null, writeTextFile=async(path,text,expected)=>{if(context.failPath===path)throw Error('Fixture write failure');if((context.files?.[path]??null)!==expected)throw Error('Changed');(context.files ||= {})[path]=text;}, notify=()=>{};
export const run=(...args)=>(context.commands ||= []).push(args), closeOverlay=id=>context.closeOverlay?.(id), openOverlay=()=>{};
`;
const hostURL = 'data:text/javascript,' + encodeURIComponent(host);
registerHooks({ resolve(specifier, context, next) {
  if (['herdr', 'gpui-kit', 'gpui-base'].includes(specifier)) return { url: hostURL, shortCircuit: true };
  return next(specifier, context);
} });
const { context } = await import(hostURL);
const { extraForm, kanbanScreen } = await import('../config/mods/desk/screens.js');
const { sidebar, groupForm } = await import('../config/mods/desk/groups.js');
const { sourceControlScreen } = await import('../config/mods/desk/source-control.js');
const { jiraScreen, jiraForm } = await import('../config/mods/desk/jira.js');
const { newProjectForm, createNewProject } = await import('../config/mods/desk/project-create.js');
const { default: Desk } = await import('../config/mods/desk/main.js');
const {connectionForm,connectionTarget}=await import('../config/mods/desk/connections.js');
const {initApiClient,apiClient,openApiClient,apiRun,apiScopeChange,apiScopeTree}=await import('../config/mods/desk/api-client.js');
const {apiFieldValues,setApiFields,apiFields}=await import('../config/mods/desk/api-fields.js');
const { agentProjectPicker } = await import('../config/mods/desk/agent-project-picker.js');
const { profileForm } = await import('../config/mods/desk/profiles.js');
const {workerBranches}=await import('../config/mods/desk/worker-tree.js');
const {workerBranch}=await import('../config/mods/desk/worker-card.js');
const {teamForm}=await import('../config/mods/desk/team-ui.js');
const {statusColor}=await import('../config/mods/desk/worker-status.js');
const {providerPanel,metricSummary}=await import('../config/mods/desk/provider-panel.js');
const {decisionCard,initDecisionInputs}=await import('../config/mods/desk/decisions.js');
const {boardResourcesCard}=await import('../config/mods/desk/board-resources-card.js');
const {responseForm,responseItems,openResponses}=await import('../config/mods/desk/response-center.js');
const {permissionForm}=await import('../config/mods/desk/permission-settings.js');
const { focusedWorker, revealWorker, revealIndex } = await import('../config/mods/desk/explorer-selection.js');
const { workerTabs, pinWorkerTab, closeWorkerTab } = await import('../config/mods/desk/worker-tabs.js');
const { element } = await import(hostURL);
const snapshot = { decisions: [],
  projects: [{ id: 'p1', name: 'Koordinator' }],
  workers: [{ id: 'w1', project: 'p1', name: 'Backend', provider: 'claude', role: 'worker' }],
  tasks: [{ id: 'task1', project: 'p1', worker: 'w1', title: 'Ringkasan', description: 'My original task', stage: 'backlog', status: 'backlog' }]
};
const view = () => ({ project: 'p1', assignedWorker: '', priority: 'normal', category: 'build', handle: {}, name: {}, task: {}, tokenInput: {}, hostInput: {}, searchInput: { value: () => 'Ringkasan' }, connectionProvider: 'github' });
const reset = (language = 'en') => { context.props = {}; context.shared = { 'desk.snapshot': snapshot, 'desk.locale': language }; context.text = []; };

test('API client opens in the existing right split and renders request, auth, environment and response tabs in EN/ID',()=>{
  for(const language of ['en','id']){
    reset(language);context.props={part:'board'};const current={};initApiClient(current,{timer:{every(){}},notify(){}});
    openApiClient();assert.equal(context.shared['desk.rightView'],'api');
    for(const tab of ['params','headers','body','auth','environment','saved','scope']){current.apiTab=tab;context.rendering=true;try{apiClient(current,{});}finally{context.rendering=false;}}
    for(const label of ['API CLIENT','GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','Bearer','Basic','local','dev'])assert.ok(context.text.includes(label),label);
    assert.ok(context.text.includes(language==='en'?'Send request':'Kirim request'));
    context.clicks['api-close']({},{});assert.equal(context.shared['desk.rightView'],'worker');
  }
});

test('API send uses a disposable file, keeps HTTP error responses and scopes saved data',async()=>{
  reset();context.props={part:'board'};context.checking=false;context.files={};let payload;
  context.exec=async(_program,args)=>{assert.equal(args.length,2);assert.ok(args[1].startsWith('@'));payload=JSON.parse(context.files[args[1].slice(1)]);return {code:0,stdout:JSON.stringify({status:401,statusText:'Unauthorized',headers:{'content-type':'application/json'},body:'{"error":"fixture"}',durationMs:8,bytes:19,truncated:false})};};
  const current={};initApiClient(current,{timer:{every(){}},notify(){}});current.apiURL.set_value('http://localhost/test');current.apiReady=true;
  const pending=[],cx={notify(){},spawn(task){pending.push(task(cx));}};
  try{apiRun(current,cx,'send');await Promise.all(pending);assert.equal(payload.operation,'send');assert.equal(payload.request.url,'http://localhost/test');assert.equal(current.apiResponse.status,401);assert.match(current.apiResponseText.value(),/fixture/);assert.ok(Object.values(context.files).every(value=>value===''));current.apiAuthToken.set_value('fixture-token');apiScopeChange(current,cx,'group:g2');assert.equal(current.apiAuthToken.value(),'');assert.equal(current.apiResponse,null);}
  finally{await Promise.all(pending);delete context.exec;delete context.files;delete context.checking;}
});

test('API client selects a scope after the workspace snapshot arrives',async()=>{
  reset();context.checking=false;context.shared['desk.snapshot']={projects:[],workers:[],groups:[]};context.files={};
  context.exec=async()=>({code:0,stdout:JSON.stringify({requests:[],environments:[{id:'local',name:'local',variables:{baseUrl:'http://localhost:3000'}}]})});
  let tick;const pending=[],cx={notify(){},spawn(task){pending.push(task(cx));},timer:{every(_ms,callback){tick=callback;}}};const current={};
  try{initApiClient(current,cx);assert.equal(current.apiScope,'');openApiClient();context.shared['desk.snapshot']=snapshot;tick(cx);await Promise.all(pending);assert.equal(current.apiScope,'project:p1');assert.equal(current.apiReady,true);assert.match(current.apiVariables.value(),/baseUrl/);}
  finally{delete context.checking;delete context.exec;delete context.files;}
});

test('header and param tables edit native rows, preserve legacy requests and toggle or remove rows in EN/ID',()=>{
  for(const language of ['en','id'])for(const kind of ['headers','params']){
    reset(language);const current={};initApiClient(current,{timer:{every(){}},notify(){}});
    setApiFields(current,kind,{'X-Fixture':['first','second']});
    assert.deepEqual(apiFieldValues(current,kind).map(row=>row.value),['first','second']);
    context.rendering=true;try{apiFields(current,kind);}finally{context.rendering=false;}
    for(const label of [language==='en'?'Key':'Key',language==='en'?'Value':'Nilai',language==='en'?'Description':'Deskripsi'])assert.ok(context.text.includes(label),label);
    assert.ok(!context.text.some(text=>text.includes('JSON')));
    const rows=current.apiFieldRows[kind],first=rows[0],id=first.id;
    context.clicks['api-'+kind+'-enabled-'+id]({},{notify(){}});assert.equal(apiFieldValues(current,kind)[0].enabled,false);
    first.description.set_value('Notes');assert.equal(apiFieldValues(current,kind)[0].description,'Notes');
    context.clicks['api-'+kind+'-remove-'+id]({},{notify(){}});assert.equal(apiFieldValues(current,kind).length,1);
    const count=current.apiFieldRows[kind].length;context.clicks['api-'+kind+'-add']({},{notify(){}});assert.equal(current.apiFieldRows[kind].length,count+1);
    const saved=apiFieldValues(current,kind);setApiFields(current,kind,saved);assert.deepEqual(apiFieldValues(current,kind),saved);
  }
});

test('API scope picker nests projects under collapsible groups and preserves independent group/project selection',()=>{
  for(const language of ['en','id']){
    reset(language);context.shared['desk.snapshot']={...snapshot,groups:[{id:'g1',name:'Work'},{id:'g2',name:'Personal'},{id:'empty',name:'Empty'}],projects:[{id:'a',name:'API',group:'g1'},{id:'b',name:'Mobile',group:'g1'},{id:'c',name:'Website',group:'g2'},{id:'d',name:'Legacy',group:'gone'},{id:'hidden',name:'Archived',group:'g1',archived:true}]};
    const current={},cx={notify(){}};initApiClient(current,{...cx,timer:{every(){}}});
    apiScopeTree(current,cx);assert.ok(context.text.indexOf('Work')<context.text.indexOf('API'));assert.ok(context.text.indexOf('Mobile')<context.text.indexOf('Personal'));assert.ok(context.text.includes('Legacy'));assert.ok(context.text.includes(language==='en'?'UNGROUPED':'TANPA GRUP'));assert.ok(context.text.includes('Empty'));assert.ok(!context.text.includes('Archived'));
    const original=current.apiScope;context.clicks['api-scope-toggle-g1']({},cx);assert.equal(current.apiScope,original);context.text=[];apiScopeTree(current,cx);assert.ok(!context.text.includes('API'));assert.ok(context.text.includes('Website'));
    context.clicks['api-scope-group:g1']({},cx);assert.equal(current.apiScope,'group:g1');context.text=[];apiScopeTree(current,cx);assert.ok(context.text.includes('API'));
    current.apiURL.set_value('http://localhost/unsaved');context.clicks['api-scope-group:g1']({},cx);assert.equal(current.apiURL.value(),'http://localhost/unsaved');
    context.clicks['api-scope-project:b']({},cx);assert.equal(current.apiScope,'project:b');
    current.apiBusy=true;context.clicks['api-scope-toggle-g1']({},cx);assert.equal(current.apiScopeCollapsed.g1,false);
  }
});

test('board Cost / Quota displays live quota source and honest cost availability in EN/ID',()=>{
  const state={workers:[{id:'source',name:'Source session',provider:'codex'}],providerMetrics:[{id:'source',provider:'codex',observedAt:'2026-12-31T09:00:00Z',limits:[{name:'primary',windowMinutes:10080,remainingPercent:94,resetAt:'2099-01-06T09:21:00Z'}]}]};
  for(const language of ['en','id']){
    reset(language);context.shared['desk.selectedWorker']='source';boardResourcesCard(state);
    assert.ok(context.text.includes('94%'));assert.ok(context.text.includes(language==='en'?'left':'tersisa'));assert.ok(!context.text.some(text=>text.startsWith('$')));assert.ok(context.text.includes(language==='en'?'Codex · Weekly limit':'Codex · Limit mingguan'));
    context.text=[];boardResourcesCard({...state,usage:[{provider:'claude',totalCostUSD:11.75,baselineCostUSD:10}]});assert.ok(context.text.includes('$1.75'));assert.ok(context.text.includes('94%'));
    context.text=[];boardResourcesCard({});assert.ok(context.text.includes(language==='en'?'Waiting for provider metadata':'Menunggu metadata provider'));assert.ok(!context.text.includes('$0.00'));
  }
});

test('response popup renders pending decisions and native dialogs without selecting a session in EN/ID',()=>{
  const state={decisions:[{id:'q',kind:'question',status:'pending',question:'Choose registration',choices:['Self registration']}],workers:[{id:'waiting',name:'Waiting worker',provider:'codex',status:'blocked'}]};
  for(const language of ['en','id']){
    reset(language);context.shared['desk.selectedWorker']='lead';
    const view={responseSelected:'waiting',responseData:{worker:'waiting',screen:'May I run the command?\n1. Yes\n2. No',version:'review'}};
    responseForm(view,{},state);assert.ok(context.text.includes('Waiting worker'));assert.ok(context.text.includes(language==='en'?'Confirm / Enter':'Konfirmasi / Enter'));assert.ok(context.text.includes('Choose registration'));assert.equal(context.shared['desk.selectedWorker'],'lead');
    assert.equal(responseItems({...state,workers:[...state.workers,{id:'archived',archived:true,status:'blocked'}]}).workers.length,1);
    assert.equal(responseItems(state,[{id:'waiting',status:'working',observed:'blocked'}]).workers.length,0);
    context.text=[];permissionForm({permissionMode:'full-access'},{});assert.ok(context.text.includes(language==='en'?'Ask for approval':'Minta izin'));assert.ok(context.text.includes('Full Access'));
  }
  reset();openResponses({decisions:[],workers:[{id:'single',status:'blocked',terminal:'t1'}]});assert.equal(context.shared['desk.selectedWorker'],'single');
});

test('question cards retain long options and expose custom answers only for questions in EN/ID',()=>{
  for(const language of ['en','id']){
    reset(language);const question={id:'q1',kind:'question',status:'pending',question:'How should registration work?',choices:['Allow an owner to register and create a merchant, then wait for an administrator to activate the selected products.']};
    const current=view();initDecisionInputs(current,{decisions:[question]});context.rendering=true;try{decisionCard(current,question,{});}finally{context.rendering=false;}assert.ok(context.text.includes(question.choices[0]));assert.ok(context.text.includes(language==='en'?'Or write your own answer':'Atau tulis jawaban sendiri'));assert.ok(current.decisionInputs.has('q1'));
    context.text=[];decisionCard(current,{...question,id:'p1',kind:'proposal',choices:['approve','reject']},{});assert.ok(!context.text.includes(language==='en'?'Or write your own answer':'Atau tulis jawaban sendiri'));
  }
});

test('provider status renders weekly metadata and honest missing values in English and Indonesian',()=>{
  for(const language of ['en','id']){
    reset(language);const metric={id:'w1',provider:'codex',model:'gpt-example',effort:'medium',context:{remainingPercent:87,usedTokens:71100,windowTokens:475000},limits:[{name:'primary',windowMinutes:10080,remainingPercent:94,resetAt:'2099-01-01T00:00:00Z'}]};
    providerPanel({...snapshot,providerMetrics:[metric]},snapshot.workers[0]);assert.ok(context.text.includes('gpt-example'));assert.ok(context.text.includes(language==='en'?'Weekly limit':'Limit mingguan'));assert.ok(context.text.includes(language==='en'?'94% left':'94% tersisa'));
    assert.match(metricSummary(metric),/87%/);context.text=[];providerPanel(snapshot,snapshot.workers[0]);assert.ok(context.text.includes(language==='en'?'Account limits not reported by this provider':'Limit akun belum dilaporkan provider'));
    context.props={mode:'delegate-policy',worker:'w1'};context.shared['desk.snapshot']={...snapshot,workers:[{...snapshot.workers[0],role:'coordinator',terminal:'t1',autoDelegate:true}],decisions:[{id:'q1',kind:'proposal',status:'pending',to:'t1',question:'Example proposal'}]};
    teamForm({...view(),delegateEnabled:true},{});assert.ok(context.text.includes(language==='en'?'Process pending proposals':'Proses usulan menunggu'));
  }
});

test('worker trees nest explicit team members once and keep unrelated repositories separate',()=>{
  const workers=[{id:'a',name:'Lead',role:'coordinator',project:'p1'},{id:'b',name:'Architect',role:'worker',project:'p1',coordinator:'a'},{id:'c',role:'worker',project:'p2',coordinator:'a'},{id:'d',project:'p1',role:'worker'}];
  const tree=workerBranches(workers,'p1');assert.deepEqual(tree.map(row=>row.worker.id),['a','d']);assert.deepEqual(tree[0].children.map(row=>row.id),['b']);
  assert.deepEqual(workerBranches(workers,'p2').map(row=>row.worker.id),['c']);
  for(const language of ['en','id']){
    reset(language);workerBranch({...snapshot,workers},tree[0]);assert.ok(context.text.includes('Lead'));assert.ok(context.text.includes('Architect'));
    context.shared['desk.collapsedCoordinators']={a:true};context.text=[];workerBranch({...snapshot,workers},tree[0]);assert.ok(!context.text.includes('Architect'));
    context.props={mode:'agent-message',worker:'a'};context.shared['desk.snapshot']={...snapshot,workers:[...workers,{id:'e',name:'Other lead',role:'coordinator'}],messages:[{from:'a',to:'e',text:'Public contract',status:'sent'}]};
    assert.doesNotThrow(()=>teamForm({...view(),teamMessage:{},teamRecipient:'e'},{}));assert.ok(context.text.includes('Public contract'));
  }
});

test('assigning a coordinator lists only the worker project group and translates every dialog control',()=>{
  for(const language of ['en','id']){
    reset(language);context.props={mode:'worker-coordinator',worker:'w1'};
    context.shared['desk.snapshot']={...snapshot,groups:[{id:'g1'},{id:'g2'}],projects:[{id:'p1',group:'g1'},{id:'p2',group:'g1'},{id:'p3',group:'g2'}],workers:[snapshot.workers[0],{id:'lead1',name:'Same group lead',project:'p2',role:'coordinator'},{id:'lead2',name:'Other group lead',project:'p3',role:'coordinator'}]};
    teamForm({...view(),teamRecipient:'lead1',teamMessage:{}},{});
    assert.ok(context.text.includes('Same group lead'));assert.ok(!context.text.includes('Other group lead'));
    assert.ok(context.text.includes(language==='en'?'SAVE':'SIMPAN'));assert.ok(context.text.includes(language==='en'?'ASSIGN COORDINATOR':'ATUR KOORDINATOR'));
  }
});

test('opening workers reveals only their project and retains other group collapse choices', () => {
  reset();const state={...snapshot,groups:[{id:'g1'},{id:'g2'}],projects:[{id:'p1',group:'g1'},{id:'p2',group:'g1'}],workers:[{id:'w1',project:'p1',terminal:'t1',tab:'a',space:'s'},{id:'w2',project:'p2',terminal:'t2',tab:'b',space:'s'}]};
  context.shared['desk.collapsedGroups']={g1:true,g2:true};
  revealWorker(state,state.workers[0]);assert.equal(context.shared['desk.expandedProject'],'p1');
  revealWorker(state,state.workers[1]);assert.equal(context.shared['desk.expandedProject'],'p2');
  assert.deepEqual(context.shared['desk.collapsedGroups'],{g1:false,g2:true});
  assert.equal(focusedWorker(state,{terminal:'t2'}).id,'w2');assert.equal(focusedWorker(state,{}),null);assert.equal(revealIndex(state,state.workers[1]),0);
  assert.equal(workerTabs(state).length,2);
});

test('worker tabs pin first, close without archiving and reopen from Explorer without duplicates',()=>{
  reset();const state={...snapshot,workers:[...snapshot.workers,{id:'w2',project:'p1'},{id:'w3',project:'p1'}]};
  for(const worker of state.workers)revealWorker(state,worker);
  pinWorkerTab('w2');assert.deepEqual(workerTabs(state).map(tab=>tab.id),['w2','w1','w3']);
  assert.equal(closeWorkerTab(state,'w1','w1').id,'w3');assert.equal(state.workers[0].archived,undefined);
  assert.equal(closeWorkerTab(state,'w2','w3'),null);assert.equal(workerTabs(state).length,1);
  revealWorker(state,state.workers[0]);revealWorker(state,state.workers[0]);assert.deepEqual(workerTabs(state).map(tab=>tab.id),['w3','w1']);
  state.workers[0].archived=true;assert.deepEqual(workerTabs(state).map(tab=>tab.id),['w3']);
});

test('profile dialogs render create, transfer, reconnect and restore controls in EN/ID',()=>{
  for(const language of ['en','id'])for(const mode of ['profiles','profile-project','profile-restore']){
    reset(language);context.props={mode,project:'p1',worker:'w1'};
    const current={...view(),profileRows:[{id:'default',name:'Workspace',current:true},{id:'second',name:'Personal'}],profileName:{},profileImportName:{},profileFile:{},profileBase:{},profileURL:{value:()=>''},profileAccounts:[]};
    for(const tab of mode==='profiles'?['profiles','transfer','projects']:['profiles']){
      current.profileTab=tab;context.text=[];assert.doesNotThrow(()=>profileForm(current,{}));
      if(mode==='profiles'&&tab==='transfer')assert.ok(context.text.includes(language==='en'?'IMPORT AS A NEW PROFILE':'IMPOR SEBAGAI PROFIL BARU'));
      if(mode==='profile-restore')assert.ok(context.text.some(text=>text.includes(language==='en'?'Use the current project HEAD':'Gunakan HEAD proyek saat ini')));
    }
  }
});

test('agent creation shows groups first and searches projects only within the selected group in EN/ID', () => {
  const state={...snapshot,groups:[{id:'g1',name:'Workspace'},{id:'g2',name:'Side projects'}],projects:[{id:'p1',name:'Mobile',group:'g1',path:'/work/mobile'},{id:'p2',name:'API',group:'g1',path:'/work/api'},{id:'p3',name:'Personal',group:'g2'}]};
  for(const language of ['en','id']) {
    reset(language);
    const current={...view(),agentGroup:null,agentChoosingGroup:true,agentGroupSearch:{value:()=> ''},agentProjectSearch:{value:()=> ''}};
    agentProjectPicker(current,state);assert.ok(context.text.includes('Workspace'));assert.ok(context.text.includes('Side projects'));assert.ok(!context.text.includes('Mobile'));
    current.agentGroup='g1';current.agentChoosingGroup=false;context.text=[];agentProjectPicker(current,state);
    assert.ok(context.text.includes('Mobile'));assert.ok(context.text.includes('API'));assert.ok(!context.text.includes('Personal'));assert.ok(context.text.includes(language==='en'?'Change group':'Ganti grup'));
    current.agentProjectSearch.value=()=> 'mobile';context.text=[];agentProjectPicker(current,state);assert.ok(context.text.includes('Mobile'));assert.ok(!context.text.includes('API'));
    current.agentProjectSearch.value=()=> 'no match';context.text=[];agentProjectPicker(current,state);assert.ok(context.text.includes(language==='en'?'No matching projects.':'Tidak ada proyek yang cocok.'));
    current.agentChoosingGroup=true;current.agentGroupSearch.value=()=> 'Side';context.text=[];agentProjectPicker(current,state);assert.ok(!context.text.includes('Workspace'));assert.ok(context.text.includes('Side projects'));
  }
});

test('new project forms render init, clone, location, group and account choices in both languages', () => {
  for(const language of ['en','id'])for(const mode of ['init','clone']) {
    reset(language);context.props={mode:'project-new'};
    context.shared['desk.snapshot']={...snapshot,groups:[{id:'g1',name:'Workspace'}]};
    const current={...view(),newProjectName:{value:()=> 'Fresh app'},projectBase:{value:()=> '/projects'},projectURL:{value:()=> 'https://gitlab.example.invalid/team/app.git'},projectMode:mode,projectAccounts:[{host:'gitlab.example.invalid',profile:'work'}]};
    assert.doesNotThrow(()=>newProjectForm(current,{}));
    for(const text of [language==='en'?'NEW PROJECT':'PROYEK BARU','/projects/Fresh app','Workspace','work',language==='en'?'Open existing project':'Buka proyek yang ada'])assert.ok(context.text.includes(text));
    assert.ok(context.text.includes(language==='en'?(mode==='clone'?'Clone & add':'Create project'):(mode==='clone'?'Clone & tambahkan':'Buat proyek')));
  }
});

test('embedded URL credentials are rejected before the create form sends a process argument', () => {
  let calls=0;const current={projectURL:{value:()=> 'https://user:fixture-secret@github.com/owner/repo.git'},action(){calls++;}};
  createNewProject(current,{notify(){}});assert.equal(calls,0);assert.match(current.error,/credentials/);assert.ok(!current.error.includes('fixture-secret'));
});

test('Git connections apply saved profiles to the selected group or repository in EN/ID',()=>{
  for(const language of ['en','id']){
    reset(language);context.props={mode:'connect'};
    const state={...snapshot,groups:[{id:'g1',name:'Work'},{id:'g2',name:'Personal'},{id:'empty',name:'Empty'}],projects:[{id:'a',name:'API',group:'g1'},{id:'b',name:'Mobile',group:'g1'},{id:'c',name:'Website',group:'g2'},{id:'d',name:'Legacy',group:'missing'}]};
    context.shared['desk.snapshot']=state;const sent=[];
    const current={...view(),connectionProject:'a',availableConnections:[{host:'gitlab.com',profile:'work'}],action(...args){sent.push(args);}};
    connectionForm(current,{});context.clicks['connection-scope-group']({},{notify(){}});
    assert.deepEqual(connectionTarget(current,state),{projects:['a','b']});
    context.text=[];connectionForm(current,{});assert.ok(context.text.includes(language==='en'?'All repositories in this group (2)':'Semua repository dalam grup ini (2)'));
    context.clicks['connection-profile-gitlab.com-work']({},{});assert.deepEqual(sent[0][2],{projects:['a','b'],host:'gitlab.com',profile:'work'});
    context.clicks['connection-group-g2']({},{notify(){}});assert.deepEqual(connectionTarget(current,state),{projects:['c']});
    context.clicks['connection-group-__ungrouped__']({},{notify(){}});assert.deepEqual(connectionTarget(current,state),{projects:['d']});
    context.clicks['connection-group-empty']({},{notify(){}});assert.equal(connectionTarget(current,state),null);
    const count=sent.length;context.clicks['connection-profile-gitlab.com-work']({},{});assert.equal(sent.length,count);
    current.connectionGroup='removed';assert.equal(connectionTarget(current,state),null);
    current.connectionScope='repository';assert.deepEqual(connectionTarget(current,state),{project:'a'});
    current.busy=true;context.clicks['connection-scope-group']({},{notify(){}});assert.equal(current.connectionScope,'repository');
  }
});

test('saving a Git profile assigns the selected group through one bulk call',async()=>{
  reset();context.checking=false;context.files={};context.props={mode:'connect',overlay:'git-connection'};
  context.shared['desk.snapshot']={...snapshot,groups:[{id:'g1',name:'Work'}],projects:[{id:'a',group:'g1'},{id:'b',group:'g1'}]};
  context.exec=async()=>({code:0,stdout:JSON.stringify({host:'gitlab.com',profile:'work'})});
  const calls=[],pending=[];const current=Object.assign(new Desk(),{connectionScope:'group',connectionGroup:'g1',connectionProvider:'gitlab',gitAuthType:'pat',hostInput:{value:()=> 'gitlab.com'},profileInput:{value:()=> 'work'},usernameInput:{value:()=>''},tokenInput:{value:()=> 'fixture-token',set_value(){}},async call(command,payload){calls.push([command,payload]);return command==='snapshot'?context.shared['desk.snapshot']:[];}});
  const cx={notify(){},spawn(task){pending.push(task(cx));}};
  const closed=[];context.closeOverlay=id=>{assert.equal(current.pendingConnection,null);assert.ok(Object.values(context.files).every(value=>value===''));closed.push(id);};
  try{
    current.connect(cx);await Promise.all(pending);assert.equal(current.error,'');assert.equal(current.busy,false);assert.deepEqual(calls[0],['connection-assign',{projects:['a','b'],host:'gitlab.com',profile:'work'}]);assert.equal(current.pendingConnection,null);assert.deepEqual(closed,['git-connection']);
    for(const failure of ['save','assign']){
      closed.length=0;pending.length=0;
      context.exec=async()=>failure==='save'?{code:1,stderr:JSON.stringify({error:'Save failed'})}:{code:0,stdout:JSON.stringify({host:'gitlab.com',profile:'work'})};
      current.call=async()=>{throw Error('Assignment failed');};
      current.connect(cx);await Promise.all(pending);assert.deepEqual(closed,[]);assert.match(current.error,/failed/i);assert.equal(current.busy,false);assert.equal(current.pendingConnection,null);
    }
  }
  finally{delete context.checking;delete context.exec;delete context.files;delete context.closeOverlay;}
});

test('agent name is shown before the scrolling project picker and submitted for either role', () => {
  for(const language of ['en','id'])for(const role of ['worker','coordinator']) {
    reset(language);context.props={mode:'worker'};
    context.shared['desk.snapshot']={...snapshot,groups:[{id:'g1',name:'Workspace'}],projects:[{id:'p1',name:'API',group:'g1'}]};
    const sent=[];const current=Object.assign(new Desk(),view(),{role,provider:'codex',agentGroup:'g1',agentChoosingGroup:false,agentGroupSearch:{value:()=>''},agentProjectSearch:{value:()=>''},name:{value:()=> 'Backend agent'},action(...args){sent.push(args);}});
    current.dialog({});
    const nameLabel=language==='en'?'NAME':'NAMA',groupLabel=language==='en'?'GROUP':'GRUP';
    assert.ok(context.text.indexOf(nameLabel)>=0);
    assert.ok(context.text.indexOf(nameLabel)<context.text.indexOf(groupLabel),'name must remain above the project picker');
    context.clicks['dialog-submit']({},{});
    assert.equal(sent[0][1],'start-worker');assert.equal(sent[0][2].name,'Backend agent');assert.equal(sent[0][2].role,role);
  }
});

test('open existing keeps its dialog alive until registration completes, including cancel and failure', async () => {
  for (const outcome of ['success','cancel','failure']) {
    reset(); context.props={mode:'project-new',overlay:'new-project'};context.checking=false;
    let closed=false,finishPick;const pending=[];const calls=[];
    context.closeOverlay=id=>{assert.equal(id,'new-project');closed=true;};
    context.pickFolder=()=>new Promise(resolve=>{finishPick=resolve;});
    const current=Object.assign(new Desk(),{newProjectName:{value:()=>''},projectBase:{value:()=>''},projectURL:{value:()=>''},projectMode:'init',async call(command,payload){assert.equal(closed,false);calls.push([command,payload]);if(outcome==='failure')throw Error('Invalid Git project');return snapshot;}});
    const cx={notify(){},spawn(task){if(!closed)pending.push(task(cx));}};
    try {
      newProjectForm(current,cx);context.clicks['project-open-existing']({},cx);
      assert.equal(closed,false,'dialog must own the pending picker until it finishes');
      assert.equal(current.busy,true);assert.equal(typeof finishPick,'function');
      finishPick(outcome==='cancel'?null:'/projects/existing');await Promise.all(pending);
      assert.equal(current.busy,false);assert.equal(closed,outcome==='success');
      assert.deepEqual(calls.map(row=>row[0]),outcome==='cancel'?[]:outcome==='failure'?['add-project']:['add-project','snapshot']);
      if(outcome!=='cancel')assert.deepEqual(calls[0][1],{path:'/projects/existing'});
    } finally { delete context.checking;delete context.pickFolder;delete context.closeOverlay; }
  }
});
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

test('group editor renders parent folders with repo children and supports collapsed source folders', () => {
  for(const language of ['en','id']) {
    reset(language);context.props={mode:'group',group:'side'};
    context.shared['desk.snapshot']={...snapshot,groups:[{id:'work',name:'Workspace'},{id:'side',name:'Side projects'}],projects:[{id:'p1',name:'Mobile',group:'work'},{id:'p2',name:'Backend',group:'work'}]};
    let current=view();current.name={value:()=> 'Side projects'};groupForm(current,{});
    assert.ok(context.text.indexOf('Workspace')<context.text.indexOf('Mobile'));
    assert.ok(context.text.indexOf('Workspace')<context.text.indexOf('Side projects'));
    assert.ok(context.text.includes('Backend'));assert.ok(!context.text.some(text=>text.startsWith('Current group:')));
    assert.ok(context.text.includes(language==='en'?'DESTINATION':'TUJUAN'));
    current.groupTreeCollapsed={work:true};context.text=[];groupForm(current,{});assert.ok(context.text.includes('Workspace'));assert.ok(!context.text.includes('Mobile'));
  }
});
test('source control renders explicit repo/worktree context and staged-only commit controls', () => {
  reset(); const current = view(); current.gitTarget = { project: 'p1' }; current.gitMessage = { value: () => 'Reviewed commit' };
  current.gitData = { target: current.gitTarget, cwd: 'C:/repo', branch: 'feature/test', version: {}, remotes: [{ name: 'origin', pushUrls: ['https://github.com/example/repo.git'] }], stagedCount: 1, files: [{ path: 'staged.txt', staged: true, code: 'M ' }, { path: 'unstaged.txt', unstaged: true, code: ' M' }] };
  current.gitRemote = 'origin';
  assert.doesNotThrow(() => sourceControlScreen(current, {}));
  for (const text of ['feature/test', 'staged.txt', 'unstaged.txt', 'Commit staged', 'Push → origin/feature/test', 'COMMIT MESSAGE · STAGED FILES ONLY']) assert.ok(context.text.includes(text));
});
test('Jira connection, import and workflow forms render in both languages without translating issue titles', () => {
  for (const language of ['en', 'id']) {
    reset(language);
    context.shared['desk.snapshot'] = { ...snapshot, jiraSites: [{ id: 'j1', name: 'Jira', site: 'https://example.atlassian.net', projectKey: 'DEMO', autoSync: true, intervalSeconds: 300 }] };
    const current = { ...view(), jiraSite: 'j1', jiraSelected: new Set(), jiraQuery: {}, jiraResults: { issues: [{ id: 'j1:1', site: 'j1', issueId: '1', key: 'DEMO-1', title: 'Ringkasan', status: 'To Do' }] }, jiraAuthType: 'api', jiraAutoSync: true };
    assert.doesNotThrow(() => jiraScreen(current, {})); assert.ok(context.text.includes('Ringkasan'));
    for (const type of ['api', 'oauth']) {
      context.props = { mode: 'jira-connect' }; context.text = []; current.jiraAuthType = type;
      assert.doesNotThrow(() => jiraForm(current, {}));
      assert.ok(context.text.includes(type === 'api' ? 'API TOKEN' : 'CLIENT SECRET'));
    }
    context.props = { mode: 'jira-transition', task: 'task1' }; context.text = [];
    current.jiraTransitions = [{ id: '31', name: 'Finish', to: 'Done', requiredFields: [] }]; current.jiraTransition = '31';
    assert.doesNotThrow(() => jiraForm(current, {})); assert.ok(context.text.includes('Finish → Done'));
  }
});

test('source control renders while initial status is still loading', () => {
 reset(); const current = view(); current.gitData = null; current.gitMessage = {value: () => ''};
 assert.doesNotThrow(() => sourceControlScreen(current, {}));
});
test('session archive and history controls render in both languages', async () => {
 const {sessionForm} = await import('../config/mods/desk/sessions.js');
 for(const language of ['en','id']) for(const mode of ['session-archive','archived-workers','project-remove']) {
 reset(language);context.props={mode,worker:'w1',project:'p1'};
 assert.doesNotThrow(() => sessionForm(view(), {}));
 if(mode !== 'project-remove') assert.ok(context.text.includes(language==='en' ? mode==='session-archive'?'CLOSE & ARCHIVE SESSION':'ARCHIVED SESSIONS' : mode==='session-archive'?'TUTUP & ARSIPKAN SESI':'SESI DIARSIPKAN'));
 }
});

test('session close exposes explicit stop-and-archive confirmation in both languages', async () => {
  const {sessionForm}=await import('../config/mods/desk/sessions.js');
  for(const language of ['en','id']) {
    reset(language);context.props={mode:'session-archive',worker:'w1'};
    const current=view();sessionForm(current,{});
    assert.ok(context.text.includes('☐ '+(language==='en'?'Stop agent before archiving':'Hentikan agent sebelum mengarsipkan')));
    current.stopAgentOnArchive=true;context.text=[];sessionForm(current,{});
    assert.ok(context.text.includes(language==='en'?'Stop & archive':'Hentikan & arsipkan'));
    assert.ok(context.text.some(text=>text.includes(language==='en'?'stuck login':'login macet')));
  }
});

test('grouped toolbar menus and browser form render in both languages', async () => {
 const {toolbar,toolbarMenu,browserForm}=await import('../config/mods/desk/navigation.js');
 for(const language of ['en','id']) {
 reset(language);assert.doesNotThrow(()=>toolbar(view()));
 for(const menu of ['work','code','integrations','appearance','settings','create']) {context.props={mode:'toolbar-menu',menu};assert.doesNotThrow(()=>toolbarMenu(view(),{}));}
 context.props={mode:'browser'};assert.doesNotThrow(()=>browserForm({...view(),browserURL:{}},{}));
 }
});

test('failed visual layout saves roll back theme and transparency preferences using compare-and-swap', async () => {
 reset();const original=JSON.stringify({appearance:'dark',theme_dark:'agent-desk-charcoal-lime'});const prefs=JSON.stringify({transparency:0,blur:true});
 context.files={'/settings.json':original,'/data/visual-settings.json':prefs,'/layouts/agent-desk.json':'{"id":"desk-root"}'};context.failPath='/layouts/agent-desk.json';context.commands=[];
 const {applyTheme}=await import('../config/mods/desk/themes.js');await assert.rejects(()=>applyTheme('paper'),/Fixture write failure/);
 assert.equal(context.files['/settings.json'],original);assert.equal(context.commands.length,0);
 const {saveVisual}=await import('../config/mods/desk/visual.js');const current=view(),cx={notify(){},spawn(fn){this.pending=fn(this);}};saveVisual(current,cx,{transparency:20});await cx.pending;
 assert.equal(context.files['/data/visual-settings.json'],prefs);assert.match(current.error,/Fixture write failure/);context.failPath=null;
});
test('permanent deletion shows all three choices and highlights the exact session name', async () => {
  reset(); const {sessionForm}=await import('../config/mods/desk/sessions.js');
  context.props={mode:'archive-delete',worker:'w1'};
  const current={...view(),name:{value:()=> 'Backend'},deleteChoices:{session:true,history:true,folder:true},deleteInfo:{folder:{path:'C:/Demo/worktrees/example',dirty:true},version:'DEMO'}};
  assert.doesNotThrow(()=>sessionForm(current,{}));
  assert.ok(context.text.filter(text=>text==='Backend').length>=2);
  assert.ok(context.text.includes('✓ Session name matches'));
  for(const label of ['Session entry and native terminal history','Public reports, tasks, and application history','Worktree folder, including Git-ignored files']) assert.ok(context.text.some(text=>text.endsWith(label)));
});

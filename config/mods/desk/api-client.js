import {div,svg} from 'gpui-kit';
import {v_flex,h_flex,Input,InputState,Textarea,TextareaState,Editor,EditorState} from 'gpui-base';
import {shared,setShared,checking,appHome,exec,writeTextFile} from 'herdr';
import {C,data,small,button} from './ui.js';
import {t} from './i18n.js';
import {apiFields,apiFieldValues,setApiFields} from './api-fields.js';

const methods=['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];
const defaults=()=>({requests:[],environments:[{id:'local',name:'local',variables:{}},{id:'dev',name:'dev',variables:{}}]});
export function openApiClient(){setShared('desk.rightView','api');}
function scopes(){const snapshot=data();return [...snapshot.projects.filter(row=>!row.archived&&!row.removing).map(row=>({id:'project:'+row.id,name:row.name,type:t('PROYEK')})),...(snapshot.groups||[]).map(row=>({id:'group:'+row.id,name:row.name,type:t('GRUP')}))];}
export function apiScopeTree(view,cx){
  const snapshot=data(),groups=snapshot.groups||[],projects=snapshot.projects.filter(row=>!row.archived&&!row.removing);
  const known=new Set(groups.map(row=>row.id));
  const nodes=groups.map(group=>({...group,projects:projects.filter(project=>project.group===group.id)}));
  const ungrouped=projects.filter(project=>!known.has(project.group));
  if(ungrouped.length)nodes.push({id:'__ungrouped__',name:t('TANPA GRUP'),ungrouped:true,projects:ungrouped});
  const selected=(id,label,icon,action)=>h_flex().id('api-scope-'+id).flex_1().min_w(0).h(30).min_h(30).px(8).gap(7).items_center().cursor_pointer()
    .bg(view.apiScope===id?C.selected:C.panel).hover(style=>style.bg(C.hover))
    .on_click((_event,cx)=>{if(!view.apiBusy)action(cx);})
    .child(svg('mods/desk/icons/'+icon+'.svg').size(14).text_color(view.apiScope===id?C.lime:C.muted))
    .child(div().flex_1().min_w(0).truncate().text_size(11).child(label))
    .when(view.apiScope===id,el=>el.child(div().text_color(C.lime).child('✓')));
  return v_flex().flex_none().min_w(0).gap(5)
    .when(!nodes.length,el=>el.child(small(t('Pilih proyek atau grup terlebih dahulu.'))))
    .children(nodes.map(node=>{
      const collapsed=Boolean(view.apiScopeCollapsed?.[node.id]);
      const toggle=cx=>{if(view.apiBusy)return;view.apiScopeCollapsed={...(view.apiScopeCollapsed||{}),[node.id]:!collapsed};cx.notify();};
      return v_flex().flex_none().min_w(0).gap(2)
        .child(h_flex().gap(4).items_center()
          .child(button('api-scope-toggle-'+node.id,collapsed?'▸':'▾',(_event,cx)=>toggle(cx)).w(23).px(0).tooltip(t(collapsed?'Buka grup':'Tutup grup')))
          .child(selected('group:'+node.id,node.name,'folder',cx=>{
            if(node.ungrouped){toggle(cx);return;}
            view.apiScopeCollapsed={...(view.apiScopeCollapsed||{}),[node.id]:false};
            apiScopeChange(view,cx,'group:'+node.id);cx.notify();
          }).child(small(String(node.projects.length)))))
        .when(!collapsed,el=>el.child(v_flex().ml(11).pl(16).min_w(0).gap(2).border_l_1().border_color(C.line)
          .children(node.projects.map(project=>selected('project:'+project.id,project.name,'branch',cx=>apiScopeChange(view,cx,'project:'+project.id))))));
    }));
}
function jsonInput(state,label){let value;try{value=JSON.parse(state.value()||'{}');}catch{throw Error(t(label)+' must be valid JSON');}if(!value||typeof value!=='object'||Array.isArray(value))throw Error(t(label)+' must be a JSON object');return value;}
function requestValue(view){return {id:view.apiRequestID||undefined,name:view.apiName.value(),method:view.apiMethod,url:view.apiURL.value().trim(),params:apiFieldValues(view,'params'),headers:apiFieldValues(view,'headers'),bodyMode:view.apiBodyMode,body:view.apiBody.value(),auth:{type:view.apiAuthType,token:view.apiAuthToken.value(),username:view.apiAuthUsername.value(),password:view.apiAuthPassword.value()}};}
export function apiNewRequest(view){
  view.apiRequestID='';view.apiMethod='GET';view.apiBodyMode='none';view.apiAuthType='none';view.apiResponse=null;view.apiResponseText.set_value('');
  for(const key of ['apiName','apiURL','apiBody','apiAuthToken','apiAuthUsername','apiAuthPassword'])view[key].set_value('');
  setApiFields(view,'headers',[]);setApiFields(view,'params',[]);view.apiError='';view.apiNotice='';
}
function loadRequest(view,request){
  apiNewRequest(view);view.apiRequestID=request.id;view.apiMethod=request.method||'GET';view.apiBodyMode=request.bodyMode||'none';view.apiAuthType=request.auth?.type||'none';
  for(const [key,value] of Object.entries({apiName:request.name,apiURL:request.url,apiBody:request.body,apiAuthToken:request.auth?.token,apiAuthUsername:request.auth?.username,apiAuthPassword:request.auth?.password}))view[key].set_value(value||'');
  setApiFields(view,'headers',request.headers);setApiFields(view,'params',request.params);view.apiTab='headers';
}
function selectEnvironment(view,id){view.apiEnvironment=id;const environment=view.apiCollection.environments.find(row=>row.id===id);view.apiVariables.set_value(JSON.stringify(environment?.variables||{},null,2));}
export function initApiClient(view,cx){
  const snapshot=data(),worker=snapshot.workers.find(row=>row.id===shared('desk.selectedWorker'));
  view.apiScope=snapshot.projects.some(row=>row.id===worker?.project)?'project:'+worker.project:scopes()[0]?.id||'';
  view.apiCollection=defaults();view.apiEnvironment='local';view.apiTab='headers';view.apiResponseTab='pretty';view.apiReady=false;view.apiBusy=false;view.apiError='';view.apiNotice='';
  for(const [key,placeholder] of Object.entries({apiName:'Nama request',apiURL:'{{baseUrl}}/api/resource',apiAuthToken:'{{token}}',apiAuthUsername:'Username',apiAuthPassword:'Password'})){
    view[key]=InputState.new({placeholder:t(placeholder)});view[key].on('change',(_event,cx)=>cx.notify());
  }
  view.apiAuthToken.set_masked(true);view.apiAuthPassword.set_masked(true);
  for(const [key,value] of Object.entries({apiBody:'',apiVariables:'{}'})){
    view[key]=TextareaState.new({value,rows:5});view[key].on('change',(_event,cx)=>cx.notify());
  }
  view.apiResponseText=EditorState.new({value:'',language:'json',readonly:true,line_numbers:false,soft_wrap:true,font_size:11});
  apiNewRequest(view);
  if(!checking())cx.timer.every(500,cx=>{
    if(shared('desk.rightView')!=='api'||view.apiBusy)return;
    if(!view.apiScope){const snapshot=data(),worker=snapshot.workers.find(row=>row.id===shared('desk.selectedWorker'));view.apiScope=snapshot.projects.some(row=>row.id===worker?.project)?'project:'+worker.project:scopes()[0]?.id||'';}
    if(!view.apiReady&&view.apiScope)apiRun(view,cx,'list');
  });
}
export function apiScopeChange(view,cx,id){
  if(view.apiBusy||view.apiScope===id)return;
  view.apiScope=id;view.apiCollection=defaults();view.apiEnvironment='local';view.apiVariables.set_value('{}');view.apiReady=false;apiNewRequest(view);
  if(!checking())apiRun(view,cx,'list');else cx.notify();
}
export async function apiCall(payload){
  const file=appHome()+'/data/pending-http-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.json',raw=JSON.stringify(payload);
  try{
    await writeTextFile(file,raw,null);
    const result=await exec('node',[appHome()+'/../scripts/http-client-cli.mjs','@'+file],{timeout:45000});
    if(result.code!==0){let message=t('Request gagal');try{message=JSON.parse(result.stderr).error||message;}catch{}throw Error(message);}
    try{return JSON.parse(result.stdout);}catch{throw Error(t('Respons helper tidak valid'));}
  }finally{try{await writeTextFile(file,'',raw);}catch{}}
}
function showResponse(view,tab){
  view.apiResponseTab=tab;const response=view.apiResponse;if(!response){view.apiResponseText.set_value('');return;}
  let text=response.body||'';if(tab==='headers')text=JSON.stringify(response.headers,null,2);else if(tab==='pretty'){try{text=JSON.stringify(JSON.parse(text),null,2);}catch{}}
  view.apiResponseText.set_value(text);
}
export function apiRun(view,cx,operation){
  if(view.apiBusy||checking())return;
  let payload={operation,scope:view.apiScope};
  try{
    if(!view.apiScope)throw Error(t('Pilih proyek atau grup terlebih dahulu.'));
    if(operation==='send')payload={...payload,request:requestValue(view),variables:jsonInput(view.apiVariables,'Environment')};
    if(operation==='save-request')payload.request=requestValue(view);
    if(operation==='delete-request'){if(!view.apiRequestID)return;payload.id=view.apiRequestID;}
    if(operation==='save-environment')payload.environment={id:view.apiEnvironment,name:view.apiEnvironment,variables:jsonInput(view.apiVariables,'Environment')};
  }catch(error){view.apiError=error.message;cx.notify();return;}
  view.apiBusy=true;view.apiError='';view.apiNotice='';
  if(operation==='send'){view.apiResponse=null;view.apiResponseText.set_value('');}
  cx.notify();
  cx.spawn(async cx=>{
    try{
      const result=await apiCall(payload);
      if(operation==='send'){view.apiResponse=result;showResponse(view,'pretty');}
      else if(operation==='list'){view.apiCollection=result;selectEnvironment(view,view.apiEnvironment);view.apiReady=true;}
      else{
        if(operation==='save-request')view.apiRequestID=result.id;
        if(operation==='delete-request')apiNewRequest(view);
        view.apiCollection=await apiCall({operation:'list',scope:payload.scope});view.apiReady=true;view.apiNotice=t('Tersimpan');
      }
    }catch(error){view.apiError=error.message;view.apiReady=true;}
    finally{view.apiBusy=false;cx.notify();}
  });
}
export function apiClient(view,cx){
  const choices=scopes(),scope=choices.find(row=>row.id===view.apiScope),response=view.apiResponse;
  const click=(id,label,action,selected=false)=>button(id,t(label),(_event,cx)=>{if(!view.apiBusy)action(cx);},selected);
  const input=(state)=>Input.new(state).h(34).min_h(34).px(8).bg(C.panel).border_1().border_color(C.line).text_size(11);
  const textarea=(state,height=140)=>Textarea.new(state).h(height).min_h(height).p(8).bg(C.panel).border_1().border_color(C.line).text_size(11);
  const tab=view.apiTab;
  const editor=v_flex().flex_none().gap(7)
    .when(tab==='params'||tab==='headers',el=>el.child(apiFields(view,tab)))
    .when(tab==='body',el=>el.child(h_flex().gap(5).flex_wrap().children(['none','json','text','form'].map(mode=>click('api-body-'+mode,mode,cx=>{view.apiBodyMode=mode;cx.notify();},view.apiBodyMode===mode)))).child(textarea(view.apiBody)).child(small(t('Form: isi objek JSON untuk form URL-encoded.'))))
    .when(tab==='auth',el=>el.child(h_flex().gap(5).children([['none','None'],['bearer','Bearer'],['basic','Basic']].map(([mode,label])=>click('api-auth-'+mode,label,cx=>{view.apiAuthType=mode;cx.notify();},view.apiAuthType===mode))))
      .when(view.apiAuthType==='bearer',el=>el.child(small('TOKEN')).child(input(view.apiAuthToken)))
      .when(view.apiAuthType==='basic',el=>el.child(small('USERNAME')).child(input(view.apiAuthUsername)).child(small('PASSWORD')).child(input(view.apiAuthPassword))))
    .when(tab==='environment',el=>el.child(small(t('Variabel JSON string, misalnya {"baseUrl":"http://localhost:3000"}'))).child(textarea(view.apiVariables)).child(click('api-save-environment','Simpan environment',cx=>apiRun(view,cx,'save-environment'))))
    .when(tab==='scope',el=>el.child(apiScopeTree(view,cx)))
    .when(tab==='saved',el=>el.children(view.apiCollection.requests.map(request=>click('api-request-'+request.id,(request.method||'GET')+' / '+request.name,cx=>{loadRequest(view,request);cx.notify();},request.id===view.apiRequestID))).when(!view.apiCollection.requests.length,el=>el.child(small(t('Belum ada request tersimpan.')))));
  return v_flex().size_full().min_w(0).p(12).gap(9).bg(C.bg).text_color(C.text)
    .child(h_flex().gap(6).items_center().child(div().flex_1().font_semibold().text_size(14).child('API CLIENT'))
      .child(button('api-close','×',()=>setShared('desk.rightView','worker'))))
    .child(h_flex().gap(5).items_center().child(div().flex_1().min_w(0).text_size(10).truncate().child(scope?scope.type+' / '+scope.name:t('Pilih proyek atau grup terlebih dahulu.')))
      .child(click('api-change-scope','Ganti',cx=>{view.apiTab='scope';cx.notify();})))
    .child(v_flex().flex_1().min_h(0).id('api-client-scroll').overflow_y_scrollbar()
      .child(v_flex().flex_none().min_w(0).gap(8)
        .child(h_flex().gap(5).items_center().child(small('ENV')).children(view.apiCollection.environments.map(environment=>click('api-env-'+environment.id,environment.name,cx=>{selectEnvironment(view,environment.id);cx.notify();},view.apiEnvironment===environment.id))))
        .child(h_flex().gap(5).child(div().flex_1().min_w(0).child(input(view.apiName))).child(click('api-save','Simpan',cx=>apiRun(view,cx,'save-request'))).child(click('api-new','Baru',cx=>{apiNewRequest(view);cx.notify();})).when(Boolean(view.apiRequestID),el=>el.child(click('api-delete','Hapus',cx=>apiRun(view,cx,'delete-request')))))
        .child(input(view.apiURL))
        .child(h_flex().gap(4).flex_wrap().children(methods.map(method=>click('api-method-'+method,method,cx=>{view.apiMethod=method;cx.notify();},view.apiMethod===method))))
        .child(h_flex().gap(4).flex_wrap().children([['params','Params'],['headers','Headers'],['body','Body'],['auth','Auth'],['environment','Environment'],['saved','Tersimpan'],['scope','PROYEK']].map(([id,label])=>click('api-tab-'+id,label,cx=>{view.apiTab=id;cx.notify();},tab===id))))
        .child(editor)
        .child(h_flex().gap(6).items_center().child(div().text_size(12).font_semibold().child(t('RESPONS')))
          .when(Boolean(response),el=>el.child(div().text_size(11).text_color(response?.status>=400?C.orange:C.cyan).child(response?.status+' '+response?.statusText))))
        .when(Boolean(response),el=>el.child(small(response?.durationMs+' ms · '+response?.bytes+' bytes')).when(Boolean(response?.truncated),el=>el.child(small(t('Respons dipotong pada batas 2 MiB.')))))
        .child(h_flex().gap(5).children([['pretty','Pretty'],['raw','Raw'],['headers','Headers']].map(([id,label])=>click('api-response-'+id,label,cx=>{showResponse(view,id);cx.notify();},view.apiResponseTab===id))))
        .child(Editor.new(view.apiResponseText).h(260).min_h(260).border_1().border_color(C.line).bg(C.panel))
        .when(!response,el=>el.child(small(t('Kirim request untuk melihat respons.'))))))
    .when(Boolean(view.apiError),el=>el.child(div().text_size(11).text_color(C.red).child(t(view.apiError))))
    .when(Boolean(view.apiNotice),el=>el.child(small(view.apiNotice)))
    .child(h_flex().gap(6).items_center().child(small('HTTP(S) · 30s')).child(div().flex_1())
      .child(click('api-send',view.apiBusy?'Memproses…':'Kirim request',cx=>apiRun(view,cx,'send'),true).when(view.apiBusy||!view.apiScope,el=>el.opacity(0.5))));
}

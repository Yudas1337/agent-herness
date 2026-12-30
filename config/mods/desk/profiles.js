import { div } from 'gpui-kit';
import { v_flex, h_flex, Input, InputState } from 'gpui-base';
import { props, checking, pickFolder, pickFiles, closeOverlay, shared, setShared, run } from 'herdr';
import { C, data, small, tag, button, openForm } from './ui.js';
import { t } from './i18n.js';
import { projectRemote } from './project-fields.js';

export function initProfiles(view,cx){
  if(!['profiles','profile-project','profile-restore'].includes(props()?.mode))return;
  view.profileTab='profiles';view.profileRows=[];view.profileMessage='';view.useProjectHead=false;
  const snapshot=data(),project=snapshot.projects.find(row=>row.id===props()?.project);
  view.profileName=InputState.new({placeholder:t('Nama profil baru')});
  view.profileImportName=InputState.new({placeholder:t('Nama profil hasil impor')});
  view.profileFile=InputState.new({placeholder:t('Pilih file profil JSON')});
  view.profileBase=InputState.new({placeholder:t('Pilih folder induk'),value:snapshot.profile?.baseFolder||shared('desk.projectBaseFolder')||''});
  view.profileURL=InputState.new({placeholder:'https://github.com/owner/repository.git',value:project?.remote||''});view.profileAccount='';view.profileAccounts=[];
  for(const input of [view.profileName,view.profileImportName,view.profileFile,view.profileBase,view.profileURL])input.on('change',(_e,cx)=>cx.notify());
  if(!checking())cx.spawn(async cx=>{try{view.profileRows=await view.call('profile-list');view.profileAccounts=await view.call('connections');}catch(error){view.error=error.message;}cx.notify();});
}
export function profileAction(view,cx,command,payload){
  if(view.busy||checking())return;view.busy=true;view.error='';view.profileMessage='';cx.notify();
  cx.spawn(async cx=>{
    try{
      const result=await view.call(command,payload);
      if(command==='profile-switch'&&result.switched){run('window.close');return;}
      view.profileRows=await view.call('profile-list');setShared('desk.snapshot',await view.call('snapshot'));
      view.profileMessage=result.file?t('File profil disimpan: ')+result.file:t('Selesai. Profil impor tidak menjalankan agent secara otomatis.');
      if(['profile-attach','profile-clone','profile-restore'].includes(command))closeOverlay(props().overlay);
    }catch(error){view.error=error.message;}
    finally{view.busy=false;cx.notify();}
  });
}
function pick(view,cx,file=false,done){
  if(view.busy||checking())return;
  cx.spawn(async cx=>{try{const result=file?(await pickFiles({prompt:t('Pilih file profil JSON'),multiple:false}))?.[0]:await pickFolder({prompt:t('Pilih folder')});if(result)done(result,cx);}catch(error){view.error=error.message;}cx.notify();});
}
export function profileForm(view,cx){
  const p=props(),snapshot=data(),project=snapshot.projects.find(row=>row.id===p.project),worker=snapshot.workers.find(row=>row.id===p.worker);
  const input=state=>Input.new(state).h(35).px(9).bg(C.panel).border_1().border_color(C.line).text_size(12);
  const folder=()=>h_flex().gap(7).child(div().flex_1().min_w(0).child(input(view.profileBase))).child(button('profile-base-browse',t('Pilih folder'),(_e,cx)=>pick(view,cx,false,value=>view.profileBase.set_value(value))).h(35));
  const frame=v_flex().size_full().p(20).gap(11).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event,cx)=>{if(event.key==='escape'&&!view.busy){closeOverlay(p.overlay);cx.stop_propagation();}});
  const end=body=>body.when(Boolean(view.error),el=>el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .when(Boolean(view.profileMessage),el=>el.child(div().text_size(11).text_color(C.green).child(view.profileMessage)))
    .child(h_flex().justify_end().child(button('profiles-close',t('TUTUP'),()=>{if(!view.busy)closeOverlay(p.overlay);}))) ;
  if(p.mode==='profile-restore'){
    const linked=snapshot.projects.find(row=>row.id===worker?.project);
    return end(frame.child(div().text_size(20).font_semibold().child(t('PULIHKAN SESI')))
      .child(div().text_size(14).child(worker?.name||''))
      .child(small(t('Branch tersimpan: ')+(worker?.branch||'—'))).child(small('HEAD: '+(worker?.head||'—')))
      .child(div().text_size(12).text_color(C.muted).child(t('Sesi terminal baru memakai konteks publik tersimpan. Task lama tidak dijalankan otomatis.')))
      .when(Boolean(linked?.needsSetup),el=>el.child(button('restore-connect',t('Hubungkan proyek terlebih dahulu'),()=>{if(!view.busy){closeOverlay(p.overlay);openForm('profile-project',{project:linked.id});}})))
      .child(button('restore-current-head',(view.useProjectHead?'☑ ':'☐ ')+t('Gunakan HEAD proyek saat ini'),(_e,cx)=>{if(!view.busy){view.useProjectHead=!view.useProjectHead;cx.notify();}},Boolean(view.useProjectHead)))
      .when(Boolean(view.useProjectHead),el=>el.child(small(t('Kode bisa berbeda dari sesi sebelumnya. Pilihan ini dipakai jika commit lama belum tersedia.'))))
      .child(div().flex_1())
      .child(button('restore-session',t(view.busy?'MEMPROSES…':'Pulihkan sesi'),(_e,cx)=>{if(worker&&!linked?.needsSetup)profileAction(view,cx,'profile-restore',{worker:worker.id,useProjectHead:!!view.useProjectHead});},true)));
  }
  if(p.mode==='profile-project'){
    let remote;try{remote=projectRemote(view.profileURL.value());}catch{}
    const accounts=(view.profileAccounts||[]).filter(row=>row.host===remote?.host);
    return end(frame.child(div().text_size(20).font_semibold().child(t('HUBUNGKAN PROYEK')))
      .child(div().text_size(14).child(project?.name||''))
      .child(small(t('URL REPOSITORY'))).child(project?.remote ? small(project.remote) : input(view.profileURL))
      .child(small(t('FOLDER INDUK'))).child(folder())
      .child(small(t('Folder tujuan: ')+(project?.folderName||'')))
      .when(Boolean(accounts.length&&remote?.https),el=>el.child(small(t('AKUN GIT'))).child(h_flex().gap(6).flex_wrap()
        .child(button('profile-git-default',t('Default / kredensial Git'),(_e,cx)=>{view.profileAccount='';cx.notify();},!view.profileAccount))
        .children(accounts.map(row=>button('profile-git-'+row.profile,row.profile,(_e,cx)=>{view.profileAccount=row.profile;cx.notify();},view.profileAccount===row.profile)))))
      .child(div().text_size(11).text_color(C.muted).child(t('Hubungkan repo yang sudah ada, atau clone ulang dari Git. Source dan credential tidak ada di file profil.')))
      .child(div().flex_1())
      .child(h_flex().gap(7)
        .child(button('profile-attach',t('Hubungkan folder yang ada'),(_e,cx)=>pick(view,cx,false,(folder,cx)=>profileAction(view,cx,'profile-attach',{project:project.id,path:folder}))))
        .child(button('profile-clone',t('Clone & hubungkan'),(_e,cx)=>{try{projectRemote(view.profileURL.value());profileAction(view,cx,'profile-clone',{project:project.id,baseFolder:view.profileBase.value().trim(),url:view.profileURL.value().trim(),profile:view.profileAccount||undefined});}catch(error){view.error=error.message;cx.notify();}},true))));
  }
  const current=snapshot.profile||{name:'Default',id:'default'};
  return end(frame.child(div().text_size(20).font_semibold().child(t('PROFIL WORKSPACE')))
    .child(small(t('Profil aktif: ')+current.name))
    .child(h_flex().gap(7).children([['profiles','Profil'],['transfer','Ekspor / Impor'],['projects','Proyek']].map(([id,label])=>button('profile-tab-'+id,t(label),(_e,cx)=>{view.profileTab=id;view.error='';cx.notify();},view.profileTab===id))))
    .child(v_flex().flex_1().min_h(0).id('profiles-scroll').overflow_y_scrollbar().gap(10)
      .when(view.profileTab==='profiles',el=>el
        .children((view.profileRows||[]).map(row=>h_flex().p(10).gap(8).items_center().bg(C.panel)
          .child(div().flex_1().min_w(0).truncate().text_size(12).child(row.name))
          .when(row.current,node=>node.child(tag(t('AKTIF'),C.lime)))
          .when(!row.current,node=>node.child(button('profile-switch-'+row.id,t('Beralih'),(_e,cx)=>profileAction(view,cx,'profile-switch',{id:row.id}))))))
        .child(small(t('PROFIL BARU'))).child(input(view.profileName))
        .child(button('profile-create',t('Buat profil'),(_e,cx)=>profileAction(view,cx,'profile-create',{name:view.profileName.value()}),true))
        .child(small(t('Beralih membuka workspace terpisah. Agent di profil sebelumnya tetap berjalan.'))))
      .when(view.profileTab==='transfer',el=>el
        .child(small(t('EKSPOR PROFIL AKTIF')))
        .child(div().text_size(11).text_color(C.muted).child(t('Daftar proyek, sesi aktif/arsip, task, laporan dan riwayat Agent Desk. Tanpa source, credential, atau percakapan privat CLI.')))
        .child(button('profile-export',t('Ekspor ke folder…'),(_e,cx)=>pick(view,cx,false,(directory,cx)=>profileAction(view,cx,'profile-export',{directory}))))
        .child(small(t('IMPOR SEBAGAI PROFIL BARU')))
        .child(h_flex().gap(7).child(div().flex_1().min_w(0).child(input(view.profileFile))).child(button('profile-file',t('Pilih file'),(_e,cx)=>pick(view,cx,true,value=>view.profileFile.set_value(value)))))
        .child(input(view.profileImportName)).child(small(t('FOLDER INDUK · OPSIONAL'))).child(folder())
        .child(button('profile-import',t('Impor profil'),(_e,cx)=>profileAction(view,cx,'profile-import',{file:view.profileFile.value(),name:view.profileImportName.value(),baseFolder:view.profileBase.value().trim()||undefined}),true))
        .child(small(t('Data lama tetap ada. Repo yang cocok dapat dihubungkan; sisanya dipulihkan dari tab Proyek.'))))
      .when(view.profileTab==='projects',el=>el
        .children(snapshot.projects.map(row=>v_flex().p(10).gap(7).bg(C.panel)
          .child(h_flex().gap(8).child(div().flex_1().min_w(0).truncate().text_size(12).child(row.name)).child(tag(t(row.needsSetup?'PERLU DIHUBUNGKAN':'SIAP'),row.needsSetup?C.orange:C.green)))
          .child(small(row.path||row.remote||t('Repo lokal tanpa remote')))
          .when(Boolean(row.needsSetup),node=>node.child(button('profile-project-'+row.id,t('Hubungkan / clone'),()=>{if(!view.busy)openForm('profile-project',{project:row.id});})))))
        .when(!snapshot.projects.length,node=>node.child(small(t('Tidak ada repo')))))));
}

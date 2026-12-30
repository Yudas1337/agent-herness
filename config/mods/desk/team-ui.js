import {div} from 'gpui-kit';
import {v_flex,h_flex,Textarea,TextareaState} from 'gpui-base';
import {props,checking,closeOverlay} from 'herdr';
import {C,data,small,tag,button,date} from './ui.js';
import {t} from './i18n.js';
import {providerIcon} from './provider-icons.js';
import {coordinatorsForProject} from './team-options.js';
export function initTeam(view,cx){
  if(!['worker-coordinator','agent-message','delegate-policy'].includes(props()?.mode))return;
  const worker=data().workers.find(row=>row.id===props().worker);
  view.teamRecipient=worker?.coordinator||null;
  view.delegateEnabled=!!worker?.autoDelegate;
  if(props().mode==='worker-coordinator'&&!coordinatorsForProject(data(),worker?.project).some(row=>row.id===view.teamRecipient))view.teamRecipient=null;
  view.teamMessage=TextareaState.new({placeholder:t('Tulis pesan publik atau ringkasan konteks…'),rows:4});view.teamMessage.on('change',(_e,cx)=>cx.notify());
}
export function teamForm(view,cx){
  const snapshot=data(),worker=snapshot.workers.find(row=>row.id===props().worker),assign=props().mode==='worker-coordinator';
  if(props().mode==='delegate-policy'){
    const pending=snapshot.decisions.filter(row=>row.status==='pending'&&row.kind==='proposal'&&row.to===worker?.terminal);
    return v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
      .child(div().text_size(20).font_semibold().child('AUTO-DELEGATE')).child(small(worker?.name||''))
      .child(small(t('Aktifkan sekali agar usulan worker berikutnya langsung diproses.')))
      .child(h_flex().gap(8)
        .child(button('delegate-manual',t('Tinjau setiap usulan'),(_e,cx)=>{view.delegateEnabled=false;cx.notify();},!view.delegateEnabled))
        .child(button('delegate-auto','Auto-delegate',(_e,cx)=>{view.delegateEnabled=true;cx.notify();},view.delegateEnabled)))
      .child(small(t('Hanya membuat worker dan mengantrekan tugas dalam grup yang sama. Pertanyaan pengguna, izin provider, push, merge, dan deploy tidak disetujui otomatis.')))
      .child(v_flex().flex_1().min_h(0).id('delegate-pending-list').overflow_y_scrollbar().gap(8)
        .child(small(t('USULAN LAMA YANG MASIH MENUNGGU')))
        .children(pending.map(row=>v_flex().p(8).bg(C.panel).gap(5).child(div().text_size(11).child(t(row.question))).child(small(row.detail||''))))
        .when(!pending.length,el=>el.child(small(t('Tidak ada usulan menunggu.'))))
        .when(Boolean(worker?.autoDelegate&&pending.length),el=>el.child(button('delegate-run-pending',t('Proses usulan menunggu'),(_e,cx)=>view.action(cx,'delegate-pending',{coordinator:worker.id},true)))))
      .when(Boolean(view.error),el=>el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
      .child(h_flex().justify_end().gap(8).child(button('delegate-close',t('TUTUP'),()=>{if(!view.busy)closeOverlay(props().overlay);}))
        .when(!!view.delegateEnabled&&pending.length>0,el=>el.child(button('delegate-save-pending',t('Simpan & proses usulan menunggu'),(_e,cx)=>{if(worker)view.action(cx,'delegate-policy',{coordinator:worker.id,enabled:true,processPending:true},true);})))
        .child(button('delegate-save',t(view.busy?'MEMPROSES…':'SIMPAN'),(_e,cx)=>{if(worker)view.action(cx,'delegate-policy',{coordinator:worker.id,enabled:!!view.delegateEnabled},true);},true)));
  }
  const coordinators=(assign?coordinatorsForProject(snapshot,worker?.project):snapshot.workers).filter(row=>!row.archived&&!row.archiving&&row.role==='coordinator'&&row.id!==worker?.id&&(assign||worker?.role==='coordinator'||row.id===worker?.coordinator));
  const messages=(snapshot.messages||[]).filter(item=>item.from===worker?.id||item.to===worker?.id).slice(-15).reverse();
  return v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .child(div().text_size(20).font_semibold().child(t(assign?'ATUR KOORDINATOR':'PESAN ANTAR-AGENT'))).child(small(worker?.name||''))
    .child(small(t(assign?'Worker ditampilkan di bawah koordinator pilihannya.':'Pesan adalah konteks publik, bukan persetujuan menjalankan tugas.')))
    .child(v_flex().flex_1().min_h(0).id('team-scroll').overflow_y_scrollbar().gap(8)
      .when(assign,el=>el.child(button('team-unassigned',t('Tanpa koordinator'),(_e,cx)=>{view.teamRecipient=null;cx.notify();},!view.teamRecipient)))
      .children(coordinators.map(row=>button('team-recipient-'+row.id,row.name,(_e,cx)=>{view.teamRecipient=row.id;cx.notify();},view.teamRecipient===row.id).child(providerIcon(row.provider).size(14)).tooltip(snapshot.projects.find(project=>project.id===row.project)?.name||'')))
      .when(!coordinators.length,el=>el.child(small(t('Belum ada koordinator lain.'))))
      .when(!assign,el=>el.child(Textarea.new(view.teamMessage).h(100).p(9).bg(C.panel).border_1().border_color(C.line).text_size(12))
        .child(small(t('RIWAYAT PESAN')))
        .children(messages.map(item=>v_flex().p(9).gap(5).bg(C.panel)
          .child(h_flex().gap(5).child(small((item.kind==='notice'?'Agent Desk':snapshot.workers.find(row=>row.id===item.from)?.name||item.from)+' → '+(snapshot.workers.find(row=>row.id===item.to)?.name||item.to))).child(tag(t(({queued:'ANTRE',sending:'MENGIRIM',awaiting_submit:'MENUNGGU SUBMIT',sent:'TERKIRIM',interrupted:'DIHENTIKAN',error:'ERROR'})[item.status]||item.status),item.status==='sent'?C.green:C.orange)))
          .child(small(date(item.created,true))).child(div().text_size(11).child(item.text))))))
    .when(Boolean(view.error),el=>el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(h_flex().justify_end().gap(7)
      .child(button('team-cancel',t('TUTUP'),()=>{if(!view.busy)closeOverlay(props().overlay);}))
      .child(button('team-submit',t(view.busy?'MEMPROSES…':assign?'SIMPAN':'Antrekan pesan'),(_e,cx)=>{
        if(view.busy||!worker||!assign&&!view.teamRecipient)return;
        view.action(cx,assign?'coordinator-assign':'message',assign?{worker:worker.id,coordinator:view.teamRecipient}:{from:worker.id,to:view.teamRecipient,text:view.teamMessage.value()},true);
      },true)));
}

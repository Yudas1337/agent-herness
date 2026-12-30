import {div} from 'gpui-kit';
import {v_flex,h_flex} from 'gpui-base';
import {closeOverlay,props} from 'herdr';
import {C,small,button,openForm,selectWorker} from './ui.js';
import {providerIcon} from './provider-icons.js';
import {decisionCard} from './decisions.js';
import {t} from './i18n.js';

export function responseItems(snapshot,workers){
  const sessions=workers||(snapshot.workers||[]).map(w=>({...w,status:w.observed||w.status}));
  return {decisions:(snapshot.decisions||[]).filter(q=>q.status==='pending'),workers:sessions.filter(w=>!w.archived&&!w.needsRestore&&w.status==='blocked')};
}
export function openResponses(snapshot,workers){
  const items=responseItems(snapshot,workers);
  if(items.workers.length===1&&!items.decisions.length)return selectWorker(items.workers[0]);
  return openForm('responses');
}
export function loadResponse(view,cx,worker){
  if(view.responseBusy||view.responseLoading)return;
  view.responseSelected=worker;view.responseLoading=true;view.responseData=null;view.responseError='';
  cx.spawn(async cx=>{
    try{view.responseData=await view.call('response-info',{worker});}
    catch(error){if(error.message==='This agent is no longer waiting for a response'){view.responseSelected=null;}else view.responseError=error.message;}
    finally{view.responseLoading=false;cx.notify();}
  });cx.notify();
}
function sendKey(view,cx,key){
  if(view.responseBusy||!view.responseData)return;
  const detail=view.responseData;view.responseBusy=true;view.responseError='';
  cx.spawn(async cx=>{
    try{await view.call('response-key',{worker:detail.worker,key,expected:detail.version});view.responseData=null;}
    catch(error){view.responseError=error.message;view.responseData=null;}
    finally{view.responseBusy=false;view.refresh(cx);loadResponse(view,cx,detail.worker);cx.notify();}
  });cx.notify();
}
export function responseForm(view,cx,snapshot,workers){
  const items=responseItems(snapshot,workers);
  return v_flex().size_full().p(18).gap(12).bg(C.bg).text_color(C.text)
    .child(h_flex().justify_between().gap(8).child(div().text_size(20).font_bold().child(t('PUSAT RESPONS'))).child(button('responses-refresh',t('Refresh'),(_e,cx)=>{view.refresh(cx);if(view.responseSelected)loadResponse(view,cx,view.responseSelected);})))
    .child(small(t('Jawab keputusan dan dialog agent tanpa berpindah dari sesi lead.')))
    .child(v_flex().flex_1().min_h(0).id('responses-scroll').overflow_y_scrollbar().gap(12)
      .when(!items.decisions.length&&!items.workers.length,el=>el.child(small(t('Tidak ada respons yang menunggu.'))))
      .children(items.decisions.map(q=>decisionCard(view,q,cx)))
      .children(items.workers.map(worker=>responseWorker(view,cx,worker)))
      .when(Boolean(view.responseError),el=>el.child(div().whitespace_normal().text_size(11).text_color(C.orange).child(t(view.responseError)))))
    .child(button('responses-close',t('TUTUP'),()=>closeOverlay(props().overlay)));
}
function responseWorker(view,cx,worker){
  const detail=view.responseData;
  const card=v_flex().min_w(0).flex_none().p(12).gap(8).bg(C.card).border_l(3).border_color(C.orange)
    .child(h_flex().gap(7).items_center().child(providerIcon(worker.provider).size(16)).child(div().flex_1().min_w(0).text_size(12).font_semibold().child(worker.name)))
    .child(h_flex().gap(7).flex_wrap().child(button('response-review-'+worker.id,t('Lihat & jawab di sini'),(_e,cx)=>loadResponse(view,cx,worker.id),view.responseSelected===worker.id)).child(button('response-open-'+worker.id,t('Buka sesi'),()=>{closeOverlay(props().overlay);selectWorker(worker);})));
  if(view.responseSelected!==worker.id)return card;
  if(view.responseLoading)card.child(small(t('Memuat dialog provider…')));
  if(!detail||detail.worker!==worker.id)return card;
  return card
    .child(v_flex().max_h(260).id('provider-dialog-screen').overflow_y_scrollbar().p(10).bg(C.bg).children(detail.screen.split('\n').map(line=>div().min_w(0).whitespace_normal().text_size(10).child(line||' '))))
    .child(small(t('Tombol berikut mengendalikan dialog asli provider. Enter mengonfirmasi pilihan yang disorot.')))
    .child(h_flex().gap(6).flex_wrap().children([['up','↑'],['down','↓'],['left','←'],['right','→'],['tab','Tab'],['space','Space'],['1','1'],['2','2'],['3','3'],['enter',t('Konfirmasi / Enter')],['esc',t('Batal / Esc')]].map(([key,label])=>button('response-key-'+worker.id+'-'+key,label,(_e,cx)=>sendKey(view,cx,key),key==='enter').when(view.responseBusy,el=>el.opacity(0.5)))));
}

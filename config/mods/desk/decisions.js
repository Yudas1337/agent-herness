import {div} from 'gpui-kit';
import {v_flex,h_flex,TextareaState,Textarea} from 'gpui-base';
import {C,small,tag,button} from './ui.js';
import {t} from './i18n.js';
// Add display-only wrap opportunities to long URLs/identifiers. The original
// answer string is sent unchanged to the backend.
const wrap=value=>String(value||'').replace(/(\S{40})(?=\S)/g,'$1\u200b');
export function initDecisionInputs(view,snapshot){
  view.decisionInputs ||= new Map();
  for(const q of snapshot.decisions||[])if(q.status==='pending'&&q.kind==='question'&&!view.decisionInputs.has(q.id)){
    const input=TextareaState.new({placeholder:t('Tulis jawaban sendiri jika pilihan di atas belum sesuai…'),rows:3});input.on('change',(_e,cx)=>cx.notify());view.decisionInputs.set(q.id,input);
  }
}
export function decisionChoice(view,q,answer,index){
  const label=answer==='approve'?t('Setujui & jalankan'):answer==='reject'?t('Tolak'):answer;
  return h_flex().id('answer-'+q.id+'-'+index).w_full().min_w(0).flex_none().min_h(34).px(10).py(8).gap(7).items_start().border_1().border_color(index===0?C.lime:C.line).bg(index===0?C.lime:C.panel).text_color(index===0?C.onAccent:C.text).cursor_pointer()
    .hover(style=>style.bg(index===0?C.lime:C.hover)).on_click((_event,cx)=>{if(!view.busy)view.action(cx,'answer',{id:q.id,answer});})
    .child(div().flex_1().min_w(0).whitespace_normal().text_size(11).child(wrap(label)));
}
export function decisionCard(view,q,cx){
  if(!q)return div();
  const color=q.status==='pending'?C.orange:C.muted;
  const input=view.decisionInputs?.get(q.id);
  return v_flex().w_full().min_w(0).flex_none().p(12).gap(9).bg(C.card).border_l(3).border_color(color)
    .child(h_flex().justify_between().gap(8).child(small(t(q.kind==='proposal'?'PERSETUJUAN TUGAS':'KEPUTUSAN'))).child(tag(q.status.toUpperCase(),color)))
    .child(div().w_full().min_w(0).whitespace_normal().text_size(12).text_color(C.text).child(wrap(q.question)))
    .when(Boolean(q.detail),el=>el.child(div().w_full().min_w(0).whitespace_normal().text_size(11).text_color(C.muted).child(wrap(q.detail))))
    .when(q.status==='pending',el=>el.child(v_flex().w_full().min_w(0).gap(6).children((q.choices||[]).map((answer,index)=>decisionChoice(view,q,answer,index)))))
    .when(q.status==='pending'&&q.kind==='question'&&!input,el=>el.child(button('answer-write-'+q.id,t('Atau tulis jawaban sendiri'),(_e,cx)=>{initDecisionInputs(view,{decisions:[q]});cx.notify();})))
    .when(q.status==='pending'&&q.kind==='question'&&input,el=>el.child(small(t('Atau tulis jawaban sendiri')))
      .child(Textarea.new(input).w_full().min_w(0).h(85).p(9).bg(C.panel).border_1().border_color(C.line).text_size(11))
      .child(button('answer-custom-'+q.id,t(view.busy?'MEMPROSES…':'Kirim jawaban'),(_e,cx)=>{const answer=input.value();if(!view.busy&&answer.trim())view.action(cx,'answer',{id:q.id,answer,custom:true});},true)))
    .when(Boolean(q.answer),el=>el.child(div().w_full().min_w(0).whitespace_normal().text_size(11).text_color(C.muted).child(t('Jawaban: {0}').replace('{0}',()=>wrap(q.answer)))))
    .when(Boolean(q.error||q.warning),el=>el.child(div().w_full().min_w(0).whitespace_normal().text_size(11).text_color(C.orange).child(wrap(q.error||q.warning))));
}

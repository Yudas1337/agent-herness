import {div} from 'gpui-kit';
import {v_flex,h_flex,Input,InputState} from 'gpui-base';
import {C,small,button} from './ui.js';
import {t} from './i18n.js';

function newRow(view,kind,value={}){
  const row={id:++view.apiFieldSequence,enabled:value.enabled!==false};
  for(const key of ['key','value','description'])row[key]=InputState.new({value:String(value[key]??''),placeholder:t(key==='key'?'Key':key==='value'?'Nilai':'Deskripsi')});
  for(const key of ['key','value','description'])row[key].on('change',(_event,cx)=>{
    const rows=view.apiFieldRows[kind];
    if(!view.apiBusy&&rows[rows.length-1]===row&&(row.key.value()||row.value.value()))rows.push(newRow(view,kind));
    cx.notify();
  });
  return row;
}
function releaseRow(row){for(const key of ['key','value','description'])row[key].release?.();}
export function setApiFields(view,kind,value){
  view.apiFieldSequence??=0;view.apiFieldRows??={};
  for(const row of view.apiFieldRows[kind]||[])releaseRow(row);
  const values=Array.isArray(value)?value:Object.entries(value||{}).flatMap(([key,items])=>(Array.isArray(items)?items:[items]).map(item=>({key,value:String(item),enabled:true,description:''})));
  view.apiFieldRows[kind]=values.map(row=>newRow(view,kind,row));
  const last=view.apiFieldRows[kind].at(-1);
  if(!last||last.key.value()||last.value.value()||last.description.value())view.apiFieldRows[kind].push(newRow(view,kind));
}
export function apiFieldValues(view,kind){
  return (view.apiFieldRows[kind]||[]).map(row=>({key:row.key.value(),value:row.value.value(),description:row.description.value(),enabled:row.enabled}))
    .filter(row=>row.key||row.value||row.description);
}
export function apiFields(view,kind){
  const rows=view.apiFieldRows[kind];
  const cell=(state)=>Input.new(state).h(30).min_h(30).px(7).bg(C.panel).border_1().border_color(C.line).text_size(11);
  const column=(content)=>div().flex_1().min_w(70).child(content);
  const table=v_flex().min_w(320).w_full().flex_none().gap(3)
    .child(h_flex().h(25).min_h(25).gap(4).items_center().child(div().w(24)).child(column(small('Key'))).child(column(small(t('Nilai')))).child(column(small(t('Deskripsi')))).child(div().w(24)))
    .children(rows.map(row=>h_flex().gap(4).h(32).min_h(32).items_center()
      .child(button('api-'+kind+'-enabled-'+row.id,row.enabled?'✓':'',(_event,cx)=>{if(!view.apiBusy){row.enabled=!row.enabled;cx.notify();}},row.enabled).w(24).px(0).tooltip(t('Aktif / nonaktif')))
      .child(column(cell(row.key))).child(column(cell(row.value))).child(column(cell(row.description)))
      .child(button('api-'+kind+'-remove-'+row.id,'×',(_event,cx)=>{
        if(view.apiBusy)return;
        view.apiFieldRows[kind]=view.apiFieldRows[kind].filter(item=>item!==row);releaseRow(row);
        if(!view.apiFieldRows[kind].length)view.apiFieldRows[kind].push(newRow(view,kind));
        cx.notify();
      }).w(24).px(0).tooltip(t('Hapus baris')))));
  return v_flex().min_w(0).flex_none().gap(7)
    .child(v_flex().id('api-'+kind+'-table').min_w(0).max_h(270).overflow_x_scrollbar().overflow_y_scrollbar().child(table))
    .child(h_flex().child(button('api-'+kind+'-add',t('+ Tambah baris'),(_event,cx)=>{if(!view.apiBusy){view.apiFieldRows[kind].push(newRow(view,kind));cx.notify();}})));
}

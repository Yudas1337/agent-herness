import {div} from 'gpui-kit';
import {v_flex,h_flex} from 'gpui-base';
import {shared,setShared} from 'herdr';
import {C,small,date,selectWorker} from './ui.js';
import {providerName} from './provider-catalog.js';
import {t} from './i18n.js';
import {boardResources} from './board-resources.js';
export function boardResourcesCard(snapshot){
  const {quota,costUSD,quotaState}=boardResources(snapshot,shared('desk.selectedWorker'));
  const windowName=quota?.windowMinutes===10080?t('Limit mingguan'):quota?.windowMinutes===300?t('Limit 5 jam'):quota?.windowMinutes?t('Limit {0} menit').replace('{0}',quota.windowMinutes):quota?.name||t('Kuota model');
  const dollars=costUSD===null?null:'$'+costUSD.toFixed(2);
  const description=quota?providerName(quota.provider)+' · '+windowName:costUSD!==null?'Claude · '+t('Setara API teramati'):t(quotaState==='expired'?'Menunggu pembaruan setelah reset':quotaState==='unreported'?'Limit akun belum dilaporkan provider':'Menunggu metadata provider');
  return v_flex().id('board-cost-quota').flex_1().min_w(0).h(116).min_h(116).p(11).gap(4).bg(C.card).border_1().border_color(C.line).border_b(3).border_color(C.purple)
    .when(Boolean(quota),el=>el.cursor_pointer().tooltip(t('Buka detail sesi sumber kuota')+(quota.observedAt?' · '+t('Terakhir dilaporkan: ')+date(quota.observedAt,true)+' (UTC+7)':'')).on_click(()=>{const worker=snapshot.workers.find(worker=>worker.id===quota.workerID);if(worker){setShared('desk.workerTab','summary');selectWorker(worker);}}))
    .child(h_flex().gap(6).justify_between().child(small(t('BIAYA / KUOTA'))).when(Boolean(quota),el=>el.child(small('↗'))))
    .child(h_flex().min_w(0).gap(8).items_center()
      .when(dollars!==null,el=>el.child(div().flex_1().min_w(0).truncate().font_bold().text_size(dollars.length>7?16:dollars.length>6?18:22).text_color(C.purple).tooltip(dollars+' · '+t('Setara API Claude teramati, bukan tagihan')).child(dollars)))
      .child(h_flex().flex_1().min_w(0).gap(4).items_center().text_color(quota&&quota.remainingPercent<10?C.red:C.cyan).child(div().flex_none().whitespace_nowrap().font_bold().text_size(22).child(quota?Math.round(quota.remainingPercent)+'%':'—')).when(Boolean(quota),el=>el.child(small(t('tersisa')).flex_none().whitespace_nowrap()))))
    .child(div().min_w(0).truncate().text_size(10).text_color(C.muted).tooltip(description).child(description))
    .when(Boolean(quota?.resetAt),el=>el.child(div().min_w(0).truncate().text_size(9).text_color(C.muted).child(t('Reset: ')+date(quota.resetAt,true)+' (UTC+7)')));
}

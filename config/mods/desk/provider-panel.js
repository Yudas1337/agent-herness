import {div} from 'gpui-kit';
import {v_flex,h_flex} from 'gpui-base';
import {C,small,date} from './ui.js';
import {t} from './i18n.js';
import {providerIcon} from './provider-icons.js';
import {providerName} from './provider-catalog.js';
export const providerMetric=(snapshot,worker)=>(snapshot.providerMetrics||[]).find(row=>row.id===worker?.id);
export const shortTokens=value=>Number.isFinite(value)?value>=1000000?(value/1000000).toFixed(1)+'M':value>=1000?(value/1000).toFixed(1)+'K':String(value):'—';
export function metricSummary(metric){return metric?[metric.model,metric.context?.remainingPercent!==undefined?t('Context {0}% tersisa').replace('{0}',Math.round(metric.context.remainingPercent)):null].filter(Boolean).join(' · '):'';}
function meter(label,remaining,detail=''){
  const color=remaining===undefined?C.muted:remaining<10?C.red:remaining<30?C.orange:C.cyan;
  return v_flex().gap(5).child(h_flex().justify_between().gap(8).child(small(label)).child(div().text_size(11).font_semibold().text_color(color).child(remaining===undefined?'—':Math.round(remaining)+'% '+t('tersisa'))))
    .child(h_flex().h(5).gap(2).children(Array.from({length:20},(_v,index)=>div().flex_1().h(5).bg(remaining!==undefined&&index<Math.round(remaining/5)?color:C.line))))
    .when(Boolean(detail),el=>el.child(small(detail)));
}
export function providerPanel(snapshot,worker){
  const metric=providerMetric(snapshot,worker),context=metric?.context,limits=metric?.limits||[];
  const limitName=limit=>limit.windowMinutes===10080?t('Limit mingguan'):limit.windowMinutes===300?t('Limit 5 jam'):limit.windowMinutes?t('Limit {0} menit').replace('{0}',limit.windowMinutes):limit.name||t('Kuota model');
  return v_flex().p(12).gap(10).bg(C.panel).border_1().border_color(C.line)
    .child(h_flex().gap(6).items_center().child(providerIcon(worker.provider)).child(div().flex_1().min_w(0).font_semibold().text_size(12).child(t('STATUS SESI'))).child(small(providerName(worker.provider)+(metric?.version?' · v'+metric.version:''))))
    .child(div().text_size(14).font_semibold().text_color(metric?.model?C.text:C.muted).child(metric?.model||t('Model belum dilaporkan')))
    .when(Boolean(metric?.effort),el=>el.child(small(t('Effort: ')+metric.effort)))
    .child(meter('Context',context?.remainingPercent,context?.usedTokens!==undefined?shortTokens(context.usedTokens)+(context.windowTokens?' / '+shortTokens(context.windowTokens):'')+' '+t('token teramati'):t('Pemakaian context belum tersedia')))
    .children(limits.map(limit=>{const expired=limit.resetAt&&Date.parse(limit.resetAt)<=Date.now();return meter(limitName(limit),expired?undefined:limit.remainingPercent,expired?t('Menunggu pembaruan setelah reset'):limit.resetAt?t('Reset: ')+date(limit.resetAt,true)+' (UTC+7)':'');}))
    .when(!limits.length,el=>el.child(small(t('Limit akun belum dilaporkan provider'))))
    .when(Boolean(metric?.observedAt),el=>el.child(small(t('Terakhir dilaporkan: ')+date(metric.observedAt,true)+' (UTC+7)')))
    .when(!metric,el=>el.child(small(t('Metadata belum tersedia. Sesi Gemini/Antigravity lama mungkin perlu dibuka ulang.'))));
}

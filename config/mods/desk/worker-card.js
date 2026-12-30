import {div} from 'gpui-kit';
import {h_flex,v_flex} from 'gpui-base';
import {shared,setShared} from 'herdr';
import {C,small,tag,button,openForm,selectWorker,PHASE} from './ui.js';
import {t} from './i18n.js';
import {providerIcon} from './provider-icons.js';
import {providerName} from './provider-catalog.js';
import {statusBadge,statusColor} from './worker-status.js';
import {providerMetric,metricSummary} from './provider-panel.js';
export function workerCard(snapshot,worker){
  const task=snapshot.tasks.filter(task=>task.worker===worker.id).at(-1),coordinator=snapshot.workers.find(row=>row.id===worker.coordinator);
  return v_flex().id('worker-'+worker.id).p(9).gap(7).bg(worker.selected?C.selected:C.panel).border_l(2).border_color(worker.selected?C.lime:C.line).cursor_pointer().hover(s=>s.bg(C.hover)).on_click(()=>selectWorker(worker))
    .child(h_flex().gap(6).items_center().child(providerIcon(worker.provider)).child(div().flex_1().min_w(0).font_semibold().text_size(12).truncate().child(worker.name)).child(div().w(7).h(7).rounded(4).bg(statusColor(worker.status))))
    .child(h_flex().gap(5).items_center().child(providerIcon(worker.provider).size(13)).child(small(providerName(worker.provider))).child(small(worker.role==='coordinator'?t('Koordinator'):'')))
    .child(h_flex().gap(5).flex_wrap().child(statusBadge(task?.status==='awaiting_submit'?'awaiting_submit':worker.status)).child(tag(t(PHASE[worker.phase||'build']),C.purple)))
    .when(Boolean(providerMetric(snapshot,worker)),el=>el.child(div().text_size(9).truncate().text_color(C.cyan).child(metricSummary(providerMetric(snapshot,worker)))))
    .when(worker.role==='coordinator',el=>el.child(button('delegate-mode-'+worker.id,'Auto-delegate: '+(worker.autoDelegate?'ON':'OFF'),(_e,cx)=>{cx.stop_propagation();openForm('delegate-policy',{worker:worker.id});},!!worker.autoDelegate)))
    .when(Boolean(coordinator&&coordinator.project!==worker.project),el=>el.child(small(t('Koordinator: ')+coordinator.name)))
    .child(div().text_size(10).text_color(C.muted).truncate().child(worker.next||task?.title||worker.error||t('Menunggu tugas')))
    .child(h_flex().gap(5)
      .child(button('session-menu-'+worker.id,t('Tutup & arsipkan'),(_e,cx)=>{cx.stop_propagation();openForm('session-archive',{worker:worker.id});}).flex_1())
      .child(button('worker-team-'+worker.id,worker.role==='coordinator'?'↗':'⋯',(_e,cx)=>{cx.stop_propagation();openForm(worker.role==='coordinator'?'agent-message':'worker-coordinator',{worker:worker.id});}).tooltip(t(worker.role==='coordinator'?'Pesan koordinator':'Atur koordinator'))));
}
export function workerBranch(snapshot,branch){
  const collapsed=shared('desk.collapsedCoordinators')||{},worker=branch.worker;
  return v_flex().gap(5).child(workerCard(snapshot,worker))
    .when(branch.children.length>0,el=>el
      .child(h_flex().id('toggle-team-'+worker.id).pl(9).gap(5).cursor_pointer().on_click(()=>setShared('desk.collapsedCoordinators',{...collapsed,[worker.id]:!collapsed[worker.id]})).child(small((collapsed[worker.id]?'▸ ':'▾ ')+branch.children.length+' '+t('Worker tim'))))
      .when(!collapsed[worker.id],el=>el.child(v_flex().ml(8).pl(10).gap(6).border_l(1).border_color(C.line).children(branch.children.map(child=>workerCard(snapshot,child))))));
}

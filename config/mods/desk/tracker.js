import { providerIcon } from './provider-icons.js';
import {statusBadge} from './worker-status.js';
import {providerPanel} from './provider-panel.js';
import { t } from './i18n.js';
import { div } from 'gpui-kit';
import { v_flex, h_flex } from 'gpui-base';
import { shared, setShared } from 'herdr';
import { C, data, small, tag, button, section, blank, date, PHASE, STATUS, TASK_STATUS, openForm, selectWorker } from './ui.js';
const eventNames = { 'worker.registered': 'ADDED', 'worker.launch': 'WORKER', 'worker.status': 'STATUS', 'worker.report': 'REPORT', 'worker.progress': 'PROGRESS', 'task.created': 'TUGAS', 'task.status': 'STATUS', 'task.stage': 'KANBAN', 'decision.created': 'PUTUSAN', 'decision.resolved': 'JAWAB', 'usage.delta': 'USAGE' };
export function timeline(events, id = 'timeline') {
  return v_flex().gap(0).children(events.map((event, index) => h_flex().gap(10).py(8).border_b_1().border_color(C.line)
    .child(v_flex().w(64).gap(5).child(small(date(event.at, true))).child(tag(t(eventNames[event.type] || event.type.toUpperCase()), event.type.includes('report') ? C.cyan : C.lime)))
    .child(v_flex().flex_1().min_w(0).gap(6)
      .child(div().text_size(10).text_color(C.text).child(event.fields.report || event.fields.summary || event.fields.title || event.fields.question || event.fields.next || Object.entries(event.fields || {}).map(([k, v]) => `${k}=${String(v)}`).join(', ') || event.type))
      .when(Boolean(event.fields.report && event.fields.next), el => el.child(small(t('Berikutnya: ') + event.fields.next))))));
}
export function workerPanel(view, cx) {
  const snapshot = data();
  const worker = snapshot.workers.find(w => w.id === shared('desk.selectedWorker'));
  const tab = shared('desk.workerTab') || 'summary';
  const detail = view.workerData?.worker?.id === worker?.id ? view.workerData : null;
  const history = detail?.history || (snapshot.events || []).filter(e => e.workerId === worker?.id).slice().reverse();
  const tasks = snapshot.tasks.filter(t => t.worker === worker?.id);
  const latest = worker?.report || tasks.slice().reverse().find(t => t.summary)?.summary;
  const switchTab = id => (_e, cx) => { setShared('desk.workerTab', id); view.loadWorker(cx, true); };
  return v_flex().size_full().bg(C.bg).text_color(C.text)
    .child(h_flex().h(49).px(12).gap(6).items_center()
      .child(v_flex().flex_1().min_w(0).gap(3).child(div().text_size(12).font_semibold().child('WORKER')).child(small(worker?.name || t('Pilih worker'))))
      .child(button('worker-tab-summary', t('RINGKAS'), switchTab('summary'), tab === 'summary'))
      .child(button('worker-tab-detail', t('DETAIL'), switchTab('detail'), tab === 'detail'))
      .child(button('worker-tab-history', t('RIWAYAT'), switchTab('history'), tab === 'history'))
      .child(button('worker-tab-board', t('BOARD ›'), () => setShared('desk.rightView', 'board'))))
    .child(v_flex().flex_1().min_h(0).id('worker-detail-scroll').overflow_y_scrollbar().p(12).gap(14)
      .when(!worker, el => el.child(blank(t('Belum ada worker dipilih'), t('Klik worker di Explorer untuk melihat detail dan riwayatnya.'))))
      .when(Boolean(worker), el => el
        .child(h_flex().gap(6).flex_wrap()
          .child(button('worker-copy-context', t('Salin handoff'), (_e, cx) => view.copyContext(cx, worker.id)))
          .when(!worker.archived,el=>el.child(button('worker-team',t(worker.role==='coordinator'?'Pesan koordinator':'Atur koordinator'),()=>openForm(worker.role==='coordinator'?'agent-message':'worker-coordinator',{worker:worker.id}))))
          .when(!worker.archived&&worker.role==='coordinator',el=>el.child(button('worker-auto-delegate','Auto-delegate: '+(worker.autoDelegate?'ON':'OFF'),()=>openForm('delegate-policy',{worker:worker.id}),!!worker.autoDelegate)))
          .when(!worker.archived&&worker.role==='coordinator',el=>el.child(button('worker-resume-team',t('Lanjutkan tim'),(_e,cx)=>view.action(cx,'resume-team',{coordinator:worker.id}))))
          .when(Boolean(worker.needsRestore),el=>el.child(button('worker-restore',t('Pulihkan sesi'),()=>openForm('profile-restore',{worker:worker.id}),true)))
          .when(!worker.archived && !worker.needsRestore && ['offline','error'].includes(worker.observed || worker.status), el => el.child(button('worker-retry', t('Coba lagi / Mulai'), (_e, cx) => view.action(cx, 'restart', { worker: worker.id }), true)))
          .when(!worker.archived, el => el.child(button('worker-archive', t('Tutup & arsipkan'), () => openForm('session-archive', { worker: worker.id }))))
          .when(Boolean(worker.archived), el => el.child(tag(t('DIARSIPKAN'), C.muted))))
        .when(Boolean(view.workerError), el => el.child(blank(t('Detail belum tersedia'), view.workerError)))
        .when(tab==='summary'||tab==='detail',el=>el.child(providerPanel(snapshot,worker)))
        .when(tab === 'summary' || tab === 'history', el => el
          .child(section(t('01 / LAPORAN TERAKHIR'), C.cyan))
          .child(blank(latest || t('Belum ada laporan'), worker?.next ? t('Berikutnya: ') + worker.next : t('Laporan publik dari worker akan tampil di sini.'))))
        .when(tab === 'summary', el => el
          .child(h_flex().gap(5).child(providerIcon(worker?.provider)).child(tag(worker?.provider?.toUpperCase(), worker?.provider === 'claude' ? C.purple : C.cyan)).child(tag(t(PHASE[worker?.phase || 'build']) || t('BIKIN'))).child(statusBadge(worker?.observed||worker?.status)))
          .child(section(t('02 / TUGAS'), C.purple))
          .children(tasks.slice(-5).reverse().map(task => v_flex().p(10).gap(6).bg(C.card).border_l(2).border_color(C.purple).child(div().text_size(11).child(task.title)).child(tag(t(TASK_STATUS[task.status] || task.status), task.status === 'completed' ? C.lime : C.cyan))))
          .when(!tasks.length, el => el.child(small(t('Belum ada tugas tercatat.'))))
          .when(!worker?.archived, el => el.child(h_flex().gap(6).child(button('detail-open-agent', t('BUKA AGENT'), () => selectWorker(worker)))
            .when(worker?.role !== 'coordinator', el => el.child(button('detail-task', t('+ TUGAS'), () => openForm('task', { worker: worker.id }))))))
          .child(section(t('03 / AKTIVITAS TERBARU'), C.orange)).child(timeline(history.slice(0, 5), 'recent')))
        .when(tab === 'detail', el => el
          .child(section(t('01 / SESI & REPO'), C.purple))
          .children([['PROVIDER', worker?.provider], [t('PERAN'), worker?.role], [t('FASE'), t(PHASE[worker?.phase || 'build'])], ['TERMINAL', worker?.terminal], ['WORKTREE', worker?.cwd], ['BRANCH', detail?.git?.branch || worker?.branch], ['HEAD', detail?.git?.head || worker?.head], [t('LANGKAH BERIKUT'), worker?.next]].map(([key, value]) => v_flex().gap(5).p(10).bg(C.panel).child(small(key)).child(div().text_size(10).child(value || '—'))))
          .child(section(t('02 / PERUBAHAN LOKAL'), C.cyan)).child(blank(detail?.git?.status || t('Working tree bersih / belum dibaca'), detail?.git?.diff || ''))
          .child(section(t('03 / COMMIT TERAKHIR'), C.lime)).child(blank(detail?.git?.commits || t('Belum tersedia'))))
        .when(tab === 'history', el => el.child(h_flex().justify_between().child(section('02 / TIMELINE', C.purple)).child(tag(String(history.length), C.purple))).child(timeline(history)).when(!history.length, el => el.child(small(t('Riwayat mulai dicatat sejak tracker diaktifkan.')))))));
}

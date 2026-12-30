import { div } from 'gpui-kit';
import { h_flex, v_flex, Input } from 'gpui-base';
import { props, closeOverlay } from 'herdr';
import { C, data, small, tag, button, blank, openForm, selectWorker, date } from './ui.js';
import { t } from './i18n.js';
import { archivedInRange, archiveRange, archiveStamp } from './archive-dates.js';
export function sessionForm(view, cx) {
  const p = props(), snapshot = data(); const worker = snapshot.workers.find(worker => worker.id === p.worker);
  const frame = v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if (event.key === 'escape') { if (!view.busy) closeOverlay(p.overlay); cx.stop_propagation(); } });
  if (p.mode === 'archive-delete') {
    const info = view.deleteInfo, choices = view.deleteChoices || { session: true, history: true, folder: true };
    const toggle = (key, label) => button('delete-choice-' + key, (choices[key] ? '☑ ' : '☐ ') + t(label), (_e, cx) => { if(!view.busy) { view.deleteChoices = { ...choices, [key]: !choices[key] }; cx.notify(); } }, choices[key]).w_full().h(33);
    return frame.child(div().text_size(20).font_semibold().child(t('HAPUS PERMANEN')))
      .child(div().text_size(13).font_semibold().child(worker?.name || '—'))
      .child(v_flex().flex_1().min_h(0).id('delete-archive-details').overflow_y_scrollbar().gap(9)
        .child(toggle('session', 'Sesi dan riwayat terminal native'))
        .child(toggle('history', 'Laporan publik, tugas, dan riwayat aplikasi'))
        .child(toggle('folder', 'Folder worktree, termasuk file yang diabaikan Git'))
        .child(small(info?.folder?.path || worker?.cwd || ''))
        .when(!info, el => el.child(small(t('Membaca detail penghapusan…'))))
        .when(Boolean(info?.folder?.error), el => el.child(small(info.folder.error)))
        .when(Boolean(info?.folder?.dirty), el => el.child(small(t('Worktree memiliki perubahan yang belum dikomit.')))
          .child(button('delete-discard-changes', (view.discardChanges ? '☑ ' : '☐ ') + t('Buang juga perubahan yang belum dikomit'), (_e, cx) => { if(!view.busy) { view.discardChanges = !view.discardChanges; cx.notify(); } }, view.discardChanges)))
        .child(small(t('Pilihan yang dicentang akan dihapus permanen. Folder repo utama tetap disimpan.')))
        .child(div().pt(8).text_size(12).font_semibold().child(t('Ketik nama sesi berikut untuk mengonfirmasi:')))
        .child(div().p(12).bg(C.selected).border_l(3).border_color(C.lime).text_size(18).font_semibold().text_color(C.lime).child(worker?.name || ''))
        .child(Input.new(view.name).h(40).px(10).bg(C.panel).border_2().border_color(view.name.value?.() === worker?.name ? C.green : C.orange).text_size(14))
        .when(view.name.value?.() === worker?.name, el => el.child(div().text_size(11).text_color(C.green).child(t('✓ Nama sesi cocok')))))
      .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
      .child(h_flex().gap(7).justify_end()
        .child(button('delete-review-refresh', '↻ ' + t('Baca ulang'), (_e, cx) => { if(view.busy) return; view.deleteInfo = null; view.error = ''; cx.spawn(async cx => { try { view.deleteInfo = await view.call('archive-delete-info', {worker:p.worker}); } catch(error) { view.error = error.message; } cx.notify(); }); cx.notify(); }))
        .child(button('delete-cancel', t('BATAL'), () => { if(!view.busy) closeOverlay(p.overlay); }))
        .child(button('delete-confirm', view.busy ? t('MEMPROSES…') : t('Hapus permanen'), (_e, cx) => {
          if(info && worker && view.name.value() === worker.name && !view.busy) view.action(cx, 'archive-delete', { worker: worker.id, ...choices, discardChanges: Boolean(view.discardChanges), expected: info.version, confirmName: view.name.value() }, true);
        }, true).when(!info || view.name.value?.() !== worker?.name || view.busy, el => el.opacity(0.5))));
  }
  if (p.mode === 'project-remove') {
    const project = snapshot.projects.find(project => project.id === p.project);
    return frame.child(div().text_size(20).font_semibold().child(t('HAPUS REPO DARI EXPLORER')))
      .child(div().text_size(14).font_semibold().child(project?.name || '—'))
      .child(small(project?.path || ''))
      .child(blank(t('Arsipkan sesi repo, lalu keluarkan repo dari Explorer.'), t('Folder kode, commit, worktree, dan riwayat tetap disimpan. Agent sibuk harus dihentikan dahulu.')))
      .child(small(t('Untuk menampilkan repo lagi, tambahkan folder yang sama lewat + Proyek.')))
      .child(div().flex_1())
      .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
      .child(h_flex().gap(7).justify_end().child(button('project-remove-cancel', t('BATAL'), () => { if(!view.busy) closeOverlay(p.overlay); }))
        .child(button('project-remove-confirm', view.busy ? t('MEMPROSES…') : t('Hapus dari Explorer'), (_e, cx) => { if(project) view.action(cx, 'project-remove', { project: project.id }, true); }, true)));
  }
  if (p.mode === 'archived-workers') {
    let rows = [], rangeError = '';
    try { rows = archivedInRange(snapshot.workers, view.archiveFrom?.value() || '', view.archiveTo?.value() || ''); } catch(error) { rangeError = error.message; }
    const chooseRange = days => (_e, cx) => { const range = archiveRange(days); view.archiveFrom.set_value(range.from); view.archiveTo.set_value(range.to); cx.notify(); };
    return frame
    .child(div().text_size(20).font_semibold().child(t('SESI DIARSIPKAN')))
    .child(small(t('Worktree, laporan publik, dan tugas tetap tersimpan.')))
    .child(h_flex().gap(6).items_center().child(small(t('DARI'))).child(Input.new(view.archiveFrom).w(145).h(30).px(7).bg(C.panel).text_size(11))
      .child(small(t('SAMPAI'))).child(Input.new(view.archiveTo).w(145).h(30).px(7).bg(C.panel).text_size(11)))
    .child(h_flex().gap(6).child(button('archive-all', t('Semua'), chooseRange(0))).child(button('archive-week', t('7 HARI'), chooseRange(7))).child(button('archive-month', t('30 HARI'), chooseRange(30))).child(small(rows.length + ' ' + t('sesi'))))
    .when(Boolean(rangeError), el => el.child(small(rangeError)))
    .child(v_flex().flex_1().min_h(0).gap(9).id('archived-workers-list').overflow_y_scrollbar()
      .children(rows.map(worker => v_flex().p(10).gap(7).bg(C.panel)
        .child(div().text_size(12).font_semibold().child(worker.name)).child(small(worker.provider + ' · ' + worker.cwd))
        .child(small(t('Dibuat: ') + archiveStamp(worker.created) + ' · ' + t('Diarsipkan: ') + archiveStamp(worker.archivedAt)))
        .when(Boolean(worker.sessionDeleted), el => el.child(tag(t('Hanya riwayat'), C.muted)))
        .child(h_flex().gap(6).child(button('archive-inspect-' + worker.id, t('Lihat riwayat'), () => { closeOverlay(p.overlay); selectWorker(worker); }))
          .child(button('archive-context-' + worker.id, t('Salin handoff'), (_e, cx) => view.copyContext(cx, worker.id)))
          .child(button('archive-delete-' + worker.id, t('Hapus permanen'), () => { closeOverlay(p.overlay); openForm('archive-delete', { worker: worker.id }); }).text_color(C.red)))))
      .when(!rows.length, el => el.child(blank(t('Belum ada sesi diarsipkan')))))
    .child(button('archived-close', t('TUTUP'), () => closeOverlay(p.overlay)));
  }
  const active = snapshot.tasks.filter(task => task.worker === worker?.id && ['queued', 'sending', 'assigned', 'awaiting_submit', 'running'].includes(task.status));
  return frame.child(div().text_size(20).font_semibold().child(t('TUTUP & ARSIPKAN SESI')))
    .child(div().text_size(14).font_semibold().child(worker?.name || '—'))
    .child(tag(worker?.provider || '—', C.purple))
    .child(small(worker?.cwd || ''))
    .child(blank(t('Tutup program agent dan keluarkan dari Explorer.'), t('Worktree, commit, tugas, dan laporan publik tetap disimpan. Sesi yang sibuk harus dihentikan terlebih dahulu.')))
    .child(button('session-stop-agent', (view.stopAgentOnArchive ? '☑ ' : '☐ ') + t('Hentikan agent sebelum mengarsipkan'), (_e, cx) => { if (!view.busy && !active.length) { view.stopAgentOnArchive = !view.stopAgentOnArchive; cx.notify(); } }, Boolean(view.stopAgentOnArchive)))
    .when(Boolean(view.stopAgentOnArchive), el => el.child(div().text_size(11).text_color(C.orange).child(t('Program di sesi ini akan dihentikan, termasuk saat login macet atau menunggu izin. File dan riwayat tetap disimpan.'))))
    .when(Boolean(active.length), el => el.child(div().text_size(11).text_color(C.orange).child(t('Masih ada tugas aktif atau antre. Gunakan Stop terlebih dahulu.'))))
    .child(div().flex_1())
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(h_flex().gap(6).justify_end()
      .child(button('session-stop', 'Stop', (_e, cx) => { if (!view.busy && worker) view.action(cx, 'stop', { worker: worker.id }); }))
      .child(button('session-cancel', t('BATAL'), () => { if (!view.busy) closeOverlay(p.overlay); }))
      .child(button('session-close-archive', view.busy ? t('MEMPROSES…') : t(view.stopAgentOnArchive ? 'Hentikan & arsipkan' : 'Tutup & arsipkan'), (_e, cx) => { if (worker && !view.busy && !active.length) view.action(cx, 'worker-archive', { worker: worker.id, stopAgent: Boolean(view.stopAgentOnArchive) }, true); }, true).when(Boolean(active.length) || view.busy, el => el.opacity(0.5))));
}

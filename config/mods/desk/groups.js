import { div } from 'gpui-kit';
import { v_flex, h_flex, Input } from 'gpui-base';
import { shared, setShared, props, closeOverlay } from 'herdr';
import { C, data, small, tag, button, openForm } from './ui.js';
import { t } from './i18n.js';

export function sidebar(snapshot, workers, renderProject) {
  const groups = snapshot.groups || [];
  const known = new Set(groups.map(g => g.id));
  const loose = snapshot.projects.filter(project => !known.has(project.group));
  const collapsed = shared('desk.collapsedGroups') || {};
  return v_flex().size_full().bg(C.bg).text_color(C.text)
    .child(h_flex().h(48).px(10).gap(7).items_center()
      .child(div().flex_1().child(small('EXPLORER'))).child(small(`${workers.length} WORKER`))
      .child(button('sidebar-add-group', t('+ Grup'), () => openForm('group'))))
    .child(v_flex().flex_1().min_h(0).id('desk-worker-scroll').overflow_y_scrollbar().px(8).gap(12)
      .children(groups.map(group => {
        const projects = snapshot.projects.filter(project => project.group === group.id);
        return v_flex().gap(5)
          .child(h_flex().px(6).py(8).gap(6).items_center().bg(C.panel).border_l(2).border_color(C.lime)
            .child(h_flex().id('toggle-group-' + group.id).flex_1().min_w(0).gap(7).items_center().cursor_pointer()
              .on_click(() => setShared('desk.collapsedGroups', { ...collapsed, [group.id]: !collapsed[group.id] }))
              .child(div().text_color(C.lime).child(collapsed[group.id] ? '▸' : '▾'))
              .child(div().flex_1().min_w(0).truncate().font_semibold().text_size(12).child(group.name))
              .child(tag(String(projects.length), C.muted)))
            .child(button('edit-group-' + group.id, '⋯', () => openForm('group', { group: group.id })).tooltip(t('Kelola grup'))))
          .when(!collapsed[group.id], el => el.child(v_flex().pl(8).gap(9)
            .children(projects.map(renderProject))
            .when(!projects.length, el => el.child(div().p(9).child(small(t('Grup kosong. Pilih repo lewat menu ⋯.')))))));
      }))
      .when(Boolean(groups.length && loose.length), el => el.child(div().px(6).pt(5).child(small(t('TANPA GRUP')))))
      .children(loose.map(renderProject))
      .when(!snapshot.projects.length && !groups.length, el => el.child(div().p(10).text_size(12).text_color(C.muted).child(t('Tambahkan proyek Git untuk mulai bekerja.')))));
}

export function groupForm(view, cx) {
  const p = props(); const snapshot = data(); const groups = snapshot.groups || [];
  const project = snapshot.projects.find(project => project.id === p.project);
  const group = groups.find(group => group.id === p.group);
  const frame = v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if (event.key === 'escape' && !view.busy) { closeOverlay(p.overlay); cx.stop_propagation(); } });
  if (p.mode === 'project-group') return frame
    .child(div().text_size(20).font_semibold().child(t('PINDAHKAN KE GRUP')))
    .child(div().text_size(12).child(project?.name || '—'))
    .child(small(t('Pengelompokan sidebar tidak memindahkan folder atau worker.')))
    .child(v_flex().flex_1().min_h(0).id('project-group-list').overflow_y_scrollbar().gap(7)
      .child(button('project-ungroup', t('TANPA GRUP'), (_e, cx) => view.action(cx, 'group-assign', { project: p.project, group: null }, true), !project?.group))
      .children(groups.map(group => button('project-group-' + group.id, group.name, (_e, cx) => view.action(cx, 'group-assign', { project: p.project, group: group.id }, true), project?.group === group.id))))
    .when(Boolean(view.error), el => el.child(small(t(view.error))))
    .child(h_flex().gap(6).justify_end()
      .child(button('project-group-create', t('+ Grup baru'), () => { closeOverlay(p.overlay); openForm('group', { project: p.project }); }))
      .child(button('project-group-close', t('TUTUP'), () => closeOverlay(p.overlay))));
  if (!view.groupProjects) view.groupProjects = new Set(snapshot.projects.filter(project => group ? project.group === group.id : project.id === p.project).map(project => project.id));
  return frame
    .child(div().text_size(20).font_semibold().child(t(group ? 'KELOLA GRUP' : 'GRUP BARU')))
    .child(small(t('Beri nama seperti Airpay, lalu pilih repo yang ingin dikelompokkan.')))
    .child(Input.new(view.name).h(36).px(10).bg(C.bg).border_1().border_color(C.line).text_size(12))
    .child(small(t('REPO DALAM GRUP')))
    .child(v_flex().flex_1().min_h(0).id('group-members-scroll').overflow_y_scrollbar().gap(7)
      .children(snapshot.projects.map(project => {
        const parent = groups.find(group => group.id === project.group);
        const selected = view.groupProjects.has(project.id);
        return v_flex().gap(4)
          .child(button('group-member-' + project.id, (selected ? '☑ ' : '☐ ') + project.name, (_e, cx) => { if (selected) view.groupProjects.delete(project.id); else view.groupProjects.add(project.id); cx.notify(); }, selected))
          .when(Boolean(parent && parent.id !== group?.id), el => el.child(small(t('Grup saat ini: ') + parent.name)));
      }))
      .when(!snapshot.projects.length, el => el.child(small(t('Belum ada repo. Tambahkan lewat + Project, lalu masukkan ke grup.')))))
    .child(small(t('Menyimpan akan memindahkan repo terpilih dari grup sebelumnya. Folder, worker, dan tugas tetap sama.')))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.orange).child(t(view.error))))
    .child(h_flex().gap(6)
      .when(Boolean(group), el => el.child(button('group-remove', t('Hapus grup'), (_e, cx) => view.action(cx, 'group-remove', { id: group.id }, true)).text_color(C.red)))
      .child(div().flex_1())
      .child(button('group-cancel', t('BATAL'), () => closeOverlay(p.overlay)))
      .child(button('group-save', t(view.busy ? 'MENYIMPAN…' : 'SIMPAN GRUP'), (_e, cx) => view.action(cx, 'group-save', { id: group?.id, name: view.name.value(), projects: [...view.groupProjects] }, true), true)));
}

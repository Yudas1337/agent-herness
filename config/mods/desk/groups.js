import { div, svg } from 'gpui-kit';
import { v_flex, h_flex, Input } from 'gpui-base';
import { shared, setShared, props, closeOverlay } from 'herdr';
import { C, data, small, tag, button, openForm } from './ui.js';
import { t } from './i18n.js';
import { startGroupDrag, moveProjectDrag, trackProjectDrop, finishProjectDrag } from './project-drag.js';
import { groupTree } from './group-tree.js';

export function sidebar(snapshot, workers, renderProject, view = null) {
  const groups = snapshot.groups || [];
  if (view) {
    view.projectDropGroups = groups.map(group => group.id);
    for (const key of Object.keys(view.projectDropBounds || {})) if (key !== 'ungrouped' && !view.projectDropGroups.includes(key)) delete view.projectDropBounds[key];
  }
  const known = new Set(groups.map(g => g.id));
  const loose = snapshot.projects.filter(project => !known.has(project.group));
  const collapsed = shared('desk.collapsedGroups') || {};
  return v_flex().size_full().bg(C.bg).text_color(C.text)
    .when(Boolean(view), el => el.track_focus(view.handle)
      .on_window_mouse_move((event, cx) => moveProjectDrag(view, event, cx))
      .on_window_mouse_up('left', (event, cx) => finishProjectDrag(view, data(), event, cx))
      .on_key_down((event, cx) => { if(event.key === 'escape' && view.projectDrag) { view.projectDrag = null; cx.stop_propagation(); cx.notify(); } }))
    .child(h_flex().h(48).px(10).gap(7).items_center()
      .child(div().flex_1().child(small('EXPLORER'))).child(small(`${workers.length} WORKER`))
      .child(button('sidebar-add-group', t('+ Grup'), () => openForm('group'))))
    .child(button('sidebar-archives', t('Sesi diarsipkan') + ' ' + snapshot.workers.filter(worker => worker.archived).length, () => openForm('archived-workers')))
    .when(Boolean(view), el => el.child(div().h(22).px(8).text_size(9).text_color(view.projectDrag?.active ? C.lime : C.muted).truncate().child(view.projectDrag?.active ? (view.projectDrag.kind === 'group' ? t('Atur urutan grup: ') : t('Tarik repo ke grup: ')) + view.projectDrag.name : t('Tarik repo ke grup, atau tarik grup untuk mengurutkan.'))))
    .child(v_flex().flex_1().min_h(0).id('desk-worker-scroll').overflow_y_scrollbar().px(8).gap(12)
      .when(Boolean(view?.sidebarScroll),el=>el.track_scroll(view.sidebarScroll))
      .when(Boolean(view), el => el.on_window_mouse_move(event => { view.projectDropViewport = event.bounds; }))
      .children(groups.map(group => {
        const projects = snapshot.projects.filter(project => project.group === group.id);
        return v_flex().gap(5)
          .child(h_flex().id('group-drop-' + group.id).px(6).py(8).gap(6).items_center().bg(view?.projectDrag?.active && view.projectDrag.target === group.id ? C.selected : C.panel).border_l(2).border_color(C.lime)
            .when(Boolean(view), el => el.on_window_mouse_move((event, cx) => trackProjectDrop(view, group.id, event, cx)).tooltip(t('Lepaskan repo di sini untuk memindahkan ke grup.')))
            .child(h_flex().id('toggle-group-' + group.id).flex_1().min_w(0).gap(7).items_center().cursor_pointer()
              .when(Boolean(view), el => el.on_mouse_down('left', (event, cx) => { startGroupDrag(view, group, event); cx.stop_propagation(); }))
              .on_click(() => { if(view?.projectDrag?.active || view?.suppressGroupClick === group.id) { view.suppressGroupClick = null; return; } setShared('desk.collapsedGroups', { ...collapsed, [group.id]: !collapsed[group.id] }); })
              .child(div().text_color(C.lime).child(collapsed[group.id] ? '▸' : '▾'))
              .child(div().flex_1().min_w(0).truncate().font_semibold().text_size(12).child(group.name))
              .child(tag(String(projects.length), C.muted)))
            .child(button('edit-group-' + group.id, '⋯', () => openForm('group', { group: group.id })).tooltip(t('Kelola grup'))))
          .when(!collapsed[group.id], el => el.child(v_flex().pl(8).gap(9)
            .children(projects.map(renderProject))
            .when(!projects.length, el => el.child(div().p(9).child(small(t('Grup kosong. Pilih repo lewat menu ⋯.')))))));
      }))
      .when(Boolean(groups.length), el => el.child(div().id('group-drop-ungrouped').px(6).py(12).bg(view?.projectDrag?.active && view.projectDrag.target === null ? C.selected : C.bg)
        .when(Boolean(view), el => el.on_window_mouse_move((event, cx) => trackProjectDrop(view, null, event, cx)).tooltip(t('Lepaskan repo di sini untuk keluar dari grup.')))
        .child(small(t('TANPA GRUP')))))
      .children(loose.map(renderProject))
      .when(!snapshot.projects.length && !groups.length, el => el.child(div().p(10).text_size(12).text_color(C.muted).child(t('Tambahkan proyek Git untuk mulai bekerja.')))));
}

export function groupForm(view, cx) {
  const p = props(); const snapshot = data(); const groups = snapshot.groups || [];
  const project = snapshot.projects.find(project => project.id === p.project);
  const group = groups.find(group => group.id === p.group);
  const frame = v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if (event.key === 'escape') { if (!view.busy) closeOverlay(p.overlay); cx.stop_propagation(); } });
  if (p.mode === 'project-group') return frame
    .child(div().text_size(20).font_semibold().child(t('PINDAHKAN KE GRUP')))
    .child(div().text_size(12).child(project?.name || '—'))
    .child(small(t('Pengelompokan sidebar tidak memindahkan folder atau worker.')))
    .child(v_flex().flex_1().min_h(0).id('project-group-list').overflow_y_scrollbar().gap(7)
      .child(button('project-ungroup', t('TANPA GRUP'), (_e, cx) => view.action(cx, 'group-assign', { project: p.project, group: null }, true), !project?.group))
      .children(groups.map(group => button('project-group-' + group.id, group.name, (_e, cx) => view.action(cx, 'group-assign', { project: p.project, group: group.id }, true), project?.group === group.id))))
    .when(Boolean(view.error), el => el.child(small(t(view.error))))
    .child(h_flex().gap(6).justify_end()
      .child(button('project-remove', t('Hapus repo dari Explorer'), () => { if (!view.busy) { closeOverlay(p.overlay); openForm('project-remove', { project: p.project }); } }))
      .child(button('project-group-create', t('+ Grup baru'), () => { closeOverlay(p.overlay); openForm('group', { project: p.project }); }))
      .child(button('project-group-close', t('TUTUP'), () => { if (!view.busy) closeOverlay(p.overlay); })));
  if (!view.groupProjects) view.groupProjects = new Set(snapshot.projects.filter(project => group ? project.group === group.id : project.id === p.project).map(project => project.id));
  const tree = groupTree(snapshot, group?.id, view.groupProjects, view.name.value?.().trim() || group?.name || t('GRUP BARU'));
  const collapsed = view.groupTreeCollapsed || {};
  return frame
    .child(div().text_size(20).font_semibold().child(t(group ? 'KELOLA GRUP' : 'GRUP BARU')))
    .child(small(t('NAMA GRUP')))
    .child(Input.new(view.name).h(36).px(10).bg(C.bg).border_1().border_color(C.line).text_size(12))
    .child(small(t('Centang repo untuk memindahkannya ke grup ini.')))
    .child(v_flex().flex_1().min_h(0).id('group-members-scroll').overflow_y_scrollbar().gap(8)
      .children(tree.map(node => v_flex().gap(2)
        .child(h_flex().id('group-tree-' + node.id).h(32).px(6).gap(8).items_center().cursor_pointer()
          .bg(node.destination ? C.selected : C.bg).hover(style => style.bg(C.hover))
          .on_click((_e, cx) => { view.groupTreeCollapsed = { ...collapsed, [node.id]: !collapsed[node.id] }; cx.notify(); })
          .child(div().w(10).text_color(C.muted).child(collapsed[node.id] ? '▸' : '▾'))
          .child(svg('mods/desk/icons/folder.svg').size(15).text_color(node.destination ? C.lime : C.muted))
          .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().child(node.ungrouped ? t('TANPA GRUP') : node.name))
          .when(Boolean(node.destination), el => el.child(small(t('TUJUAN'))))
          .child(tag(String(node.projects.length), C.muted)))
        .when(!collapsed[node.id], el => el.child(v_flex().ml(11).pl(12).border_l(1).border_color(C.line).gap(2)
          .children(node.projects.map(project => {
            const selected = view.groupProjects.has(project.id);
            return h_flex().id('group-member-' + project.id).h(31).px(8).gap(9).items_center().cursor_pointer().hover(style => style.bg(C.hover))
              .on_click((_e, cx) => { if (view.busy) return; if (view.groupProjects.has(project.id)) view.groupProjects.delete(project.id); else view.groupProjects.add(project.id); cx.notify(); })
              .child(div().w(15).text_color(selected ? C.lime : C.muted).child(selected ? '☑' : '☐'))
              .child(svg('mods/desk/icons/branch.svg').size(13).text_color(C.muted))
              .child(div().flex_1().min_w(0).truncate().text_size(12).child(project.name));
          }))
          .when(!node.projects.length, el => el.child(div().h(27).px(8).items_center().child(small(t('Tidak ada repo')))))))))
      .when(!snapshot.projects.length, el => el.child(small(t('Belum ada repo. Tambahkan lewat + Project, lalu masukkan ke grup.')))))
    .child(small(t('Menyimpan akan memindahkan repo terpilih dari grup sebelumnya. Folder, worker, dan tugas tetap sama.')))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.orange).child(t(view.error))))
    .child(h_flex().gap(6)
      .when(Boolean(group), el => el.child(button('group-remove', t('Hapus grup'), (_e, cx) => view.action(cx, 'group-remove', { id: group.id }, true)).text_color(C.red)))
      .child(div().flex_1())
      .child(button('group-cancel', t('BATAL'), () => { if (!view.busy) closeOverlay(p.overlay); }))
      .child(button('group-save', t(view.busy ? 'MENYIMPAN…' : 'SIMPAN GRUP'), (_e, cx) => view.action(cx, 'group-save', { id: group?.id, name: view.name.value(), projects: [...view.groupProjects] }, true), true)));
}

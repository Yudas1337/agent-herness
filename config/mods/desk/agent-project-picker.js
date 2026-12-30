import { div, svg } from 'gpui-kit';
import { h_flex, v_flex, Input, InputState } from 'gpui-base';
import { props } from 'herdr';
import { C, small, tag, button, openForm } from './ui.js';
import { t } from './i18n.js';
import { UNGROUPED, agentGroups, agentProjects, initAgentProjectChoice, chooseAgentGroup } from './agent-projects.js';

export function initAgentPicker(view, snapshot) {
  if (props()?.mode !== 'worker') return;
  initAgentProjectChoice(view, snapshot, props()?.project, props()?.group);
  view.agentGroupSearch = InputState.new({ placeholder: t('Cari grup…') });
  view.agentProjectSearch = InputState.new({ placeholder: t('Cari proyek di grup ini…') });
  view.agentGroupSearch.on('change', (_event, cx) => cx.notify());
  view.agentProjectSearch.on('change', (_event, cx) => { view.project = ''; cx.notify(); });
}
export function agentProjectPicker(view, snapshot) {
  const allGroups = agentGroups(snapshot), group = allGroups.find(group => group.id === view.agentGroup);
  const choosing = view.agentChoosingGroup || !group;
  const groups = agentGroups(snapshot, view.agentGroupSearch.value());
  const projects = agentProjects(snapshot, group?.id, view.agentProjectSearch.value());
  const groupName = group => group.ungrouped ? t('TANPA GRUP') : group.name;
  const input = state => Input.new(state).h(32).px(9).bg(C.bg).border_1().border_color(C.line).text_size(11);
  return v_flex().gap(8)
    .child(small(t('GRUP')))
    .when(choosing, el => el
      .child(input(view.agentGroupSearch))
      .child(v_flex().id('agent-group-results').h(Math.max(38, Math.min(groups.length, 3) * 35)).overflow_y_scrollbar().pr(12).gap(2)
        .children(groups.map(row => h_flex().id('agent-select-group-' + row.id).h(33).px(9).gap(8).items_center().cursor_pointer().bg(C.bg).hover(style => style.bg(C.hover))
          .on_click((_event, cx) => { if (!view.busy) { chooseAgentGroup(view, row.id); cx.notify(); } })
          .child(svg('mods/desk/icons/folder.svg').size(14).text_color(C.lime))
          .child(div().flex_1().min_w(0).truncate().text_size(12).child(groupName(row)))
          .child(tag(String(row.count), C.muted))))
        .when(!groups.length, el => el.child(small(t('Tidak ada grup yang cocok.')))))
      .child(small(t('Pilih grup untuk melihat proyeknya.'))))
    .when(!choosing, el => el
      .child(h_flex().gap(8).items_center().px(9).py(7).bg(C.selected)
        .child(svg('mods/desk/icons/folder.svg').size(15).text_color(C.lime))
        .child(div().flex_1().min_w(0).truncate().font_semibold().text_size(12).child(groupName(group)))
        .child(tag(String(group.count), C.muted))
        .child(button('agent-change-group', t('Ganti grup'), (_event, cx) => { if (!view.busy) { view.agentChoosingGroup = true; view.agentGroupSearch.set_value(''); cx.notify(); } })))
      .child(h_flex().gap(6).items_center().child(div().flex_1().child(small(t('PROYEK')))).child(small(projects.length + ' / ' + group.count)))
      .child(input(view.agentProjectSearch))
      .child(v_flex().id('agent-project-results').h(Math.max(38, Math.min(projects.length, 3) * 47)).overflow_y_scrollbar().pr(12).gap(2)
        .children(projects.map(project => h_flex().id('agent-select-project-' + project.id).h(45).px(9).gap(8).items_center().cursor_pointer().bg(view.project === project.id ? C.selected : C.bg).hover(style => style.bg(C.hover))
          .on_click((_event, cx) => { if (!view.busy) { view.project = project.id; view.error = ''; cx.notify(); } })
          .child(svg('mods/desk/icons/branch.svg').size(14).text_color(view.project === project.id ? C.lime : C.muted))
          .child(v_flex().flex_1().min_w(0).gap(2).child(div().truncate().text_size(12).font_semibold().child(project.name)).child(div().truncate().text_size(9).text_color(C.muted).child(project.path || '')))
          .when(view.project === project.id, el => el.child(div().text_color(C.lime).child('✓')))))
        .when(!projects.length, el => el.child(small(t(group.count ? 'Tidak ada proyek yang cocok.' : 'Grup ini belum memiliki proyek.')))))
      .when(!group.count, el => el.child(button('agent-group-add-project', t('+ Tambahkan proyek dulu'), () => { if (!view.busy) openForm('project-new', { group: group.id === UNGROUPED ? undefined : group.id }); }))))
    .when(choosing && !snapshot.projects.length, el => el.child(button('agent-add-first-project', t('+ Tambahkan proyek dulu'), () => { if (!view.busy) openForm('project-new'); })));
}

import { div } from 'gpui-kit';
import { h_flex, v_flex, Input } from 'gpui-base';
import { props, closeOverlay } from 'herdr';
import { C, data, small, button } from './ui.js';
import { t } from './i18n.js';
const UNGROUPED = '__ungrouped__';
function connectionGroups(snapshot) {
  const groups = snapshot.groups || [];
  return [...groups, { id: UNGROUPED, name: t('TANPA GRUP') }].map(group => ({ ...group,
    projects: snapshot.projects.filter(project => !project.archived && !project.removing && (groups.some(row => row.id === project.group) ? project.group : UNGROUPED) === group.id)
  }));
}
function selectedGroup(view, snapshot) {
  const groups = connectionGroups(snapshot);
  if (view.connectionGroup !== undefined) return groups.find(group => group.id === view.connectionGroup);
  return groups.find(group => group.projects.some(project => project.id === view.connectionProject)) || groups[0];
}
export function connectionTarget(view, snapshot = data()) {
  if (view.connectionScope === 'group') {
    const projects = selectedGroup(view, snapshot)?.projects.map(project => project.id) || [];
    return projects.length ? { projects } : null;
  }
  return snapshot.projects.some(project => project.id === view.connectionProject && !project.archived && !project.removing) ? { project: view.connectionProject } : null;
}
export function connectionForm(view, cx) {
  const p = props(), snapshot = data();
  const groupMode = view.connectionScope === 'group', groups = connectionGroups(snapshot), group = selectedGroup(view, snapshot);
  const target = connectionTarget(view, snapshot);
  const field = (label, input) => v_flex().gap(4).child(small(t(label))).child(Input.new(input).h(32).px(8).bg(C.panel).border_1().border_color(C.line).text_size(11));
  return v_flex().size_full().p(18).gap(10).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if(event.key === 'escape') { if(!view.busy) closeOverlay(p.overlay); cx.stop_propagation(); } })
    .child(div().text_size(20).font_semibold().child(t('KONEKSI GITHUB / GITLAB')))
    .child(small(t('Profil akun terpisah, PAT terenkripsi, dan pilihan akun per repo.')))
    .child(v_flex().flex_1().min_h(0).id('account-connections-scroll').overflow_y_scrollbar()
      .child(v_flex().flex_none().w_full().gap(9)
      .child(small(t('GUNAKAN AKUN UNTUK')))
      .child(h_flex().gap(6)
        .child(button('connection-scope-repository', t('Repository'), (_e, cx) => { if(!view.busy) { view.connectionScope = 'repository'; cx.notify(); } }, !groupMode))
        .child(button('connection-scope-group', t('Grup'), (_e, cx) => { if(!view.busy) { view.connectionScope = 'group'; view.connectionGroup = group?.id; cx.notify(); } }, groupMode)))
      .when(groupMode, el => el
        .child(small(t('GRUP')))
        .child(h_flex().gap(5).flex_wrap().children(groups.map(row => button('connection-group-' + row.id, row.name + ' (' + row.projects.length + ')', (_e, cx) => { if(!view.busy) { view.connectionGroup = row.id; cx.notify(); } }, group?.id === row.id))))
        .child(small(t('Semua repository dalam grup ini') + ' (' + (group?.projects.length || 0) + ')'))
        .child(div().text_size(11).child(group?.projects.map(project => project.name).join(', ') || t('Grup ini belum memiliki proyek.'))))
      .when(!groupMode, el => el.child(small(t('REPO UNTUK AKUN INI')))
        .child(h_flex().gap(5).flex_wrap().children(snapshot.projects.filter(project => !project.archived && !project.removing).map(project => button('connection-project-' + project.id, project.name, (_e, cx) => { if(!view.busy) { view.connectionProject = project.id; cx.notify(); } }, view.connectionProject === project.id)))))
      .child(small(t(groupMode ? 'PROFIL TERSIMPAN · PILIH UNTUK MENGHUBUNGKAN KE GRUP' : 'PROFIL TERSIMPAN · PILIH UNTUK MENGHUBUNGKAN KE REPO')))
      .children((view.availableConnections || []).map(connection => {
        const selected = groupMode ? Boolean(group?.projects.length) && group.projects.every(project => project.accountProfiles?.[connection.host] === connection.profile) : snapshot.projects.find(project => project.id === view.connectionProject)?.accountProfiles?.[connection.host] === connection.profile;
        return button('connection-profile-' + connection.host + '-' + connection.profile, connection.host + ' / ' + connection.profile + (selected ? ' ✓' : ''), (_e, cx) => {
          const chosen = connectionTarget(view);
          if (!view.busy && chosen) view.action(cx, 'connection-assign', { ...chosen, host: connection.host, profile: connection.profile });
        }, selected);
      }))
      .child(small(t('TAMBAH / PERBARUI PROFIL')))
      .child(h_flex().gap(6).child(button('auth-pat', 'PAT', (_e, cx) => { if(!view.busy) { view.gitAuthType = 'pat'; view.tokenInput.set_value(''); cx.notify(); } }, view.gitAuthType !== 'password'))
        .when(view.connectionProvider === 'gitlab', el => el.child(button('auth-password', t('Username + password'), (_e, cx) => { if(!view.busy) { view.gitAuthType = 'password'; view.tokenInput.set_value(''); cx.notify(); } }, view.gitAuthType === 'password'))))
      .child(h_flex().gap(6).child(button('connect-github', 'GitHub', (_e, cx) => { if(!view.busy) { view.connectionProvider = 'github'; view.gitAuthType = 'pat'; view.tokenInput.set_value(''); view.hostInput.set_value('github.com'); cx.notify(); } }, view.connectionProvider === 'github'))
        .child(button('connect-gitlab', 'GitLab', (_e, cx) => { if(!view.busy) { view.connectionProvider = 'gitlab'; view.hostInput.set_value('gitlab.com'); cx.notify(); } }, view.connectionProvider === 'gitlab')))
      .child(field('HOST', view.hostInput)).child(field('NAMA PROFIL · misalnya personal / work', view.profileInput))
      .when(view.gitAuthType === 'password', el => el.child(field('USERNAME', view.usernameInput)))
      .child(field(view.gitAuthType === 'password' ? 'PASSWORD' : 'ACCESS TOKEN', view.tokenInput))
      .when(view.gitAuthType === 'password', el => el.child(small(t('Hanya Git HTTPS jika server mengizinkan. PR/Issue dan akun 2FA memerlukan PAT.'))))
      .child(small(t('Nama profil yang sama pada host yang sama memperbarui PAT profil itu. Repo lain tetap memakai pilihannya.')))))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(h_flex().gap(6).justify_end()
      .child(button('connect-save', view.busy ? t('MENYIMPAN…') : t('SIMPAN & GUNAKAN'), (_e, cx) => { if (!groupMode || connectionTarget(view)) view.connect(cx); }, true).when(groupMode && !target, el => el.opacity(0.5))));
}

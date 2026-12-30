import { div } from 'gpui-kit';
import { h_flex, v_flex, Input } from 'gpui-base';
import { props, closeOverlay } from 'herdr';
import { C, data, small, button } from './ui.js';
import { t } from './i18n.js';
export function connectionForm(view, cx) {
  const p = props(), snapshot = data();
  const field = (label, input) => v_flex().gap(4).child(small(t(label))).child(Input.new(input).h(32).px(8).bg(C.panel).border_1().border_color(C.line).text_size(11));
  return v_flex().size_full().p(18).gap(10).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if(event.key === 'escape') { if(!view.busy) closeOverlay(p.overlay); cx.stop_propagation(); } })
    .child(div().text_size(20).font_semibold().child(t('KONEKSI GITHUB / GITLAB')))
    .child(small(t('Profil akun terpisah, PAT terenkripsi, dan pilihan akun per repo.')))
    .child(v_flex().flex_1().min_h(0).id('account-connections-scroll').overflow_y_scrollbar().gap(9)
      .child(small(t('REPO UNTUK AKUN INI')))
      .child(h_flex().gap(5).flex_wrap().children(snapshot.projects.map(project => button('connection-project-' + project.id, project.name, (_e, cx) => { if(!view.busy) { view.connectionProject = project.id; cx.notify(); } }, view.connectionProject === project.id))))
      .child(small(t('PROFIL TERSIMPAN · PILIH UNTUK MENGHUBUNGKAN KE REPO')))
      .children((view.availableConnections || []).map(connection => {
        const selected = snapshot.projects.find(project => project.id === view.connectionProject)?.accountProfiles?.[connection.host] === connection.profile;
        return button('connection-profile-' + connection.host + '-' + connection.profile, connection.host + ' / ' + connection.profile + (selected ? ' ✓' : ''), (_e, cx) => {
          if (view.connectionProject) view.action(cx, 'connection-assign', { project: view.connectionProject, host: connection.host, profile: connection.profile });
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
      .child(small(t('Nama profil yang sama pada host yang sama memperbarui PAT profil itu. Repo lain tetap memakai pilihannya.'))))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(h_flex().gap(6).justify_end().child(button('connect-cancel', t('TUTUP'), () => { if(!view.busy) closeOverlay(p.overlay); }))
      .child(button('connect-save', view.busy ? t('MENYIMPAN…') : t('SIMPAN & GUNAKAN'), (_e, cx) => view.connect(cx), true)));
}

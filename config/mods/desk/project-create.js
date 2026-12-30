import { div, svg } from 'gpui-kit';
import { h_flex, v_flex, Input, InputState } from 'gpui-base';
import { props, shared, setShared, closeOverlay, pickFolder, checking } from 'herdr';
import { C, data, small, button } from './ui.js';
import { t } from './i18n.js';
import { projectRemote, projectDestination } from './project-fields.js';

export function initNewProject(view, cx) {
  if (props()?.mode !== 'project-new') return;
  view.projectMode = 'init'; view.projectGroup = props()?.group || ''; view.projectProfile = '';
  view.newProjectName = InputState.new({ placeholder: t('Misalnya: my-new-app') });
  view.projectBase = InputState.new({ placeholder: t('Pilih folder induk'), value: shared('desk.projectBaseFolder') || '' });
  view.projectURL = InputState.new({ placeholder: 'https://github.com/owner/repository.git' });
  for (const input of [view.newProjectName, view.projectBase]) input.on('change', (_event, cx) => cx.notify());
  view.projectURL.on('change', (_event, cx) => { view.projectProfile = ''; cx.notify(); });
  if (!checking()) cx.spawn(async cx => {
    try { view.projectAccounts = await view.call('connections'); }
    catch { view.projectAccounts = []; }
    cx.notify();
  });
}
function chooseBase(view, cx) {
  if (view.busy) return;
  view.busy = true; cx.notify();
  cx.spawn(async cx => {
    try {
      const folder = await pickFolder({ prompt: t('Pilih folder induk proyek baru') });
      if (folder) { view.projectBase.set_value(folder); setShared('desk.projectBaseFolder', folder); }
    } catch (error) { view.error = error.message; }
    finally { view.busy = false; cx.notify(); }
  });
}
export function createNewProject(view, cx) {
  if (view.busy) return;
  try {
    const url = view.projectURL.value().trim();
    projectRemote(url); // Reject embedded credentials before exec/argv.
    view.action(cx, 'project-create', { mode: view.projectMode, name: view.newProjectName.value().trim(), baseFolder: view.projectBase.value().trim(), url, group: view.projectGroup || undefined, profile: view.projectProfile || undefined }, true);
  } catch (error) { view.error = error.message; cx.notify(); }
}
export function newProjectForm(view, cx) {
  const p = props(), snapshot = data();
  let remote;
  try { remote = projectRemote(view.projectURL.value()); } catch {}
  const accounts = (view.projectAccounts || []).filter(row => row.host === remote?.host);
  const label = text => small(t(text));
  const input = state => Input.new(state).h(36).px(10).bg(C.panel).border_1().border_color(C.line).text_size(12);
  const destination = projectDestination(view.projectBase.value().trim(), view.newProjectName.value().trim());
  return v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if (event.key === 'escape' && !view.busy) { closeOverlay(p.overlay); cx.stop_propagation(); } })
    .child(h_flex().gap(9).items_center().child(svg('mods/desk/icons/folder.svg').size(19).text_color(C.lime)).child(div().text_size(20).font_semibold().child(t('PROYEK BARU'))))
    .child(h_flex().gap(7)
      .children([['init','Dari nol'],['clone','Clone repository']].map(([mode, text]) => button('project-mode-' + mode, t(text), (_e, cx) => { if (!view.busy) { view.projectMode = mode; view.error = ''; cx.notify(); } }, view.projectMode === mode))))
    .child(v_flex().flex_1().min_h(0).id('new-project-fields').overflow_y_scrollbar().gap(9)
      .child(label('NAMA PROYEK / FOLDER')).child(input(view.newProjectName))
      .child(label('FOLDER INDUK')).child(h_flex().gap(7).child(div().flex_1().min_w(0).child(input(view.projectBase))).child(button('project-browse-base', t('Pilih folder'), (_e, cx) => chooseBase(view, cx)).h(36)))
      .when(Boolean(destination), el => el.child(div().text_size(10).text_color(C.cyan).child(destination)))
      .child(label(view.projectMode === 'clone' ? 'URL REPOSITORY' : 'URL REPOSITORY · OPSIONAL')).child(input(view.projectURL))
      .child(div().text_size(11).text_color(C.muted).child(t(view.projectMode === 'clone' ? 'Clone riwayat yang ada. Repo kosong mendapat README dan commit awal lokal.' : 'Buat Git main, README, dan commit awal lokal. URL opsional dipasang sebagai origin.')))
      .when(Boolean(remote?.https && accounts.length), el => el.child(label('AKUN GIT')).child(h_flex().gap(6).flex_wrap()
        .child(button('project-account-default', t('Default / kredensial Git'), (_e, cx) => { if (!view.busy) { view.projectProfile = ''; cx.notify(); } }, !view.projectProfile))
        .children(accounts.map(account => button('project-account-' + account.profile, account.profile, (_e, cx) => { if (!view.busy) { view.projectProfile = account.profile; cx.notify(); } }, view.projectProfile === account.profile)))))
      .when(Boolean(snapshot.groups?.length), el => el.child(label('GRUP')).child(h_flex().gap(6).flex_wrap()
        .child(button('project-group-none', t('TANPA GRUP'), (_e, cx) => { if (!view.busy) { view.projectGroup = ''; cx.notify(); } }, !view.projectGroup))
        .children(snapshot.groups.map(group => button('new-project-group-' + group.id, group.name, (_e, cx) => { if (!view.busy) { view.projectGroup = group.id; cx.notify(); } }, view.projectGroup === group.id)))))
      .child(div().text_size(11).text_color(C.muted).child(t('Tidak membuat repo di GitHub/GitLab atau melakukan push. Folder yang sudah ada tidak ditimpa.'))))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(h_flex().gap(7)
      .child(button('project-open-existing', t('Buka proyek yang ada'), (_e, cx) => { if (!view.busy) { closeOverlay(p.overlay); view.addExistingProject(cx); } }))
      .child(div().flex_1())
      .child(button('new-project-cancel', t('BATAL'), () => { if (!view.busy) closeOverlay(p.overlay); }))
      .child(button('new-project-submit', t(view.busy ? 'MEMPROSES…' : view.projectMode === 'clone' ? 'Clone & tambahkan' : 'Buat proyek'), (_e, cx) => createNewProject(view, cx), true).when(view.busy, el => el.opacity(0.5))));
}

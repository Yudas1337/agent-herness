import { div } from 'gpui-kit';
import { v_flex, h_flex, Textarea } from 'gpui-base';
import { C, data, small, tag, button, blank, openForm } from './ui.js';
import { t } from './i18n.js';
import { screenFrame } from './screens.js';
const key = target => JSON.stringify(target || {});
export function sourceControlScreen(view, cx) {
  const snapshot = data(); const state = view.gitData;
  const enabled = !view.busy && !view.gitLoading && Boolean(state);
  const act = (id, title, command, payload, allow = true, primary = false) => button(id, title, (_e, cx) => { if (enabled && allow) view.gitAction(cx, command, payload); }, primary).when(!enabled || !allow, el => el.opacity(0.5));
  const picker = v_flex().w(210).min_h(0).gap(8).p(10).bg(C.panel).id('git-repositories').overflow_y_scrollbar()
    .child(small(t('REPO / WORKTREE')))
    .children(snapshot.projects.map(project => v_flex().gap(5)
      .child(button('git-project-' + project.id, project.name, (_e, cx) => { if (!view.busy) { view.gitTarget = { project: project.id }; view.loadGit(cx); } }, key(view.gitTarget) === key({ project: project.id })))
      .children(snapshot.workers.filter(worker => !worker.archived && worker.project === project.id && worker.cwd).map(worker => button('git-worker-' + worker.id, '↳ ' + worker.name, (_e, cx) => { if (!view.busy) { view.gitTarget = { worker: worker.id }; view.loadGit(cx); } }, key(view.gitTarget) === key({ worker: worker.id }))))));
  const files = v_flex().w(260).min_h(0).gap(9).p(10).id('git-file-list').overflow_y_scrollbar();
  for (const staged of [true, false]) {
    const list = (state?.files || []).filter(file => staged ? file.staged : file.unstaged);
    files.child(h_flex().gap(5).items_center().child(div().flex_1().child(small(t(staged ? 'FILE STAGED' : 'PERUBAHAN LOKAL')))).child(tag(String(list.length), staged ? C.green : C.orange)));
    files.children(list.map(file => v_flex().p(8).gap(7).bg(C.card).border_l(2).border_color(file.conflict ? C.red : staged ? C.green : C.orange)
      .child(div().id('git-file-' + (staged ? 'index-' : 'work-') + file.path).text_size(11).cursor_pointer().on_click((_e, cx) => view.loadGitDiff(cx, file.path, staged)).child(file.path))
      .child(h_flex().gap(6).child(tag(file.conflict ? 'CONFLICT' : file.code, file.conflict ? C.red : C.muted)).child(div().flex_1())
        .child(act('git-file-action-' + staged + '-' + file.path, staged ? 'Unstage' : '+ Stage', staged ? 'git-unstage' : 'git-stage', { paths: [file.path] })))));
    if (!list.length) files.child(small(t('Tidak ada file.')));
  }
  const diff = v_flex().flex_1().min_w(0).min_h(0).gap(8).p(12).bg(C.bg)
    .child(h_flex().gap(6).child(div().flex_1().min_w(0).text_size(11).truncate().child(view.gitDiff?.path || t('Pilih file untuk melihat diff'))).when(Boolean(view.gitDiff), el => el.child(tag(view.gitDiff.staged ? 'INDEX' : 'WORKTREE', C.cyan))))
    .when(Boolean(view.gitDiff?.limited), el => el.child(small(t('Pratinjau dibatasi untuk menjaga respons aplikasi.'))))
    .child(v_flex().flex_1().min_h(0).id('git-diff-body').overflow_y_scrollbar().overflow_x_scrollbar().gap(1)
      .when(Boolean(view.gitDiff), el => el.children((view.gitDiff.text || '').split('\n').map(line => div().whitespace_nowrap().text_size(11).text_color(line.startsWith('+') ? C.green : line.startsWith('-') ? C.red : line.startsWith('@@') ? C.cyan : C.text).child(line || ' '))))
      .when(!view.gitDiff, el => el.child(blank(view.gitDiffLoading ? t('MEMUAT…') : t('Pilih file untuk melihat diff')))));
  const remote = state?.remotes?.find(remote => remote.name === view.gitRemote);
  const destination = state?.upstream && state.upstream.remote === view.gitRemote ? state.upstream.ref.replace(/^refs\/heads\//, '') : state?.branch;
  const body = v_flex().flex_1().min_h(0).gap(8).p(10)
    .child(h_flex().gap(7).items_center().child(tag(state?.branch || (state ? 'DETACHED HEAD' : '—'), C.purple)).child(div().flex_1().min_w(0).text_size(10).text_color(C.muted).truncate().child(state?.cwd || ''))
      .when(Boolean(state?.upstream), el => el.child(small(`↑${state.ahead}  ↓${state.behind} · ${state.upstream.name}`))))
    .when(Boolean(view.gitError), el => el.child(div().p(8).bg(C.panel).text_size(11).text_color(C.red).child(t(view.gitError))))
    .when(Boolean(view.gitNotice), el => el.child(small(t(view.gitNotice))))
    .when(Boolean(state?.limited), el => el.child(small(t('Daftar file dibatasi; gunakan Git terminal untuk sisanya.'))))
    .child(h_flex().flex_1().min_h(0).items_stretch().gap(8).child(picker).child(files).child(diff))
    .child(h_flex().gap(10).items_center().border_t_1().border_color(C.line).pt(10)
      .child(v_flex().flex_1().min_w(0).gap(6).child(small(t('PESAN COMMIT · HANYA FILE STAGED'))).child(Textarea.new(view.gitMessage).h(60).p(8).border_1().border_color(C.line).bg(C.panel).text_size(12)))
      .child(v_flex().gap(7).child(act('git-commit', view.busy ? t('MEMPROSES…') : t('Commit staged'), 'git-commit', { message: view.gitMessage.value() }, Boolean(state?.branch && state?.stagedCount && !state?.conflicts && view.gitMessage.value().trim()), true))
        .child(small(t('Commit tidak otomatis melakukan push.')))))
    .child(h_flex().gap(6).items_center().children((state?.remotes || []).map(remote => button('git-remote-' + remote.name, remote.name, (_e, cx) => { if (!view.busy) { view.gitRemote = remote.name; cx.notify(); } }, view.gitRemote === remote.name)))
      .child(div().flex_1().min_w(0).text_size(9).text_color(C.muted).truncate().child(remote?.pushUrls?.join(' · ') || t('Belum ada remote')))
      .child(act('git-fetch', 'Fetch', 'git-fetch', { remote: view.gitRemote }, Boolean(remote)))
      .child(act('git-push', 'Push → ' + (view.gitRemote || '—') + '/' + (destination || '—'), 'git-push', { remote: view.gitRemote }, Boolean(remote && state?.branch && remote.pushUrls.length === 1), true)));
  return screenFrame(view, t('PERUBAHAN / GIT'), t('Pilih repo atau worktree, tinjau diff, stage, commit, lalu push.'), [button('git-connection', 'PAT / ' + t('KONEKSI'), () => openForm('connect', { project: view.gitTarget?.project || snapshot.workers.find(worker => worker.id === view.gitTarget?.worker)?.project })), button('git-refresh', view.gitLoading ? t('MEMUAT…') : '↻ REFRESH', (_e, cx) => { if (!view.busy) view.loadGit(cx); })], body);
}

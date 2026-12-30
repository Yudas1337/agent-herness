import { div } from 'gpui-kit';
import { h_flex, v_flex, Input } from 'gpui-base';
import { props, closeOverlay } from 'herdr';
import { C, data, small, tag, button, blank, date, openForm } from './ui.js';
import { t } from './i18n.js';
import { screenFrame } from './screens.js';

export function jiraScreen(view, cx) {
  const snapshot = data(), sites = snapshot.jiraSites || [];
  const site = sites.find(site => site.id === view.jiraSite) || sites[0];
  if (site && view.jiraSite !== site.id) view.jiraSite = site.id;
  const issues = (view.jiraResults?.issues || []).filter(issue => issue.site === site?.id);
  const body = v_flex().flex_1().min_h(0).p(16).gap(12)
    .child(h_flex().gap(6).flex_wrap().children(sites.map(site => button('jira-site-' + site.id, site.name, (_e, cx) => {
      if (view.busy) return; view.jiraSite = site.id; view.jiraResults = null; view.jiraSelected = new Set(); view.loadJira(cx);
    }, site.id === view.jiraSite))))
    .when(!site, el => el.child(blank(t('Hubungkan Jira Cloud'), t('Tambahkan situs dan kredensial lewat tombol Koneksi Jira.'))))
    .when(Boolean(site), el => el
      .child(h_flex().gap(8).items_center().child(div().flex_1().min_w(0).text_size(10).text_color(C.muted).child(`${site.site} · ${site.projectKey || 'JQL'} · ${site.autoSync ? 'Auto-sync ' + site.intervalSeconds + 's' : 'Manual'}${site.lastSyncAt ? ' · ' + date(site.lastSyncAt, true) : ''}`))
        .child(button('jira-edit', t('Pengaturan'), () => openForm('jira-connect', { site: site.id })))
        .when(site.authType === 'oauth', el => el.child(button('jira-sign-in', t('Login browser'), (_e, cx) => view.startJiraOAuth(cx)))))
      .when(Boolean(site.error), el => el.child(div().text_size(11).text_color(C.orange).child(site.error)))
      .when(Boolean(view.jiraAuthState?.message), el => el.child(small(view.jiraAuthState.message)))
      .child(h_flex().gap(8).items_center().child(Input.new(view.jiraQuery).flex_1().h(34).px(10).bg(C.panel).border_1().border_color(C.line).text_size(11))
        .child(button('jira-search', view.jiraLoading ? t('MEMUAT…') : t('Cari tiket'), (_e, cx) => { if (!view.busy) view.loadJira(cx); }, true)))
      .child(small(t('IMPOR KE REPO LOKAL')))
      .child(h_flex().gap(5).flex_wrap().children(snapshot.projects.map(project => button('jira-project-' + project.id, project.name, (_e, cx) => { if (!view.busy) { view.project = project.id; cx.notify(); } }, project.id === view.project))))
      .child(h_flex().gap(7).items_center().child(small(t('Impor tidak menjalankan worker.'))).child(div().flex_1())
        .child(button('jira-import-selected', t('Impor pilihan') + ' (' + view.jiraSelected.size + ')', (_e, cx) => { if (!view.busy && view.project && view.jiraSelected.size) view.importJira(cx); }, true).when(!view.project || !view.jiraSelected.size || view.busy, el => el.opacity(0.5))))
      .when(Boolean(view.jiraResults?.partial), el => el.child(small(t('Hasil parsial, maksimal 300 tiket. Persempit JQL untuk hasil lainnya.')))))
    .when(Boolean(view.jiraNotice), el => el.child(small(t(view.jiraNotice))))
    .when(Boolean(view.jiraError), el => el.child(div().text_size(11).text_color(C.red).child(t(view.jiraError))))
    .child(v_flex().flex_1().min_h(0).gap(10).id('jira-issues').overflow_y_scrollbar().children(issues.map(issue => {
      const selected = view.jiraSelected.has(issue.id);
      const imported = snapshot.tasks.find(task => task.project === view.project && task.jira?.site === issue.site && task.jira?.issueId === issue.issueId);
      return v_flex().p(12).gap(8).bg(C.card).border_l(3).border_color(imported ? C.green : C.cyan)
        .child(h_flex().gap(8).items_center()
          .child(button('jira-select-' + issue.id, selected ? '☑' : '☐', (_e, cx) => { if (view.busy) return; if (selected) view.jiraSelected.delete(issue.id); else if (view.jiraSelected.size < 100) view.jiraSelected.add(issue.id); cx.notify(); }, selected))
          .child(tag(issue.key, C.cyan)).child(div().flex_1().min_w(0).font_semibold().text_size(13).child(issue.title))
          .child(tag(imported?.jira?.status || issue.status, C.purple)))
        .child(small((issue.assignee || '—') + ' · ' + (issue.priority || '—') + ' · ' + date(issue.remoteUpdated, true)))
        .when(Boolean(issue.description), el => el.child(div().text_size(11).text_color(C.muted).child(issue.description.slice(0, 300))))
        .child(h_flex().gap(6).child(button('jira-browse-' + issue.id, t('Buka Jira'), (_e, cx) => view.action(cx, 'jira-browse', { issue: issue.id })))
          .when(Boolean(imported), el => el.child(tag(t('SUDAH DIIMPOR'), C.green)).child(button('jira-status-' + issue.id, t('Status Jira'), () => openForm('jira-transition', { task: imported.id })))));
    })));
  return screenFrame(view, 'JIRA CLOUD', t('Tiket Jira terhubung ke Kanban lokal; status remote memakai transisi workflow.'), [button('jira-connect', t('Koneksi Jira'), () => openForm('jira-connect'))], body);
}

export function jiraForm(view, cx) {
  const p = props(); const snapshot = data();
  const frame = v_flex().size_full().p(20).gap(10).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if (event.key === 'escape') { if (!view.busy) closeOverlay(p.overlay); cx.stop_propagation(); } });
  if (p.mode === 'jira-transition') {
    const task = snapshot.tasks.find(task => task.id === p.task);
    const choice = view.jiraTransitions?.find(choice => choice.id === view.jiraTransition);
    return frame.child(div().text_size(20).font_semibold().child(t('UBAH STATUS JIRA')))
      .child(div().text_size(12).child(task?.title || '—'))
      .child(small(t('Pilihan berasal dari workflow Jira. Perubahan dikirim hanya saat diterapkan.')))
      .child(v_flex().flex_1().min_h(0).gap(8).id('jira-transitions').overflow_y_scrollbar()
        .children((view.jiraTransitions || []).map(choice => v_flex().gap(4)
          .child(button('jira-transition-' + choice.id, choice.name + ' → ' + choice.to, (_e, cx) => { if (!choice.requiredFields.length && !view.busy) { view.jiraTransition = choice.id; cx.notify(); } }, choice.id === view.jiraTransition).when(Boolean(choice.requiredFields.length), el => el.opacity(0.5)))
          .when(Boolean(choice.requiredFields.length), el => el.child(small(t('Isi field tambahan di Jira: ') + choice.requiredFields.join(', '))))))
        .when(!view.jiraTransitions?.length, el => el.child(blank(view.jiraTransitionsLoading ? t('MEMUAT…') : t('Tidak ada transisi yang tersedia')))))
      .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
      .child(h_flex().gap(6).justify_end()
        .child(button('jira-transition-open', t('Buka Jira'), (_e, cx) => view.action(cx, 'jira-open', { task: p.task })))
        .child(button('jira-transition-cancel', t('BATAL'), () => { if (!view.busy) closeOverlay(p.overlay); }))
        .child(button('jira-transition-apply', view.busy ? t('MEMPROSES…') : t('Terapkan di Jira'), (_e, cx) => { if (choice && !choice.requiredFields.length && !view.busy) view.action(cx, 'jira-transition', { task: p.task, transition: choice.id }, true); }, true).when(!choice || view.busy, el => el.opacity(0.5))));
  }
  const field = (title, input, hint = '') => v_flex().gap(5).child(small(t(title))).child(Input.new(input).h(32).px(8).bg(C.panel).border_1().border_color(C.line).text_size(11)).when(Boolean(hint), el => el.child(small(t(hint))));
  return frame.child(div().text_size(20).font_semibold().child(t('KONEKSI JIRA CLOUD')))
    .child(v_flex().flex_1().min_h(0).gap(10).id('jira-connect-fields').overflow_y_scrollbar()
      .child(field('NAMA KONEKSI', view.jiraName)).child(field('SITUS HTTPS', view.jiraURL))
      .child(field('PROJECT KEY', view.jiraKey))
      .child(h_flex().gap(6).child(button('jira-auth-api', 'API token', (_e, cx) => { view.jiraAuthType = 'api'; cx.notify(); }, view.jiraAuthType === 'api'))
        .child(button('jira-auth-oauth', 'OAuth · Client ID / Secret', (_e, cx) => { view.jiraAuthType = 'oauth'; cx.notify(); }, view.jiraAuthType === 'oauth')))
      .when(view.jiraAuthType === 'api', el => el.child(field('EMAIL AKUN', view.jiraEmail))
        .child(field('API TOKEN', view.tokenInput, p.site ? 'Kosongkan untuk mempertahankan kredensial tersimpan.' : ''))
        .child(field('CLOUD ID · OPSIONAL', view.jiraCloudId, 'Isi Cloud ID untuk API token berscope yang memakai gateway Atlassian.')))
      .when(view.jiraAuthType === 'oauth', el => el.child(field('CLIENT ID', view.jiraClientId)).child(field('CLIENT SECRET', view.jiraSecret, p.site ? 'Kosongkan untuk mempertahankan kredensial tersimpan.' : ''))
        .child(small(t('Daftarkan callback OAuth berikut pada aplikasi Atlassian:')))
        .child(div().text_size(11).text_color(C.cyan).child('http://127.0.0.1:38149/jira/callback'))
        .child(small('Scopes: read:jira-work · write:jira-work · offline_access')))
      .child(button('jira-auto-sync', (view.jiraAutoSync ? '☑ ' : '☐ ') + t('Auto-sync tiket yang sudah diimpor'), (_e, cx) => { view.jiraAutoSync = !view.jiraAutoSync; cx.notify(); }, view.jiraAutoSync))
      .child(field('INTERVAL SYNC · DETIK', view.jiraInterval))
      .child(small(t('Secret dilindungi akun desktop lewat DPAPI atau Keychain, bukan di Git atau shared UI.'))))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(h_flex().gap(6).justify_end().child(button('jira-connect-cancel', t('BATAL'), () => { if (!view.busy) closeOverlay(p.overlay); }))
      .child(button('jira-connect-save', view.busy ? t('MENYIMPAN…') : t(view.jiraAuthType === 'oauth' ? 'Simpan & login browser' : 'SIMPAN KONEKSI'), (_e, cx) => view.connectJira(cx), true)));
}

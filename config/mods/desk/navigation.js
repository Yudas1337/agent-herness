import { div, svg } from 'gpui-kit';
import { h_flex, v_flex, Input } from 'gpui-base';
import { props, shared, setShared, openOverlay, closeOverlay, appHome, readTextFile, writeTextFile, notify } from 'herdr';
import { C, data, small, button, openForm, openScreen, selectWorker } from './ui.js';
import { t, locale, setLocale } from './i18n.js';
import { currentAppearance, switchAppearance } from './themes.js';
import { previewURL } from './browser-url.js';
import { codexColorMode } from './provider-colors.js';
import { openApiClient } from './api-client.js';
async function toggleCodexColors(cx) {
  const file = appHome() + '/data/provider-colors.json';
  try {
    const raw = await readTextFile(file), current = raw ? JSON.parse(raw) : {};
    const codex = codexColorMode(current.codex) === 'terminal' ? 'native' : 'terminal';
    await writeTextFile(file, JSON.stringify({ ...current, codex }), raw);
    setShared('desk.codexColors', codex);
    notify({ title: 'Codex', body: t('Warna disimpan untuk sesi Codex baru. Buka ulang sesi lama untuk menerapkannya.'), level: 'info' });
  } catch (error) { notify({ title: 'Codex', body: String(error.message || error), level: 'error' }); }
  cx.notify();
}
export const icon = name => svg('mods/desk/icons/' + name + '.svg').size(15).text_color(C.text);
function tool(id, symbol, text, action, selected = false) {
  return button(id, text, action, selected).child(icon(symbol).text_color(selected ? C.onAccent : C.text)).tooltip(text);
}
const groups = {
  work: [['responses', 'inbox', 'Pusat respons'], ['inbox', 'inbox', 'Inbox'], ['kanban', 'board', 'Kanban'], ['summary', 'chart', 'Ringkasan'], ['worker', 'agents', 'Worker']],
  code: [['files', 'folder', 'Files'], ['changes', 'branch', 'Changes'], ['pr', 'branch', 'PR / MR'], ['issue', 'issue', 'Issue']],
  integrations: [['jira', 'link', 'Jira Cloud'], ['connect', 'key', 'GitHub / GitLab']]
};
export function openToolbar(menu) { return openOverlay({ mod: 'desk', kind: 'popup', at: 'pointer', width: 290, height: 330, props: { mode: 'toolbar-menu', menu } }); }
export function toolbar(view) {
  const snapshot = data(); const pending = snapshot.decisions.filter(row => row.status === 'pending').length;
  return h_flex().size_full().px(12).gap(8).items_center().bg(C.bg).border_b_1().border_color(C.line)
    .child(icon('agents')).child(div().font_semibold().text_size(12).child('AGENT DESK'))
    .child(button('toolbar-profile',snapshot.profile?.name||'Default',()=>openForm('profiles')).w(110).truncate().tooltip(t('Profil workspace'))).child(div().flex_1())
    .child(tool('toolbar-work', 'board', t('Pekerjaan') + (pending ? ' · ' + pending : '') + ' ▾', () => openToolbar('work')))
    .child(tool('toolbar-code', 'branch', 'Code ▾', () => openToolbar('code')))
    .child(tool('toolbar-integrations', 'link', t('Integrasi') + ' ▾', () => openToolbar('integrations')))
    .child(div().w(1).h(20).bg(C.line))
    .child(tool('toolbar-browser', 'browser', 'Browser', () => openForm('browser')))
    .child(tool('toolbar-api', 'link', 'API', openApiClient, shared('desk.rightView') === 'api').tooltip(t('HTTP request di panel kanan')))
    .child(tool('toolbar-appearance', 'palette', '', () => openToolbar('appearance')).tooltip(t('Tampilan')))
    .child(tool('toolbar-settings', 'settings', '', () => openToolbar('settings')).tooltip(t('Pengaturan')))
    .child(tool('toolbar-create', 'plus', '', () => openToolbar('create'), true).tooltip(t('Tambah')));
}
export function toolbarMenu(view, cx) {
  const p = props(), snapshot = data();
  const close = () => closeOverlay(p.overlay);
  const go = id => {
    close();
    if (id === 'worker') { const worker = snapshot.workers.find(w => !w.archived && w.id === shared('desk.selectedWorker')) || snapshot.workers.find(w => !w.archived); if (worker) selectWorker(worker); return; }
    if (id === 'files') { openOverlay({ mod: 'files', kind: 'dialog', width: 0.96, height: 0.94 }); return; }
    if (id === 'connect') { openForm('connect'); return; }
    if (id === 'responses') { openForm('responses'); return; }
    openScreen(id);
  };
  const row = (id, symbol, title, callback) => tool('menu-' + id, symbol, t(title), callback).w_full().h(37);
  const frame = v_flex().size_full().p(12).gap(8).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if(event.key === 'escape') { close(); cx.stop_propagation(); } });
  if (groups[p.menu]) return frame.child(small(t(p.menu === 'work' ? 'PEKERJAAN' : p.menu === 'code' ? 'CODE & REPOSITORIES' : 'INTEGRASI')))
    .children(groups[p.menu].map(([id, symbol, title]) => row(id, symbol, title, () => go(id))));
  if (p.menu === 'appearance') return frame.child(small(t('TAMPILAN')))
    .child(h_flex().gap(8).child(tool('mode-dark', 'moon', 'Dark', (_e, cx) => switchAppearance(view, cx, 'dark'), currentAppearance() === 'dark'))
      .child(tool('mode-light', 'sun', 'Light', (_e, cx) => switchAppearance(view, cx, 'light'), currentAppearance() === 'light')))
    .child(row('themes', 'palette', 'Semua tema · 20', () => go('themes')))
    .child(row('transparency', 'settings', 'Transparansi', () => { close(); openOverlay({ mod: 'desk', kind: 'dialog', modal: true, width: 600, height: 400, props: { mode: 'visual' } }); }))
    .child(row('codex-colors', 'palette', (shared('desk.codexColors') || 'terminal') === 'native' ? 'Codex: Warna bawaan' : 'Codex: Ikuti warna terminal', (_e, cx) => cx.spawn(cx => toggleCodexColors(cx))))
    .child(small(t('Mode dan tema disimpan otomatis.')));
  if (p.menu === 'settings') return frame.child(small(t('PENGATURAN')))
    .child(row('permissions','settings','Permission sesi baru',()=>{close();openForm('permissions');}))
    .child(row('profiles','agents','Profil workspace',()=>{close();openForm('profiles');}))
    .child(small(t('BAHASA')))
    .child(h_flex().gap(8).child(button('menu-language-en', 'English', () => setLocale('en'), locale() === 'en')).child(button('menu-language-id', 'Indonesia', () => setLocale('id'), locale() === 'id')))
    .child(row('archives', 'archive', 'Sesi diarsipkan', () => { close(); openForm('archived-workers'); }))
    .child(row('help', 'help', 'Bantuan', () => { close(); openForm('help'); }));
  return frame.child(small(t('TAMBAH')))
    .child(row('project', 'folder', '+ Proyek', (_e, cx) => { close(); view.addProject(cx); }))
    .child(row('worker', 'agents', '+ Agent', () => { close(); openForm('worker'); }))
    .child(row('group', 'folder', '+ Grup', () => { close(); openForm('group'); }));
}
export function browserForm(view, cx) {
  const snapshot = data(), p = props();
  return v_flex().size_full().p(20).gap(12).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if(event.key === 'escape') { closeOverlay(p.overlay); cx.stop_propagation(); } })
    .child(h_flex().gap(8).child(icon('browser')).child(div().text_size(20).font_semibold().child(t('PREVIEW BROWSER'))))
    .child(small(t('Buka dev server lokal di browser sistem. Jalankan dev server proyek terlebih dahulu.')))
    .child(h_flex().gap(6).flex_wrap().children(snapshot.projects.map(project => button('browser-project-' + project.id, project.name, (_e, cx) => {
      view.project = project.id; view.browserURL.set_value((shared('desk.previewUrls') || {})[project.id] || ''); view.error = ''; cx.notify();
    }, view.project === project.id))))
    .child(Input.new(view.browserURL).h(37).px(10).bg(C.panel).border_1().border_color(C.line).text_size(12))
    .child(small('http://localhost:5173 · http://127.0.0.1:3000'))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(div().flex_1())
    .child(h_flex().gap(8).justify_end()
      .child(button('browser-open', t('Buka preview'), (_e, cx) => {
        try {
          if (!snapshot.projects.some(project => project.id === view.project)) throw Error('Add a project first');
          const url = previewURL(view.browserURL.value());
          setShared('desk.previewUrls', { ...(shared('desk.previewUrls') || {}), [view.project]: url });
          cx.open_url(url); view.error = ''; cx.notify();
        } catch (error) { view.error = error.message; cx.notify(); }
      }, true)));
}

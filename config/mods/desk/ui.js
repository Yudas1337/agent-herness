import { div } from 'gpui-kit';
import { v_flex, h_flex } from 'gpui-base';
import { openOverlay, closeOverlay, theme, props, shared, setShared, run } from 'herdr';
import { locale, t } from './i18n.js';
import { formatDate } from './i18n-core.js';
import { revealWorker } from './explorer-selection.js';
const tokens = { bg: 'chrome', panel: 'surface', card: 'raised', line: 'border', text: 'foreground', muted: 'muted', dim: 'dim', lime: 'accent', purple: 'ansi5', cyan: 'ansi6', pink: 'ansi13', orange: 'ansi3', green: 'ansi2', red: 'ansi1', onAccent: 'solid_foreground', selected: 'selected', hover: 'hover' };
export const C = new Proxy({}, { get: (_target, key) => theme()[tokens[key]] || theme().foreground });
export const STATUS = { working: 'KERJA', blocked: 'PUTUSAN', done: 'SELESAI', idle: 'IDLE', offline: 'BELUM AKTIF', starting: 'MEMULAI', unreported: 'SESI', error: 'ERROR' };
export const TASK_STATUS = { backlog: 'BACKLOG', queued: 'ANTRE', sending: 'MENGIRIM', awaiting_submit:'MENUNGGU SUBMIT', assigned: 'DIKIRIM', running: 'KERJA', completed: 'SELESAI', interrupted: 'DIHENTIKAN', error: 'ERROR' };
export const STAGES = [{ id: 'backlog', name: 'BACKLOG', colorKey: 'muted' }, { id: 'ready', name: 'SIAP', colorKey: 'cyan' }, { id: 'doing', name: 'DIKERJAKAN', colorKey: 'purple' }, { id: 'review', name: 'REVIEW', colorKey: 'orange' }, { id: 'done', name: 'SELESAI', colorKey: 'lime' }];
export const PHASE = { build: 'BIKIN', review: 'REVIEW', ship: 'RILIS', docs: 'DOKUMEN', other: 'LAINNYA' };
export const navItems = [{ id: 'inbox', label: 'Inbox' }, { id: 'pr', label: 'PR' }, { id: 'issue', label: 'Issue' }, { id: 'jira', label: 'Jira' }, { id: 'kanban', label: 'Kanban' }, { id: 'summary', label: 'Ringkasan' }, { id: 'files', label: 'Files' }, { id: 'changes', label: 'Changes' }, { id: 'worker', label: 'Worker' }];
export const data = () => shared('desk.snapshot') || { projects: [], workers: [], tasks: [], decisions: [], events: [], repos: [], usage: [], groups: [], jiraSites: [] };
export const small = text => div().text_size(9).font_medium().text_color(C.muted).child(String(text ?? ''));
export const tag = (text, color = C.lime) => div().px(5).py(2).bg(color + '18').border_1().border_color(color + '60').text_color(color).text_size(9).font_semibold().child(String(text ?? ''));
export const button = (id, text, action, primary = false) => h_flex().id(id).h(27).px(8).gap(5).items_center().justify_center().border_1().border_color(primary ? C.lime : C.line).bg(primary ? C.lime : C.panel).text_color(primary ? C.onAccent : C.text).text_size(10).font_medium().cursor_pointer().hover(s => s.bg(primary ? C.lime : C.hover)).on_click(action).child(String(text ?? ''));
export const blank = (title, detail = '') => v_flex().w_full().p(18).gap(8).border_1().border_color(C.line).bg(C.panel).child(div().text_size(13).text_color(C.text).child(title)).when(Boolean(detail), el => el.child(div().text_size(11).text_color(C.muted).child(detail)));
export const section = (title, color = C.lime) => h_flex().gap(7).items_center().child(div().w(7).h(7).bg(color)).child(div().font_semibold().text_size(12).text_color(C.text).child(title));
export const date = (value, time = false) => formatDate(value, locale(), time);
export function openScreen(screen, extra = {}) {
  const previous = shared('desk.screenOverlay'); if (previous) closeOverlay(previous);
  setShared('desk.activeNav', screen);
  const id = openOverlay({ mod: 'desk', kind: 'dialog', modal: true, frame: 'none', width: 0.965, height: 0.94, props: { screen, ...extra } });
  setShared('desk.screenOverlay', id); return id;
}
export function closeScreen() { closeOverlay(props().overlay); setShared('desk.screenOverlay', null); setShared('desk.activeNav', ''); }
export function dismissOverlay(view) {
  if(view.busy||view.responseBusy||view.appearanceBusy)return;
  if(props()?.screen)closeScreen();else closeOverlay(props().overlay);
}
export function closeButton(view, action=()=>dismissOverlay(view)) {
  return h_flex().id('overlay-close').size(28).flex_none().items_center().justify_center().rounded(4)
    .text_size(21).text_color(C.muted).cursor_pointer().tooltip(t('TUTUP')+' (Esc)').hover(style=>style.bg(C.hover).text_color(C.text))
    .when(Boolean(view.busy||view.responseBusy||view.appearanceBusy),el=>el.opacity(0.4))
    .on_click((_event,cx)=>{cx.stop_propagation();if(!view.busy&&!view.responseBusy&&!view.appearanceBusy)action();}).child('×');
}
export function overlayFrame(view, content) {
  return div().size_full().relative().bg(C.bg).text_color(C.text)
    .on_key_down((event,cx)=>{if(event.key==='escape'){dismissOverlay(view);cx.stop_propagation();}})
    .child(content).child(closeButton(view).absolute().top(10).right(10));
}
export function openForm(mode, extra = {}) { return openOverlay({ mod: 'desk', kind: 'dialog', width: 620, height: 620, props: { mode, ...extra } }); }
export function selectWorker(worker) {
  if (!worker) return;
  revealWorker(data(),worker);
  setShared('desk.selectedWorker', worker.id); if(shared('desk.rightView') !== 'api')setShared('desk.rightView', 'worker');
  if (worker.archived) return;
  if (worker.space) run('space.select', { id: worker.space });
  if (worker.tab) run('tab.select', { id: worker.tab });
  if (worker.terminal) run('pane.focus', { terminal: worker.terminal });
}
export const stageOf = task => task.stage || ({ queued: 'ready', sending: 'ready', running: 'doing', completed: 'done', error: 'review' }[task.status] || 'backlog');

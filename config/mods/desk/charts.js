import { t } from './i18n.js';
import { div } from 'gpui-kit';
import { v_flex, h_flex } from 'gpui-base';
import { C, small, section } from './ui.js';
const value = (row, key) => key.split('.').reduce((o, k) => o?.[k], row) || 0;
export function chart(id, title, rows, series, options = {}) {
  const max = Math.max(1, ...rows.map(row => options.stacked ? series.reduce((n, s) => n + value(row, s.key), 0) : Math.max(...series.map(s => value(row, s.key)))));
  const hasData = rows.some(row => series.some(s => value(row, s.key) > 0));
  const accent = options.color || series[0]?.color || C.lime;
  return v_flex().flex_1().min_w(0).h(220).p(12).gap(10).bg(C.card).border_1().border_color(C.line).border_b(3).border_color(accent)
    .child(h_flex().justify_between().child(section(title, accent)).child(small(t(options.caption || ''))))
    .child(h_flex().gap(10).justify_end().children(series.map(s => h_flex().gap(4).items_center().child(div().w(6).h(6).bg(s.color)).child(small(s.name)))))
    .when(options.unavailable, el => el.child(v_flex().flex_1().justify_center().items_center().gap(8).child(div().text_size(22).text_color(C.muted).child('—')).child(small(t('Belum ada metadata biaya dari provider')))))
    .when(!options.unavailable, el => el.child(h_flex().flex_1().min_h(0).gap(rows.length > 14 ? 2 : 5).items_end().border_b_1().border_color(C.line)
      .children(rows.map((row, i) => v_flex().flex_1().min_w(0).gap(5).justify_end().h_full()
        .child((options.stacked ? v_flex() : h_flex()).h(125).gap(options.stacked ? 0 : 2).items_end().justify_end()
          .children(series.map(s => (options.stacked ? div().flex_none().w_full() : div().flex_1()).h(Math.max(0, value(row, s.key) / max * 115)).bg(s.color))))
        .child(div().h(12).text_size(8).text_color(C.muted).text_center().child(i % Math.max(1, Math.ceil(rows.length / 10)) === 0 || i === rows.length - 1 ? row.date.slice(-2) : ''))))))
    .when(!hasData && !options.unavailable, el => el.child(small(t('Belum ada aktivitas pada periode ini'))));
}
export function metric(id, title, main, detail, color, rows, key) {
  const max = Math.max(1, ...rows.map(r => value(r, key)));
  return v_flex().flex_1().min_w(0).p(11).gap(8).bg(C.card).border_1().border_color(C.line).border_b(3).border_color(color)
    .child(small(title)).child(div().text_size(23).font_semibold().text_color(color).child(String(main)))
    .child(div().text_size(9).text_color(C.muted).truncate().child(t(detail)))
    .child(h_flex().h(24).items_end().gap(2).children(rows.map(r => div().flex_1().h(value(r, key) / max * 24).bg(color))));
}

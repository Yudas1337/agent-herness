import { t } from './i18n.js';
import { div } from 'gpui-kit';
import { h_flex, v_flex } from 'gpui-base';
import { run, theme, setShared, appHome, readTextFile, writeTextFile, notify } from 'herdr';
import { C, small } from './ui.js';
import { screenFrame } from './screens.js';
import { THEMES } from './theme-catalog.js';
import { themeSettings } from './theme-settings.js';
export async function applyTheme(id) {
  const file = appHome() + '/settings.json';
  let error;
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await readTextFile(file);
    const next = themeSettings(raw, id);
    try {
      await writeTextFile(file, JSON.stringify(next, null, 2) + '\n', raw);
      run('app.theme', { name: 'agent-desk-' + id });
      setShared('desk.themeId', id); return;
    } catch (e) { error = e; }
  }
  throw error;
}
export function themesScreen(view, cx) {
  const active = theme().accent;
  return screenFrame(view, t('PILIH TEMA'), t('20 pilihan · berlaku ke dashboard dan terminal · disimpan oleh Herdr'), [],
    v_flex().flex_1().min_h(0).p(18).gap(12).overflow_y_scroll()
      .children(Array.from({ length: 5 }, (_, row) => h_flex().gap(12).children(THEMES.slice(row * 4, row * 4 + 4).map(p => {
        const selected = active === p.accent;
        return v_flex().id('theme-' + p.id).flex_1().min_w(0).p(14).gap(10).bg(p.card).text_color(p.text).border_2().border_color(selected ? p.accent : C.line).cursor_pointer()
          .on_click((_e, cx) => cx.spawn(async cx => { try { await applyTheme(p.id); } catch (e) { notify({ title: t('Tema belum tersimpan'), body: String(e?.message || e), level: 'error' }); } cx.notify(); }))
          .child(h_flex().gap(8).items_center().child(div().flex_1().text_size(13).font_semibold().child(p.name)).child(div().text_color(p.accent).child(selected ? '●' : '○')))
          .child(h_flex().gap(4).children([p.bg, p.text, p.muted, p.accent].map(color => div().flex_1().h(18).bg(color))))
          .child(div().text_size(10).text_color(p.muted).child(p.light ? t('TERANG') : t('GELAP')));
      })))).child(small(t('Pilihan tema tidak mengubah tugas atau sesi worker.'))));
}

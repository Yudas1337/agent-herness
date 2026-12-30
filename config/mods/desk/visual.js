import { div } from 'gpui-kit';
import { v_flex, h_flex, SliderState, Slider, SliderTrack, SliderIndicator, SliderThumb } from 'gpui-base';
import { appHome, readTextFile, writeTextFile, shared, setShared, theme, props, closeOverlay } from 'herdr';
import { C, small, button } from './ui.js';
import { THEMES } from './theme-catalog.js';
import { visualPreferences, visualLayout } from './visual-settings.js';
import { t } from './i18n.js';
const preferencesFile = () => appHome() + '/data/visual-settings.json';
const layoutFile = () => appHome() + '/layouts/agent-desk.json';
export async function syncVisualTheme(id) {
  const raw = await readTextFile(preferencesFile());
  if (!raw) return;
  const preferences = visualPreferences(JSON.parse(raw)), palette = THEMES.find(palette => palette.id === id) || THEMES[0];
  for(let attempt = 0; attempt < 3; attempt++) {
    const current = await readTextFile(layoutFile());
    if (!current) throw Error('Agent Desk layout not found');
    try { await writeTextFile(layoutFile(), JSON.stringify(visualLayout(JSON.parse(current), preferences, palette), null, 2), current); return; }
    catch(error) { if(attempt === 2) throw error; }
  }
}
export function initVisual(view, cx) {
  view.visualPrefs = { transparency: 0, blur: true };
  view.transparencyDraft = 0;
  view.transparencySlider = SliderState.new({ min: 0, max: 40, step: 1, value: 0 });
  view.transparencySlider.on('change', (value, cx) => { view.transparencyDraft = Math.round(Number(value)); cx.notify(); });
  view.transparencySlider.on('release', (value, cx) => saveVisual(view, cx, { transparency: Math.round(Number(value)) }));
  cx.spawn(async cx => { try { const raw = await readTextFile(preferencesFile()); view.visualPrefs = visualPreferences(raw ? JSON.parse(raw) : {}); view.transparencyDraft = view.visualPrefs.transparency; view.transparencySlider.set_value(view.visualPrefs.transparency); } catch(error) { view.error = error.message; } cx.notify(); });
}
export function saveVisual(view, cx, patch) {
  if (view.busy) { view.pendingVisualPatch = { ...view.pendingVisualPatch, ...patch }; return; }
  view.busy = true; view.error = ''; cx.notify();
  cx.spawn(async cx => {
    try {
      const raw = await readTextFile(preferencesFile()), current = raw ? JSON.parse(raw) : {};
      const layout = JSON.parse(await readTextFile(layoutFile()));
      const prefs = visualPreferences({ ...current, ...patch, baseColors: current.baseColors || Object.fromEntries(['background','canvas','chrome','surface','raised'].filter(key => Object.hasOwn(layout.colors || {}, key)).map(key => [key, layout.colors[key]])) });
      const written = JSON.stringify(prefs);
      await writeTextFile(preferencesFile(), written, raw);
      const id = THEMES.find(palette => palette.accent === theme().accent)?.id || shared('desk.themeId') || 'charcoal-lime';
      try { await syncVisualTheme(id); }
      catch(error) { try { await writeTextFile(preferencesFile(), raw || '{}', written); } catch {} throw error; }
      view.visualPrefs = prefs; setShared('desk.transparency', prefs.transparency);
    } catch(error) { view.error = error.message; }
    finally { view.busy = false; cx.notify(); if(view.pendingVisualPatch) { const next = view.pendingVisualPatch; view.pendingVisualPatch = null; saveVisual(view, cx, next); } }
  });
}
export function visualForm(view, cx) {
  const prefs = view.visualPrefs || { transparency: 0, blur: true };
  return v_flex().size_full().p(22).gap(14).bg(C.bg).text_color(C.text).track_focus(view.handle)
    .on_key_down((event, cx) => { if(event.key === 'escape') { if(!view.busy) closeOverlay(props().overlay); cx.stop_propagation(); } })
    .child(div().text_size(20).font_semibold().child(t('TRANSPARANSI')))
    .child(small(t('Pilih transparansi jendela. Blur tersedia jika didukung desktop.')))
    .child(h_flex().gap(10).items_center().child(small('0%')).child(Slider.new(view.transparencySlider).flex_1().child(
      SliderTrack.new(view.transparencySlider).flex().items_center().h(34).w_full().child(SliderIndicator.new(view.transparencySlider).relative().w_full().h(6).rounded(3).bg(C.line)
        .range_style(fill => fill.rounded(3).bg(C.lime)).child(SliderThumb.new(view.transparencySlider).size(18).rounded(9).bg(C.lime).ml(-9))))).child(small('40%')))
    .child(h_flex().gap(10).items_center().child(div().flex_1().text_size(16).child((view.transparencyDraft ?? prefs.transparency) + '%'))
      .child(button('transparency-opaque', t('Solid'), (_e, cx) => { view.transparencySlider.set_value(0); view.transparencyDraft = 0; saveVisual(view, cx, { transparency: 0 }); })))
    .child(h_flex().gap(8).child(button('window-blur', prefs.blur ? t('Blur: Aktif') : t('Blur: Mati'), (_e, cx) => saveVisual(view, cx, { blur: !prefs.blur }), prefs.blur)))
    .child(small(t('Warna teks tetap mengikuti tema. Solid menonaktifkan transparansi.')))
    .when(Boolean(view.error), el => el.child(div().text_size(11).text_color(C.red).child(t(view.error))))
    .child(div().flex_1()).child(button('visual-close', t('TUTUP'), () => { if(!view.busy) closeOverlay(props().overlay); }));
}

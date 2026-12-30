import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, buildTheme } from '../scripts/themes.mjs';
import { themeSettings } from '../config/mods/desk/theme-settings.js';
test('twenty unique native themes include light and dark palettes with complete terminal colors', () => {
  assert.equal(THEMES.length, 20); assert.equal(new Set(THEMES.map(t => t.id)).size, 20);
  assert.ok(THEMES.filter(t => t.light).length >= 4);
  for (const palette of THEMES) {
    const theme = buildTheme(palette);
    assert.equal(theme.ansi.length, 16); assert.equal(theme.colors.accent, palette.accent);
    assert.notEqual(theme.foreground, theme.background);
    assert.ok(theme.ansi.every(c => /^#[\da-f]{6}$/i.test(c)));
    assert.notEqual(theme.colors.solid, theme.colors.solid_foreground);
  }
});
test('theme selection persists its appearance without replacing unrelated user settings', () => {
  const light = themeSettings(JSON.stringify({ telemetry: false, font_size: 17, theme_dark: 'custom' }), 'paper');
  assert.equal(light.appearance, 'light'); assert.equal(light.theme_light, 'agent-desk-paper');
  assert.equal(light.theme_dark, 'custom'); assert.equal(light.font_size, 17); assert.equal(light.telemetry, false);
  const dark = themeSettings(JSON.stringify(light), 'ocean');
  assert.equal(dark.appearance, 'dark'); assert.equal(dark.theme_dark, 'agent-desk-ocean');
  assert.equal(dark.theme_light, 'agent-desk-paper');
  assert.throws(() => themeSettings('{broken', 'paper'));
  assert.throws(() => themeSettings('[]', 'paper'));
  assert.throws(() => themeSettings('{}', 'unknown'));
});

test('appearance toggle restores each mode palette and safely defaults on first use', async () => {
 const {appearanceTheme}=await import('../config/mods/desk/theme-settings.js');
 const settings=JSON.stringify({theme_dark:'agent-desk-ocean',theme_light:'agent-desk-arctic',font_size:17});
 assert.equal(appearanceTheme(settings,'dark'),'ocean');assert.equal(appearanceTheme(settings,'light'),'arctic');
 assert.equal(appearanceTheme('{}','light'),'paper');assert.equal(appearanceTheme('{}','dark'),'charcoal-lime');
 assert.equal(appearanceTheme(JSON.stringify({theme_light:'agent-desk-ocean'}),'light'),'paper');
 assert.throws(()=>appearanceTheme('{}','system'));assert.throws(()=>appearanceTheme('[]','dark'));
});

test('Codex terminal color mode avoids fixed RGB colors without changing provider permissions or other providers', async () => {
 const {providerColorEnvironment}=await import('../config/mods/desk/provider-colors.js');
 assert.equal(providerColorEnvironment('codex').FORCE_COLOR,'1');assert.equal(providerColorEnvironment('codex').COLORTERM,'');
 assert.deepEqual(providerColorEnvironment('codex',{codex:'native'}),{});
 assert.deepEqual(providerColorEnvironment('claude'),{});assert.deepEqual(providerColorEnvironment('gemini'),{});
});

test('transparency preserves layout state, restores original colors, and follows light/dark palettes', async () => {
 const {visualLayout}=await import('../config/mods/desk/visual-settings.js');
 const layout={id:'desk-root',children:[{id:'keep'}],colors:{accent:'#abcdef',background:'#112233'}};
 const prefs={transparency:20,blur:true,baseColors:{background:'#112233'}};
 const dark=visualLayout(layout,prefs,THEMES[0]);assert.equal(dark.window_blur,true);assert.equal(dark.colors.background,THEMES[0].bg+'cc');assert.deepEqual(dark.children,layout.children);assert.equal(dark.colors.accent,'#abcdef');
 const light=visualLayout(dark,prefs,THEMES.find(p=>p.id==='paper'));assert.equal(light.colors.chrome,'#f5f5efcc');
 const opaque=visualLayout(light,{...prefs,transparency:0},THEMES[0]);assert.equal(opaque.window_blur,false);assert.equal(opaque.colors.background,'#112233');assert.equal(opaque.colors.chrome,undefined);assert.throws(()=>visualLayout(layout,{transparency:90},THEMES[0]));
});

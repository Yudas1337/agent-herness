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

import { THEMES } from './theme-catalog.js';
export function appearanceTheme(raw, mode) {
  if (!['dark', 'light'].includes(mode)) throw Error('Invalid appearance');
  const settings = raw ? JSON.parse(raw) : {};
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw Error('Invalid theme settings');
  const saved = settings['theme_' + mode]?.replace(/^agent-desk-/, '');
  const palette = THEMES.find(theme => theme.id === saved && Boolean(theme.light) === (mode === 'light'));
  return palette?.id || (mode === 'light' ? 'paper' : 'charcoal-lime');
}
export function themeSettings(raw, id) {
  const palette = THEMES.find(p => p.id === id);
  if (!palette) throw Error('Tema tidak dikenal');
  const next = raw ? JSON.parse(raw) : {};
  if (!next || typeof next !== 'object' || Array.isArray(next)) throw Error('settings.json harus berupa object');
  const mode = palette.light ? 'light' : 'dark';
  return { ...next, appearance: mode, ['theme_' + mode]: 'agent-desk-' + id };
}

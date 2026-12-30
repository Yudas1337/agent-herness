import { THEMES } from './theme-catalog.js';
export function themeSettings(raw, id) {
  const palette = THEMES.find(p => p.id === id);
  if (!palette) throw Error('Tema tidak dikenal');
  const next = raw ? JSON.parse(raw) : {};
  if (!next || typeof next !== 'object' || Array.isArray(next)) throw Error('settings.json harus berupa object');
  const mode = palette.light ? 'light' : 'dark';
  return { ...next, appearance: mode, ['theme_' + mode]: 'agent-desk-' + id };
}

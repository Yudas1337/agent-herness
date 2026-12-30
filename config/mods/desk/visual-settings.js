const keys = ['background', 'canvas', 'chrome', 'surface', 'raised'];
export function visualPreferences(value = {}) {
  const transparency = Number(value.transparency ?? 0);
  if (!Number.isInteger(transparency) || transparency < 0 || transparency > 40) throw Error('Transparency must be between 0 and 40 percent');
  return { transparency, blur: value.blur !== false, ...(value.baseColors ? { baseColors: value.baseColors } : {}) };
}
export function visualLayout(layout, preferences, palette) {
  const prefs = visualPreferences(preferences), colors = { ...(layout.colors || {}) };
  const baseColors = prefs.baseColors || Object.fromEntries(keys.filter(key => Object.hasOwn(colors, key)).map(key => [key, colors[key]]));
  for (const key of keys) { if (Object.hasOwn(baseColors, key)) colors[key] = baseColors[key]; else delete colors[key]; }
  if (prefs.transparency) {
    const alpha = Math.round(255 * (1 - prefs.transparency / 100)).toString(16).padStart(2, '0');
    for (const key of keys) colors[key] = (['surface', 'raised'].includes(key) ? palette.card : palette.bg) + alpha;
  }
  return { ...layout, window_blur: prefs.transparency > 0 && prefs.blur, colors };
}

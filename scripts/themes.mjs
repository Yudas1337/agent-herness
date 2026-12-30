import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEMES } from '../config/mods/desk/theme-catalog.js';
export { THEMES };
export function buildTheme(p) {
  const chroma = p.light ? ['#b02c38', '#267342', '#946313', '#2868a7', '#7951ad', '#087b8e'] : ['#ff7c75', '#4bda91', '#ffb778', '#74b8ff', '#aa95ff', '#54d5e7'];
  const ink = p.light ? '#ffffff' : '#101410';
  return { background: p.bg, foreground: p.text, selection: p.card, cursor: p.accent,
    ansi: [p.bg, ...chroma, p.text, p.muted, ...chroma, p.text],
    colors: { background: p.bg, canvas: p.bg, chrome: p.bg, surface: p.card, raised: p.card, foreground: p.text, muted: p.muted, dim: p.muted, border: p.muted + '80', accent: p.accent, accent_foreground: ink, solid: p.accent, solid_foreground: ink, selected: p.accent + '24', hover: p.accent + '18', working: p.accent, blocked: chroma[2], done: chroma[5] } };
}
export function writeThemes(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const dir = path.join(root, 'config', 'themes'); mkdirSync(dir, { recursive: true });
  for (const p of THEMES) writeFileSync(path.join(dir, `agent-desk-${p.id}.json`), JSON.stringify(buildTheme(p), null, 2) + '\n');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) writeThemes();

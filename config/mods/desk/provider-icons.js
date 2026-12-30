import { svg } from 'gpui-kit';
import { C } from './ui.js';
export const providerIcon = provider => svg('mods/desk/icons/' + (['claude', 'codex', 'gemini', 'antigravity'].includes(provider) ? provider : 'agents') + '.svg').size(18).text_color(provider === 'claude' ? C.orange : provider === 'gemini' ? C.purple : C.cyan);

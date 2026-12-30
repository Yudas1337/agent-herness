export const PROVIDERS = [
  { id: 'claude', name: 'Claude Code' },
  { id: 'codex', name: 'Codex' },
  { id: 'antigravity', name: 'Antigravity CLI' },
  { id: 'gemini', name: 'Gemini CLI' }
];
export const providerName = id => PROVIDERS.find(provider => provider.id === id)?.name || id;

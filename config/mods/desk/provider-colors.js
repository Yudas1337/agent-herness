export function codexColorMode(value) { return value === 'native' ? 'native' : 'terminal'; }
export function providerColorEnvironment(provider, settings = {}) {
  if (provider !== 'codex' || codexColorMode(settings.codex) === 'native') return {};
  // Codex's ANSI-16 path inherits terminal foreground/background instead of
  // retaining a cached RGB composer fill across a light/dark switch.
  return { FORCE_COLOR: '1', CLICOLOR_FORCE: '1', COLORTERM: '' };
}

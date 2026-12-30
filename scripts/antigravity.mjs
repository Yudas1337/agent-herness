// Session-local options; leave saved authentication, models and permission rules intact.
export function antigravityArguments(base, prompt) {
  return [...base, '--no-server', '--settings', JSON.stringify({ agentMode: '' }), '--prompt-interactive', prompt];
}

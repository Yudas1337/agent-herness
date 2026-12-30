// Session-local options; leave saved authentication, models and permission rules intact.
export function antigravityArguments(base, prompt, {statusLine}={}) {
  return [...base, '--no-server', '--settings', JSON.stringify({ agentMode: '',...(statusLine?{statusLine:{...statusLine,stack_with_default:true}}:{}) }), '--prompt-interactive', prompt];
}

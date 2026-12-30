import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
export function providerCommand(provider, config, node = process.execPath) {
  const custom = config.providers?.[provider];
  if (custom?.command) return { command: custom.command, args: custom.args || [] };
  const profile = config.ownerProfile;
  const native = path.join(profile, '.local', 'bin', provider + '.exe');
  if (existsSync(native)) return { command: native, args: [] };
  const packageEntry = provider === 'claude' ? ['@anthropic-ai', 'claude-code', 'cli.js'] : ['@openai', 'codex', 'bin', 'codex.js'];
  for (const prefix of [path.join(profile, 'AppData', 'Roaming', 'npm', 'node_modules'), path.join(path.dirname(node), 'node_modules')]) {
    const entry = path.join(prefix, ...packageEntry);
    if (existsSync(entry)) return { command: node, args: [entry] };
  }
  const where = spawnSync('where.exe', [provider + '.exe'], { encoding: 'utf8', windowsHide: true });
  const found = where.status === 0 ? where.stdout.split(/\r?\n/).find(p => p.trim() && existsSync(p.trim())) : null;
  if (found) return { command: found.trim(), args: [] };
  throw Error(`${provider === 'claude' ? 'Claude Code' : 'Codex'} belum ditemukan. Pasang CLI, atau atur providers.${provider} di config-base/runtime.json.`);
}

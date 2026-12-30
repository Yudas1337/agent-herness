import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
export function providerCommand(provider, config, node = process.execPath) {
  const custom = config.providers?.[provider];
  if (custom?.command) return { command: custom.command, args: custom.args || [] };
  const profile = config.ownerProfile;
  if (!['claude', 'codex', 'gemini', 'antigravity'].includes(provider)) throw Error('Unknown agent provider');
  const binary = provider === 'antigravity' ? 'agy' : provider;
  if (provider === 'antigravity') {
    const installed = path.join(profile, 'AppData', 'Local', 'agy', 'bin', 'agy.exe');
    if (process.platform === 'win32' && existsSync(installed)) return { command: installed, args: [] };
  }
  const native = path.join(profile, '.local', 'bin', binary + (process.platform === 'win32' ? '.exe' : ''));
  if (existsSync(native)) return { command: native, args: [] };
  const packages = {claude:['@anthropic-ai','claude-code'],codex:['@openai','codex'],gemini:['@google','gemini-cli']};
  const legacy = {claude:['cli.js'],codex:['bin','codex.js'],gemini:['dist','index.js']};
  const locator = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:/Windows','System32','where.exe') : '/usr/bin/which';
  const located = spawnSync(locator,[binary],{encoding:'utf8',windowsHide:true,timeout:5000});
  const found = located.status === 0 ? located.stdout.split(/\r?\n/).map(value=>value.trim()).filter(value=>value && existsSync(value)) : [];
  const prefixes = [path.join(profile,'AppData','Roaming','npm','node_modules'),path.join(path.dirname(node),'node_modules'),path.join(profile,'.npm-global','lib','node_modules'),'/opt/homebrew/lib/node_modules','/usr/local/lib/node_modules',...found.flatMap(file=>[path.join(path.dirname(file),'node_modules'),path.resolve(path.dirname(file),'..','lib','node_modules')])];
  for (const prefix of provider === 'antigravity' ? [] : [...new Set(prefixes)]) {
    const packageRoot = path.join(prefix,...packages[provider]);
    let entry = path.join(packageRoot,...legacy[provider]);
    try {const metadata=JSON.parse(readFileSync(path.join(packageRoot,'package.json'),'utf8'));const bin=typeof metadata.bin==='string'?metadata.bin:metadata.bin?.[provider];if(typeof bin==='string'){const candidate=path.resolve(packageRoot,bin);if(candidate.startsWith(packageRoot+path.sep))entry=candidate;}}catch(error){if(error.code!=='ENOENT')continue;}
    if (existsSync(entry)) return {command:node,args:[entry]};
  }
  const executable=found.find(file=>process.platform!=='win32'||file.toLowerCase().endsWith('.exe'));
  if(executable)return {command:executable,args:[]};
  if (provider === 'antigravity') throw Error('Antigravity CLI (agy) was not found. Install it from https://antigravity.google/docs/getting-started/?tab=cli, then use Retry / Start. You can also configure providers.antigravity in config-base/runtime.json.');
  throw Error(`${provider === 'claude' ? 'Claude Code' : provider === 'gemini' ? 'Gemini CLI' : 'Codex'} belum ditemukan. Pasang CLI, atau atur providers.${provider} di config-base/runtime.json.`);
}

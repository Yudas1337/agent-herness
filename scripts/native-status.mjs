import path from 'node:path';
import { root } from './environment.mjs';
import { pathKey } from './platform.mjs';
export function nativeStatus(record) {
  const value = typeof record?.status === 'string' ? record.status : record?.status?.state;
  return ['working', 'blocked', 'done', 'idle', 'error'].includes(value) ? value : null;
}
export function isProvider(record) {
  if (record?.state !== 'live' || record.reported !== true) return false;
  const name = record.foreground?.name?.toLowerCase();
  if (['claude', 'claude.exe', 'codex', 'codex.exe', 'gemini', 'gemini.exe', 'agy', 'agy.exe'].includes(name)) return true;
  const argv = record.foreground?.argv;
  if (!['node.exe', 'node'].includes(name) || !Array.isArray(argv) || typeof argv[1] !== 'string') return false;
  const normalize = value => pathKey(value).replaceAll('\\', '/');
  if (normalize(argv[1]) !== normalize(path.join(root, 'scripts', 'agent.mjs'))) return false;
  const app = record.status?.app;
  return (argv[2] === 'claude' && ['claude-code', 'claude'].includes(app)) || (argv[2] === 'codex' && app === 'codex') || (argv[2] === 'gemini' && app === 'gemini') || (argv[2] === 'antigravity' && ['agy', 'antigravity', 'antigravity-cli'].includes(app));
}
export function assertResetSafe(result, tasks = []) {
  let terminals;
  try {
    if (result.status !== 0) throw Error();
    terminals = JSON.parse(result.stdout).terminals;
    if (!Array.isArray(terminals)) throw Error();
  } catch { throw Error('Tidak dapat memeriksa sesi uji. Pembukaan ulang dibatalkan agar pekerjaan tidak terputus.'); }
  const protectedSession = t => nativeStatus(t) === 'working' || (nativeStatus(t) === 'blocked' && t.status?.msg !== 'trust this folder');
  if (terminals.some(protectedSession) || tasks.some(t => ['assigned', 'sending', 'awaiting_submit', 'running'].includes(t.status))) throw Error('Ada agent sedang bekerja atau menunggu izin tugas. Selesaikan sesi tersebut sebelum membuka ulang sesi uji.');
}

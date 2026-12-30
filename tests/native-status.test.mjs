import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { root } from '../scripts/environment.mjs';
import { nativeStatus, isProvider, assertResetSafe } from '../scripts/native-status.mjs';

const native = state => ({ state: 'live', reported: true,
  foreground: { name: 'node.exe', argv: [process.execPath, path.join(root, 'scripts', 'agent.mjs'), 'claude', 'coordinator', 'known-worker'] },
  status: { app: 'claude-code', kind: 'permission', msg: 'trust this folder', state } });
test('real hc status objects and our known Node wrapper are recognized', () => {
  assert.equal(nativeStatus(native('blocked')), 'blocked');
  assert.equal(nativeStatus(native('idle')), 'idle');
  assert.equal(isProvider(native('idle')), true);
  const mac = native('idle'); mac.foreground.name = 'node'; assert.equal(isProvider(mac), true);
  const unknown = native('idle'); unknown.foreground.argv[1] = 'C:/other/agent.mjs';
  assert.equal(isProvider(unknown), false);
  const shell = native('idle'); shell.foreground.name = 'powershell.exe';
  assert.equal(isProvider(shell), false);
  const wrong = native('idle'); wrong.status.app = 'codex';
  assert.equal(isProvider(wrong), false);
});
test('first-reopen guard blocks working object statuses and unreadable inspection', () => {
  assert.throws(() => assertResetSafe({ status: 0, stdout: JSON.stringify({ terminals: [native('working')] }) }), /bekerja/);
  assert.throws(() => assertResetSafe({ status: 1, stdout: '' }), /memeriksa/);
  assert.throws(() => assertResetSafe({ status: 0, stdout: '{}' }), /memeriksa/);
  assert.doesNotThrow(() => assertResetSafe({ status: 0, stdout: JSON.stringify({ terminals: [native('blocked')] }) }));
});

test('first-reopen preserves an agent paused on a task permission rather than initial folder trust', () => {
  const paused = native('blocked'); paused.status.msg = 'approve command';
  assert.throws(() => assertResetSafe({ status: 0, stdout: JSON.stringify({ terminals: [paused] }) }), /bekerja|izin/);
});

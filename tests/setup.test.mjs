import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { verifyArchive, validateArchivePaths, initializeAppConfig } from '../scripts/install.mjs';
import { providerCommand } from '../scripts/providers.mjs';
test('fresh installation selects Agent Desk and preserves existing user preferences', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk config '));
  initializeAppConfig(dir);
  const sharedFile = path.join(dir, 'config', 'shared.json');
  const settingsFile = path.join(dir, 'config', 'settings.json');
  assert.equal(JSON.parse(readFileSync(sharedFile)).layout, 'agent-desk');
  assert.equal(JSON.parse(readFileSync(settingsFile)).theme_dark, 'agent-desk-charcoal-lime');
  writeFileSync(sharedFile, '{"layout":"my-layout"}');
  writeFileSync(settingsFile, '{"appearance":"light","font_size":19}');
  initializeAppConfig(dir);
  assert.equal(readFileSync(sharedFile, 'utf8'), '{"layout":"my-layout"}');
  assert.equal(readFileSync(settingsFile, 'utf8'), '{"appearance":"light","font_size":19}');
});
test('installer verifies bytes and rejects archives that escape their destination', () => {
  const bytes = Buffer.from('fixture-release');
  assert.doesNotThrow(() => verifyArchive(bytes, createHash('sha256').update(bytes).digest('hex')));
  assert.throws(() => verifyArchive(bytes, '0'.repeat(64)), /checksum/i);
  assert.doesNotThrow(() => validateArchivePaths('herdr-app/\nherdr-app/herdr-app.exe\n'));
  for (const name of ['../outside', '/absolute', 'C:/outside', 'a/../../outside', 'a\\..\\outside']) assert.throws(() => validateArchivePaths(name), /archive/i);
});
test('provider discovery supports native and npm installs without machine-specific user names', () => {
  const profile = mkdtempSync(path.join(os.tmpdir(), 'desk provider '));
  const native = path.join(profile, '.local', 'bin'); mkdirSync(native, { recursive: true });
  writeFileSync(path.join(native, process.platform === 'win32' ? 'claude.exe' : 'claude'), 'fixture');
  assert.equal(providerCommand('claude', { ownerProfile: profile }).command, path.join(native, process.platform === 'win32' ? 'claude.exe' : 'claude'));
  const npm = path.join(profile, 'AppData', 'Roaming', 'npm', 'node_modules', '@openai', 'codex', 'bin'); mkdirSync(npm, { recursive: true });
  writeFileSync(path.join(npm, 'codex.js'), '// fixture');
  assert.deepEqual(providerCommand('codex', { ownerProfile: profile }), { command: process.execPath, args: [path.join(npm, 'codex.js')] });
  assert.deepEqual(providerCommand('codex', { ownerProfile: profile, providers: { codex: { command: 'custom.exe', args: ['literal & argument'] } } }), { command: 'custom.exe', args: ['literal & argument'] });
});

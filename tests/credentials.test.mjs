import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Credentials, consumeConnectionFile, discardConnectionFile, resolveAuth } from '../scripts/credentials.mjs';

test('connection persistence and lists never contain plaintext tokens', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk-keys-')); const file = path.join(dir, 'keys.json');
  const c = new Credentials(file, { protect: value => Buffer.from(value).toString('base64'), unprotect: value => Buffer.from(value, 'base64').toString('utf8') });
  c.save({ host: 'git.example.com', provider: 'gitlab', token: 'fixture-secret' });
  assert.doesNotMatch(readFileSync(file, 'utf8'), /fixture-secret/);
  assert.doesNotMatch(JSON.stringify(c.list()), /fixture-secret|protected/);
  assert.equal(c.get('git.example.com').token, 'fixture-secret');
  assert.throws(() => c.save({ host: 'evil.invalid/path', provider: 'gitlab', token: 'x' }));
  assert.throws(() => c.save({ host: 'git.example.com', provider: 'github', token: 'bad\nheader' }));
  assert.throws(() => c.save({ host: 'github.com', provider: 'gitlab', token: 'fixture-secret' }), /provider|Provider/);
});

test('environment auth respects explicit enterprise/GitLab host binding and scrubs CLI token fallbacks', () => {
  const credentials = { get: () => null };
  const env = { GH_ENTERPRISE_TOKEN: 'fixture-enterprise', GH_HOST: 'github.internal.invalid', GITLAB_TOKEN: 'fixture-internal-lab', GITLAB_HOST: 'https://lab.internal.invalid', PATH: 'fixture-path' };
  const cliCalls = [];
  const runCli = (command, args, options) => {
    cliCalls.push({ command, args, options });
    assert.ok(Object.keys(options.env).every(key => !key.toUpperCase().includes('TOKEN')));
    assert.equal(options.env.PATH, 'fixture-path');
    return { status: 1, stdout: '' };
  };
  assert.equal(resolveAuth({ host: 'other.invalid', provider: 'github' }, credentials, env, runCli).token, null);
  assert.equal(resolveAuth({ host: 'gitlab.com', provider: 'gitlab' }, credentials, env, runCli).token, null);
  assert.equal(resolveAuth({ host: 'lab.internal.invalid', provider: 'gitlab' }, credentials, env, runCli).token, 'fixture-internal-lab');
  assert.equal(resolveAuth({ host: 'github.internal.invalid', provider: 'github' }, credentials, env, runCli).token, 'fixture-enterprise');
  assert.equal(cliCalls.length, 2);
});

test('temporary connection secrets are deleted after consumption, even on failed validation', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk-stage-'));
  const file = path.join(dir, 'pending-connection-123.json');
  writeFileSync(file, JSON.stringify({ token: 'fixture-secret' }));
  assert.throws(() => consumeConnectionFile(file, dir, () => { throw Error('bad connection'); }));
  assert.equal(existsSync(file), false);
  const outside = path.join(path.dirname(dir), 'do-not-consume.json');
  assert.throws(() => consumeConnectionFile(outside, dir, () => {}));
  writeFileSync(file, 'sensitive-fixture'); discardConnectionFile(file, dir);
  assert.equal(existsSync(file), false); assert.doesNotThrow(() => discardConnectionFile(file, dir));
  assert.throws(() => discardConnectionFile(outside, dir));
});

test('GitLab reuses its supported auth status command and never returns raw diagnostic output', () => {
  let call;
  const auth = resolveAuth({ host: 'lab.example.invalid', provider: 'gitlab' }, { get: () => null }, {}, (cmd, args, options) => {
    call = { cmd, args, options };
    return { status: 0, stdout: '', stderr: 'lab.example.invalid\n  ✓ Token found: glpat-fixture-only\n' };
  });
  assert.deepEqual(call.args, ['auth', 'status', '--hostname', 'lab.example.invalid', '--show-token']);
  assert.equal(auth.token, 'glpat-fixture-only');
  assert.equal(auth.source, 'cli'); assert.equal(auth.stderr, undefined);
});

test('invalid environment header tokens fail without including the token in the error', () => {
  const secret = 'fixture-secret\nbad-header';
  assert.throws(() => resolveAuth({ host: 'github.com', provider: 'github' }, { get: () => null }, { GH_TOKEN: secret }), error => /tidak valid/.test(error.message) && !error.message.includes('fixture-secret'));
});

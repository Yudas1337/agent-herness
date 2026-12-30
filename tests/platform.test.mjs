import { test } from 'node:test';
import assert from 'node:assert/strict';
import { releaseTarget, runtimePaths, shellCommand, browserCommand, pathKey } from '../scripts/platform.mjs';
import { protectMacSecret, unprotectMacSecret } from '../scripts/macos-secrets.mjs';
import { createLaunchers } from '../scripts/launchers.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

test('platform selection uses actual Mac bundle paths and refuses unsupported packaged targets', () => {
  assert.equal(releaseTarget('darwin', 'arm64'), 'macos-aarch64');
  assert.equal(releaseTarget('win32', 'x64'), 'windows-x86_64');
  assert.throws(() => releaseTarget('darwin', 'x64'), /Intel Mac/);
  assert.match(runtimePaths('/workspace', 'darwin').app.replaceAll('\\', '/'), /runtime\/Herdr.app\/Contents\/MacOS\/Herdr$/);
  assert.equal(browserCommand('http://localhost:3000', 'darwin')[0], '/usr/bin/open');
  assert.notEqual(pathKey('/workspace/A', 'darwin'), pathKey('/workspace/a', 'darwin'));
  assert.equal(pathKey('/workspace/A', 'win32'), pathKey('/workspace/a', 'win32'));
});

test('restart quoting preserves literal shell metacharacters on both desktop platforms', () => {
  assert.equal(shellCommand('zsh', ['/a/b c', "it's $x;`literal`"]), "'/a/b c' 'it'\\''s $x;`literal`'");
  assert.equal(shellCommand('powershell.exe', ['a b', "it's $x"]), "& 'a b' 'it''s $x'");
  assert.throws(() => shellCommand('node', ['a']));
  assert.throws(() => shellCommand('bash', ['a\nb']));
});

test('macOS credentials round-trip with a Keychain key and never put secrets in argv', () => {
  let stored, writes = 0;
  const calls = [];
  const run = (command, args, options) => {
    calls.push({ command, args });
    if (args[0] === '-i') {
      writes++; stored = options.input.match(/ -w ([A-Za-z0-9+/=]+)\n/)[1];
      assert.doesNotMatch(options.input, /fixture-password/);
      return { status: 0, stdout: '' };
    }
    return stored ? { status: 0, stdout: stored + '\n' } : { status: 44, stdout: '' };
  };
  const encrypted = protectMacSecret('fixture-password', run);
  assert.doesNotMatch(encrypted, /fixture-password/);
  assert.equal(unprotectMacSecret(encrypted, run), 'fixture-password');
  assert.equal(unprotectMacSecret(protectMacSecret('second', run), run), 'second');
  assert.equal(writes, 1);
  for (const { args } of calls) { assert.ok(!args.includes(stored)); assert.ok(!args.includes('fixture-password')); }
  assert.throws(() => unprotectMacSecret(encrypted, () => ({ status: 36, stdout: '' })), /Keychain/);
  assert.throws(() => unprotectMacSecret('windows-dpapi-blob', run), /re-enter/);
});

test('desktop launchers retain workspace paths as data and create a relative Mac app wrapper', () => {
  const root=mkdtempSync(path.join(os.tmpdir(),'desk launcher '));
  let received;
  createLaunchers(root,'native.exe','win32',process.execPath,(_command,args,options)=>{received=JSON.parse(options.input);assert.ok(!args.join(' ').includes(root));return {status:0};});
  assert.equal(received.target,path.join(root,'Agent Desk.cmd'));assert.equal(received.icon,'native.exe,0');
  writeFileSync(path.join(root,'Agent Desk.command'),'#!/bin/zsh\n');
  const app=path.join(root,'runtime','Herdr.app','Contents','MacOS','Herdr');
  const resources=path.resolve(path.dirname(app),'..','Resources');mkdirSync(resources,{recursive:true});writeFileSync(path.join(resources,'Herdr.icns'),'fixture-icon');
  const launcher=createLaunchers(root,app,'darwin',"/node path/it's-node");
  const script=readFileSync(path.join(launcher,'Contents','MacOS','AgentDesk'),'utf8');
  assert.match(script,/\/\.\.\/\.\.\/\.\./);assert.ok(!script.includes(root));assert.match(script,/exec '\/node path\/it'\\''s-node'/);
  assert.equal(readFileSync(path.join(launcher,'Contents','Resources','Herdr.icns'),'utf8'),'fixture-icon');
});

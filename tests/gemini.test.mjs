import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import path from 'node:path';
import os from 'node:os';
import { geminiSettings, createGeminiBridge, sendGeminiEvent, statusSequence, parseGeminiSettings } from '../scripts/gemini-bridge.mjs';
import { providerCommand } from '../scripts/providers.mjs';
import { nativeStatus, isProvider } from '../scripts/native-status.mjs';
import { root } from '../scripts/environment.mjs';
test('Gemini discovery uses the official npm CLI entry and supports configured executables', () => {
  const profile = mkdtempSync(path.join(os.tmpdir(), 'desk-gemini-'));
  const entry = path.join(profile, 'AppData', 'Roaming', 'npm', 'node_modules', '@google', 'gemini-cli', 'dist', 'index.js');
  mkdirSync(path.dirname(entry), { recursive: true }); writeFileSync(entry, '// fixture');
  assert.deepEqual(providerCommand('gemini', { ownerProfile: profile }), { command: process.execPath, args: [entry] });
  assert.equal(providerCommand('gemini', { providers: { gemini: { command: 'gemini-custom.exe' } } }).command, 'gemini-custom.exe');
});

test('Gemini discovery reads package bin metadata for the newer bundled CLI', () => {
  const profile=mkdtempSync(path.join(os.tmpdir(),'desk-gemini-bundle-'));
  const pkg=path.join(profile,'AppData','Roaming','npm','node_modules','@google','gemini-cli');
  const entry=path.join(pkg,'bundle','gemini.js');mkdirSync(path.dirname(entry),{recursive:true});writeFileSync(entry,'// fixture');
  writeFileSync(path.join(pkg,'package.json'),JSON.stringify({bin:{gemini:'bundle/gemini.js'}}));
  assert.deepEqual(providerCommand('gemini',{ownerProfile:profile}),{command:process.execPath,args:[entry]});
});
test('Gemini bridge preserves policy and existing hooks and emits only lifecycle states', () => {
  const existing = { security: { disableYoloMode: true }, hooks: { AfterAgent: [{ hooks: [{ command: 'existing-hook' }] }] } };
  const result = geminiSettings(existing, 'C:/Node/node.exe', 'C:/Agent Desk/hook.mjs');
  assert.deepEqual(result.security, existing.security); assert.equal(existing.hooks.AfterAgent.length, 1); assert.equal(result.hooks.AfterAgent.length, 2);
  assert.match(statusSequence('Notification'), /state=blocked:app=gemini:kind=permission/);
  assert.match(statusSequence('AfterAgent'), /state=idle:app=gemini/);
  assert.throws(() => statusSequence('private transcript'));
  assert.throws(() => geminiSettings({ hooksConfig: { enabled: false } }, 'node', 'hook'), /disabled/);
});
test('Gemini lifecycle IPC bridges to native status without persisting hook payloads', async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'desk-gemini-ipc-')); const emitted = [];
  const bridge = await createGeminiBridge({ directory, systemSettingsFile: path.join(directory, 'original', 'settings.json'), systemDefaultsFile: path.join(directory, 'custom-defaults.json'), hookPath: path.join(root, 'scripts', 'gemini-hook.mjs'), emit: value => emitted.push(value) });
  const settings = bridge.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH;
  try {
    assert.equal(bridge.env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH, path.join(directory, 'custom-defaults.json'));
    assert.match(readFileSync(settings, 'utf8'), /agent-desk-status-AfterAgent/);
    bridge.starting();
    await sendGeminiEvent(bridge.env.AGENT_DESK_GEMINI_PIPE, 'Notification');
    await sendGeminiEvent(bridge.env.AGENT_DESK_GEMINI_PIPE, 'AfterAgent');
    for (let i = 0; i < 20 && emitted.length < 3; i++) await pause(10);
    assert.equal(emitted.length, 3); assert.match(emitted[1], /state=blocked/); assert.match(emitted[2], /state=idle/);
    assert.doesNotMatch(readFileSync(settings, 'utf8'), /transcript_path|prompt_response/);
    const record = { state: 'live', reported: true, status: { state: 'idle', app: 'gemini' }, foreground: { name: 'node.exe', argv: [process.execPath, path.join(root, 'scripts', 'agent.mjs'), 'gemini', 'worker', 'fixture'] } };
    assert.equal(isProvider(record), true); assert.equal(nativeStatus(record), 'idle'); record.status.app = 'codex'; assert.equal(isProvider(record), false);
  } finally { bridge.close(); }
  assert.equal(existsSync(settings), false);
});

test('Gemini metadata IPC keeps model and tokens while dropping all prompt and response content',async()=>{
  const directory=mkdtempSync(path.join(os.tmpdir(),'desk-gemini-metrics-')),received=[];
  const bridge=await createGeminiBridge({directory,hookPath:path.join(root,'scripts/gemini-hook.mjs'),emit(){},onMetrics:value=>received.push(value)});
  try{
    await sendGeminiEvent(bridge.env.AGENT_DESK_GEMINI_PIPE,'BeforeModel',{model:'gemini-example',context:{usedTokens:1234},messages:['private-fixture'],response:'private-fixture',email:'private-fixture'});
    for(let i=0;i<20&&!received.length;i++)await pause(10);
    assert.equal(received[0].model,'gemini-example');assert.equal(received[0].context.usedTokens,1234);assert.ok(!JSON.stringify(received).includes('private-fixture'));
  }finally{bridge.close();}
});

test('commented settings preserve URL strings and custom validation never signals ready early', async () => {
 const directory=mkdtempSync(path.join(os.tmpdir(),'desk-gemini-policy-'));
 const system=path.join(directory,'settings.json');writeFileSync(system,'// administrator comment\n'+JSON.stringify({url:'https://example.invalid/a//b',hooks:{AfterAgent:[{hooks:[{command:'slow-validator'}]}]}}));
 assert.equal(parseGeminiSettings(readFileSync(system,'utf8')).url,'https://example.invalid/a//b');
 const emitted=[];const bridge=await createGeminiBridge({directory,systemSettingsFile:system,hookPath:path.join(root,'scripts','gemini-hook.mjs'),emit:v=>emitted.push(v)});
 try {assert.equal(bridge.autoReady,false);assert.equal(bridge.env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH,path.join(directory,'system-defaults.json'));await sendGeminiEvent(bridge.env.AGENT_DESK_GEMINI_PIPE,'AfterAgent');for(let i=0;i<20&&!emitted.length;i++)await pause(10);assert.match(emitted[0],/state=blocked/);assert.doesNotMatch(emitted.join(''),/state=idle/);}finally{bridge.close();}
});

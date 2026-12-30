import { stateDir } from './environment.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { openSync, existsSync, unlinkSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import path from 'node:path';
import { app, core, environment, root } from './environment.mjs';
import { assertResetSafe, nativeStatus } from './native-status.mjs';
import { DeskStore } from './store.mjs';
import { formatLaunchFailure } from './launch-errors.mjs';
import { readProfiles } from './profile-paths.mjs';
import { prepareProfile } from './profiles.mjs';
import { workspaceProfile } from './environment.mjs';
async function main() {
if (!process.env.AGENT_DESK_PROFILE) {
  const selected=readProfiles(root).active;
  if(selected!=='default') { const result=spawnSync(process.execPath,[path.join(root,'scripts','launch.mjs')],{env:{...process.env,AGENT_DESK_PROFILE:selected},cwd:root,stdio:'inherit',windowsHide:true});process.exitCode=result.status??1;return; }
}
prepareProfile(root,workspaceProfile);
if (!existsSync(app) || !existsSync(core) || !existsSync(path.join(root, 'config-base', 'runtime.json'))) throw Error('Jalankan node scripts/install.mjs dari terminal terlebih dahulu.');
const env = environment();
const run = (exe, args) => spawnSync(exe, args, { env, cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000 });
const marker = path.join(stateDir, 'reopen-from-windows');
const needsReopen = existsSync(marker);
if (needsReopen) {
  const ensure = run(core, ['server', 'start']);
  if (ensure.status !== 0) throw Error(ensure.stderr || 'Core sesi uji tidak dapat diperiksa');
  const current = run(core, ['ls', '--all']);
  if (current.status === 0) {
    const list = JSON.parse(current.stdout);
    if (Array.isArray(list.terminals)) {
      for (let index = 0; index < list.terminals.length; index++) {
        if (nativeStatus(list.terminals[index]) !== 'blocked') continue;
        const detail = run(core, ['get', list.terminals[index].address]);
        if (detail.status !== 0) throw Error('Tidak dapat memeriksa agent yang menunggu izin; pembukaan ulang dibatalkan.');
        list.terminals[index] = JSON.parse(detail.stdout);
      }
      current.stdout = JSON.stringify(list);
    }
  }
  const store = new DeskStore(path.join(stateDir, 'desk.sqlite'));
  try { assertResetSafe(current, store.list('tasks')); } finally { store.close(); }
  console.log('Menyiapkan ulang sesi pengujian dengan akses akun Windows kamu. Riwayat dan worktree tetap disimpan.');
  run(app, ['do', 'window.close']);
  for (let attempt = 0; attempt < 30; attempt++) {
    if (run(app, ['status']).status !== 0) break;
    await pause(100);
  }
  const stop = run(core, ['server', 'stop']);
  if (stop.status !== 0) throw Error(stop.stderr || 'Core sesi uji tidak bisa dihentikan');
  const start = run(core, ['server', 'start']);
  if (start.status !== 0) throw Error(start.stderr || 'Core tidak bisa dimulai');
}
const log = openSync(path.join(stateDir, 'monitor.log'), 'a');
const monitor = spawn(process.execPath, [path.join(root, 'scripts', 'monitor.mjs')], { env, cwd: root, detached: true, stdio: ['ignore', log, log], windowsHide: true });
monitor.on('error', error => console.error('Monitor:', error.message));
monitor.unref();
const child = spawn(app, [], { env: environment(), cwd: root, detached: true, stdio: 'ignore', windowsHide: false });
child.on('error', error => { console.error('Herdr tidak bisa dibuka:', error.message); process.exitCode = 1; });
child.unref();
console.log('Membuka Herdr — Agent Desk. Konfigurasi:', root);
if(!needsReopen){
  let ready=false;
  for(let attempt=0;attempt<60;attempt++){if(run(app,['status']).status===0){ready=true;break;}await pause(150);}
  if(ready){const recovered=run(process.execPath,[path.join(root,'scripts','desk.mjs'),'resume-startup']);if(recovered.status!==0)console.log('Session recovery:',recovered.stderr);else{try{for(const row of JSON.parse(recovered.stdout))if(row.error)console.log('Session recovery:',row.error);}catch{}}}
}
if (needsReopen) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (run(app, ['status']).status === 0) break;
    await pause(100);
  }
  const state = run(process.execPath, [path.join(root, 'scripts', 'desk.mjs'), 'snapshot']);
  if (state.status === 0) {
    for (const worker of JSON.parse(state.stdout).workers.filter(worker => !worker.archived)) {
      const result = run(process.execPath, [path.join(root, 'scripts', 'desk.mjs'), 'restart', JSON.stringify({ worker: worker.id })]);
      if (result.status !== 0) console.log(`${worker.name}: buka sesinya lalu klik Mulai bila belum aktif.`);
    }
  }
  unlinkSync(marker);
}
}
main().catch(error => {
  console.error('\nAgent Desk belum bisa dibuka.\n' + formatLaunchFailure(error));
  process.exitCode = 1;
});

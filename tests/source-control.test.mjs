import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DeskStore } from '../scripts/store.mjs';
import { SourceControl } from '../scripts/source-control.mjs';
const fixture = () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'desk scm & ')); const repo = path.join(base, 'repo'); mkdirSync(repo);
  const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  git(['init', '-b', 'main']); git(['config', 'user.name', 'Test']); git(['config', 'user.email', 'test@local.invalid']); git(['config', 'commit.gpgSign', 'false']);
  writeFileSync(path.join(repo, 'base.txt'), 'initial\n'); git(['add', '--', 'base.txt']); git(['commit', '-m', 'initial']);
  const store = new DeskStore(path.join(base, 'desk.sqlite')); const project = store.add('projects', { path: repo, name: 'Repo' });
  const scm = new SourceControl(store); const target = { project: project.id };
  return { base, repo, git, store, scm, target, payload: extra => ({ target, expected: scm.status({ target }).version, ...extra }) };
};
test('stage/unstage treats filenames literally and commit contains only the reviewed index', () => {
  const f = fixture(); const odd = '[glob] odd & name.txt';
  writeFileSync(path.join(f.repo, odd), 'selected\n'); writeFileSync(path.join(f.repo, 'leave.txt'), 'unstaged\n');
  f.scm.stage(f.payload({ paths: [odd] }));
  assert.equal(f.git(['diff', '--cached', '--name-only']), odd);
  f.scm.unstage(f.payload({ paths: [odd] })); assert.equal(f.git(['diff', '--cached', '--name-only']), '');
  assert.equal(readFileSync(path.join(f.repo, odd), 'utf8'), 'selected\n');
  f.scm.stage(f.payload({ paths: [odd] })); f.scm.commit(f.payload({ message: 'Add selected file\n\nExplicit scope.' }));
  assert.equal(f.git(['show', '--pretty=', '--name-only', 'HEAD']), odd);
  assert.match(f.git(['status', '--porcelain']), /leave\.txt/); f.store.close();
});
test('commit rejects stale staged content or branch/head and cannot stage arbitrary paths', () => {
  const f = fixture(); writeFileSync(path.join(f.repo, 'base.txt'), 'change\n');
  f.scm.stage(f.payload({ paths: ['base.txt'] })); const old = f.payload({ message: 'Reviewed version' });
  writeFileSync(path.join(f.repo, 'base.txt'), 'new staged content\n'); f.git(['add', '--', 'base.txt']);
  assert.throws(() => f.scm.commit(old), /changed|refresh/i);
  assert.throws(() => f.scm.stage(f.payload({ paths: ['../outside'] })), /path|file/i);
  assert.throws(() => f.scm.stage(f.payload({ paths: ['.'] })), /path|file/i);
  assert.throws(() => f.scm.commit(f.payload({ message: '' })), /message/i);
  f.git(['checkout', '-b', 'other']); assert.throws(() => f.scm.commit(old), /changed|refresh/i); f.store.close();
});
test('push uses an explicit branch and never forces a non-fast-forward local remote', () => {
  const f = fixture(); const remote = path.join(f.base, 'remote.git'); f.git(['init', '--bare', remote]); f.git(['remote', 'add', 'origin', remote]);
  f.scm.push(f.payload({ remote: 'origin' }));
  assert.equal(f.git(['rev-parse', '@{upstream}']), f.git(['rev-parse', 'HEAD']));
  const clone = path.join(f.base, 'other'); f.git(['clone', '--branch', 'main', remote, clone]);
  execFileSync('git', ['-C', clone, 'config', 'user.name', 'Other']); execFileSync('git', ['-C', clone, 'config', 'user.email', 'other@local.invalid']);
  writeFileSync(path.join(clone, 'remote.txt'), 'remote change');
  execFileSync('git', ['-C', clone, 'add', '.']); execFileSync('git', ['-C', clone, '-c', 'commit.gpgSign=false', 'commit', '-m', 'remote']); execFileSync('git', ['-C', clone, 'push', 'origin', 'main']);
  assert.throws(() => f.scm.push(f.payload({ remote: 'origin' })), /rejected|fetch|fast-forward/i);
  f.scm.fetch(f.payload({ remote: 'origin' })); assert.ok(f.scm.status({ target: f.target }).behind > 0); f.store.close();
});
test('worktree selection stays isolated and missing nested repos cannot fall through to their parent', () => {
  const f = fixture(); const tree = path.join(f.base, 'worker'); f.git(['worktree', 'add', '-b', 'worker', tree]);
  const worker = f.store.add('workers', { project: f.target.project, cwd: tree, name: 'Worker' });
  assert.equal(f.scm.status({ target: { worker: worker.id } }).branch, 'worker');
  const nested = path.join(f.repo, 'nested'); mkdirSync(nested);
  const invalid = f.store.add('projects', { path: nested, name: 'Invalid root' });
  assert.throws(() => f.scm.status({ target: { project: invalid.id } }), /root|repository/i);
  assert.throws(() => f.scm.status({ target: { ...f.target, worker: worker.id } })); f.store.close();
});
test('saved PATs are host bound and travel only in child environment, never UI state or argv', () => {
  const f = fixture(); f.git(['remote', 'add', 'origin', 'https://github.com/example/repo.git']);
  let captured; const token = 'fixture-push-token';
  const scm = new SourceControl(f.store, { credentials: { get: host => { assert.equal(host, 'github.com'); return { provider: 'github', token }; } }, networkRun(cwd, args, options) { captured = { cwd, args, env: options.env }; return {}; } });
  const before = scm.status({ target: f.target });
  scm.push({ target: f.target, expected: before.version, remote: 'origin' });
  assert.doesNotMatch(JSON.stringify(captured.args), /fixture-push-token/);
  assert.doesNotMatch(JSON.stringify(before), /fixture-push-token/);
  assert.ok(Object.values(captured.env).some(value => String(value).includes(Buffer.from('x-access-token:' + token).toString('base64'))));
  f.git(['remote', 'set-url', 'origin', 'https://gitlab.com/example/other.git']);
  assert.throws(() => scm.push({ target: f.target, expected: before.version, remote: 'origin' }), /changed|refresh/);
  f.store.close();
});
test('query-only remote destination changes require a fresh review without exposing query secrets', () => {
  const f = fixture(); f.git(['remote', 'add', 'origin', 'https://example.invalid/git?repository=reviewed&token=fixture-secret']);
  let dispatched = false; const scm = new SourceControl(f.store, { networkRun() { dispatched = true; return {}; } });
  const reviewed = scm.status({ target: f.target });
  assert.doesNotMatch(JSON.stringify(reviewed), /fixture-secret|repository=reviewed/);
  f.git(['remote', 'set-url', 'origin', 'https://example.invalid/git?repository=different&token=fixture-secret']);
  assert.throws(() => scm.push({ target: f.target, expected: reviewed.version, remote: 'origin' }), /changed|refresh/);
  assert.equal(dispatched, false); f.store.close();
});

test('repository account binding is inherited by workers, invalidates stale push review, and refuses SSH PAT bypass', () => {
 const f=fixture();f.git(['remote','add','origin','https://gitlab.com/example/repo.git']);
 f.store.update('projects',f.target.project,{accountProfiles:{'gitlab.com':'work'}});
 let selected,networks=0;const scm=new SourceControl(f.store,{credentials:{get:(host,profile)=>{selected={host,profile};return {provider:'gitlab',token:'fixture-work'};}},networkRun:()=>{networks++;return {};}});
 const initial=scm.status({target:f.target});scm.push({target:f.target,expected:initial.version,remote:'origin'});
 assert.deepEqual(selected,{host:'gitlab.com',profile:'work'});
 f.store.update('projects',f.target.project,{accountProfiles:{'gitlab.com':'personal'}});
 assert.throws(()=>scm.push({target:f.target,expected:initial.version,remote:'origin'}),/changed/);
 f.git(['remote','set-url','origin','git@gitlab.com:example/repo.git']);
 assert.throws(()=>scm.push({target:f.target,expected:scm.status({target:f.target}).version,remote:'origin'}),/HTTPS/);assert.equal(networks,1);
 const worker=f.store.add('workers',{project:f.target.project,cwd:f.repo,name:'Profile worker'});
 assert.equal(scm.status({target:{worker:worker.id}}).accountProfiles['gitlab.com'],'personal');f.store.close();
});

test('GitLab HTTPS password uses the chosen username only in private child environment', () => {
 const f=fixture();f.git(['remote','add','origin','https://gitlab.example.invalid/example/repo.git']);f.store.update('projects',f.target.project,{accountProfiles:{'gitlab.example.invalid':'work'}});
 let captured;const scm=new SourceControl(f.store,{credentials:{get:(host,profile)=>{assert.equal(host,'gitlab.example.invalid');assert.equal(profile,'work');return {provider:'gitlab',authType:'password',username:'fixture-user',password:'fixture-password-only'};}},networkRun:(_cwd,args,options)=>{captured={args,options};return {};}});
 const status=scm.status({target:f.target});scm.push({target:f.target,expected:status.version,remote:'origin'});
 assert.doesNotMatch(JSON.stringify(status)+JSON.stringify(captured.args),/fixture-password-only/);const encoded=Buffer.from('fixture-user:fixture-password-only').toString('base64');assert.ok(Object.values(captured.options.env).some(v=>String(v).includes(encoded)));f.store.close();
});

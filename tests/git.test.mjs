import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { inspectRepo, createWorktree } from '../scripts/git.mjs';

test('workers use separate worktrees even when paths contain spaces and shell characters', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk repo & '));
  const git = args => execFileSync('git', args, { cwd: dir, windowsHide: true });
  git(['init', '-b', 'main']);
  writeFileSync(path.join(dir, 'README.md'), 'initial');
  git(['add', 'README.md']); git(['-c', 'user.name=Test', '-c', 'user.email=test@local.invalid', 'commit', '-m', 'init']);
  writeFileSync(path.join(dir, 'README.md'), 'uncommitted main');
  const info = inspectRepo(dir);
  assert.equal(info.dirty, true);
  const destination = path.join(mkdtempSync(path.join(os.tmpdir(), 'desk trees ')), 'worker one');
  createWorktree(info.path, destination, 'desk/test-worker');
  assert.equal(readFileSync(path.join(destination, 'README.md'), 'utf8'), 'initial');
  writeFileSync(path.join(destination, 'README.md'), 'worker edit');
  assert.equal(readFileSync(path.join(dir, 'README.md'), 'utf8'), 'uncommitted main');
  assert.throws(() => inspectRepo(mkdtempSync(path.join(os.tmpdir(), 'not-repo-'))), /Git|repo/i);
});

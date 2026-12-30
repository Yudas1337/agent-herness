import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { realpathSync, statSync, mkdirSync } from 'node:fs';
function git(cwd, args) { return execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
export function inspectRepo(folder) {
  if (typeof folder !== 'string' || !path.isAbsolute(folder) || /[\x00-\x1f]/.test(folder)) throw Error('Gunakan path folder absolut yang valid');
  try {
    const canonical = realpathSync(folder);
    if (!statSync(canonical).isDirectory()) throw Error('Bukan folder');
    const repo = git(canonical, ['rev-parse', '--show-toplevel']);
    const head = git(repo, ['rev-parse', 'HEAD']);
    return { path: realpathSync(repo), head, dirty: Boolean(git(repo, ['status', '--porcelain'])) };
  } catch { throw Error('Pilih repo Git lokal yang memiliki minimal satu commit'); }
}
export function createWorktree(repo, destination, branch, reference = 'HEAD') {
  mkdirSync(path.dirname(destination), { recursive: true });
  git(repo, ['worktree', 'add', '-b', branch, destination, reference]);
  return destination;
}

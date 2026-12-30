import path from 'node:path';
import { existsSync } from 'node:fs';
export function gitCommand() {
  if (process.platform === 'win32') {
    for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:/Program Files'].filter(Boolean)) {
      const candidate = path.join(base, 'Git', 'cmd', 'git.exe');
      if (existsSync(candidate)) return candidate;
    }
  }
  return 'git';
}

import { execFileSync } from 'node:child_process';
import { parseRemote, fetchRepository } from './forge.mjs';
import { resolveAuth } from './credentials.mjs';
export function repositoryRemote(folder, credentials) {
  let raw;
  try { raw = execFileSync('git', ['-C', folder, 'remote', 'get-url', 'origin'], { encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  catch { throw Error('Repository belum memiliki remote origin'); }
  const guess = parseRemote(raw);
  const saved = credentials.list().find(c => c.host === guess.host);
  return parseRemote(raw, saved?.provider || guess.provider);
}
export async function syncRepository(store, credentials, projectId, options = {}) {
  const project = store.get('projects', projectId);
  const previous = store.list('repos').find(r => r.id === projectId);
  let remote;
  try {
    remote = repositoryRemote(project.path, credentials);
    const auth = resolveAuth({ ...remote, profile: project.accountProfiles?.[remote.host] }, credentials, options.env);
    const data = await fetchRepository(remote, { token: auth.token, fetchImpl: options.fetchImpl, maxPages: options.maxPages });
    return store.put('repos', projectId, { ...data, project: projectId, error: null, stale: false, lastAttempt: new Date().toISOString(), authSource: auth.source });
  } catch (e) {
    const unchanged = previous && (!remote || previous.remote?.host === remote.host && previous.remote?.repoPath === remote.repoPath && previous.remote?.provider === remote.provider);
    return store.put('repos', projectId, { ...(unchanged ? previous : { prs: [], issues: [], fetchedAt: null }), remote: remote || previous?.remote || null, project: projectId, stale: true, error: e.message, lastAttempt: new Date().toISOString() });
  }
}

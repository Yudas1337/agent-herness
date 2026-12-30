import path from 'node:path';
import { readFileSync } from 'node:fs';
export const profileID = value => {
  if (value !== 'default' && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value || '')) throw Error('Invalid workspace profile');
  return value;
};
export function profilePaths(root, id = 'default') {
  profileID(id);
  const home = id === 'default' ? root : path.join(root, 'profiles', id);
  return { id, home, data: path.join(home, 'data'), config: path.join(home, 'config'), configBase: path.join(home, 'config-base'), worktrees: path.join(home, 'worktrees'), session: id === 'default' ? 'agent-desk' : 'agent-desk-' + id };
}
export function readProfiles(root) {
  try {
    const value = JSON.parse(readFileSync(path.join(root, 'data', 'profiles.json'), 'utf8'));
    if (value.version !== 1 || !Array.isArray(value.profiles) || !value.profiles.some(row => row.id === 'default') || new Set(value.profiles.map(row => row.id)).size !== value.profiles.length) throw Error();
    for (const row of value.profiles) { profileID(row.id); if (typeof row.name !== 'string' || !row.name.trim()) throw Error(); }
    if (!value.profiles.some(row => row.id === value.active)) throw Error();
    return value;
  } catch (error) {
    if (error.code === 'ENOENT') return { version: 1, active: 'default', profiles: [{ id: 'default', name: 'Default' }] };
    throw Error('Workspace profile registry is unreadable. Existing data was preserved.');
  }
}
export function selectedProfile(root, env = process.env) {
  // Legacy terminals have no profile environment: they must keep writing to Default.
  const registry = readProfiles(root), id = env.AGENT_DESK_PROFILE || 'default';
  profileID(id);
  if (!registry.profiles.some(row => row.id === id)) throw Error('Workspace profile no longer exists');
  return id;
}

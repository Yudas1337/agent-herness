import { normalizeHost, normalizeProfile } from './credentials.mjs';
export function assignConnection(store, credentials, p) {
  const host = normalizeHost(p.host), profile = p.profile === null ? null : normalizeProfile(p.profile);
  if (profile && !credentials.list().some(row => row.host === host && row.profile === profile)) throw Error('Saved account profile not found for this host');
  return store.write(() => {
    const project = store.get('projects', p.project), accountProfiles = { ...(project.accountProfiles || {}) };
    if (profile === null) delete accountProfiles[host]; else accountProfiles[host] = profile;
    const result = store.update('projects', project.id, { accountProfiles });
    const cached = store.list('repos').find(row => row.id === project.id);
    if (cached) store.update('repos', project.id, { stale: true, error: 'Account selection changed. Refresh repository data.' });
    return result;
  });
}

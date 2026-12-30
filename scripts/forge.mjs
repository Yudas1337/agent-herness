import { normalizeHost, validateToken } from './credentials.mjs';
export function parseRemote(raw, provider) {
  if (typeof raw !== 'string' || /[\x00-\x20?#]/.test(raw)) throw Error('Remote Git tidak valid');
  let host, repoPath;
  const scp = raw.match(/^[^/@:]+@([^/:]+):(.+)$/);
  if (scp) { host = scp[1]; repoPath = scp[2]; }
  else {
    const u = new URL(raw);
    if (!['https:', 'ssh:'].includes(u.protocol)) throw Error('Gunakan remote Git HTTPS atau SSH');
    host = u.protocol === 'ssh:' ? u.hostname : u.host;
    repoPath = u.pathname.replace(/^\//, '');
  }
  host = normalizeHost(host);
  repoPath = repoPath.replace(/\/$/, '').replace(/\.git$/, '');
  const parts = repoPath.split('/').map(p => decodeURIComponent(p));
  if (parts.length < 2 || parts.some(p => !/^[\p{L}\p{N}_.-]+$/u.test(p) || p === '.' || p === '..')) throw Error('Path repository tidak valid');
  repoPath = parts.join('/');
  provider ||= host === 'github.com' ? 'github' : host === 'gitlab.com' || host.includes('gitlab') ? 'gitlab' : null;
  if (provider && !['github', 'gitlab'].includes(provider)) throw Error('Provider remote tidak valid');
  if (provider === 'github' && parts.length !== 2) throw Error('Path GitHub harus owner/repo');
  const webUrl = `https://${host}/${parts.map(encodeURIComponent).join('/')}`;
  return { host, repoPath, provider, webUrl, apiBase: provider === 'github' ? host === 'github.com' ? 'https://api.github.com' : `https://${host}/api/v3` : provider === 'gitlab' ? `https://${host}/api/v4` : null };
}
export async function fetchRepository(remote, { token, fetchImpl = fetch, maxPages = 3 } = {}) {
  if (!remote.apiBase || !remote.provider) throw Error('Pilih GitHub atau GitLab untuk host ini melalui Koneksi');
  const github = remote.provider === 'github';
  const base = github ? `${remote.apiBase}/repos/${remote.repoPath.split('/').map(encodeURIComponent).join('/')}` : `${remote.apiBase}/projects/${encodeURIComponent(remote.repoPath)}`;
  const headers = { Accept: 'application/json', 'User-Agent': 'AgentDesk-Herdr' };
  if (token) { validateToken(token); headers[github ? 'Authorization' : 'PRIVATE-TOKEN'] = github ? `Bearer ${token}` : token; }
  async function list(kind) {
    const endpoint = github ? kind === 'pr' ? 'pulls' : 'issues' : kind === 'pr' ? 'merge_requests' : 'issues';
    const initial = new URL(`${base}/${endpoint}`);
    initial.search = new URLSearchParams({ state: github ? 'open' : 'opened', per_page: '100', page: '1', ...(github ? { sort: 'updated', direction: 'desc' } : { order_by: 'updated_at', sort: 'desc' }) }).toString();
    let url = initial.href; const rows = []; let partial = false;
    for (let page = 1; page <= Math.min(10, Math.max(1, maxPages)); page++) {
      const r = await fetchImpl(url, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw Error(r.status === 401 || r.status === 403 ? `Akses ${remote.host} ditolak (${r.status}). Hubungkan token dengan izin baca repo/PR/issue.` : r.status === 404 ? 'Repo tidak ditemukan atau akun belum punya akses.' : `API ${remote.host} gagal (${r.status}). Coba refresh lagi.`);
      const body = await r.text();
      if (body.length > 5 * 1024 * 1024) throw Error('Respons repository terlalu besar');
      const items = JSON.parse(body); if (!Array.isArray(items)) throw Error('Format respons API tidak sesuai');
      rows.push(...items);
      let next = null;
      if (github) next = r.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1] || null;
      else { const nextPage = r.headers.get('x-next-page'); if (nextPage) { if (!/^\d+$/.test(nextPage)) throw Error('Pagination API tidak valid'); const n = new URL(initial); n.searchParams.set('page', nextPage); next = n.href; } }
      if (!next) break;
      const parsed = new URL(next, initial);
      const apiPrefix = new URL(remote.apiBase).pathname.replace(/\/$/, '');
      const canonicalPrefix = apiPrefix + '/repositories/';
      const canonical = github && parsed.pathname.startsWith(canonicalPrefix) && new RegExp('^\\d+/' + endpoint + '$').test(parsed.pathname.slice(canonicalPrefix.length));
      if (parsed.origin !== initial.origin || parsed.pathname !== initial.pathname && !canonical || parsed.username || parsed.password) throw Error('Pagination mencoba berpindah host/origin');
      url = parsed.href; partial = page === Math.min(10, Math.max(1, maxPages));
    }
    return { rows, partial };
  }
  const [prs, issues] = await Promise.all([list('pr'), list('issue')]);
  const convert = (item, kind) => {
    const number = github ? item.number : item.iid;
    if (!Number.isSafeInteger(number) || number < 1) return null;
    const user = github ? item.user?.login : item.author?.username;
    return { number, title: String(item.title || '').slice(0, 2000), description: String(item.body || item.description || '').slice(0, 16000), author: user || '', state: item.state || 'open', draft: Boolean(item.draft || item.work_in_progress), reviewers: (item.requested_reviewers || item.reviewers || []).map(u => u.login || u.username || '').filter(Boolean), labels: (item.labels || []).map(l => typeof l === 'string' ? l : l.name).filter(Boolean), created: item.created_at || null, updated: item.updated_at || null, url: `${remote.webUrl}/${github ? kind === 'pr' ? 'pull' : 'issues' : kind === 'pr' ? '-/merge_requests' : '-/issues'}/${number}`, provider: remote.provider, host: remote.host, repo: remote.repoPath };
  };
  return { remote, prs: prs.rows.map(i => convert(i, 'pr')).filter(Boolean), issues: issues.rows.filter(i => !github || !i.pull_request).map(i => convert(i, 'issue')).filter(Boolean), partial: prs.partial || issues.partial, fetchedAt: new Date().toISOString() };
}

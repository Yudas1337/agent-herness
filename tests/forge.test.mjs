import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRemote, fetchRepository } from '../scripts/forge.mjs';

test('remote parsing handles SSH GitHub and nested GitLab while discarding embedded credentials', () => {
  assert.equal(parseRemote('git@github.com:team/app.git').repoPath, 'team/app');
  const gitlab = parseRemote('ssh://git@git.example.com:2222/group/sub/app.git', 'gitlab');
  assert.equal(gitlab.host, 'git.example.com');
  assert.equal(gitlab.repoPath, 'group/sub/app');
  assert.equal(gitlab.apiBase, 'https://git.example.com/api/v4');
  assert.doesNotMatch(JSON.stringify(parseRemote('https://secret:password@github.com/team/app.git')), /secret|password/);
  assert.throws(() => parseRemote('file:///C:/repo'));
  assert.throws(() => parseRemote('http://github.com/team/app'));
  assert.throws(() => parseRemote('https://github.com/team/app?token=oops'));
});

test('GitHub sync filters PRs out of issue feed, uses GET, and builds safe browser URLs', async () => {
  const calls = [];
  const data = await fetchRepository(parseRemote('git@github.com:team/app.git'), { token: 'fixture-token', fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify(String(url).includes('/pulls?') ? [{ number: 3, title: 'Review', html_url: 'javascript:evil', user: { login: 'dev' }, draft: true, requested_reviewers: [{ login: 'reviewer' }] }] : [{ number: 3, title: 'PR as issue', pull_request: {} }, { number: 4, title: 'Bug', user: { login: 'dev' } }]));
  }});
  assert.equal(data.prs.length, 1); assert.equal(data.issues.length, 1);
  assert.equal(data.prs[0].url, 'https://github.com/team/app/pull/3');
  assert.equal(data.prs[0].draft, true);
  assert.ok(calls.every(c => c.options.method === 'GET' && c.options.redirect === 'error'));
  assert.equal(calls[0].options.headers.Authorization, 'Bearer fixture-token');
  assert.doesNotMatch(JSON.stringify(data), /fixture-token/);
});

test('GitLab sync encodes nested paths and reports bounded pagination as partial', async () => {
  const calls = [];
  const data = await fetchRepository(parseRemote('git@gitlab.com:group/sub/app.git'), { maxPages: 1, token: 'fixture', fetchImpl: async (url, options) => {
    calls.push(String(url));
    return new Response(JSON.stringify([{ iid: 2, title: 'Item', author: { username: 'dev' }, labels: ['bug'] }]), { headers: { 'x-next-page': '2' } });
  }});
  assert.ok(calls.every(url => url.includes('group%2Fsub%2Fapp')));
  assert.equal(data.partial, true);
  assert.equal(data.issues[0].url, 'https://gitlab.com/group/sub/app/-/issues/2');
});

test('pagination cannot forward credentials to a different origin', async () => {
  const calls = [];
  await assert.rejects(() => fetchRepository(parseRemote('git@github.com:team/app.git'), { token: 'fixture', fetchImpl: async url => {
    calls.push(String(url));
    return new Response('[]', { headers: { link: '<https://evil.invalid/steal>; rel="next"' } });
  }}), /pagination|host|origin/i);
  assert.ok(calls.every(url => url.startsWith('https://api.github.com/')));
});

test('GitHub canonical numeric repository links work without allowing unrelated API routes', async () => {
  const remote = parseRemote('https://github.com/fixture/app.git');
  const result = await fetchRepository(remote, { maxPages: 1, fetchImpl: async url => new Response('[]', { headers: { link: `<https://api.github.com/repositories/123/${String(url).includes('/pulls?') ? 'pulls' : 'issues'}?page=2>; rel="next"` } }) });
  assert.equal(result.partial, true);
  await assert.rejects(() => fetchRepository(remote, { fetchImpl: async () => new Response('[]', { headers: { link: '<https://api.github.com/user/tokens>; rel="next"' } }) }), /pagination/i);
});

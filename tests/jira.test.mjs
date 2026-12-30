import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DeskStore } from '../scripts/store.mjs';
import { JiraVault, JiraService } from '../scripts/jira.mjs';
const issue = (status = 'indeterminate') => ({ id: '10001', key: 'DEMO-1', fields: { summary: 'Fix login', description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Expected result' }] }] }, status: { id: '3', name: status === 'done' ? 'Done' : 'In progress', statusCategory: { key: status } }, updated: '2026-12-30T00:00:00Z', priority: { name: 'High' } } });
const fixture = async fetchImpl => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'desk-jira-')); const file = path.join(dir, 'jira.json');
  const vault = new JiraVault(file, { protect: value => Buffer.from(value).toString('base64'), unprotect: value => Buffer.from(value, 'base64').toString('utf8') });
  const store = new DeskStore(path.join(dir, 'desk.sqlite')); const project = store.add('projects', { name: 'Repo', path: dir });
  const jira = new JiraService(store, vault, { fetchImpl });
  const site = await jira.connect({ name: 'Demo', site: 'https://example.atlassian.net', projectKey: 'DEMO', auth: { type: 'api', email: 'fixture@example.invalid', token: 'fixture-jira-token' }, autoSync: true });
  return { jira, vault, store, site, project, file };
};
test('Jira credentials are protected and public metadata contains no email, token or OAuth secret', async () => {
  const f = await fixture(async () => new Response('{}'));
  assert.doesNotMatch(readFileSync(f.file, 'utf8'), /fixture-jira-token|fixture@example/);
  assert.doesNotMatch(JSON.stringify(f.vault.list()), /fixture-jira-token|fixture@example|protected/);
  assert.doesNotMatch(JSON.stringify(f.store.snapshot()), /fixture-jira-token|fixture@example|protected/);
  assert.throws(() => f.vault.normalize({ site: 'https://user:password@example.atlassian.net' }));
  assert.throws(() => f.vault.normalize({ site: 'http://example.atlassian.net' })); f.store.close();
});
test('enhanced Jira search is bounded and import is idempotent without executing tasks', async () => {
  const calls = [];
  const f = await fixture(async (url, options) => { calls.push({ url: String(url), options }); return new Response(JSON.stringify({ issues: [issue()], isLast: false, nextPageToken: 'more' })); });
  const result = await f.jira.search({ site: f.site.id, maxPages: 1 });
  assert.match(calls[0].url, /\/rest\/api\/3\/search\/jql$/); assert.equal(calls[0].options.redirect, 'error');
  assert.equal(result.partial, true);
  const p = { site: f.site.id, project: f.project.id, issues: [result.issues[0].id] };
  await f.jira.importIssues(p); await f.jira.importIssues(p);
  const tasks = f.store.list('tasks'); assert.equal(tasks.length, 1); assert.equal(tasks[0].status, 'backlog');
  assert.equal(tasks[0].stage, 'doing'); assert.equal(tasks[0].jira.key, 'DEMO-1');
  assert.match(tasks[0].description, /Expected result/); f.store.close();
});
test('Jira status changes use allowed transitions and preserve local execution state', async () => {
  let changed = false, posts = 0;
  const f = await fixture(async (url, options) => {
    if (String(url).endsWith('/search/jql')) return new Response(JSON.stringify({ issues: [issue()], isLast: true }));
    if (String(url).includes('/transitions')) {
      if (options.method === 'POST') { changed = true; posts++; assert.deepEqual(JSON.parse(options.body), { transition: { id: '31' } }); return new Response(null, { status: 204 }); }
      return new Response(JSON.stringify({ transitions: [{ id: '31', name: 'Finish', to: { name: 'Done' }, fields: {} }, { id: '42', name: 'Needs details', fields: { custom: { required: true, name: 'Details' } } }] }));
    }
    return new Response(JSON.stringify(issue(changed ? 'done' : 'indeterminate')));
  });
  const result = await f.jira.search({ site: f.site.id }); await f.jira.importIssues({ site: f.site.id, project: f.project.id, issues: [result.issues[0].id] });
  const task = f.store.list('tasks')[0]; f.store.update('tasks', task.id, { status: 'running' });
  await assert.rejects(f.jira.transition({ task: task.id, transition: 'unknown' }));
  await assert.rejects(f.jira.transition({ task: task.id, transition: '42' }), /fields/i);
  assert.equal(posts, 0); await f.jira.transition({ task: task.id, transition: '31' });
  assert.equal(posts, 1); assert.equal(f.store.get('tasks', task.id).status, 'running');
  assert.equal(f.store.get('tasks', task.id).jira.status, 'Done'); assert.equal(f.store.get('tasks', task.id).stage, 'done'); f.store.close();
});
test('auto-sync is rate limited and preserves a manually chosen local stage', async () => {
  let calls = 0;
  const f = await fixture(async () => { calls++; return new Response(JSON.stringify({ issues: [issue(calls > 1 ? 'done' : 'indeterminate')], isLast: true })); });
  const result = await f.jira.search({ site: f.site.id }); await f.jira.importIssues({ site: f.site.id, project: f.project.id, issues: [result.issues[0].id] });
  const task = f.store.list('tasks')[0]; f.store.update('tasks', task.id, { stage: 'review' });
  await f.jira.syncLinked(); const after = calls; await f.jira.syncLinked();
  assert.equal(calls, after); assert.equal(f.store.get('tasks', task.id).stage, 'review');
  assert.equal(f.store.get('tasks', task.id).jira.status, 'Done'); assert.equal(f.store.get('tasks', task.id).status, 'backlog'); f.store.close();
});
test('OAuth client changes clear previously derived tokens and failed imports roll back', async () => {
  const f = await fixture(async () => new Response(JSON.stringify({ issues: [issue()], isLast: true })));
  const oauth = await f.jira.connect({ name: 'OAuth', site: 'https://oauth.atlassian.net', projectKey: 'DEMO', auth: { type: 'oauth', clientId: 'fixture-client', clientSecret: 'old-secret' } });
  await f.vault.updateAuth(oauth.id, auth => ({ ...auth, accessToken: 'old-access', refreshToken: 'old-refresh', expiresAt: Date.now() + 100000 }));
  await f.jira.connect({ id: oauth.id, name: 'OAuth', site: 'https://oauth.atlassian.net', projectKey: 'DEMO', auth: { type: 'oauth', clientSecret: 'new-secret' } });
  assert.equal(f.vault.get(oauth.id).auth.accessToken, undefined); assert.equal(f.vault.get(oauth.id).auth.refreshToken, undefined);
  const result = await f.jira.search({ site: f.site.id });
  await assert.rejects(f.jira.importIssues({ site: f.site.id, project: f.project.id, issues: [result.issues[0].id, 'missing'] }));
  assert.equal(f.store.list('tasks').length, 0); f.store.close();
});
test('successful Jira transition with failed refresh is never reported as an unperformed write', async () => {
  let posts = 0;
  const f = await fixture(async (url, options) => {
    if (String(url).endsWith('/search/jql')) return new Response(JSON.stringify({ issues: [issue()], isLast: true }));
    if (String(url).includes('/transitions')) {
      if (options.method === 'POST') { posts++; return new Response(null, { status: 204 }); }
      return new Response(JSON.stringify({ transitions: [{ id: '31', name: 'Done', fields: {} }] }));
    }
    return new Response('{}', { status: 503 });
  });
  const found = await f.jira.search({ site: f.site.id }); await f.jira.importIssues({ site: f.site.id, project: f.project.id, issues: [found.issues[0].id] });
  const task = f.store.list('tasks')[0]; const result = await f.jira.transition({ task: task.id, transition: '31' });
  assert.equal(result.changed, true); assert.equal(result.refreshPending, true);
  await assert.rejects(f.jira.transition({ task: task.id, transition: '31' }), /Refresh/); assert.equal(posts, 1); f.store.close();
});

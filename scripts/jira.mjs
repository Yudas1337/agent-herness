import { readFileSync, writeFileSync, mkdirSync, renameSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import path from 'node:path';
import { protectSecret, unprotectSecret, validateToken } from './credentials.mjs';
import { Tracker } from './tracking.mjs';
export function jiraSite(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw Error('Enter a Jira Cloud HTTPS site URL without a path or credentials');
  return url.origin;
}
export class JiraVault {
  constructor(file, options = {}) { this.file = file; this.protect = options.protect || protectSecret; this.unprotect = options.unprotect || unprotectSecret; }
  read() { try { return JSON.parse(readFileSync(this.file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw Error('Cannot read Jira connection settings'); } }
  list() { return Object.values(this.read()).map(({ protected: _secret, ...metadata }) => metadata); }
  get(id) { const row = this.read()[id]; if (!row) throw Error('Jira connection not found'); try { return { ...row, auth: JSON.parse(this.unprotect(row.protected)) }; } catch { throw Error('Cannot open protected Jira credentials from this desktop account. Unlock the credential store or re-enter the connection'); } }
  normalize(p) {
    const site = jiraSite(p.site); const projectKey = (p.projectKey || '').trim().toUpperCase();
    if (projectKey && !/^[A-Z][A-Z0-9_]{0,99}$/.test(projectKey)) throw Error('Invalid Jira project key');
    const intervalSeconds = Number(p.intervalSeconds || 300);
    if (!Number.isInteger(intervalSeconds) || intervalSeconds < 60 || intervalSeconds > 86400) throw Error('Auto-sync interval must be 60–86400 seconds');
    const name = String(p.name || new URL(site).hostname).trim();
    if (!name || name.length > 100 || /[\x00-\x1f]/.test(name)) throw Error('Invalid Jira connection name');
    return { site, projectKey, name, autoSync: p.autoSync !== false, intervalSeconds };
  }
  async locked(fn) {
    mkdirSync(path.dirname(this.file), { recursive: true }); const lock = this.file + '.lock'; let fd;
    for (let attempt = 0; attempt < 150; attempt++) {
      try { fd = openSync(lock, 'wx'); writeFileSync(fd, String(process.pid)); break; }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try { const pid = Number(readFileSync(lock, 'utf8')); if (pid > 0) process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') { try { unlinkSync(lock); } catch {} } }
        await pause(100);
      }
    }
    if (fd === undefined) throw Error('Jira credential storage is busy; retry shortly');
    try { return await fn(); } finally { closeSync(fd); unlinkSync(lock); }
  }
  persist(values) {
    const temp = this.file + '.' + randomUUID() + '.tmp'; writeFileSync(temp, JSON.stringify(values), { mode: 0o600 }); renameSync(temp, this.file);
  }
  async save(p) {
    const metadata = this.normalize(p);
    return this.locked(() => {
      const rows = this.read(); const old = p.id ? this.get(p.id) : Object.values(rows).find(row => row.site === metadata.site);
      if (old && old.site !== metadata.site) throw Error('Create a new connection when changing the Jira site');
      const previous = old?.auth || (old ? this.get(old.id).auth : {});
      const auth = { ...(previous.type === p.auth?.type ? previous : {}), ...p.auth };
      if (auth.type === 'oauth' && (auth.clientId !== previous.clientId || auth.clientSecret !== previous.clientSecret)) for (const field of ['accessToken', 'refreshToken', 'expiresAt', 'cloudId']) delete auth[field];
      if (auth.type === 'api') {
        validateToken(auth.token); if (typeof auth.email !== 'string' || !/^[^\s:@]+@[^\s:@]+$/.test(auth.email)) throw Error('Enter the Jira account email');
        if (auth.cloudId && !/^[a-zA-Z0-9-]{1,100}$/.test(auth.cloudId)) throw Error('Invalid Jira Cloud ID');
      } else if (auth.type === 'oauth') { validateToken(auth.clientId); validateToken(auth.clientSecret); }
      else throw Error('Choose API token or OAuth');
      const id = old?.id || randomUUID(); rows[id] = { ...metadata, id, authType: auth.type, cloudId: auth.cloudId || null, protected: this.protect(JSON.stringify(auth)) };
      this.persist(rows); const { protected: _secret, ...publicRow } = rows[id]; return publicRow;
    });
  }
  async updateAuth(id, update) {
    return this.locked(async () => {
      const rows = this.read(); const current = this.get(id); const auth = await update(current.auth);
      rows[id] = { ...rows[id], protected: this.protect(JSON.stringify(auth)) }; this.persist(rows); return auth;
    });
  }
}
function adfText(value, depth = 0) {
  if (depth > 12) return ''; if (typeof value === 'string') return value.slice(0, 12000);
  if (!value || typeof value !== 'object') return '';
  const text = value.text || (value.content || []).map(item => adfText(item, depth + 1)).join('');
  return (text + (['paragraph', 'heading', 'listItem', 'hardBreak'].includes(value.type) ? '\n' : '')).slice(0, 12000);
}
const stage = category => category === 'done' ? 'done' : category === 'indeterminate' ? 'doing' : 'backlog';
export class JiraService {
  constructor(store, vault, options = {}) { this.store = store; this.vault = vault; this.fetch = options.fetchImpl || fetch; }
  async connect(p) { const site = await this.vault.save(p); return this.store.put('jiraSites', site.id, site); }
  async context(id) {
    const row = this.vault.get(id); let auth = row.auth;
    if (auth.type === 'oauth' && (!auth.accessToken || auth.expiresAt < Date.now() + 60000)) {
      const { refreshOAuth } = await import('./jira-oauth-core.mjs');
      auth = await this.vault.updateAuth(id, value => value.accessToken && value.expiresAt > Date.now() + 60000 ? value : refreshOAuth(value, this.fetch));
    }
    const api = auth.cloudId ? 'https://api.atlassian.com/ex/jira/' + encodeURIComponent(auth.cloudId) : row.site;
    const authorization = auth.type === 'oauth' ? 'Bearer ' + validateToken(auth.accessToken) : 'Basic ' + Buffer.from(auth.email + ':' + validateToken(auth.token)).toString('base64');
    return { row, api, authorization };
  }
  async request(context, route, method = 'GET', body) {
    const response = await this.fetch(context.api + '/rest/api/3/' + route, { method, redirect: 'error', headers: { Accept: 'application/json', Authorization: context.authorization, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw Error('Jira request failed (HTTP ' + response.status + '). Check access, permissions and required fields.');
    if (response.status === 204) return {};
    const raw = await response.text(); if (raw.length > 5 * 1024 * 1024) throw Error('Jira response is too large');
    try { return JSON.parse(raw); } catch { throw Error('Unexpected Jira response format'); }
  }
  cache(context, issue) {
    if (!/^\d{1,32}$/.test(String(issue.id)) || !/^[A-Z][A-Z0-9_]*-\d+$/.test(issue.key)) throw Error('Invalid Jira issue identity');
    const fields = issue.fields || {};
    const row = { id: context.row.id + ':' + issue.id, site: context.row.id, issueId: String(issue.id), key: issue.key, title: String(fields.summary || issue.key).slice(0, 500), description: adfText(fields.description), status: String(fields.status?.name || 'Unknown').slice(0, 100), category: fields.status?.statusCategory?.key || 'new', assignee: String(fields.assignee?.displayName || '').slice(0, 150), priority: String(fields.priority?.name || '').slice(0, 100), remoteUpdated: fields.updated || null, url: context.row.site + '/browse/' + issue.key, fetchedAt: new Date().toISOString() };
    this.store.put('jiraIssues', row.id, row); this.apply(row); return row;
  }
  apply(issue) {
    this.store.write(() => {
      for (const task of this.store.list('tasks').filter(task => task.jira?.site === issue.site && task.jira?.issueId === issue.issueId)) {
        const mapped = stage(issue.category); const patch = { jira: { ...task.jira, ...issue, syncPending: false } };
        if (task.stage === task.jira.mappedStage || task.jira.syncPending) patch.stage = mapped;
        patch.jira.mappedStage = patch.stage || task.jira.mappedStage;
        this.store.update('tasks', task.id, patch);
      }
    });
  }
  async search(p) {
    const context = await this.context(p.site);
    const jql = p.jql?.trim() || (context.row.projectKey ? 'project = ' + JSON.stringify(context.row.projectKey) + ' ORDER BY updated DESC' : '');
    if (!jql || jql.length > 4000) throw Error('Enter a Jira project key or JQL query');
    const pages = Math.min(3, Math.max(1, Math.trunc(Number(p.maxPages) || 3))); const issues = [], seen = new Set(), cursors = new Set(); let nextPageToken; let partial = false;
    for (let page = 0; page < pages; page++) {
      const result = await this.request(context, 'search/jql', 'POST', { jql, maxResults: 100, fields: ['summary', 'description', 'status', 'assignee', 'priority', 'updated'], ...(nextPageToken ? { nextPageToken } : {}) });
      if (!Array.isArray(result.issues)) throw Error('Unexpected Jira search response');
      for (const issue of result.issues) if (!seen.has(String(issue.id))) { seen.add(String(issue.id)); issues.push(this.cache(context, issue)); }
      nextPageToken = result.nextPageToken;
      partial = Boolean(nextPageToken && result.isLast !== true);
      if (!partial) break;
      if (cursors.has(nextPageToken)) break;
      cursors.add(nextPageToken);
    }
    this.store.update('jiraSites', p.site, { fetchedAt: new Date().toISOString(), error: null, partial });
    return { issues, partial };
  }
  async importIssues(p) {
    const project = this.store.get('projects', p.project);
    if (project.archived || project.removing) throw Error('Repository is archived or closing');
    this.vault.get(p.site);
    if (!Array.isArray(p.issues) || !p.issues.length || p.issues.length > 100) throw Error('Select 1–100 Jira issues');
    return this.store.write(() => p.issues.map(id => {
      const issue = this.store.get('jiraIssues', id); if (issue.site !== p.site) throw Error('Jira issue belongs to another connection');
      const existing = this.store.list('tasks').find(task => task.project === p.project && task.jira?.site === issue.site && task.jira?.issueId === issue.issueId);
      if (existing) return existing;
      const task = new Tracker(this.store).createTask({ project: p.project, title: issue.key + ' ' + issue.title, description: issue.url + '\n\n' + issue.description });
      return this.store.update('tasks', task.id, { stage: stage(issue.category), jira: { ...issue, mappedStage: stage(issue.category) } });
    }));
  }
  async transitions(p) {
    const task = this.store.get('tasks', p.task); if (!task.jira) throw Error('This task is not linked to Jira');
    const context = await this.context(task.jira.site);
    const result = await this.request(context, 'issue/' + encodeURIComponent(task.jira.issueId) + '/transitions?expand=transitions.fields');
    return (result.transitions || []).map(item => ({ id: String(item.id), name: item.name, to: item.to?.name || item.name, requiredFields: Object.entries(item.fields || {}).filter(([_key, field]) => field.required && !field.hasDefaultValue && field.defaultValue === undefined).map(([key, field]) => field.name || key) }));
  }
  async transition(p) {
    const task = this.store.get('tasks', p.task);
    if (task.jira?.syncPending) throw Error('Jira accepted the previous change. Refresh its status before another transition.');
    const choices = await this.transitions(p);
    const choice = choices.find(item => item.id === p.transition); if (!choice) throw Error('This Jira transition is no longer available');
    if (choice.requiredFields.length) throw Error('This transition requires additional fields. Open Jira to complete it.');
    const context = await this.context(task.jira.site);
    await this.request(context, 'issue/' + encodeURIComponent(task.jira.issueId) + '/transitions', 'POST', { transition: { id: choice.id } });
    for (const linked of this.store.list('tasks').filter(item => item.jira?.site === task.jira.site && item.jira?.issueId === task.jira.issueId)) this.store.update('tasks', linked.id, { jira: { ...linked.jira, syncPending: true } });
    try { this.cache(context, await this.request(context, 'issue/' + encodeURIComponent(task.jira.issueId) + '?fields=summary,description,status,assignee,priority,updated')); return { changed: true, refreshPending: false }; }
    catch { return { changed: true, refreshPending: true, warning: 'Jira accepted the transition. Refresh to confirm the latest status; do not repeat the transition.' }; }
  }
  async syncLinked(p = {}) {
    const sites = this.store.list('jiraSites').filter(site => p.site ? site.id === p.site : site.autoSync && (!site.lastSyncAttempt || Date.now() - Date.parse(site.lastSyncAttempt) >= site.intervalSeconds * 1000));
    const results = [];
    for (const site of sites) {
      const claimed = this.store.write(() => {
        const current = this.store.get('jiraSites', site.id);
        if (!p.site && current.lastSyncAttempt && Date.now() - Date.parse(current.lastSyncAttempt) < current.intervalSeconds * 1000) return false;
        this.store.update('jiraSites', site.id, { lastSyncAttempt: new Date().toISOString() }); return true;
      });
      if (!claimed) continue;
      try {
        const ids = [...new Set(this.store.list('tasks').filter(task => task.jira?.site === site.id).map(task => task.jira.issueId))];
        const cursor = (site.syncCursor || 0) % Math.max(1, ids.length); const selected = ids.slice(cursor, cursor + 100);
        if (selected.length) await this.search({ site: site.id, jql: 'id in (' + selected.map(id => { if (!/^\d+$/.test(id)) throw Error('Invalid linked issue ID'); return id; }).join(',') + ')', maxPages: 1 });
        this.store.update('jiraSites', site.id, { lastSyncAt: new Date().toISOString(), syncCursor: cursor + selected.length >= ids.length ? 0 : cursor + selected.length, error: null });
        results.push({ site: site.id, synced: selected.length });
      } catch { this.store.update('jiraSites', site.id, { lastSyncAt: new Date().toISOString(), error: 'Jira auto-sync failed. Check the connection and refresh manually.' }); results.push({ site: site.id, error: true }); }
    }
    return results;
  }
}

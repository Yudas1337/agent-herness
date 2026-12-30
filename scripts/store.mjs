import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const tables = new Set(['projects', 'workers', 'tasks', 'decisions', 'events', 'usage', 'repos', 'groups', 'jiraSites', 'jiraIssues', 'sessionHistory', 'messages', 'providerMetrics']);
const tracked = new Set(['workers', 'tasks', 'decisions']);
const publicFields = ['name', 'provider', 'role', 'coordinator', 'status', 'observed', 'title', 'phase', 'next', 'report', 'summary', 'priority', 'category', 'stage', 'question', 'answer', 'error'];

export class DeskStore {
  constructor(file) {
    this.file = file;
    mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
    for (const name of tables) this.db.exec(`CREATE TABLE IF NOT EXISTS ${name} (id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
    this.db.exec("CREATE INDEX IF NOT EXISTS desk_events_time ON events(json_extract(data, '$.at')); CREATE INDEX IF NOT EXISTS desk_events_worker ON events(json_extract(data, '$.workerId'), json_extract(data, '$.at'));");
    this.db.exec('CREATE TABLE IF NOT EXISTS desk_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.write(() => {
      if (this.db.prepare("SELECT value FROM desk_meta WHERE key='history-v1'").get()) return;
      for (const table of tracked) for (const row of this.list(table)) {
        this.record(table, row, null, row.created);
        if (table === 'tasks' && row.status !== 'backlog' && row.status !== 'queued') this.record(table, row, { status: 'queued' }, row.completedAt || row.updated);
        if (table === 'workers') this.appendEvent({ type: 'worker.launch', entityType: 'workers', entityId: row.id, workerId: row.id, projectId: row.project, at: row.created, fields: { provider: row.provider } });
        if (table === 'decisions' && row.status !== 'pending') this.record(table, row, { status: 'pending' }, row.updated);
      }
      this.db.prepare('INSERT INTO desk_meta VALUES (?, ?)').run('history-v1', new Date().toISOString());
    });
  }
  write(fn) {
    const owns = !this.db.isTransaction;
    if (owns) this.db.exec('BEGIN IMMEDIATE');
    try { const value = fn(); if (owns) this.db.exec('COMMIT'); return value; }
    catch (e) { if (owns) this.db.exec('ROLLBACK'); throw e; }
  }
  table(name) { if (!tables.has(name)) throw Error('Unknown table'); return name; }
  add(table, data) {
    const value = { ...data, id: randomUUID(), created: new Date().toISOString(), updated: new Date().toISOString() };
    return this.write(() => {
      this.db.prepare(`INSERT INTO ${this.table(table)} VALUES (?, ?)`).run(value.id, JSON.stringify(value));
      this.record(table, value, null); return value;
    });
  }
  get(table, id) {
    const row = this.db.prepare(`SELECT data FROM ${this.table(table)} WHERE id=?`).get(id);
    if (!row) throw Error(`${table}: ID tidak ditemukan`);
    return JSON.parse(row.data);
  }
  list(table) { return this.db.prepare(`SELECT data FROM ${this.table(table)} ORDER BY rowid`).all().map(row => JSON.parse(row.data)); }
  remove(table, id) { return this.db.prepare(`DELETE FROM ${this.table(table)} WHERE id=?`).run(id); }
  update(table, id, patch) {
    return this.write(() => {
      const old = this.get(table, id);
      const value = { ...old, ...patch, id, updated: new Date().toISOString() };
      if (table === 'tasks' && patch.status === 'completed' && old.status !== 'completed') value.completedAt = value.updated;
      this.db.prepare(`UPDATE ${this.table(table)} SET data=? WHERE id=?`).run(JSON.stringify(value), id);
      this.record(table, value, old); return value;
    });
  }
  put(table, id, data) {
    const value = { ...data, id, updated: new Date().toISOString() };
    this.db.prepare(`INSERT INTO ${this.table(table)} VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data`).run(id, JSON.stringify(value));
    return value;
  }
  appendEvent(event) {
    const value = { ...event, id: randomUUID(), at: event.at || new Date().toISOString(), fields: event.fields || {} };
    this.db.prepare('INSERT INTO events VALUES (?, ?)').run(value.id, JSON.stringify(value)); return value;
  }
  record(table, value, old, at) {
    if (!tracked.has(table)) return;
    const fields = Object.fromEntries(publicFields.filter(key => value[key] !== undefined && (!old || JSON.stringify(old[key]) !== JSON.stringify(value[key]))).map(key => [key, typeof value[key] === 'string' ? value[key].slice(0, 12000) : value[key]]));
    if (old && !Object.keys(fields).length) return;
    const prefix = { workers: 'worker', tasks: 'task', decisions: 'decision' }[table];
    const type = !old ? (table === 'workers' ? 'worker.registered' : `${prefix}.created`) : fields.report !== undefined ? 'worker.report' : table === 'decisions' && fields.status && ['resolved', 'rejected', 'error'].includes(fields.status) ? 'decision.resolved' : fields.status !== undefined || fields.observed !== undefined ? `${prefix}.status` : fields.stage !== undefined ? 'task.stage' : `${prefix}.progress`;
    const workerId = table === 'workers' ? value.id : value.worker || value.proposal?.worker || this.list('workers').find(w => w.terminal && w.terminal === value.to)?.id;
    this.appendEvent({ type, entityType: table, entityId: value.id, workerId, projectId: value.project || (workerId ? this.list('workers').find(w => w.id === workerId)?.project : undefined), at: at || value.updated, fields });
  }
  history({ worker, limit = 200 } = {}) {
    const count = Math.min(1000, Math.max(1, Math.trunc(Number(limit) || 200)));
    const query = worker ? "SELECT data FROM events WHERE json_extract(data, '$.workerId')=? ORDER BY json_extract(data, '$.at') DESC, rowid DESC LIMIT ?" : "SELECT data FROM events ORDER BY json_extract(data, '$.at') DESC, rowid DESC LIMIT ?";
    return this.db.prepare(query).all(...(worker ? [worker, count] : [count])).map(row => JSON.parse(row.data));
  }
  eventsSince(time) { return this.db.prepare("SELECT data FROM events WHERE json_extract(data, '$.at')>=? ORDER BY json_extract(data, '$.at')").all(time).map(row => JSON.parse(row.data)); }
  claimDecision(id) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = this.get('decisions', id);
      if (value.status !== 'pending') throw Error('Decision already claimed; must be pending');
      const result = this.update('decisions', id, { status: 'resolving' });
      this.db.exec('COMMIT'); return result;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  finishDecision(id, status, answer) { return this.update('decisions', id, { status, answer }); }
  updateTaskIf(id, expected, patch) {
    return this.write(() => {
      const old = this.get('tasks', id);
      if (old.status !== expected) return null;
      return this.update('tasks', id, patch);
    });
  }
  claimTask(id) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const task = this.get('tasks', id);
      const active = this.list('tasks').filter(t => ['assigned', 'sending', 'awaiting_submit', 'running'].includes(t.status));
      if (task.status !== 'queued' || active.length >= 2 || active.some(t => t.worker === task.worker)) throw Error('Antrean masih menunggu slot');
      const value = this.update('tasks', id, { status: 'sending' });
      this.db.exec('COMMIT'); return value;
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  snapshot() {
    return { ...Object.fromEntries([...tables].filter(name => !['events', 'jiraIssues', 'sessionHistory'].includes(name)).map(name => [name, name === 'projects' ? this.list(name).filter(project => !project.archived) : name === 'groups' ? this.list(name).map((group,index)=>({group,index})).sort((a,b)=>(a.group.order??a.index)-(b.group.order??b.index)).map(row=>row.group) : name === 'workers' ? [...this.list(name), ...this.list('sessionHistory')] : this.list(name)])), events: this.history({ limit: 300 }).reverse(), trackingSince: this.db.prepare("SELECT value FROM desk_meta WHERE key='history-v1'").get()?.value };
  }
  close() { this.db.close(); }
}

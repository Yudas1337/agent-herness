import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const tables = new Set(['projects', 'workers', 'tasks', 'decisions']);

export class DeskStore {
  constructor(file) {
    mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
    for (const name of tables) this.db.exec(`CREATE TABLE IF NOT EXISTS ${name} (id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
  }
  table(name) { if (!tables.has(name)) throw Error('Unknown table'); return name; }
  add(table, data) {
    const value = { ...data, id: randomUUID(), created: new Date().toISOString(), updated: new Date().toISOString() };
    this.db.prepare(`INSERT INTO ${this.table(table)} VALUES (?, ?)`).run(value.id, JSON.stringify(value));
    return value;
  }
  get(table, id) {
    const row = this.db.prepare(`SELECT data FROM ${this.table(table)} WHERE id=?`).get(id);
    if (!row) throw Error(`${table}: ID tidak ditemukan`);
    return JSON.parse(row.data);
  }
  list(table) { return this.db.prepare(`SELECT data FROM ${this.table(table)} ORDER BY rowid`).all().map(row => JSON.parse(row.data)); }
  update(table, id, patch) {
    const value = { ...this.get(table, id), ...patch, id, updated: new Date().toISOString() };
    this.db.prepare(`UPDATE ${this.table(table)} SET data=? WHERE id=?`).run(JSON.stringify(value), id);
    return value;
  }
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
    const old = this.get('tasks', id);
    if (old.status !== expected) return null;
    const value = { ...old, ...patch, id, updated: new Date().toISOString() };
    const changed = this.db.prepare("UPDATE tasks SET data=? WHERE id=? AND json_extract(data, '$.status')=?").run(JSON.stringify(value), id, expected).changes;
    return changed ? value : null;
  }
  claimTask(id) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const task = this.get('tasks', id);
      const active = this.list('tasks').filter(t => ['assigned', 'sending', 'running'].includes(t.status));
      if (task.status !== 'queued' || active.length >= 2 || active.some(t => t.worker === task.worker)) throw Error('Antrean masih menunggu slot');
      const value = this.update('tasks', id, { status: 'sending' });
      this.db.exec('COMMIT'); return value;
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  snapshot() { return Object.fromEntries([...tables].map(name => [name, this.list(name)])); }
  close() { this.db.close(); }
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DeskStore } from '../scripts/store.mjs';
import { assignConnection } from '../scripts/connection-profiles.mjs';
test('account profiles bind per repository without moving other repositories or exposing credentials', () => {
  const store = new DeskStore(path.join(mkdtempSync(path.join(os.tmpdir(), 'desk-bind-')), 'state.sqlite'));
  try {
    const a = store.add('projects', { name: 'A' }), b = store.add('projects', { name: 'B' });
    const credentials = { list: () => [{ host: 'gitlab.com', profile: 'personal' }, { host: 'gitlab.com', profile: 'work' }] };
    assignConnection(store, credentials, { project: a.id, host: 'gitlab.com', profile: 'personal' });
    assignConnection(store, credentials, { project: b.id, host: 'gitlab.com', profile: 'work' });
    assert.equal(store.get('projects', a.id).accountProfiles['gitlab.com'], 'personal');
    assert.equal(store.get('projects', b.id).accountProfiles['gitlab.com'], 'work');
    assert.throws(() => assignConnection(store, credentials, { project: a.id, host: 'other.invalid', profile: 'work' }), /not found/);
    assert.equal(store.get('projects', a.id).accountProfiles['gitlab.com'], 'personal');
    assert.doesNotMatch(JSON.stringify(store.snapshot()), /token|protected/);
  } finally { store.close(); }
});

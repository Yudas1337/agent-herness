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

test('bulk account assignment is atomic, invalidates every selected cache and preserves other selections', () => {
  const store=new DeskStore(':memory:');
  try {
    const a=store.add('projects',{name:'A',accountProfiles:{'github.com':'personal'}}),b=store.add('projects',{name:'B'}),c=store.add('projects',{name:'C'});
    for(const project of [a,b,c])store.put('repos',project.id,{stale:false});
    const credentials={list:()=>[{host:'gitlab.com',profile:'work'}]};
    assert.throws(()=>assignConnection(store,credentials,{projects:[a.id,'missing'],host:'gitlab.com',profile:'work'}));
    assert.equal(store.get('projects',a.id).accountProfiles['gitlab.com'],undefined);
    assert.equal(store.get('repos',a.id).stale,false);
    assignConnection(store,credentials,{projects:[a.id,b.id],host:'gitlab.com',profile:'work'});
    for(const project of [a,b]){assert.equal(store.get('projects',project.id).accountProfiles['gitlab.com'],'work');assert.equal(store.get('repos',project.id).stale,true);}
    assert.equal(store.get('projects',a.id).accountProfiles['github.com'],'personal');
    assert.equal(store.get('projects',c.id).accountProfiles,undefined);assert.equal(store.get('repos',c.id).stale,false);
    for(const projects of [[],[a.id,a.id],[''],null])assert.throws(()=>assignConnection(store,credentials,{projects,host:'gitlab.com',profile:'work'}));
    assert.throws(()=>assignConnection(store,credentials,{project:a.id,projects:[b.id],host:'gitlab.com',profile:'work'}));
  }finally{store.close();}
});

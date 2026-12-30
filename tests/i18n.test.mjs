import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translate, normalizeLocale, formatDate, messages } from '../config/mods/desk/i18n-core.js';
import {sessionTabName} from '../scripts/ui-language.mjs';
test('English is the default and only English/Indonesian locale choices are accepted', () => {
  assert.equal(normalizeLocale(undefined), 'en'); assert.equal(normalizeLocale('fr'), 'en');
  assert.equal(normalizeLocale('id'), 'id');
  assert.equal(translate('Ringkasan'), 'Summary');
  assert.equal(translate('Ringkasan', 'id'), 'Ringkasan');
  assert.equal(translate('7 HARI'), '7 DAYS');
  assert.equal(translate('3 keputusan · 2 agent menunggu'), '3 decisions · 2 agents waiting');
});
test('translations preserve dynamic values and leave unknown user content intact', () => {
  const custom = 'My project / ringkasan x <script> & $1';
  assert.equal(translate(custom), custom);
  assert.equal(translate('Jawaban: ' + custom), 'Answer: ' + custom);
  assert.equal(translate('Jawaban: ' + custom, 'id'), 'Jawaban: ' + custom);
  for (const [id, en] of Object.entries(messages)) {
    assert.ok(id.length); assert.ok(en.length);
    assert.deepEqual((id.match(/\{\d+\}/g) || []).sort(), (en.match(/\{\d+\}/g) || []).sort());
  }
});
test('dates use the selected language while preserving Jakarta boundaries', () => {
  assert.equal(formatDate('2026-12-29T18:05:00Z', 'en', true), '30 Dec 01:05');
  assert.equal(formatDate('2026-12-29T18:05:00Z', 'id', true), '30 Des 01:05');
  assert.equal(formatDate('invalid', 'en'), '—');
});

test('new settings and account menu labels use English by default', () => {
 assert.equal(translate('BAHASA','en'),'LANGUAGE');assert.equal(translate('BAHASA','id'),'BAHASA');
 for(const key of ['PENGATURAN','TAMPILAN','Hapus repo dari Explorer','SIMPAN & GUNAKAN'])assert.notEqual(translate(key,'en'),key);
});

test('coordinator roles and standalone Save labels follow the selected language',()=>{
  assert.equal(sessionTabName('coordinator','en'),'Coordinator');assert.equal(sessionTabName('coordinator','id'),'Koordinator');
  for(const [source,english]of [['Koordinator','Coordinator'],['KOORDINATOR','COORDINATOR'],['SIMPAN','SAVE'],['ATUR KOORDINATOR','ASSIGN COORDINATOR']]){
    assert.equal(translate(source,'en'),english);assert.equal(translate(source,'id'),source);
  }
});

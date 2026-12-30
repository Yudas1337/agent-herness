import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environment } from '../scripts/environment.mjs';
test('native core profile defaults do not redirect provider login to the Default user', () => {
  const expected = environment();
  const before = process.env.USERPROFILE;
  process.env.USERPROFILE = 'C:\\Users\\Default';
  try {
    const env = environment();
    assert.equal(env.USERPROFILE, expected.USERPROFILE);
    assert.equal(env.CODEX_HOME, expected.CODEX_HOME);
    assert.equal(env.HC_SESSION, 'agent-desk');
  } finally { if (before === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = before; }
});

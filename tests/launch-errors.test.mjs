import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLaunchFailure } from '../scripts/launch-errors.mjs';

test('inaccessible Windows core pipe gets an actionable message without exposing the raw stack', () => {
  const error = new Error(JSON.stringify({ error: { kind: 'unavailable', message: 'the Windows core exists but this process cannot access its pipe: Access is denied. (os error 5)', hint: 'run in an elevated terminal' } }));
  const message = formatLaunchFailure(error);
  assert.match(message, /sesi Windows berbeda/);
  assert.match(message, /launcher/i);
  assert.doesNotMatch(message, /elevated|at file:|os error|\{"error"/);
  assert.equal(formatLaunchFailure(new Error('Disk penuh')), 'Disk penuh');
});

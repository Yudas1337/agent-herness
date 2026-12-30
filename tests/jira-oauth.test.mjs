import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorizationURL, exchangeCode, refreshOAuth, validateCallback, REDIRECT_URI } from '../scripts/jira-oauth-core.mjs';
test('Jira OAuth uses the fixed issuer and validates the callback state', () => {
  const auth = { clientId: 'fixture-client', clientSecret: 'fixture-client-secret' };
  const url = new URL(authorizationURL(auth, 'fixture-state'));
  assert.equal(url.origin, 'https://auth.atlassian.com'); assert.equal(url.searchParams.get('redirect_uri'), REDIRECT_URI);
  assert.ok(url.searchParams.get('scope').includes('offline_access')); assert.doesNotMatch(url.href, /fixture-client-secret/);
  assert.equal(validateCallback(REDIRECT_URI + '?state=fixture-state&code=fixture-code', 'fixture-state'), 'fixture-code');
  assert.throws(() => validateCallback(REDIRECT_URI + '?state=wrong&code=x', 'fixture-state'));
  assert.throws(() => validateCallback('http://evil.invalid/jira/callback?state=fixture-state&code=x', 'fixture-state'));
});
test('code exchange binds the token to the requested site and refresh rotates credentials', async () => {
  const calls = []; const auth = { type: 'oauth', clientId: 'fixture-client', clientSecret: 'fixture-client-secret' };
  const fake = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(String(url).endsWith('accessible-resources') ? [{ id: 'cloud-id', url: 'https://demo.atlassian.net', scopes: ['read:jira-work', 'write:jira-work'] }] : { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600 }));
  };
  const linked = await exchangeCode(auth, 'fixture-code', 'https://demo.atlassian.net', fake);
  assert.equal(linked.cloudId, 'cloud-id'); assert.equal(linked.refreshToken, 'fixture-refresh');
  assert.ok(calls.every(call => call.options.redirect === 'error'));
  assert.equal(JSON.parse(calls[0].options.body).client_secret, 'fixture-client-secret');
  const next = await refreshOAuth(linked, async () => new Response(JSON.stringify({ access_token: 'new-access', refresh_token: 'rotated-refresh', expires_in: 3600 })));
  assert.equal(next.refreshToken, 'rotated-refresh');
  await assert.rejects(exchangeCode(auth, 'fixture-code', 'https://other.atlassian.net', fake), /site/i);
});

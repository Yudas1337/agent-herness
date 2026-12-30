import { validateToken } from './credentials.mjs';
export const REDIRECT_URI = 'http://127.0.0.1:38149/jira/callback';
export function authorizationURL(auth, state) {
  const url = new URL('https://auth.atlassian.com/authorize');
  url.search = new URLSearchParams({ audience: 'api.atlassian.com', client_id: validateToken(auth.clientId), scope: 'read:jira-work write:jira-work offline_access', redirect_uri: REDIRECT_URI, state, response_type: 'code', prompt: 'consent' }).toString();
  return url.href;
}
export function validateCallback(raw, state) {
  const url = new URL(raw), redirect = new URL(REDIRECT_URI);
  if (url.origin !== redirect.origin || url.pathname !== redirect.pathname || url.searchParams.get('state') !== state) throw Error('Invalid OAuth callback state');
  if (url.searchParams.has('error')) throw Error('Jira authorization was declined');
  const code = url.searchParams.get('code'); if (!code || code.length > 8000 || /[\x00-\x20]/.test(code)) throw Error('Missing OAuth authorization code');
  return code;
}
async function json(fetchImpl, url, options) {
  const response = await fetchImpl(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error('Jira OAuth request failed (HTTP ' + response.status + ')');
  try { return await response.json(); } catch { throw Error('Unexpected Jira OAuth response'); }
}
async function token(auth, values, fetchImpl) {
  return json(fetchImpl, 'https://auth.atlassian.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ client_id: validateToken(auth.clientId), client_secret: validateToken(auth.clientSecret), ...values }) });
}
function credentials(auth, result) {
  const expires = Number(result.expires_in || 3600);
  if (!Number.isFinite(expires) || expires <= 0 || expires > 365 * 86400) throw Error('Invalid Jira OAuth expiry');
  return { ...auth, accessToken: validateToken(result.access_token), refreshToken: result.refresh_token ? validateToken(result.refresh_token) : auth.refreshToken, expiresAt: Date.now() + expires * 1000 };
}
export async function exchangeCode(auth, code, site, fetchImpl = fetch) {
  const next = credentials(auth, await token(auth, { grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI }, fetchImpl));
  const resources = await json(fetchImpl, 'https://api.atlassian.com/oauth/token/accessible-resources', { headers: { Authorization: 'Bearer ' + next.accessToken, Accept: 'application/json' } });
  const resource = Array.isArray(resources) && resources.find(resource => { try { return new URL(resource.url).origin === new URL(site).origin && resource.scopes?.includes('read:jira-work'); } catch { return false; } });
  if (!resource || !/^[a-zA-Z0-9-]{1,100}$/.test(resource.id)) throw Error('The requested Jira site was not authorized');
  return { ...next, cloudId: resource.id };
}
export async function refreshOAuth(auth, fetchImpl = fetch) {
  if (!auth.refreshToken) throw Error('Sign in to Jira in the browser first');
  return credentials(auth, await token(auth, { grant_type: 'refresh_token', refresh_token: validateToken(auth.refreshToken) }, fetchImpl));
}

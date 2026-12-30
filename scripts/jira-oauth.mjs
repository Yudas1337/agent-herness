import { stateDir } from './environment.mjs';
import { openBrowser } from './platform.mjs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { root, environment } from './environment.mjs';
import { JiraVault } from './jira.mjs';
import { REDIRECT_URI, authorizationURL, validateCallback, exchangeCode } from './jira-oauth-core.mjs';
const idOK = id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id);
const jobFile = id => { if (!idOK(id)) throw Error('Invalid Jira connection'); return path.join(stateDir, 'jira-oauth-' + id + '.json'); };
function state(id, value) { const file = jobFile(id); mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.' + process.pid + '.tmp'; writeFileSync(tmp, JSON.stringify({ ...value, at: new Date().toISOString() })); renameSync(tmp, file); }
export function oauthStatus(id) {
  try {
    const result = JSON.parse(readFileSync(jobFile(id), 'utf8'));
    if (result.status === 'pending' && Date.now() - Date.parse(result.at) > 11 * 60000) return { status: 'error', message: 'Jira browser sign-in expired; try again' };
    return result;
  } catch (e) { if (e.code === 'ENOENT') return { status: 'idle' }; throw Error('Cannot read Jira sign-in status'); }
}
export function startOAuth(id) {
  const vault = new JiraVault(path.join(stateDir, 'jira-connections.json')); const row = vault.get(id);
  if (row.auth.type !== 'oauth') throw Error('This connection uses an API token');
  const current = oauthStatus(id);
  if (current.status === 'pending') return current;
  state(id, { status: 'pending', message: 'Opening the Jira sign-in browser' });
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve', id], { cwd: root, env: environment(), detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => state(id, { status: 'error', message: 'Could not start Jira browser sign-in' })); child.unref();
  return { status: 'pending', message: 'Complete Jira sign-in in the browser' };
}
async function serve(id) {
  const vault = new JiraVault(path.join(stateDir, 'jira-connections.json')); const row = vault.get(id);
  const nonce = randomBytes(32).toString('hex'); let working = false;
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'text/plain; charset=utf-8'); response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'GET' || request.headers.host !== '127.0.0.1:38149' || !request.url?.startsWith('/jira/callback?') || working) { response.writeHead(400); response.end('Invalid callback'); return; }
    let code;
    const callback = new URL('http://' + request.headers.host + request.url);
    if (callback.searchParams.get('state') === nonce && callback.searchParams.has('error')) {
      state(id, { status: 'error', message: 'Jira authorization was declined; you can retry' });
      clearTimeout(timer); response.end('Authorization declined. You can return to Agent Desk and retry.'); server.close(); return;
    }
    try { code = validateCallback('http://' + request.headers.host + request.url, nonce); }
    catch { response.writeHead(400); response.end('Authorization was declined or the callback is invalid. You can retry from Agent Desk.'); return; }
    working = true; clearTimeout(timer);
    try {
      const auth = await exchangeCode(row.auth, code, row.site);
      await vault.updateAuth(id, latest => {
        if (latest.clientId !== row.auth.clientId || latest.clientSecret !== row.auth.clientSecret) throw Error('Jira OAuth settings changed during sign-in');
        return auth;
      });
      state(id, { status: 'success', message: 'Jira sign-in completed' }); response.end('Jira connected. You can close this tab and return to Agent Desk.');
    } catch { state(id, { status: 'error', message: 'Jira sign-in failed. Check the app settings, site access and callback URL.' }); response.writeHead(400); response.end('Jira sign-in failed. Return to Agent Desk and check the connection settings.'); }
    finally { clearTimeout(timer); server.close(); }
  });
  const timer = setTimeout(() => { state(id, { status: 'error', message: 'Jira browser sign-in expired; try again' }); server.close(); }, 10 * 60000);
  server.on('error', () => { clearTimeout(timer); state(id, { status: 'error', message: 'Cannot open the local OAuth callback port 38149. Close another sign-in flow and retry.' }); });
  server.listen(38149, '127.0.0.1', async () => {
    state(id, { status: 'pending', message: 'Complete Jira sign-in in the browser' });
    try { await openBrowser(authorizationURL(row.auth, nonce)); }
    catch { clearTimeout(timer); server.close(); state(id, { status: 'error', message: 'Could not open the sign-in browser' }); }
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === '--serve' && idOK(process.argv[3])) serve(process.argv[3]).catch(() => state(process.argv[3], { status: 'error', message: 'Jira browser sign-in could not start' }));

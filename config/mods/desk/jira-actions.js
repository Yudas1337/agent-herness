import { InputState } from 'gpui-base';
import { props, shared, setShared, checking, appHome, exec, writeTextFile, closeOverlay } from 'herdr';
import { data, openScreen } from './ui.js';
import { t } from './i18n.js';
export function initJira(view, cx) {
  if (!['jira', 'jira-connect', 'jira-transition'].includes(props()?.screen || props()?.mode)) return;
  const site = (data().jiraSites || []).find(site => site.id === props()?.site) || (props()?.mode !== 'jira-connect' ? data().jiraSites?.[0] : null);
  view.jiraSite = site?.id || ''; view.jiraSelected = new Set(); view.jiraAuthType = site?.authType || 'api'; view.jiraAutoSync = site?.autoSync !== false;
  const input = (value, placeholder) => { const state = InputState.new({ value: value || '', placeholder: t(placeholder) }); state.on('change', (_e, cx) => cx.notify()); return state; };
  view.jiraName = input(site?.name, 'Nama koneksi'); view.jiraURL = input(site?.site, 'https://your-site.atlassian.net');
  view.jiraKey = input(site?.projectKey, 'Misalnya: PROJ'); view.jiraEmail = input('', 'Email akun Jira');
  view.jiraClientId = input('', 'Client ID'); view.jiraSecret = input('', 'Client secret'); view.jiraSecret.set_masked(true);
  view.jiraCloudId = input(site?.cloudId, 'Cloud ID · opsional'); view.jiraInterval = input(String(site?.intervalSeconds || 300), '300');
  view.jiraQuery = input('', 'JQL opsional · kosongkan untuk project key tersimpan'); view.jiraQuery.on('submit', (_e, cx) => loadJira(view, cx));
  if (checking()) return;
  if (props()?.screen === 'jira') {
    if (site && !props()?.authPending) loadJira(view, cx);
    view.jiraAuthWaiting = Boolean(site?.authType === 'oauth');
    cx.timer.every(2000, cx => { if (view.jiraAuthWaiting) pollOAuth(view, cx); });
  }
  if (props()?.mode === 'jira-transition') loadTransitions(view, cx);
}
export function loadJira(view, cx) {
  if (checking() || view.busy || !view.jiraSite) return;
  const site = view.jiraSite, sequence = view.jiraSequence = (view.jiraSequence || 0) + 1;
  view.jiraLoading = true; view.jiraError = ''; view.jiraSelected.clear();
  cx.spawn(async cx => {
    try {
      const result = await view.call('jira-search', { site, jql: view.jiraQuery.value() });
      if (sequence === view.jiraSequence) view.jiraResults = result;
    } catch (e) { if (sequence === view.jiraSequence) { view.jiraError = e.message; if (view.jiraResults) view.jiraResults.stale = true; } }
    finally { if (sequence === view.jiraSequence) view.jiraLoading = false; cx.notify(); }
  }); cx.notify();
}
export function importJira(view, cx) {
  if (checking() || view.busy || view.jiraLoading || !view.jiraSelected.size || !view.project) return;
  const payload = { site: view.jiraSite, project: view.project, issues: [...view.jiraSelected] };
  view.busy = true; view.jiraError = '';
  cx.spawn(async cx => {
    try { await view.call('jira-import', payload); setShared('desk.snapshot', await view.call('snapshot')); view.jiraSelected.clear(); view.jiraNotice = 'Tiket terhubung ke task lokal.'; }
    catch (e) { view.jiraError = e.message; }
    finally { view.busy = false; cx.notify(); }
  }); cx.notify();
}
export function connectJira(view, cx) {
  if (checking() || view.busy) return;
  const supplied = (key, value) => value ? { [key]: value } : {};
  const auth = view.jiraAuthType === 'api' ? { type: 'api', ...supplied('email', view.jiraEmail.value().trim()), ...supplied('token', view.tokenInput.value()), cloudId: view.jiraCloudId.value().trim() || null }
    : { type: 'oauth', ...supplied('clientId', view.jiraClientId.value().trim()), ...supplied('clientSecret', view.jiraSecret.value()) };
  const payload = { id: props()?.site, name: view.jiraName.value(), site: view.jiraURL.value().trim(), projectKey: view.jiraKey.value(), autoSync: view.jiraAutoSync, intervalSeconds: Number(view.jiraInterval.value()), auth };
  const file = appHome() + '/data/pending-connection-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '.json';
  view.pendingConnection = file; view.busy = true; view.error = '';
  cx.spawn(async cx => {
    try {
      await writeTextFile(file, JSON.stringify(payload), null); view.tokenInput.set_value(''); view.jiraSecret.set_value('');
      const result = await exec('node', [appHome() + '/../scripts/desk.mjs', 'jira-connect', '@' + file], { timeout: 60000 });
      if (result.code !== 0) { let message = 'Jira connection could not be saved'; try { message = JSON.parse(result.stderr).error || message; } catch {} throw Error(message); }
      const site = JSON.parse(result.stdout); setShared('desk.snapshot', await view.call('snapshot'));
      if (site.authType === 'oauth') await view.call('jira-oauth-start', { site: site.id });
      closeOverlay(props().overlay); openScreen('jira', { site: site.id, authPending: site.authType === 'oauth' });
    } catch (e) { view.error = e.message; }
    finally {
      try { await writeTextFile(file, '', JSON.stringify(payload)); } catch {}
      try { await exec('node', [appHome() + '/../scripts/desk.mjs', 'discard-connection', JSON.stringify({ file })], { timeout: 5000 }); } catch {}
      view.pendingConnection = null; view.busy = false; cx.notify();
    }
  }); cx.notify();
}
export function startOAuth(view, cx) {
  if (checking() || view.busy || !view.jiraSite) return;
  const site = view.jiraSite; view.jiraError = '';
  cx.spawn(async cx => {
    try { view.jiraAuthState = await view.call('jira-oauth-start', { site }); view.jiraAuthWaiting = true; }
    catch (e) { view.jiraError = e.message; }
    cx.notify();
  });
}
function pollOAuth(view, cx) {
  if (view.jiraAuthPolling || !view.jiraSite) return;
  view.jiraAuthPolling = true; const site = view.jiraSite;
  cx.spawn(async cx => {
    try {
      const result = await view.call('jira-oauth-status', { site });
      if (site !== view.jiraSite) return;
      view.jiraAuthState = result; view.jiraAuthWaiting = result.status === 'pending';
      if (result.status === 'success') { view.jiraError = ''; loadJira(view, cx); }
    } catch (e) { view.jiraError = e.message; view.jiraAuthWaiting = false; }
    finally { view.jiraAuthPolling = false; cx.notify(); }
  });
}
function loadTransitions(view, cx) {
  view.jiraTransitionsLoading = true; view.jiraTransition = '';
  cx.spawn(async cx => {
    try { view.jiraTransitions = await view.call('jira-transitions', { task: props().task }); }
    catch (e) { view.error = e.message; }
    finally { view.jiraTransitionsLoading = false; cx.notify(); }
  });
}

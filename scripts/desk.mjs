import { stateDir, configDir } from './environment.mjs';
import { openBrowser } from './platform.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DeskStore } from './store.mjs';
import { Desk } from './workflow.mjs';
import { root, app, core, environment } from './environment.mjs';
import { Tracker } from './tracking.mjs';
import { ProjectGroups } from './groups.mjs';
import { SourceControl } from './source-control.mjs';
import { JiraVault, JiraService, jiraSite } from './jira.mjs';
import { startOAuth, oauthStatus } from './jira-oauth.mjs';
import { ArchiveDeletion } from './archive-deletion.mjs';
import { NewProjects } from './project-create.mjs';
import { WorkspaceProfiles } from './profiles.mjs';
import { AgentTeam } from './team.mjs';
import {ProviderMetrics} from './provider-metrics.mjs';
import {ResponseCenter} from './response-center.mjs';
import {ProviderPermissions} from './provider-permissions.mjs';
import {SessionRecovery} from './recovery.mjs';
import { workspaceProfile } from './environment.mjs';
import { SessionRestorer } from './restore-session.mjs';
import { setTimeout as pause } from 'node:timers/promises';
import { WorkerSessions } from './sessions.mjs';
import { summarize } from './summary.mjs';
import { assignConnection } from './connection-profiles.mjs';
import { Credentials, consumeConnectionFile, discardConnectionFile } from './credentials.mjs';
import { repositoryRemote, syncRepository } from './repository.mjs';

const [command = 'help', input = '{}'] = process.argv.slice(2);
const help = {
  'resume-startup': {}, 'resume-team': {coordinator:'own coordinator-id; restores assigned sessions and continues disconnected tasks with their existing IDs'},
  'permission-defaults': {}, 'permission-save': {codex:'ask|full-access; dashboard-only, new sessions only'},
  'response-info': {worker:'waiting worker-id; visible provider screen only'}, 'response-key': {worker:'waiting worker-id',key:'explicit native dialog key',expected:'reviewed screen version; dashboard only'},
  'profile-list': {}, 'profile-create': {name:'new workspace profile name'}, 'profile-switch': {id:'workspace profile id'},
  'profile-export': {directory:'existing export directory'}, 'profile-import': {file:'absolute profile JSON path',name:'new profile name',baseFolder:'optional existing source base folder'},
  'profile-attach': {project:'imported project-id',path:'existing local Git repository'}, 'profile-clone': {project:'imported project-id',baseFolder:'existing parent directory',url:'optional missing Git URL',profile:'optional Git account profile'},
  'profile-restore': {worker:'imported session-id',useProjectHead:'optional boolean; explicit fallback when original commit is unavailable'},
  'project-create': { mode: 'init|clone', name: 'project and new folder name', baseFolder: 'existing absolute parent folder', url: 'optional HTTPS/SSH origin; required for clone', profile: 'optional saved HTTPS profile', group: 'optional group-id' },
  snapshot: {}, tick: {}, 'add-project': { path: 'absolute git repo', name: 'project name' },
  'start-worker': { project: 'id', provider: 'claude|codex|antigravity|gemini', name: 'worker name', role: 'worker|coordinator', coordinator:'optional coordinator-id in the same sidebar group', focus: false },
  propose: { kind: 'start|dispatch', project: 'id for start', provider: 'claude|codex|antigravity|gemini for start', name: 'name for start', worker: 'id for dispatch', task: 'scope' },
  ask: { question: 'question', choices: ['A', 'B'], to: 'terminal-id (defaults HC_TERMINAL_ID)' },
  answer: { id: 'decision-id', answer: 'one of the choices, or custom question text',custom:'optional boolean; free text only for question decisions' },
  dispatch: { worker: 'worker-id', task: 'scope' }, stop: { worker: 'worker-id' }, restart: { worker: 'worker-id' },
  done: { task: 'task-id', summary: 'result and checks' }, fail: { task: 'task-id', summary: 'blocker' },
  progress: { worker: 'worker-id', phase: 'build|review|ship|docs|other', next: 'next action', report: 'public progress/report' },
  'task-create': { project: 'project-id', worker: 'optional worker-id', title: 'task title', description: 'scope', priority: 'normal|today|urgent', category: 'build|review|ship|docs|other' },
  'task-move': { task: 'task-id', stage: 'backlog|ready|doing|review|done' }, 'task-queue': { task: 'task-id', worker: 'worker-id' },
  'task-info': {task:'task-id; returns the full scope and instructions'},
  'coordinator-assign': {worker:'worker-id',coordinator:'coordinator-id or null'},
  'delegate-policy': {coordinator:'coordinator-id',enabled:'boolean; dashboard-only setting',processPending:'optional explicit boolean to process existing worker proposals once'},
  'delegate-pending': {coordinator:'coordinator-id; explicitly process up to 20 existing worker proposals under Auto-delegate'},
  message: {from:'sender-id; inferred from the current terminal when omitted',to:'recipient coordinator-id',text:'public message; never authorizes execution',replyTo:'optional original message-id'},
  'message-info': {message:'message-id; read public message context'},
  'worker-detail': { worker: 'worker-id' }, summary: { days: '7|14|30' }, connections: {}, 'connection-assign': { project: 'project-id; use either project or projects', projects: ['explicit project-ids for atomic group assignment'], host: 'saved host', profile: 'account profile name or null for default' }, connect: 'Use @temporary-file only',
  'discard-connection': { file: 'temporary connection file' },
  'repo-info': { project: 'project-id' }, 'repo-sync': { project: 'optional project-id, otherwise all' },
  'open-remote': { project: 'project-id', kind: 'pr|issue', number: 'integer' },
  'group-reorder': { groups: ['all group IDs in desired order'] }, 'group-save': { id: 'optional existing group-id', name: 'group name', projects: ['project-id'] },
  'group-assign': { project: 'project-id', group: 'group-id or null to ungroup' },
  'group-remove': { id: 'group-id; only removes grouping, preserves all projects/workers' },
  'git-status': { target: { project: 'project-id OR worker: worker-id' } },
  'git-diff': { target: {}, path: 'file from status', staged: false },
  'git-stage': { target: {}, expected: 'version from git-status', paths: ['literal filename'] },
  'git-unstage': { target: {}, expected: {}, paths: [] }, 'git-commit': { target: {}, expected: {}, message: 'commit message; staged files only' },
  'git-fetch': { target: {}, expected: {}, remote: 'configured remote name' }, 'git-push': { target: {}, expected: {}, remote: 'configured remote name; never force' },
  'jira-connect': 'Use @temporary-file only', 'jira-search': { site: 'connection-id', jql: 'optional JQL; otherwise configured project key' },
  'jira-import': { site: 'connection-id', project: 'local project-id', issues: ['cached issue-id'] },
  'jira-transitions': { task: 'linked task-id' }, 'jira-transition': { task: 'linked task-id', transition: 'available transition-id' },
  'jira-auto-sync': {}, 'jira-sync': { site: 'connection-id' }, 'jira-open': { task: 'linked task-id' },
  'jira-oauth-start': { site: 'OAuth connection-id' }, 'jira-oauth-status': { site: 'OAuth connection-id' },
  'jira-browse': { issue: 'cached issue-id' },
  'archive-delete-info': { worker: 'archived worker-id' }, 'archive-delete': { worker: 'archived worker-id', session: 'boolean', history: 'boolean', folder: 'boolean', discardChanges: 'boolean', expected: 'review version', confirmName: 'exact session name' },
  'project-remove': { project: 'registered project-id; archives idle sessions, preserves files/history' },
  'worker-archive': { worker: 'registered worker-id; preserves worktree/history', stopAgent: 'optional boolean; explicitly stop a busy/login-blocked session; active tasks and live children still block' },
  'worker-context': { worker: 'worker-id; public handoff only' },
};
if (command === 'help') { console.log(JSON.stringify({ usage: 'desk COMMAND JSON or @JSON_FILE', commands: help }, null, 2)); }
else {
  let store;
  try {
    if (!Object.hasOwn(help, command)) throw Error('Command tidak dikenal. Jalankan desk help');
    const credentials = new Credentials(path.join(stateDir, 'connections.json'));
    let payload;
    if (command === 'connect') {
      if (!input.startsWith('@')) throw Error('Gunakan file koneksi sementara agar token tidak masuk argumen proses');
      payload = consumeConnectionFile(input.slice(1), path.join(configDir, 'data'), value => ({ connection: credentials.save(value) }));
    } else if (command === 'jira-connect') {
      if (!input.startsWith('@')) throw Error('Use a temporary connection file so secrets do not enter process arguments');
      payload = { file: input.slice(1) };
    } else payload = JSON.parse(input.startsWith('@') ? readFileSync(path.resolve(input.slice(1)), 'utf8').replace(/^\uFEFF/, '') : input);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('Input harus object JSON');
    store = new DeskStore(path.join(stateDir, 'desk.sqlite'));
    const desk = new Desk(store, { invoke(target, args) {
      const result = spawnSync(target === 'hc' ? core : app, args, { env: environment(), cwd: root, encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 4 * 1024 * 1024 });
      if (result.error || result.status !== 0) throw Error(result.error?.message || result.stderr.trim() || result.stdout.trim() || 'Command gagal');
      const out = result.stdout.trim();
      try { return out ? JSON.parse(out) : {}; } catch { return { output: out }; }
    }});
    const tracker = new Tracker(store);
    const responses=new ResponseCenter(store,{invoke:desk.invoke});
    const permissions=new ProviderPermissions(store);
    const recovery=new SessionRecovery(store,{invoke:desk.invoke});
    const groups = new ProjectGroups(store);
    const scm = new SourceControl(store, { credentials });
    const jira = new JiraService(store, new JiraVault(path.join(stateDir, 'jira-connections.json')));
    const sessions = new WorkerSessions(store, { invoke: desk.invoke });
    const team=new AgentTeam(store,{invoke:desk.invoke});
    const archiveDeletion = new ArchiveDeletion(store, { invoke: desk.invoke });
    const profiles = new WorkspaceProfiles(root,{current:workspaceProfile,store,desk,credentials,launch:async id=>{
      const env=environment(id),result=spawnSync(process.execPath,[path.join(root,'scripts','launch.mjs')],{env,cwd:root,encoding:'utf8',windowsHide:true,timeout:30000});
      if(result.status!==0)throw Error('Could not open the selected profile. The current window remains available.');
      const deadline=Date.now()+25000;
      while(Date.now()<deadline){if(spawnSync(app,['status'],{env,encoding:'utf8',windowsHide:true,timeout:1500}).status===0)return;await pause(150);}
      throw Error('The selected profile window is not ready. Retry from the current profile.');
    }});
    const handlers = {
      'resume-startup':()=>recovery.startup(),'resume-team':()=>recovery.team(payload),
      'permission-defaults':()=>permissions.get(),'permission-save':()=>permissions.save(payload),
      'response-info':()=>responses.inspect(payload),'response-key':()=>responses.key(payload),
      'profile-list': () => profiles.list(), 'profile-create': () => profiles.create(payload), 'profile-switch': () => profiles.activate(payload),
      'profile-export': () => profiles.export(payload), 'profile-import': () => profiles.import(payload), 'profile-attach': () => profiles.attach(payload), 'profile-clone': () => profiles.clone(payload),
      'profile-restore': () => new SessionRestorer(store,{invoke:desk.invoke}).restore(payload),
      'coordinator-assign':()=>team.assign(payload),message:()=>team.message(payload),'message-info':()=>store.get('messages',payload.message),
      'delegate-policy':()=>desk.delegatePolicy(payload),'delegate-pending':()=>desk.delegatePending(payload),
      snapshot: () => {team.recoverRelations();return {...desk.snapshot(),profile:profiles.info()};}, tick: () => {
        const result = desk.tick();
        new ProviderMetrics(store).refreshAll();
        team.pump();
        if (store.list('jiraSites').some(site => site.autoSync && (!site.lastSyncAttempt || Date.now() - Date.parse(site.lastSyncAttempt) >= site.intervalSeconds * 1000))) {
          const sync = spawn(process.execPath, [path.join(root, 'scripts', 'desk.mjs'), 'jira-auto-sync'], { env: environment(), cwd: root, detached: true, stdio: 'ignore', windowsHide: true });
          sync.on('error', () => {}); sync.unref();
        }
        return result;
      }, 'add-project': () => desk.addProject(payload), 'project-create': () => new NewProjects(store, { desk, credentials }).create(payload),
      'group-reorder': () => groups.reorder(payload), 'group-save': () => groups.save(payload), 'group-assign': () => groups.assign(payload), 'group-remove': () => groups.remove(payload),
      'git-status': () => scm.status(payload), 'git-diff': () => scm.diff(payload), 'git-stage': () => scm.stage(payload), 'git-unstage': () => scm.unstage(payload),
      'git-commit': () => scm.commit(payload), 'git-fetch': () => scm.fetch(payload), 'git-push': () => scm.push(payload),
      'archive-delete-info': () => archiveDeletion.info(payload), 'archive-delete': () => archiveDeletion.remove(payload), 'project-remove': () => sessions.removeProject(payload), 'worker-archive': () => sessions.archive(payload), 'worker-context': () => sessions.context(payload),
      'jira-connect': () => consumeConnectionFile(payload.file, path.join(configDir, 'data'), value => jira.connect(value)),
      'jira-search': () => jira.search(payload), 'jira-import': () => jira.importIssues(payload),
      'jira-transitions': () => jira.transitions(payload), 'jira-transition': () => jira.transition(payload),
      'jira-auto-sync': () => jira.syncLinked(), 'jira-sync': () => jira.syncLinked(payload),
      'jira-oauth-start': () => startOAuth(payload.site), 'jira-oauth-status': () => oauthStatus(payload.site),
      'jira-browse': async () => {
        const issue = store.get('jiraIssues', payload.issue); const site = store.get('jiraSites', issue.site);
        if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(issue.key)) throw Error('Invalid Jira issue');
        const url = jiraSite(site.site) + '/browse/' + issue.key;
        await openBrowser(url);
        return { opened: true };
      },
      'jira-open': async () => {
        const task = store.get('tasks', payload.task); if (!task.jira || !/^[A-Z][A-Z0-9_]*-\d+$/.test(task.jira.key)) throw Error('This task is not linked to Jira');
        const site = store.get('jiraSites', task.jira.site); const url = jiraSite(site.site) + '/browse/' + task.jira.key;
        await openBrowser(url);
        return { opened: true };
      },
      'start-worker': () => desk.startWorker(payload), propose: () => desk.propose(payload), ask: () => desk.ask(payload),
      answer: () => desk.answer(payload), dispatch: () => desk.dispatch(payload), stop: () => desk.stop(payload), restart: () => desk.restart(payload),
      done: () => desk.finish(payload, 'completed'), fail: () => desk.finish(payload, 'error'),
      'task-info':()=>store.get('tasks',payload.task),
      progress: () => tracker.progress(payload), 'task-create': () => tracker.createTask(payload), 'task-move': () => tracker.moveTask(payload), 'task-queue': () => desk.queueTask(payload),
      'worker-detail': () => tracker.worker(payload), summary: () => summarize({ ...store.snapshot(), events: store.eventsSince(new Date(Date.now() - 32 * 86400000).toISOString()) }, Number(payload.days || 7)),
      'connection-assign': () => assignConnection(store, credentials, payload), connections: () => credentials.list(), connect: () => payload.connection,
      'discard-connection': () => discardConnectionFile(payload.file, path.join(configDir, 'data')),
      'repo-info': () => { const p = store.get('projects', payload.project); try { return { project: p.id, remote: repositoryRemote(p.path, credentials) }; } catch (e) { return { project: p.id, error: e.message, remote: null }; } },
      'repo-sync': async () => {
        const projects = payload.project ? [store.get('projects', payload.project)] : store.list('projects').filter(project => !project.archived && !project.needsSetup);
        if(projects.some(project=>project.needsSetup))throw Error('Connect this imported project before syncing its repository.');
        const result = []; for (const p of projects) result.push(await syncRepository(store, credentials, p.id));
        return result;
      },
      'open-remote': async () => {
        if (!['pr', 'issue'].includes(payload.kind) || !Number.isSafeInteger(payload.number) || payload.number < 1) throw Error('Item repository tidak valid');
        const repo = store.get('repos', payload.project);
        const item = repo[payload.kind === 'pr' ? 'prs' : 'issues']?.find(i => i.number === payload.number);
        if (!item || !item.url?.startsWith(repo.remote.webUrl + '/')) throw Error('Item belum tersinkronisasi');
        await openBrowser(item.url);
        return { opened: true };
      },
    };
    console.log(JSON.stringify(await handlers[command]()));
  } catch (e) { console.error(JSON.stringify({ error: e.message })); process.exitCode = 1; }
  finally { store?.close(); }
}

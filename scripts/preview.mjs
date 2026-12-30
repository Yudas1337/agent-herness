// Native UI verification only. Never uses the production app home or HC_SESSION.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { root, app, core, environment } from './environment.mjs';
const base = path.join(root, '.preview');
const config = path.join(base, 'config-desktop');
const env = { ...environment(), HERDR_APP_HOME: config, HC_SESSION: 'agent-desk-ui-preview-desktop', XDG_CONFIG_HOME: path.join(base, 'config-base-desktop'), XDG_STATE_HOME: path.join(base, 'state-desktop') };
const run = (exe, args) => spawnSync(exe, args, { env, cwd: base, encoding: 'utf8', windowsHide: true, timeout: 30000 });
const [command = 'status', ...args] = process.argv.slice(2);
for (const dir of [base, config, path.join(config, 'data'), path.join(base, 'scripts'), path.join(base, 'shots')]) mkdirSync(dir, { recursive: true });

function prepare() {
  mkdirSync(path.join(config, 'mods', 'desk'), { recursive: true });
  for (const file of ['main.js', 'ui.js', 'screens.js', 'charts.js', 'tracker.js', 'themes.js', 'theme-catalog.js', 'theme-settings.js', 'i18n-core.js', 'i18n.js', 'groups.js', 'source-control.js', 'jira.js', 'jira-actions.js', 'sessions.js', 'navigation.js', 'browser-url.js', 'connections.js', 'provider-colors.js', 'provider-icons.js', 'visual-settings.js', 'visual.js', 'archive-dates.js', 'project-drag.js', 'group-tree.js', 'provider-catalog.js', 'project-fields.js', 'project-create.js', 'agent-projects.js', 'agent-project-picker.js', 'mod.json']) copyFileSync(path.join(root, 'config', 'mods', 'desk', file), path.join(config, 'mods', 'desk', file));
  mkdirSync(path.join(config, 'mods', 'desk', 'icons'), { recursive: true });
  for (const file of readdirSync(path.join(root, 'config', 'mods', 'desk', 'icons'))) copyFileSync(path.join(root, 'config', 'mods', 'desk', 'icons', file), path.join(config, 'mods', 'desk', 'icons', file));
  mkdirSync(path.join(config, 'themes'), { recursive: true });
  for (const f of readdirSync(path.join(root, 'config', 'themes')).filter(f => f.startsWith('agent-desk-'))) copyFileSync(path.join(root, 'config', 'themes', f), path.join(config, 'themes', f));
  const screenFile = path.join(config, 'mods', 'desk', 'screens.js');
  const mainFile = path.join(config, 'mods', 'desk', 'main.js');
  writeFileSync(mainFile, readFileSync(mainFile, 'utf8').replace("import { themesScreen, currentAppearance, switchAppearance }", "import { themesScreen, currentAppearance, switchAppearance, applyTheme }").replace('const command = await nextCommand();', "const command = await nextCommand(); if (command === 'previewlight') await applyTheme('paper'); if (command === 'previewdark') await applyTheme('charcoal-lime'); if (command === 'previewen') setLocale('en'); if (command === 'previewid') setLocale('id');"));
  writeFileSync(screenFile, readFileSync(screenFile, 'utf8').replaceAll("t('RINGKASAN')", "t('RINGKASAN') + ' · DEMO'"));
  writeFileSync(mainFile, readFileSync(mainFile, 'utf8').replace("this.gitAuthType = 'pat';", "this.gitAuthType = props()?.demoPassword ? 'password' : 'pat';").replace("this.gitMessage.on('change'", "this.gitMessage.set_value('[DEMO] Update login validation'); this.gitMessage.on('change'"));
  const scmFile = path.join(config, 'mods', 'desk', 'source-control.js');
  writeFileSync(scmFile, readFileSync(scmFile, 'utf8').replace('const snapshot = data(); const state = view.gitData;', "const snapshot = data(); const state = view.gitData; if (state && !view.gitDiff) view.gitDiff={path:'src/demo.ts',staged:true,text:'diff --git a/src/demo.ts b/src/demo.ts\\n@@ -1 +1 @@\\n-return input;\\n+return validate(input);\\n// DEMO — not a real project diff'};"));
  const jiraActionFile = path.join(config, 'mods', 'desk', 'jira-actions.js');
  writeFileSync(jiraActionFile, readFileSync(jiraActionFile, 'utf8').replace("view.jiraAuthType = site?.authType || 'api';", "view.jiraAuthType = props()?.demoOAuth ? 'oauth' : site?.authType || 'api';"));
  mkdirSync(path.join(config, 'layouts'), { recursive: true });
  const layout = JSON.parse(readFileSync(path.join(root, 'config', 'layouts', 'agent-desk.json'), 'utf8'));
  layout.children.unshift({ id: 'verification-banner', type: 'block', size: { px: 23 }, content: { mod: 'preview-driver' } });
  writeFileSync(path.join(config, 'layouts', 'agent-desk.json'), JSON.stringify(layout));
  copyFileSync(path.join(root, 'config', 'layouts', 'agent-desk.svg'), path.join(config, 'layouts', 'agent-desk.svg'));
  writeFileSync(path.join(config, 'settings.json'), JSON.stringify({ appearance: 'dark', telemetry: false, updates: 'off' }));
  writeFileSync(path.join(config, 'shared.json'), JSON.stringify({ layout: 'agent-desk', 'frame.welcomed': 'skipped', 'desk.rightView': 'worker', 'desk.selectedWorker': 'ui-claude' }));
  const driver = path.join(config, 'mods', 'preview-driver'); mkdirSync(driver, { recursive: true });
  writeFileSync(path.join(driver, 'mod.json'), '{"place":"none"}');
  writeFileSync(path.join(driver, 'main.js'), `import {View,div} from 'gpui-kit';import {nextCommand,openOverlay,setShared} from 'herdr';export default class PreviewDriver extends View{init(p,cx){cx.spawn(async cx=>{for(;;){const c=await nextCommand();if(c==='newtask')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'new-task',project:'ui-project'}});if(c==='connect')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'connect'}});if(c==='history')setShared('desk.workerTab','history');if(c==='detail')setShared('desk.workerTab','detail');cx.notify();}});}render(){return div().size_full().px(12).bg('#f4c34f').text_color('#201800').text_size(10).child('UI PREVIEW — DEMO DATA, NOT REAL AGENT WORK OR ACTUAL BILLS');}}`);
  const now = new Date();
  const at = (back, hour = 3) => { const d = new Date(now.getTime() - back * 86400000); d.setUTCHours(hour, 0, 0, 0); return d.toISOString(); };
  const workers = [{ id: 'ui-claude', name: 'UI Backend Claude', provider: 'claude', role: 'worker', project: 'ui-project', terminal: 'fixture1', cwd: base, observed: 'idle', phase: 'build', next: '[DEMO] Waiting for a task', report: '[DEMO] Example public report for layout verification. Not model output.', created: at(5) }, { id: 'ui-codex', name: 'UI Frontend Codex', provider: 'codex', role: 'worker', project: 'ui-project', terminal: 'fixture2', cwd: base, observed: 'working', phase: 'review', next: '[DEMO] Checking the interface', created: at(3) }];
  const tasks = Array.from({ length: 11 }, (_, i) => ({ id: 'ui-task-' + i, title: '[DEMO] ' + ['Login form', 'User list', 'API documentation', 'Access tests', 'Review changes'][i % 5], description: 'Fixture for checking Kanban cards and stages; never sent to an agent.', project: 'ui-project', worker: workers[i % 2].id, status: i < 5 ? 'completed' : i < 7 ? 'running' : 'backlog', stage: ['done', 'doing', 'backlog', 'ready', 'review'][i % 5], category: ['build', 'review', 'docs'][i % 3], priority: ['normal', 'today', 'urgent'][i % 3], created: at(i % 7), updated: at(Math.max(0, i % 7 - 1)) }));
  const decisions = [{ id: 'ui-question', kind: 'proposal', question: '[DEMO] Start a worker for the login feature?', detail: 'Approval card fixture; does not start a model.', status: 'pending', choices: ['approve', 'reject'], created: at(0), proposal: { worker: 'ui-claude' } }];
  const events = []; let index = 0;
  for (let day = 6; day >= 0; day--) {
    events.push({ id: 'ui-e-' + index++, type: 'worker.launch', workerId: 'ui-claude', at: at(day), fields: { provider: 'claude' } });
    events.push({ id: 'ui-e-' + index++, type: 'usage.delta', workerId: 'ui-claude', at: at(day), fields: { provider: 'claude', costUSD: [0.3, 1.2, 0.6, 0.9, 1.5, 0.4, 0.8][day] } });
    events.push({ id: 'ui-e-' + index++, type: 'worker.status', workerId: 'ui-claude', at: at(day), fields: { observed: day % 2 ? 'working' : 'blocked' } });
  }
  for (const t of tasks.filter(t => t.status === 'completed')) events.push({ id: 'ui-e-' + index++, type: 'task.status', entityId: t.id, workerId: t.worker, at: t.updated, fields: { status: 'completed', summary: '[DEMO] Example task result' } });
  events.push({ id: 'ui-report', type: 'worker.report', workerId: 'ui-claude', at: at(0), fields: { report: workers[0].report, next: workers[0].next } });
  const repos = [{ id: 'ui-project', project: 'ui-project', remote: { host: 'github.com', repoPath: 'fixture/ui', provider: 'github' }, fetchedAt: at(0), prs: [{ number: 12, title: '[DEMO] Refactor login components', author: 'fixture', reviewers: ['reviewer-uji'], labels: ['UI fixture'], provider: 'github', host: 'github.com', repo: 'fixture/ui', updated: at(0), draft: false, url: 'https://example.invalid' }], issues: [{ number: 8, title: '[DEMO] Fix form validation', author: 'fixture', reviewers: [], labels: ['bug'], provider: 'gitlab', host: 'gitlab.com', repo: 'fixture/ui', updated: at(1), url: 'https://example.invalid' }] }];
  const fixture = { projects: [{ id: 'ui-project', name: 'DEMO REPO', path: base }], workers, tasks, decisions, events, repos, usage: [{ provider: 'claude' }], trackingSince: at(6) };
  fixture.groups = [{ id: 'ui-airpay', name: 'Airpay (Demo)' }, { id: 'ui-side', name: 'Side projects (Demo)' }];
  fixture.projects[0] = { ...fixture.projects[0], name: 'adminpanel-be', group: 'ui-airpay' };
  fixture.projects.push({ id: 'ui-auth', name: 'auth-service', path: path.join(base, 'auth-service'), group: 'ui-airpay' });
  fixture.workers[1].project = 'ui-auth'; fixture.workers[1].name = 'UI Auth Codex';
  for (const task of fixture.tasks) task.project = fixture.workers.find(worker => worker.id === task.worker).project;
  fixture.jiraSites = [{ id: 'ui-jira', name: 'Jira Demo', site: 'https://example.atlassian.net', projectKey: 'DEMO', authType: 'api', autoSync: true, intervalSeconds: 300, lastSyncAt: at(0) }];
  const jiraIssue = { id: 'ui-jira:10042', site: 'ui-jira', issueId: '10042', key: 'DEMO-42', title: '[DEMO] Access tests', description: 'Example Jira issue for UI verification. No live Jira account is used.', status: 'To Do', category: 'new', assignee: 'Demo user', priority: 'High', remoteUpdated: at(0), url: 'https://example.atlassian.net/browse/DEMO-42' };
  fixture.workers.push({id:'ui-archived',name:'[DEMO] Archived worker',provider:'gemini',project:'ui-project',archived:true,created:at(5),archivedAt:at(1),cwd:'C:/Demo/worktrees/archived'});
  fixture.tasks[8].jira = { ...jiraIssue, mappedStage: 'ready' };
  const driverFile = path.join(driver, 'main.js');
  writeFileSync(driverFile, readFileSync(driverFile, 'utf8').replace('const c=await nextCommand();', "const c=await nextCommand();if(c==='antigravity')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'worker'}});if(c==='agenttask')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'task',worker:'ui-claude'}});if(c==='agentgroup')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'worker',group:'ui-airpay'}});if(c==='agentcontext')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'worker',project:'ui-project'}});if(c==='newproject')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'project-new'}});if(c==='grouptree')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'group',group:'ui-side'}});if(c==='groupedit')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'group',group:'ui-airpay'}});if(c==='projectgroup')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'project-group',project:'ui-project'}});if(c==='collapsegroup')setShared('desk.collapsedGroups',{'ui-airpay':true});if(c==='expandgroup')setShared('desk.collapsedGroups',{});"));
  writeFileSync(driverFile, readFileSync(driverFile, 'utf8').replace('const c=await nextCommand();', "const c=await nextCommand();if(c==='deletearchive')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'archive-delete',worker:'ui-archived'}});if(c==='visual')openOverlay({mod:'desk',kind:'dialog',width:600,height:400,props:{mode:'visual'}});if(c==='removeproject')openOverlay({mod:'desk',kind:'dialog',width:620,height:520,props:{mode:'project-remove',project:'ui-project'}});if(c==='settingsmenu')openOverlay({mod:'desk',kind:'popup',width:290,height:330,props:{mode:'toolbar-menu',menu:'settings'}});if(c==='passwordconnection')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'connect',provider:'gitlab',host:'gitlab.example.invalid',demoPassword:true}});if(c==='connections')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'connect',provider:'gitlab',host:'gitlab.com'}});if(c==='appearance')openOverlay({mod:'desk',kind:'popup',width:290,height:330,props:{mode:'toolbar-menu',menu:'appearance'}});if(c==='codemenu')openOverlay({mod:'desk',kind:'popup',width:290,height:330,props:{mode:'toolbar-menu',menu:'code'}});if(c==='sessionarchive')openOverlay({mod:'desk',kind:'dialog',width:620,height:520,props:{mode:'session-archive',worker:'ui-claude'}});if(c==='archives')openOverlay({mod:'desk',kind:'dialog',width:620,height:520,props:{mode:'archived-workers'}});if(c==='jiraconnect')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'jira-connect'}});if(c==='jiraoauth')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'jira-connect',demoOAuth:true}});if(c==='jiratransition')openOverlay({mod:'desk',kind:'dialog',width:620,height:620,props:{mode:'jira-transition',task:'ui-task-8'}});"));
  writeFileSync(path.join(base, 'fixture.json'), JSON.stringify(fixture));
  const helper = `import{readFileSync}from'node:fs';import{summarize}from ${JSON.stringify(pathToFileURL(path.join(root, 'scripts', 'summary.mjs')).href)};const data=JSON.parse(readFileSync(${JSON.stringify(path.join(base, 'fixture.json'))},'utf8'));const cmd=process.argv[2];const p=JSON.parse(process.argv[3]||'{}');if(cmd==='snapshot')console.log(JSON.stringify(data));else if(cmd==='summary')console.log(JSON.stringify(summarize(data,Number(p.days||7))));else if(cmd==='worker-detail'){const w=data.workers.find(w=>w.id===p.worker);console.log(JSON.stringify({worker:w,history:data.events.filter(e=>e.workerId===p.worker).reverse(),tasks:data.tasks.filter(t=>t.worker===p.worker),git:{branch:'fixture/ui-test',head:'UI-TEST',status:'',diff:'',commits:'UI-TEST Example commit display'}}));}else{console.error(JSON.stringify({error:'UI preview mode; real actions are disabled.'}));process.exitCode=1;}`;
  writeFileSync(path.join(base, 'scripts', 'desk.mjs'), helper);
  const helperFile = path.join(base, 'scripts', 'desk.mjs');
  const gitStatus = { cwd: 'C:/Demo/worktrees/backend', branch: 'feature/demo', head: 'DEMO', version: { head: 'DEMO', branch: 'feature/demo', index: 'DEMO', network: 'DEMO' }, remotes: [{ name: 'origin', url: 'https://example.invalid/demo.git', pushUrls: ['https://example.invalid/demo.git'] }], upstream: { remote: 'origin', ref: 'refs/heads/feature/demo', name: 'origin/feature/demo' }, ahead: 1, behind: 0, stagedCount: 1, fileCount: 2, files: [{ path: 'src/demo.ts', code: 'M ', staged: true }, { path: 'README.md', code: ' M', unstaged: true }] };
  writeFileSync(helperFile, readFileSync(helperFile, 'utf8').replace("if(cmd==='snapshot')", `if(cmd==='archive-delete-info')console.log(JSON.stringify({worker:{id:'ui-archived',name:'[DEMO] Archived worker'},folder:{path:'C:/Demo/worktrees/archived',exists:true,dirty:true},version:'DEMO'}));else if(cmd==='connections')console.log(JSON.stringify([{host:'gitlab.com',profile:'personal',provider:'gitlab'},{host:'gitlab.com',profile:'work',provider:'gitlab'}]));else if(cmd==='git-status')console.log(JSON.stringify({...${JSON.stringify(gitStatus)},target:p.target}));else if(cmd==='jira-search')console.log(JSON.stringify({issues:[${JSON.stringify(jiraIssue)}],partial:false}));else if(cmd==='jira-transitions')console.log(JSON.stringify([{id:'31',name:'Start work',to:'In progress',requiredFields:[]},{id:'41',name:'Finish',to:'Done',requiredFields:[]},{id:'51',name:'Request details',to:'Review',requiredFields:['Resolution reason']} ]));else if(cmd==='snapshot')`));
}

if (command === 'up') {
  prepare();
  const r = run(core, ['server', 'start']); if (r.status !== 0) throw Error(r.stderr);
  const p = spawn(app, [], { env, cwd: base, detached: true, windowsHide: false, stdio: 'ignore' }); p.unref();
  let ready = false;
  for (let i = 0; i < 60; i++) { await pause(150); if (run(app, ['status']).status === 0) { ready = true; break; } }
  if (!ready) throw Error('Preview app did not start');
  console.log('Isolated native UI preview ready: ' + config);
} else if (command === 'sync') { prepare(); console.log('Preview source synchronized'); }
else if (command === 'down') { console.log(run(app, ['do', 'window.close']).stdout); console.log(run(core, ['server', 'stop']).stdout); }
else {
  const r = run(app, command === 'shot' ? ['shot', path.join(base, 'shots', args[0] || 'preview.png')] : command === 'do' ? ['do', ...args] : ['status']);
  process.stdout.write(r.stdout); process.stderr.write(r.stderr); process.exitCode = r.status ?? 1;
}

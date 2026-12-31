import {decisionCard,initDecisionInputs} from './decisions.js';
import { PROVIDERS, providerName } from './provider-catalog.js';
import { initNewProject, newProjectForm } from './project-create.js';
import { connectionTarget } from './connections.js';
import { initApiClient, apiClient, openApiClient } from './api-client.js';
import { initAgentPicker, agentProjectPicker } from './agent-project-picker.js';
import { selectedAgentProject } from './agent-projects.js';
import { initProfiles, profileForm } from './profiles.js';
import { focusedWorker, revealWorker, revealIndex } from './explorer-selection.js';
import { workerTabs, pinWorkerTab, closeWorkerTab } from './worker-tabs.js';
import { workerBranches } from './worker-tree.js';
import { workerBranch } from './worker-card.js';
import { initTeam, teamForm } from './team-ui.js';
import {coordinatorsForProject} from './team-options.js';
import {boardResourcesCard} from './board-resources-card.js';
import {openResponses,responseForm} from './response-center.js';
import {permissionForm} from './permission-settings.js';
import { t, locale, setLocale } from './i18n.js';
import { View, div } from 'gpui-kit';
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea, ScrollHandle } from 'gpui-base';
import { agents, terminals, spaces, focused, theme, run, shared, setShared, setAgentOrder, exec, checking, appHome, props, openOverlay, closeOverlay, pickFolder, notify, window, setWindowTitle, nextCommand, writeTextFile, readTextFile } from 'herdr';
import { C, STATUS, TASK_STATUS, PHASE, navItems, data, small, tag, button, openForm, openScreen, selectWorker, overlayFrame } from './ui.js';
import { inboxScreen, remoteScreen, kanbanScreen, summaryScreen, extraForm } from './screens.js';
import { themesScreen, currentAppearance, switchAppearance } from './themes.js';
import { workerPanel } from './tracker.js';
import { sidebar, groupForm } from './groups.js';
import { sourceControlScreen } from './source-control.js';
import { jiraScreen, jiraForm } from './jira.js';
import * as jiraActions from './jira-actions.js';
import { toolbar, toolbarMenu, browserForm } from './navigation.js';
import { startProjectDrag } from './project-drag.js';
import { providerIcon } from './provider-icons.js';
import { initVisual, visualForm } from './visual.js';
import { sessionForm } from './sessions.js';

const statusNames = STATUS;
const taskNames = TASK_STATUS;
const snapshot = data;
const colorFor = status => status === 'blocked' || status === 'error' ? C.orange : status === 'working' ? C.lime : status === 'done' ? C.cyan : C.muted;
const providerColor = provider => provider === 'claude' ? C.purple : provider === 'gemini' ? C.orange : C.cyan;
const label = small;
const badge = tag;
const btn = button;
const open = openForm;
const showWorker = selectWorker;

function liveWorkers(data) {
  const live = new Map(agents().map(a => [a.address, a]));
  const ts = new Map(terminals().map(t => [t.address, t]));
  return data.workers.filter(w => !w.archived).map(w => {
    const a = live.get(w.terminal);
    const terminal = ts.get(w.terminal);
    const status = a?.status || w.observed || (w.status === 'error' ? 'error' : terminal?.program?.shell ? 'offline' : terminal?.state === 'live' ? 'unreported' : 'offline');
    return { ...w, live: a, terminalInfo: terminal, status, selected: Boolean(w.terminal && (focused()?.terminal === w.terminal || focused()?.agent === w.terminal)) || Boolean(w.needsRestore && shared('desk.selectedWorker') === w.id) };
  });
}

export default class Desk extends View {
  init(_props, cx) {
    this.busy = false; this.error = ''; this.section = 'all';
    if(props()?.mode==='permissions'&&!checking())cx.spawn(async cx=>{try{this.permissionMode=(await this.call('permission-defaults')).codex;}catch(error){this.error=error.message;}cx.notify();});
    initDecisionInputs(this,snapshot());
    this.period = 7; this.projectFilter = ''; this.inboxFilter = 'pending';
    this.priority = 'normal'; this.category = 'build'; this.assignedWorker = '';
    this.connectionProvider = props()?.provider || 'github';
    this.provider = 'claude'; this.role = props()?.role || 'worker';
    this.project = props()?.project || snapshot().projects[0]?.id || '';
    initProfiles(this, cx);
    initTeam(this,cx);this.coordinator=null;
    if(props()?.part === 'side')this.sidebarScroll=ScrollHandle.new();
    initAgentPicker(this, snapshot());
    initNewProject(this, cx);
    const group = (snapshot().groups || []).find(group => group.id === props()?.group);
    this.name = InputState.new({ placeholder: t(props()?.mode === 'archive-delete' ? 'Ketik nama sesi persis seperti di atas' : props()?.mode === 'group' ? 'Nama grup, misalnya Airpay' : 'Misalnya: backend, frontend, dokumentasi'), value: props()?.mode === 'group' ? group?.name || '' : props()?.title || (this.role === 'coordinator' ? t('Koordinator') : '') });
    this.task = TextareaState.new({ placeholder: t('Tulis tugas dan hasil yang diharapkan…'), rows: 4, value: props()?.description || '' });
    this.searchInput = InputState.new({ placeholder: t('Cari judul, repo, nomor, atau penulis…') });
    this.hostInput = InputState.new({ placeholder: 'github.com / gitlab.com', value: props()?.host || (this.connectionProvider === 'gitlab' ? 'gitlab.com' : 'github.com') });
    this.gitAuthType = 'pat'; this.usernameInput = InputState.new({ placeholder: 'GitLab username' });
    this.usernameInput.on('change', (_event, cx) => cx.notify());
    this.profileInput = InputState.new({ placeholder: 'personal / work', value: 'default' });
    this.profileInput.on('change', (_e, cx) => cx.notify());
    this.connectionProject = props()?.project || this.project; this.availableConnections = [];
    if (props()?.mode === 'connect' && !checking()) cx.spawn(async cx => { try { this.availableConnections = await this.call('connections'); } catch (error) { this.error = error.message; } cx.notify(); });
    this.tokenInput = InputState.new({ placeholder: 'PAT / password' }); this.tokenInput.set_masked(true);
    for (const input of [this.searchInput, this.hostInput, this.tokenInput]) input.on('change', (_e, cx) => cx.notify());
    this.name.on('change', (_e, cx) => cx.notify());
    this.task.on('change', (_e, cx) => cx.notify());
    this.gitMessage = TextareaState.new({ placeholder: t('Pesan commit…'), rows: 2 });
    this.gitMessage.on('change', (_e, cx) => cx.notify());
    const selectedWorker = snapshot().workers.find(worker => !worker.archived && worker.terminal === focused()?.terminal) || snapshot().workers.find(worker => !worker.archived && worker.id === shared('desk.selectedWorker'));
    this.gitTarget = selectedWorker?.cwd ? { worker: selectedWorker.id } : snapshot().projects[0] ? { project: snapshot().projects[0].id } : null;
    this.browserURL = InputState.new({ placeholder: 'http://localhost:5173', value: (shared('desk.previewUrls') || {})[this.project] || '' });
    this.browserURL.on('change', (_event, cx) => cx.notify());
    this.deleteChoices = {session:true,history:true,folder:true}; this.discardChanges = false;
    if(props()?.mode === 'archive-delete' && !checking()) cx.spawn(async cx => { try { this.deleteInfo = await this.call('archive-delete-info',{worker:props().worker}); } catch(error) { this.error=error.message; } cx.notify(); });
    this.archiveFrom = InputState.new({placeholder:'YYYY-MM-DD'}); this.archiveTo = InputState.new({placeholder:'YYYY-MM-DD'});
    for (const input of [this.archiveFrom,this.archiveTo]) input.on('change', (_e,cx)=>cx.notify());
    this.handle = cx.focus_handle();
    if(props()?.part === 'board')initApiClient(this,cx);
    if(props()?.mode)this.handle.focus();
    if(props()?.mode === 'toolbar-menu' && props()?.menu === 'appearance' && !checking()) cx.spawn(async cx => { try { const raw = await readTextFile(appHome() + '/data/provider-colors.json'); setShared('desk.codexColors', raw ? JSON.parse(raw).codex || 'terminal' : 'terminal'); } catch {} cx.notify(); });
    if(props()?.mode === 'visual' && !checking()) initVisual(this, cx);
    jiraActions.initJira(this, cx);
    if (props()?.screen) { this.handle.focus(); if (!checking()) { this.refresh(cx); if (props().screen === 'summary') this.loadSummary(cx); if (props().screen === 'changes') this.loadGit(cx); } }
    if (props()?.part === 'top' && !checking()) {
      setWindowTitle('Agent Desk · Claude + Codex + Antigravity + Gemini');
      if (!shared('frame.welcomed')) setShared('frame.welcomed', 'skipped');
      closeOverlay('frame-welcome');
      cx.spawn(async cx => {
        for (;;) {
          const command = await nextCommand();
          if (command === 'language-en' || command === 'desk.language-en') setLocale('en');
          if (command === 'language-id' || command === 'desk.language-id') setLocale('id');
          if (command === 'browser' || command === 'desk.browser') open('browser');
          if (command === 'api' || command === 'desk.api') openApiClient();
          if (command === 'project' || command === 'desk.project') open('project-new');
          if (command === 'profiles' || command === 'desk.profiles') open('profiles');
          if (command === 'help' || command === 'desk.help') open('help');
          if (command === 'worker' || command === 'desk.worker') open('worker');
          if (command === 'group' || command === 'desk.group') open('group');
          if (command === 'coordinator' || command === 'desk.coordinator') open('worker', { role: 'coordinator' });
          for (const page of ['inbox', 'pr', 'issue', 'kanban', 'summary', 'themes', 'changes', 'jira']) if (command === page || command === 'desk.' + page) openScreen(page);
          cx.notify();
        }
      });
    }
    if ((props()?.part === 'board'||props()?.mode==='responses') && !checking()) {
      this.refresh(cx);
      cx.timer.every(5000, cx => { if (window()?.visible !== false) this.refresh(cx); });
    }
  }
  async call(command, payload = {}) {
    // App home is <workspace>/config; use its parent for the portable tools.
    const result = await exec('node', [appHome() + '/../scripts/desk.mjs', command, JSON.stringify(payload)], { timeout: 120000 });
    if (result.code !== 0) {
      let message = result.stderr || result.stdout || 'Operasi gagal';
      try { message = JSON.parse(result.stderr || result.stdout).error || message; } catch {}
      throw Error(message);
    }
    return JSON.parse(result.stdout);
  }
  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async cx => {
      try { const next=await this.call('snapshot');initDecisionInputs(this,next);setShared('desk.snapshot',next);this.connectionError = ''; }
      catch (error) { this.connectionError = error.message; }
      finally { this.loading = false; if (props()?.part === 'board' && shared('desk.rightView') === 'worker') this.loadWorker(cx); cx.notify(); }
    });
  }
  loadSummary(cx) {
    if (checking() || this.summaryLoading) return;
    this.summaryLoading = true; const days = this.period;
    cx.spawn(async cx => {
      try { this.summaryData = await this.call('summary', { days }); this.pageError = ''; }
      catch (error) { this.pageError = error.message; }
      finally { this.summaryLoading = false; cx.notify(); if (days !== this.period) this.loadSummary(cx); }
    });
  }
  loadGit(cx) {
    if (checking() || this.busy || !this.gitTarget) return;
    const sequence = this.gitSequence = (this.gitSequence || 0) + 1;
    const target = { ...this.gitTarget }; this.gitLoading = true; this.gitError = ''; this.gitData = null; this.gitDiff = null; this.gitDiffSequence = (this.gitDiffSequence || 0) + 1;
    cx.spawn(async cx => {
      try {
        const result = await this.call('git-status', { target });
        if (sequence !== this.gitSequence) return;
        this.gitData = result;
        if (!result.remotes.some(remote => remote.name === this.gitRemote)) this.gitRemote = result.upstream?.remote && result.remotes.some(remote => remote.name === result.upstream.remote) ? result.upstream.remote : result.remotes.find(remote => remote.name === 'origin')?.name || result.remotes[0]?.name || '';
      } catch (e) { if (sequence === this.gitSequence) this.gitError = e.message; }
      finally { if (sequence === this.gitSequence) this.gitLoading = false; cx.notify(); }
    }); cx.notify();
  }
  loadGitDiff(cx, path, staged) {
    if (this.busy || !this.gitData) return;
    const sequence = this.gitDiffSequence = (this.gitDiffSequence || 0) + 1;
    const target = { ...this.gitData.target }; this.gitDiffLoading = true; this.gitDiff = null;
    cx.spawn(async cx => {
      try { const result = await this.call('git-diff', { target, path, staged }); if (sequence === this.gitDiffSequence) this.gitDiff = result; }
      catch (e) { if (sequence === this.gitDiffSequence) this.gitError = e.message; }
      finally { if (sequence === this.gitDiffSequence) this.gitDiffLoading = false; cx.notify(); }
    }); cx.notify();
  }
  gitAction(cx, command, payload) {
    if (checking() || this.busy || this.gitLoading || !this.gitData) return;
    const target = { ...this.gitData.target }, expected = { ...this.gitData.version };
    this.busy = true; this.gitError = ''; this.gitNotice = ''; this.gitDiffSequence = (this.gitDiffSequence || 0) + 1;
    cx.spawn(async cx => {
      try {
        this.gitData = await this.call(command, { ...payload, target, expected });
        this.gitDiff = null; this.gitNotice = 'Operasi Git selesai.';
        if (command === 'git-commit') this.gitMessage.set_value('');
      } catch (e) { this.gitError = e.message; try { this.gitData = await this.call('git-status', { target }); } catch {} }
      finally { this.busy = false; this.gitDiffLoading = false; cx.notify(); }
    }); cx.notify();
  }
  loadWorker(cx, force = false) {
    const id = shared('desk.selectedWorker');
    if (!id || checking() || this.workerLoading || !force && this.workerRead === id && Date.now() - (this.workerReadAt || 0) < 15000) return;
    this.workerLoading = true;
    cx.spawn(async cx => {
      try { this.workerData = await this.call('worker-detail', { worker: id }); this.workerRead = id; this.workerReadAt = Date.now(); this.workerError = ''; }
      catch (error) { this.workerError = error.message; }
      finally { this.workerLoading = false; cx.notify(); }
    });
  }
  loadJira(cx) { jiraActions.loadJira(this, cx); }
  importJira(cx) { jiraActions.importJira(this, cx); }
  connectJira(cx) { jiraActions.connectJira(this, cx); }
  startJiraOAuth(cx) { jiraActions.startOAuth(this, cx); }
  copyContext(cx, worker) {
    if (checking()) return;
    cx.spawn(async cx => {
      try { const result = await this.call('worker-context', { worker }); cx.write_to_clipboard(result.text); notify({ title: t('Handoff disalin'), body: t('Tempel ringkasan publik ke sesi Claude, Codex, Antigravity, atau Gemini tujuan.'), level: 'info' }); }
      catch (e) { notify({ title: 'Agent Desk', body: t(e.message), level: 'error' }); }
    });
  }
  connect(cx) {
    if (this.busy || checking()) return;
    const target = connectionTarget(this, snapshot());
    if (this.connectionScope === 'group' && !target) return;
    const overlay = props()?.overlay;
    this.busy = true; this.error = ''; cx.notify();
    cx.spawn(async cx => {
      const file = appHome() + '/data/pending-connection-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '.json';
      const raw = JSON.stringify({ host: this.hostInput.value().trim(), provider: this.connectionProvider, profile: this.profileInput.value().trim(), authType: this.gitAuthType, username: this.usernameInput.value().trim(), ...(this.gitAuthType === 'password' ? { password: this.tokenInput.value() } : { token: this.tokenInput.value() }) });
      this.pendingConnection = file;
      let saved = false;
      try {
        await writeTextFile(file, raw, null); this.tokenInput.set_value('');
        const r = await exec('node', [appHome() + '/../scripts/desk.mjs', 'connect', '@' + file], { timeout: 30000 });
        if (r.code !== 0) { let message = t('Koneksi belum tersimpan'); try { message = JSON.parse(r.stderr).error || message; } catch {} throw Error(message); }
        const connection = JSON.parse(r.stdout).host ? JSON.parse(r.stdout) : JSON.parse(r.stdout).connection;
        if (target) { await this.call('connection-assign', { ...target, host: connection.host, profile: connection.profile }); setShared('desk.snapshot', await this.call('snapshot')); }
        this.availableConnections = await this.call('connections');
        notify({ title: t('Koneksi tersimpan'), body: t('Buka PR atau Issue, lalu klik Refresh.'), level: 'info' });
        saved = true;
      } catch (error) { this.error = error.message; }
      finally { try { await writeTextFile(file, '', raw); } catch {} this.pendingConnection = null; this.busy = false; cx.notify(); }
      if (saved) closeOverlay(overlay);
    });
  }
  async close(cx) {
    this.sidebarScroll?.release();
    if (this.pendingConnection && !checking()) await exec('node', [appHome() + '/../scripts/desk.mjs', 'discard-connection', JSON.stringify({ file: this.pendingConnection })], { timeout: 5000 });
  }
  action(cx, command, payload, close = false) {
    if (this.busy || checking()) return;
    this.busy = true; this.error = ''; cx.notify();
    cx.spawn(async cx => {
      try {
        const result = await this.call(command, payload);
        if (result.warning) notify({ title: 'Agent Desk', body: t(result.warning), level: 'info' });
        setShared('desk.snapshot', await this.call('snapshot'));
        if (command === 'worker-archive' || command === 'project-remove' || command === 'archive-delete') {
          const next = snapshot().workers.find(worker => !worker.archived);
          if (next) selectWorker(next); else { setShared('desk.selectedWorker', null); setShared('desk.rightView', 'board'); }
        }
        if (close) closeOverlay(props().overlay);
      } catch (error) { this.error = error.message; notify({ title: 'Agent Desk', body: t(error.message), level: 'error' }); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  addProject(cx) { if (!this.busy && !checking()) openForm('project-new'); }
  addExistingProject(cx, close = false) {
    if (this.busy || checking()) return;
    const overlay = props()?.overlay;
    this.busy = true; cx.notify();
    cx.spawn(async cx => {
      try {
        const folder = await pickFolder({ prompt: t('Pilih folder proyek Git') });
        if (folder) {
          await this.call('add-project', { path: folder });
          setShared('desk.snapshot', await this.call('snapshot'));
          // Keep the dialog's async task alive until the picker and registration finish.
          if (close) closeOverlay(overlay);
        }
      } catch (error) { notify({ title: t('Proyek belum ditambahkan'), body: t(error.message), level: 'error' }); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  top() { return toolbar(this); }
  side() {
    const data = snapshot(),focus=focused(),worker=focusedWorker(data,focus),key=(focus?.terminal||focus?.agent||focus?.tab||'')+':'+(worker?.id||'');
    if(this.explorerFocus!==key){this.explorerFocus=key;if(worker)revealWorker(data,worker);}
    const request=shared('desk.revealWorker');
    if(request&&this.explorerRequest!==request.sequence){this.explorerRequest=request.sequence;const index=revealIndex(data,data.workers.find(row=>row.id===request.id));if(index!==null)this.sidebarScroll?.scroll_to_item(index);}
    const workers = liveWorkers(data);
    setAgentOrder(workers.filter(w => w.live).map(w => w.terminal));
    return sidebar(data, workers, project => v_flex().gap(4)
          .child(h_flex().px(6).py(6).gap(6).items_center().child(div().id('toggle-project-' + project.id).cursor_pointer().on_click(() => setShared('desk.expandedProject', shared('desk.expandedProject') === project.id ? null : project.id)).text_color(C.muted).child(shared('desk.expandedProject') === project.id ? '▾' : '▸')).child(div().flex_1().min_w(0).font_semibold().text_size(12).truncate().cursor_pointer().on_mouse_down('left', (event, cx) => { startProjectDrag(this, project, event); cx.stop_propagation(); }).tooltip(t('Tarik nama repo ke grup untuk memindahkan.')).on_click(() => { if(this.suppressProjectClick === project.id) { this.suppressProjectClick = null; return; } setShared('desk.expandedProject', shared('desk.expandedProject') === project.id ? null : project.id); }).child(project.name))
            .child(div().id('project-group-' + project.id).text_color(C.muted).cursor_pointer().on_click(() => open('project-group', { project: project.id })).tooltip(t('PINDAHKAN KE GRUP')).child('⋯'))
            .child(div().id('add-' + project.id).text_color(C.muted).cursor_pointer().on_click(() => open('worker', { project: project.id })).child('+')))
          .when(shared('desk.expandedProject') === project.id, el => el.children(workerBranches(workers,project.id).map(branch=>workerBranch(data,branch)))), this);
  }
  tabs() {
    const current = spaces().find(s => s.active);
    const data = snapshot(), worker = focusedWorker(data, focused());
    const focusKey = (focused()?.terminal || focused()?.agent || focused()?.tab || '')+':'+(worker?.id||'');
    if (this.tabsFocus !== focusKey) { this.tabsFocus = focusKey; if(worker)revealWorker(data, worker); }
    const tabs = workerTabs(data), selected=data.workers.find(row=>row.id===shared('desk.selectedWorker')&&row.needsRestore&&!row.archived), activeID = selected?.id || worker?.id || shared('desk.selectedWorker');
    return h_flex().size_full().px(10).gap(6).items_center().bg(C.bg).border_b_1().border_color(C.line)
      .child(h_flex().id('worker-tabs-scroll').flex_1().min_w(0).overflow_x_scrollbar().gap(4)
        .children(tabs.map(tab => h_flex().id('worker-tab-'+tab.id).px(9).py(6).gap(7).items_center().bg(tab.id===activeID?C.selected:C.panel).border_b(2).border_color(tab.id===activeID?C.lime:C.line).cursor_pointer().on_click(()=>selectWorker(tab.worker))
          .child(providerIcon(tab.worker.provider).size(14))
          .child(div().max_w(170).truncate().text_size(11).text_color(tab.id===activeID?C.text:C.muted).child(tab.worker.name))
          .child(div().id('pin-tab-'+tab.id).text_size(11).text_color(tab.pinned?C.lime:C.muted).tooltip(t(tab.pinned?'Lepas pin tab':'Pin tab')).on_click((_event,cx)=>{cx.stop_propagation();pinWorkerTab(tab.id);}).child(tab.pinned?'◆':'◇'))
          .child(div().id('close-tab-'+tab.id).text_size(14).text_color(C.muted).tooltip(t('Tutup tab · sesi tetap tersimpan')).on_click((_event,cx)=>{cx.stop_propagation();const next=closeWorkerTab(snapshot(),tab.id,activeID);if(next)selectWorker(next);}).child('×'))))
        .when(!worker,el=>el.children((current?.tabs||[]).filter(tab=>!data.workers.some(w=>!w.archived&&w.tab===tab.id&&w.space===current.id)).map(tab=>div().id('desk-tab-'+tab.id).px(12).py(7).text_size(11).bg(tab.active?C.selected:C.panel).cursor_pointer().on_click(()=>run('tab.select',{id:tab.id})).child(tab.name)))))
      .child(btn('new-agent-tab', '+', () => open('worker')))
      .child(btn('desk-files', 'Files', () => run('mod.open', { name: 'files' })))
      .child(btn('desk-changes', 'Changes', () => openScreen('changes')));
  }
  metric(title, value, detail, color) {
    return v_flex().flex_1().min_w(0).h(116).min_h(116).p(13).gap(8).bg(C.card).border_1().border_color(C.line).border_b(3).border_color(color)
      .child(label(title)).child(div().text_size(26).font_bold().text_color(color).child(String(value))).child(div().text_size(10).text_color(C.muted).child(t(detail)));
  }
  decision(q,cx) { return decisionCard(this,q,cx); }
  board(cx) {
    const data = snapshot(); const workers = liveWorkers(data);
    const pending = data.decisions.filter(q => q.status === 'pending');
    const blocked = workers.filter(w => w.status === 'blocked');
    const running = workers.filter(w => w.status === 'working');
    const section = shared('desk.section') || 'all';
    return v_flex().size_full().bg(C.bg).text_color(C.text)
      .child(h_flex().h(48).px(16).items_center().justify_between().child(v_flex().gap(3).child(div().font_bold().text_size(13).child('BOARD')).child(label(t('SEMUA WORKER · LANGSUNG')))).child(div().id('desk-refresh').text_color(C.lime).cursor_pointer().on_click((_e, cx) => this.refresh(cx)).child('↻')))
      .child(v_flex().flex_1().min_h(0).id('desk-board-scroll').overflow_y_scrollbar().p(14).gap(14)
        .when(Boolean(this.connectionError), el => el.child(div().text_color(C.orange).text_size(11).child(t(this.connectionError))))
        .child(v_flex().p(16).gap(9).bg(C.panel).border_1().border_color(C.line).border_b(3).border_color(C.lime)
          .child(div().font_semibold().text_size(21).child(pending.length + blocked.length ? t('Ada yang perlu kamu jawab') : running.length ? t('Worker sedang bekerja') : t('Ruang kendali siap')))
          .child(div().text_size(12).text_color(C.lime).child(t(`${pending.length} keputusan · ${blocked.length} agent menunggu`)))
          .child(div().text_size(11).text_color(C.muted).child(t('Satu tempat untuk mengarahkan Claude Code, Codex, Antigravity CLI, dan Gemini CLI.')))
          .child(btn('desk-coordinate', t('+ Koordinator'), () => open('worker', { role: 'coordinator' }), true)))
        .child(h_flex().h(116).min_h(116).flex_none().gap(10).items_stretch().child(this.metric(t('WORKER AKTIF'), running.length, `${workers.length} worker terdaftar`, C.lime)).child(this.metric(t('TUGAS SELESAI'), data.tasks.filter(t => t.status === 'completed').length, `${data.tasks.length} tugas tercatat`, C.cyan)))
        .child(h_flex().h(116).min_h(116).flex_none().gap(10).items_stretch().child(this.metric(t('PERLU JAWAB'), pending.length + blocked.length, t('Keputusan & izin agent'), C.orange).id('board-needs-response').cursor_pointer().hover(style=>style.bg(C.hover)).on_click(()=>openResponses(snapshot(),liveWorkers(snapshot())))).child(boardResourcesCard(data)))
        .child(h_flex().gap(6).child(btn('desk-section-all', t('Semua'), () => setShared('desk.section', 'all'), section === 'all')).child(btn('desk-section-inbox', `Inbox ${pending.length}`, () => setShared('desk.section', 'inbox'), section === 'inbox')).child(btn('desk-section-tasks', t('Tugas'), () => setShared('desk.section', 'tasks'), section === 'tasks')))
        .when(section !== 'tasks', el => el.child(v_flex().gap(9).child(label(t('01 / PERLU JAWAB')))
          .children(blocked.map(w => v_flex().p(12).gap(8).bg(C.panel).border_l(3).border_color(C.orange).child(div().text_size(12).child(t('{0} membutuhkan jawaban').replace('{0}', () => w.name))).child(div().text_size(10).text_color(C.muted).child(t('Buka terminal untuk membaca pertanyaan atau izin provider.'))).child(btn('open-blocked-' + w.id, t('Buka agent →'), () => showWorker(w)))))
          .children(pending.map(q => this.decision(q, cx)))
          .when(!pending.length && !blocked.length, el => el.child(div().p(12).bg(C.panel).text_size(11).text_color(C.muted).child(t('Inbox bersih. Keputusan dari koordinator akan muncul di sini.'))))))
        .when(section !== 'inbox', el => el.child(v_flex().gap(9).child(label(t('02 / AKTIVITAS WORKER')))
          .children(workers.map(w => {
            const task = data.tasks.filter(t => t.worker === w.id).at(-1);
            return v_flex().p(12).gap(8).bg(C.card).border_l(2).border_color(providerColor(w.provider))
              .child(h_flex().items_center().gap(8).child(div().flex_1().font_semibold().text_size(12).child(w.name)).child(badge(t(statusNames[w.status]), colorFor(w.status))))
              .child(div().text_size(11).text_color(C.muted).child(task?.title || t('Belum ada tugas. Mulai percakapan di terminal.')))
              .when(Boolean(task), el => el.child(label(t(taskNames[task.status] || task.status))))
              .when(Boolean(task?.summary), el => el.child(div().text_size(10).text_color(C.muted).child(task.summary)))
              .child(h_flex().gap(6).child(btn('open-worker-' + w.id, t('Buka →'), () => showWorker(w)))
                .when(w.role !== 'coordinator', el => el.child(btn('task-worker-' + w.id, t('+ Tugas'), () => open('task', { worker: w.id }))))
                .when(w.status === 'offline', el => el.child(btn('restart-worker-' + w.id, t('Mulai'), (_e, cx) => this.action(cx, 'restart', { worker: w.id }))))
                .child(btn('stop-worker-' + w.id, w.status === 'offline' ? t('Batal tugas') : 'Stop', (_e, cx) => this.action(cx, 'stop', { worker: w.id }))));
          }))
          .when(!workers.length, el => el.child(div().p(12).text_size(11).text_color(C.muted).child(t('Tambah koordinator untuk membagi pekerjaan, atau worker untuk mulai langsung.'))))))
        .when(section === 'inbox', el => el.child(v_flex().gap(9).child(label(t('RIWAYAT KEPUTUSAN'))).children(data.decisions.filter(q => q.status !== 'pending').slice(-8).reverse().map(q => this.decision(q, cx)))))
        .child(div().pt(10).border_t_1().border_color(C.line).text_size(10).text_color(C.muted).child(t('LOKAL · CLAUDE CODE + CODEX + GEMINI · HERDR'))));
  }
  dialog(cx) {
    if(props()?.mode==='permissions')return permissionForm(this,cx);
    if(props()?.mode==='responses')return responseForm(this,cx,snapshot(),liveWorkers(snapshot()));
    if (['worker-coordinator','agent-message','delegate-policy'].includes(props()?.mode)) return teamForm(this,cx);
    if (['profiles','profile-project','profile-restore'].includes(props()?.mode)) return profileForm(this,cx);
    if (props()?.mode === 'project-new') return newProjectForm(this, cx);
    const mode = props().mode; const data = snapshot();
    if (mode === 'visual') return visualForm(this, cx);
    if (mode === 'toolbar-menu') return toolbarMenu(this, cx);
    if (mode === 'browser') return browserForm(this, cx);
    if (mode === 'session-archive' || mode === 'archived-workers' || mode === 'project-remove' || mode === 'archive-delete') return sessionForm(this, cx);
    if (mode === 'jira-connect' || mode === 'jira-transition') return jiraForm(this, cx);
    if (mode === 'group' || mode === 'project-group') return groupForm(this, cx);
    if (['new-task', 'queue-task', 'move-task', 'connect'].includes(mode)) return extraForm(this, cx);
    const caption = text => div().pt(10).pb(5).text_size(11).text_color(C.muted).child(t(text));
    const frame = v_flex().size_full().p(22).gap(10).bg(C.panel).text_color(C.text).track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === 'escape') { if (!this.busy) closeOverlay(props().overlay); cx.stop_propagation(); } });
    if (mode === 'help') return frame.child(div().font_bold().text_size(20).child(t('Mulai dari sini')))
      .child(div().text_color(C.lime).text_size(12).child(t('Satu koordinator. Banyak worker. Kamu pegang keputusan.')))
      .child(div().pt(16).text_size(13).child(t('1. Tambahkan folder proyek Git lewat + Proyek.')))
      .child(div().text_size(13).child(t('2. Buat Koordinator, pilih Claude Code, Codex, Antigravity CLI, atau Gemini CLI.')))
      .child(div().text_size(13).child(t('3. Ketik tugas di terminal, misalnya: “Siapkan worker backend Claude dan frontend Codex untuk proyek ini.”')))
      .child(div().text_size(13).child(t('4. Baca usulan di Inbox, lalu setujui untuk menjalankannya.')))
      .child(div().text_size(13).child(t('5. Klik worker untuk melihat pekerjaan dan menjawab izin provider.')))
      .child(div().pt(15).text_color(C.muted).text_size(11).child(t('Worker memakai worktree dari commit HEAD. Perubahan lokal yang belum dikomit tidak ikut disalin. Files dan Changes membuka file serta diff di worktree yang dipilih.')))
      .child(div().text_color(C.muted).text_size(11).child(t('Login dan izin tetap dikelola Claude/Codex/Antigravity/Gemini. Dashboard tidak melakukan push, merge, atau deploy otomatis.')))
      .child(div().flex_1());
    const taskMode = mode === 'task';
    const selectedProject = selectedAgentProject(this, data);
    return frame.child(div().font_bold().text_size(19).child(taskMode ? t('Beri tugas ke worker') : t('Siapkan agent')))
      .child(div().text_size(11).text_color(C.muted).child(taskMode ? t('Tugas dicatat di board dan dikirim ke sesi worker.') : t('Pilih grup dan proyek, lalu atur provider dan peran agent.')))
      .when(!taskMode, el => el.child(v_flex().flex_none().gap(5)
        .child(caption(t('NAMA')))
        .child(Input.new(this.name).h(36).min_h(36).px(10).bg(C.bg).border_1().border_color(C.line).rounded(0).text_size(12))))
      .child(v_flex().flex_1().min_h(0).id('agent-form-scroll').overflow_y_scrollbar().pr(14).pb(4).gap(9)
        .when(!taskMode, el => el.child(agentProjectPicker(this, data)))
        .when(!taskMode && Boolean(selectedProject), el => el
          .child(caption('PROVIDER'))
          .child(h_flex().gap(8).flex_wrap().children(PROVIDERS.map(provider => btn('provider-' + provider.id, provider.name, (_e, cx) => { this.provider = provider.id; cx.notify(); }, this.provider === provider.id).child(providerIcon(provider.id).size(14)))))
          .when(this.provider === 'antigravity', el => el.child(small(t('Masuk memakai akun Google di terminal Antigravity.'))))
          .child(caption(t('PERAN')))
          .child(h_flex().gap(8).child(btn('role-worker', 'Worker', (_e, cx) => { this.role = 'worker'; cx.notify(); }, this.role === 'worker')).child(btn('role-coordinator', t('Koordinator'), (_e, cx) => { this.role = 'coordinator'; this.name.set_value(t('Koordinator')); cx.notify(); }, this.role === 'coordinator')))
          .when(this.role!=='coordinator',el=>el.child(caption(t('KOORDINATOR'))).child(h_flex().gap(6).flex_wrap()
            .child(btn('agent-no-coordinator',t('Tanpa koordinator'),(_e,cx)=>{this.coordinator=null;cx.notify();},!this.coordinator))
            .children(coordinatorsForProject(data,selectedProject.id).map(row=>btn('agent-coordinator-'+row.id,row.name,(_e,cx)=>{this.coordinator=row.id;cx.notify();},this.coordinator===row.id))))))
        .when(!taskMode && !selectedProject && !this.agentChoosingGroup && Boolean(this.agentGroup), el => el.child(small(t('Pilih proyek untuk melanjutkan.'))))
        .when(taskMode, el => el.child(caption(t('TUGAS'))).child(Textarea.new(this.task).h(210).p(10).bg(C.bg).border_1().border_color(C.line).rounded(0).text_size(12))))
      .when(Boolean(this.error), el => el.child(div().text_color(C.orange).text_size(11).child(t(this.error))))
      .child(h_flex().gap(8).justify_end()
        .child(btn('dialog-submit', this.busy ? t('Memproses…') : taskMode ? t('Kirim tugas') : t('Mulai sesi'), (_e, cx) => {
          if (this.busy) return;
          if (taskMode) this.action(cx, 'dispatch', { worker: props().worker, task: this.task.value() }, true);
          else { const project = selectedAgentProject(this, snapshot()); if (project) this.action(cx, 'start-worker', { name: this.name.value(), project: project.id, provider: this.provider, role: this.role, coordinator:this.role==='coordinator'?null:this.coordinator, focus: true }, true); }
        }, true).when(this.busy || !taskMode && !selectedProject, el => el.opacity(0.5))));
  }
  render(cx) {
    if (props()?.screen === 'inbox') return inboxScreen(this, cx);
    if (props()?.screen === 'pr' || props()?.screen === 'issue') return remoteScreen(this, cx, props().screen);
    if (props()?.screen === 'kanban') return kanbanScreen(this, cx);
    if (props()?.screen === 'summary') return summaryScreen(this, cx);
    if (props()?.screen === 'themes') return themesScreen(this, cx);
    if (props()?.screen === 'changes') return sourceControlScreen(this, cx);
    if (props()?.screen === 'jira') return jiraScreen(this, cx);
    if (props()?.mode) return overlayFrame(this,this.dialog(cx));
    const part = props()?.part;
    if (part === 'top') return this.top();
    if (part === 'side') return this.side();
    if (part === 'tabs') return this.tabs();
    if (part === 'board' && shared('desk.rightView') === 'api') return apiClient(this, cx);
    if (shared('desk.rightView') === 'worker') return workerPanel(this, cx);
    return this.board(cx);
  }
}

import { t, locale, setLocale } from './i18n.js';
import { View, div } from 'gpui-kit';
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from 'gpui-base';
import { agents, terminals, spaces, focused, theme, run, shared, setShared, setAgentOrder, exec, checking, appHome, props, openOverlay, closeOverlay, pickFolder, notify, window, setWindowTitle, nextCommand, writeTextFile } from 'herdr';
import { C, STATUS, TASK_STATUS, PHASE, navItems, data, small, tag, button, openForm, openScreen, selectWorker } from './ui.js';
import { inboxScreen, remoteScreen, kanbanScreen, summaryScreen, extraForm } from './screens.js';
import { themesScreen } from './themes.js';
import { workerPanel } from './tracker.js';
import { sidebar, groupForm } from './groups.js';

const statusNames = STATUS;
const taskNames = TASK_STATUS;
const snapshot = data;
const colorFor = status => status === 'blocked' || status === 'error' ? C.orange : status === 'working' ? C.lime : status === 'done' ? C.cyan : C.muted;
const providerColor = provider => provider === 'claude' ? C.purple : C.cyan;
const label = small;
const badge = tag;
const btn = button;
const open = openForm;
const showWorker = selectWorker;

function liveWorkers(data) {
  const live = new Map(agents().map(a => [a.address, a]));
  const ts = new Map(terminals().map(t => [t.address, t]));
  return data.workers.map(w => {
    const a = live.get(w.terminal);
    const terminal = ts.get(w.terminal);
    const status = a?.status || w.observed || (w.status === 'error' ? 'error' : terminal?.program?.shell ? 'offline' : terminal?.state === 'live' ? 'unreported' : 'offline');
    return { ...w, live: a, terminalInfo: terminal, status, selected: focused()?.terminal === w.terminal || focused()?.agent === w.terminal };
  });
}

export default class Desk extends View {
  init(_props, cx) {
    this.busy = false; this.error = ''; this.section = 'all';
    this.period = 7; this.projectFilter = ''; this.inboxFilter = 'pending';
    this.priority = 'normal'; this.category = 'build'; this.assignedWorker = '';
    this.connectionProvider = props()?.provider || 'github';
    this.provider = 'claude'; this.role = props()?.role || 'worker';
    this.project = props()?.project || snapshot().projects[0]?.id || '';
    const group = (snapshot().groups || []).find(group => group.id === props()?.group);
    this.name = InputState.new({ placeholder: t(props()?.mode === 'group' ? 'Nama grup, misalnya Airpay' : 'Misalnya: backend, frontend, dokumentasi'), value: props()?.mode === 'group' ? group?.name || '' : props()?.title || (this.role === 'coordinator' ? t('Koordinator') : '') });
    this.task = TextareaState.new({ placeholder: t('Tulis tugas dan hasil yang diharapkan…'), rows: 4, value: props()?.description || '' });
    this.searchInput = InputState.new({ placeholder: t('Cari judul, repo, nomor, atau penulis…') });
    this.hostInput = InputState.new({ placeholder: 'github.com / gitlab.com', value: props()?.host || (this.connectionProvider === 'gitlab' ? 'gitlab.com' : 'github.com') });
    this.tokenInput = InputState.new({ placeholder: t('Token dengan izin baca') }); this.tokenInput.set_masked(true);
    for (const input of [this.searchInput, this.hostInput, this.tokenInput]) input.on('change', (_e, cx) => cx.notify());
    this.name.on('change', (_e, cx) => cx.notify());
    this.task.on('change', (_e, cx) => cx.notify());
    this.handle = cx.focus_handle();
    if (props()?.screen) { this.handle.focus(); if (!checking()) { this.refresh(cx); if (props().screen === 'summary') this.loadSummary(cx); } }
    if (props()?.part === 'top' && !checking()) {
      setWindowTitle('Agent Desk · Claude + Codex');
      if (!shared('frame.welcomed')) setShared('frame.welcomed', 'skipped');
      closeOverlay('frame-welcome');
      cx.spawn(async cx => {
        for (;;) {
          const command = await nextCommand();
          if (command === 'language-en' || command === 'desk.language-en') setLocale('en');
          if (command === 'language-id' || command === 'desk.language-id') setLocale('id');
          if (command === 'help' || command === 'desk.help') open('help');
          if (command === 'worker' || command === 'desk.worker') open('worker');
          if (command === 'group' || command === 'desk.group') open('group');
          if (command === 'coordinator' || command === 'desk.coordinator') open('worker', { role: 'coordinator' });
          for (const page of ['inbox', 'pr', 'issue', 'kanban', 'summary', 'themes']) if (command === page || command === 'desk.' + page) openScreen(page);
          cx.notify();
        }
      });
    }
    if (props()?.part === 'board' && !checking()) {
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
      try { setShared('desk.snapshot', await this.call('snapshot')); this.connectionError = ''; }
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
  connect(cx) {
    if (this.busy || checking()) return;
    this.busy = true; this.error = ''; cx.notify();
    cx.spawn(async cx => {
      const file = appHome() + '/data/pending-connection-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '.json';
      const raw = JSON.stringify({ host: this.hostInput.value().trim(), provider: this.connectionProvider, token: this.tokenInput.value() });
      this.pendingConnection = file;
      try {
        await writeTextFile(file, raw, null); this.tokenInput.set_value('');
        const r = await exec('node', [appHome() + '/../scripts/desk.mjs', 'connect', '@' + file], { timeout: 30000 });
        if (r.code !== 0) { let message = t('Koneksi belum tersimpan'); try { message = JSON.parse(r.stderr).error || message; } catch {} throw Error(message); }
        notify({ title: t('Koneksi tersimpan'), body: t('Buka PR atau Issue, lalu klik Refresh.'), level: 'info' });
        closeOverlay(props().overlay);
      } catch (error) { this.error = error.message; }
      finally { try { await writeTextFile(file, '', raw); } catch {} this.pendingConnection = null; this.busy = false; cx.notify(); }
    });
  }
  async close(cx) {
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
        if (close) closeOverlay(props().overlay);
      } catch (error) { this.error = error.message; notify({ title: 'Agent Desk', body: t(error.message), level: 'error' }); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  addProject(cx) {
    if (this.busy || checking()) return;
    this.busy = true; cx.notify();
    cx.spawn(async cx => {
      try {
        const folder = await pickFolder({ prompt: t('Pilih folder proyek Git') });
        if (folder) {
          await this.call('add-project', { path: folder });
          setShared('desk.snapshot', await this.call('snapshot'));
        }
      } catch (error) { notify({ title: t('Proyek belum ditambahkan'), body: t(error.message), level: 'error' }); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  top() {
    const data = snapshot();
    const pending = data.decisions.filter(q => q.status === 'pending').length;
    return h_flex().size_full().px(10).gap(6).items_center().bg(C.bg).border_b_1().border_color(C.line)
      .child(div().text_color(C.lime).text_size(20).child('◈'))
      .child(div().font_semibold().text_size(12).child('AGENT DESK'))
      .child(div().flex_1())
      .children(navItems.map(item => btn('nav-' + item.id, t(item.label) + (item.id === 'inbox' && pending ? ` ${pending}` : item.id === 'worker' ? ` ${data.workers.length}` : ''), () => {
        if (item.id === 'worker') { const worker = data.workers.find(w => w.id === shared('desk.selectedWorker')) || data.workers[0]; if (worker) showWorker(worker); else setShared('desk.rightView', 'worker'); setShared('desk.activeNav', 'worker'); }
        else if (item.id === 'files' || item.id === 'changes') { openOverlay({ mod: item.id, kind: 'dialog', width: 0.96, height: 0.94 }); setShared('desk.activeNav', item.id); }
        else openScreen(item.id);
      }, shared('desk.activeNav') === item.id)))
      .child(btn('desk-top-themes', t('Tema'), () => openScreen('themes')))
      .child(btn('desk-language-en', 'EN', () => setLocale('en'), locale() === 'en').tooltip('English'))
      .child(btn('desk-language-id', 'ID', () => setLocale('id'), locale() === 'id').tooltip('Bahasa Indonesia'))
      .child(btn('desk-top-project', t('+ Proyek'), (_e, cx) => this.addProject(cx)))
      .child(btn('desk-top-worker', '+ Worker', () => open('worker'), true))
      .child(btn('desk-top-help', '?', () => open('help')));
  }
  side() {
    const data = snapshot(); const workers = liveWorkers(data);
    setAgentOrder(workers.filter(w => w.live).map(w => w.terminal));
    return sidebar(data, workers, project => v_flex().gap(4)
          .child(h_flex().px(6).py(6).gap(6).items_center().child(div().text_color(C.muted).child('▾')).child(div().flex_1().min_w(0).font_semibold().text_size(12).truncate().child(project.name))
            .child(div().id('project-group-' + project.id).text_color(C.muted).cursor_pointer().on_click(() => open('project-group', { project: project.id })).tooltip(t('PINDAHKAN KE GRUP')).child('⋯'))
            .child(div().id('add-' + project.id).text_color(C.muted).cursor_pointer().on_click(() => open('worker', { project: project.id })).child('+')))
          .children(workers.filter(w => w.project === project.id).map(w => {
            const task = data.tasks.filter(t => t.worker === w.id).at(-1);
            return v_flex().id('worker-' + w.id).p(10).gap(6).rounded(0).bg(w.selected ? C.selected : C.panel).border_l(2).border_color(w.selected ? C.lime : C.line).cursor_pointer().hover(s => s.bg(C.hover)).on_click(() => showWorker(w))
              .child(h_flex().gap(6).items_center().child(div().text_color(providerColor(w.provider)).child(w.role === 'coordinator' ? '◆' : '●')).child(div().flex_1().font_semibold().text_size(12).truncate().child(w.name)).child(div().text_color(colorFor(w.status)).text_size(9).child('●')))
              .child(div().pl(15).text_size(10).text_color(C.muted).child(t(`${w.provider === 'claude' ? 'Claude Code' : 'Codex'}${w.role === 'coordinator' ? t(' · koordinator') : ''}`)))
              .child(h_flex().gap(4).child(badge(t(PHASE[w.phase || 'build']), C.purple)).child(badge(t(statusNames[w.status]), colorFor(w.status))))
              .child(div().text_size(10).text_color(C.muted).truncate().child(w.next || task?.title || w.error || (w.status === 'offline' ? t('Buka sesi untuk melihat login / error') : t('Menunggu tugas'))));
          })));
  }
  tabs() {
    const current = spaces().find(s => s.active);
    return h_flex().size_full().px(10).gap(6).items_center().bg(C.bg).border_b_1().border_color(C.line)
      .children((current?.tabs || []).map(tab => div().id('desk-tab-' + tab.id).px(12).py(7).rounded(0).text_size(11).bg(tab.active ? C.selected : C.panel).text_color(tab.active ? C.lime : C.muted).cursor_pointer().on_click(() => run('tab.select', { id: tab.id })).child(tab.name)))
      .child(div().flex_1())
      .child(btn('desk-files', 'Files', () => run('mod.open', { name: 'files' })))
      .child(btn('desk-changes', 'Changes', () => run('mod.open', { name: 'changes' })));
  }
  metric(title, value, detail, color) {
    return v_flex().flex_1().min_w(0).p(13).gap(8).bg(C.card).border_1().border_color(C.line).border_b(3).border_color(color)
      .child(label(title)).child(div().text_size(26).font_bold().text_color(color).child(String(value))).child(div().text_size(10).text_color(C.muted).child(t(detail)));
  }
  decision(q, cx) {
    const colors = q.status === 'pending' ? C.orange : C.muted;
    return v_flex().p(12).gap(9).bg(C.card).border_l(3).border_color(colors)
      .child(h_flex().justify_between().child(label(q.kind === 'proposal' ? t('PERSETUJUAN TUGAS') : t('KEPUTUSAN'))).child(badge(q.status.toUpperCase(), colors)))
      .child(div().text_size(12).text_color(C.text).child(q.question))
      .when(Boolean(q.detail), el => el.child(div().text_size(11).text_color(C.muted).child(q.detail)))
      .when(q.status === 'pending', el => el.child(v_flex().gap(5).children(q.choices.map((answer, i) => btn('answer-' + q.id + '-' + i, this.busy ? t('Memproses…') : answer === 'approve' ? t('Setujui & jalankan') : answer === 'reject' ? t('Tolak') : answer, (_e, cx) => this.action(cx, 'answer', { id: q.id, answer }), i === 0)))))
      .when(Boolean(q.answer), el => el.child(div().text_size(11).text_color(C.muted).child(t('Jawaban: {0}').replace('{0}', () => q.answer))))
      .when(Boolean(q.error || q.warning), el => el.child(div().text_size(11).text_color(C.orange).child(q.error || q.warning)));
  }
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
          .child(div().text_size(11).text_color(C.muted).child(t('Satu tempat untuk mengarahkan Claude Code dan Codex.')))
          .child(btn('desk-coordinate', t('+ Koordinator'), () => open('worker', { role: 'coordinator' }), true)))
        .child(h_flex().gap(10).child(this.metric(t('WORKER AKTIF'), running.length, `${workers.length} worker terdaftar`, C.lime)).child(this.metric(t('TUGAS SELESAI'), data.tasks.filter(t => t.status === 'completed').length, `${data.tasks.length} tugas tercatat`, C.cyan)))
        .child(h_flex().gap(10).child(this.metric(t('PERLU JAWAB'), pending.length + blocked.length, t('Keputusan & izin agent'), C.orange)).child(this.metric(t('BIAYA / KUOTA'), '—', t('Belum tersedia dari provider'), C.purple)))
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
        .child(div().pt(10).border_t_1().border_color(C.line).text_size(10).text_color(C.muted).child(t('LOKAL · CLAUDE CODE + CODEX · HERDR'))));
  }
  dialog(cx) {
    const mode = props().mode; const data = snapshot();
    if (mode === 'group' || mode === 'project-group') return groupForm(this, cx);
    if (['new-task', 'queue-task', 'move-task', 'connect'].includes(mode)) return extraForm(this, cx);
    const caption = text => div().pt(10).pb(5).text_size(11).text_color(C.muted).child(t(text));
    const frame = v_flex().size_full().p(22).gap(10).bg(C.panel).text_color(C.text).track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === 'escape') { closeOverlay(props().overlay); cx.stop_propagation(); } });
    if (mode === 'help') return frame.child(div().font_bold().text_size(20).child(t('Mulai dari sini')))
      .child(div().text_color(C.lime).text_size(12).child(t('Satu koordinator. Banyak worker. Kamu pegang keputusan.')))
      .child(div().pt(16).text_size(13).child(t('1. Tambahkan folder proyek Git lewat + Proyek.')))
      .child(div().text_size(13).child(t('2. Buat Koordinator, pilih Claude Code atau Codex.')))
      .child(div().text_size(13).child(t('3. Ketik tugas di terminal, misalnya: “Siapkan worker backend Claude dan frontend Codex untuk proyek ini.”')))
      .child(div().text_size(13).child(t('4. Baca usulan di Inbox, lalu setujui untuk menjalankannya.')))
      .child(div().text_size(13).child(t('5. Klik worker untuk melihat pekerjaan dan menjawab izin provider.')))
      .child(div().pt(15).text_color(C.muted).text_size(11).child(t('Worker memakai worktree dari commit HEAD. Perubahan lokal yang belum dikomit tidak ikut disalin. Files dan Changes membuka file serta diff di worktree yang dipilih.')))
      .child(div().text_color(C.muted).text_size(11).child(t('Login dan izin tetap dikelola Claude/Codex. Dashboard tidak melakukan push, merge, atau deploy otomatis.')))
      .child(div().flex_1()).child(btn('close-help', t('Mengerti'), () => closeOverlay(props().overlay), true));
    const taskMode = mode === 'task';
    return frame.child(div().font_bold().text_size(19).child(taskMode ? t('Beri tugas ke worker') : t('Siapkan worker')))
      .child(div().text_size(11).text_color(C.muted).child(taskMode ? t('Tugas dicatat di board dan dikirim ke sesi worker.') : t('Pilih proyek, provider, dan peran. Setiap worker punya worktree sendiri.')))
      .when(!taskMode, el => el
        .child(caption(t('PROYEK')))
        .child(h_flex().gap(5).flex_wrap().children(data.projects.map(p => btn('project-' + p.id, p.name, (_e, cx) => { this.project = p.id; cx.notify(); }, this.project === p.id))))
        .when(!data.projects.length, el => el.child(btn('dialog-add-project', t('+ Tambahkan proyek dulu'), (_e, cx) => this.addProject(cx))))
        .child(caption('PROVIDER'))
        .child(h_flex().gap(8).child(btn('provider-claude', 'Claude Code', (_e, cx) => { this.provider = 'claude'; cx.notify(); }, this.provider === 'claude')).child(btn('provider-codex', 'Codex', (_e, cx) => { this.provider = 'codex'; cx.notify(); }, this.provider === 'codex')))
        .child(caption(t('PERAN')))
        .child(h_flex().gap(8).child(btn('role-worker', 'Worker', (_e, cx) => { this.role = 'worker'; cx.notify(); }, this.role === 'worker')).child(btn('role-coordinator', t('Koordinator'), (_e, cx) => { this.role = 'coordinator'; this.name.set_value(t('Koordinator')); cx.notify(); }, this.role === 'coordinator')))
        .child(caption(t('NAMA')))
        .child(Input.new(this.name).h(36).px(10).bg(C.bg).border_1().border_color(C.line).rounded(0).text_size(12)))
      .when(taskMode, el => el.child(caption(t('TUGAS'))).child(Textarea.new(this.task).h(210).p(10).bg(C.bg).border_1().border_color(C.line).rounded(0).text_size(12)))
      .child(div().flex_1())
      .when(Boolean(this.error), el => el.child(div().text_color(C.orange).text_size(11).child(t(this.error))))
      .child(h_flex().gap(8).justify_end().child(btn('dialog-cancel', t('Batal'), () => closeOverlay(props().overlay)))
        .child(btn('dialog-submit', this.busy ? t('Memproses…') : taskMode ? t('Kirim tugas') : t('Mulai sesi'), (_e, cx) => {
          if (taskMode) this.action(cx, 'dispatch', { worker: props().worker, task: this.task.value() }, true);
          else this.action(cx, 'start-worker', { name: this.name.value(), project: this.project, provider: this.provider, role: this.role, focus: true }, true);
        }, true)));
  }
  render(cx) {
    if (props()?.screen === 'inbox') return inboxScreen(this, cx);
    if (props()?.screen === 'pr' || props()?.screen === 'issue') return remoteScreen(this, cx, props().screen);
    if (props()?.screen === 'kanban') return kanbanScreen(this, cx);
    if (props()?.screen === 'summary') return summaryScreen(this, cx);
    if (props()?.screen === 'themes') return themesScreen(this, cx);
    if (props()?.mode) return this.dialog(cx);
    const part = props()?.part;
    if (part === 'top') return this.top();
    if (part === 'side') return this.side();
    if (part === 'tabs') return this.tabs();
    if (shared('desk.rightView') === 'worker') return workerPanel(this, cx);
    return this.board(cx);
  }
}

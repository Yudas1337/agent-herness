import { View, div } from 'gpui-kit';
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from 'gpui-base';
import { agents, terminals, spaces, focused, theme, run, shared, setShared, setAgentOrder, exec, checking, appHome, props, openOverlay, closeOverlay, pickFolder, notify, window, setWindowTitle, nextCommand } from 'herdr';

const accent = '#d4ff58';
const purple = '#d4a5ff';
const blue = '#74d4ff';
const orange = '#ffbc77';
const statusNames = { working: 'KERJA', blocked: 'PERLU JAWAB', done: 'SELESAI', idle: 'SIAGA', offline: 'BELUM AKTIF', starting: 'MEMULAI', unreported: 'SESI TERBUKA', error: 'ERROR' };
const taskNames = { queued: 'ANTRE · MENUNGGU AGENT SIAP', sending: 'MENGIRIM', assigned: 'DIKIRIM', running: 'DIKERJAKAN', completed: 'SELESAI', interrupted: 'DIHENTIKAN', error: 'ERROR' };
const emptySnapshot = () => ({ projects: [], workers: [], tasks: [], decisions: [] });
const snapshot = () => shared('desk.snapshot') || emptySnapshot();
const colorFor = status => status === 'blocked' || status === 'error' ? orange : status === 'working' ? accent : status === 'done' ? blue : '#88938b';
const providerColor = provider => provider === 'claude' ? purple : blue;
const label = text => div().text_size(10).font_semibold().text_color('#8b978d').child(text);
const badge = (text, color = accent) => div().px(6).py(3).rounded(3).bg(color + '18').text_color(color).text_size(9).font_semibold().child(text);
const btn = (id, text, action, primary = false) => h_flex().id(id).h(30).px(10).gap(6).items_center().justify_center().rounded(4).border_1().border_color(primary ? accent : '#3b453d').bg(primary ? accent : '#252c26').text_color(primary ? '#17200c' : '#dbe4d7').text_size(11).font_medium().cursor_pointer().hover(s => s.opacity(0.8)).on_click(action).child(text);
const open = (mode, extra = {}) => openOverlay({ mod: 'desk', kind: 'dialog', width: 570, height: mode === 'help' ? 530 : 530, props: { mode, ...extra } });
const showWorker = worker => {
  if (worker?.space) run('space.select', { id: worker.space });
  if (worker?.tab) run('tab.select', { id: worker.tab });
  if (worker?.terminal) run('pane.focus', { terminal: worker.terminal });
};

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
    this.provider = 'claude'; this.role = props()?.role || 'worker';
    this.project = props()?.project || snapshot().projects[0]?.id || '';
    this.name = InputState.new({ placeholder: 'Misalnya: backend, frontend, dokumentasi', value: this.role === 'coordinator' ? 'Koordinator' : '' });
    this.task = TextareaState.new({ placeholder: 'Tulis tugas dan hasil yang diharapkan…', rows: 4 });
    this.name.on('change', (_e, cx) => cx.notify());
    this.task.on('change', (_e, cx) => cx.notify());
    this.handle = cx.focus_handle();
    if (props()?.part === 'top' && !checking()) {
      setWindowTitle('Agent Desk · Claude + Codex');
      if (!shared('frame.welcomed')) setShared('frame.welcomed', 'skipped');
      closeOverlay('frame-welcome');
      cx.spawn(async cx => {
        for (;;) {
          const command = await nextCommand();
          if (command === 'help' || command === 'desk.help') open('help');
          if (command === 'worker' || command === 'desk.worker') open('worker');
          if (command === 'coordinator' || command === 'desk.coordinator') open('worker', { role: 'coordinator' });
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
      finally { this.loading = false; cx.notify(); }
    });
  }
  action(cx, command, payload, close = false) {
    if (this.busy || checking()) return;
    this.busy = true; this.error = ''; cx.notify();
    cx.spawn(async cx => {
      try {
        const result = await this.call(command, payload);
        if (result.warning) notify({ title: 'Agent Desk', body: result.warning, level: 'info' });
        setShared('desk.snapshot', await this.call('snapshot'));
        if (close) closeOverlay(props().overlay);
      } catch (error) { this.error = error.message; notify({ title: 'Agent Desk', body: error.message, level: 'error' }); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  addProject(cx) {
    if (this.busy || checking()) return;
    this.busy = true; cx.notify();
    cx.spawn(async cx => {
      try {
        const folder = await pickFolder({ prompt: 'Pilih folder proyek Git' });
        if (folder) {
          await this.call('add-project', { path: folder });
          setShared('desk.snapshot', await this.call('snapshot'));
        }
      } catch (error) { notify({ title: 'Proyek belum ditambahkan', body: error.message, level: 'error' }); }
      finally { this.busy = false; cx.notify(); }
    });
  }
  top() {
    const data = snapshot();
    const pending = data.decisions.filter(q => q.status === 'pending').length;
    return h_flex().size_full().px(16).gap(12).items_center().bg('#151b16').border_b_1().border_color('#333d34')
      .child(div().text_color(accent).text_size(20).child('◈'))
      .child(div().font_bold().text_size(14).child('AGENT DESK'))
      .child(badge('CLAUDE + CODEX', '#acb9a9'))
      .child(div().flex_1())
      .child(btn('desk-top-inbox', `Inbox ${pending}`, () => setShared('desk.section', 'inbox')))
      .child(btn('desk-top-project', '+ Proyek', (_e, cx) => this.addProject(cx)))
      .child(btn('desk-top-worker', '+ Worker', () => open('worker'), true))
      .child(btn('desk-top-help', '?', () => open('help')))
      .child(btn('desk-top-settings', 'Setelan', () => run('app.settings')));
  }
  side() {
    const data = snapshot(); const workers = liveWorkers(data);
    setAgentOrder(workers.filter(w => w.live).map(w => w.terminal));
    return v_flex().size_full().bg('#191f1a').text_color('#e0e7db')
      .child(h_flex().h(48).px(14).items_center().justify_between().child(label('EXPLORER')).child(label(`${workers.length} WORKER`)))
      .child(v_flex().flex_1().min_h(0).id('desk-worker-scroll').overflow_y_scrollbar().px(8).gap(12)
        .when(!data.projects.length, el => el.child(div().p(10).text_color('#9ba697').text_size(12).child('Tambahkan proyek Git untuk mulai bekerja.')))
        .children(data.projects.map(project => v_flex().gap(4)
          .child(h_flex().px(6).py(6).gap(8).items_center().child(div().text_color(accent).child('▾')).child(div().flex_1().font_semibold().text_size(12).truncate().child(project.name)).child(div().id('add-' + project.id).text_color('#9caa95').cursor_pointer().on_click(() => open('worker', { project: project.id })).child('+')))
          .children(workers.filter(w => w.project === project.id).map(w => {
            const task = data.tasks.filter(t => t.worker === w.id).at(-1);
            return v_flex().id('worker-' + w.id).p(10).gap(6).rounded(5).bg(w.selected ? '#303c24' : '#202721').border_l(2).border_color(w.selected ? accent : '#394236').cursor_pointer().hover(s => s.bg('#2b3528')).on_click(() => showWorker(w))
              .child(h_flex().gap(6).items_center().child(div().text_color(providerColor(w.provider)).child(w.role === 'coordinator' ? '◆' : '●')).child(div().flex_1().font_semibold().text_size(12).truncate().child(w.name)).child(div().text_color(colorFor(w.status)).text_size(9).child('●')))
              .child(div().pl(15).text_size(10).text_color('#a4b29b').child(`${w.provider === 'claude' ? 'Claude Code' : 'Codex'}${w.role === 'coordinator' ? ' · koordinator' : ''}`))
              .child(h_flex().gap(4).child(badge(statusNames[w.status], colorFor(w.status))))
              .child(div().text_size(10).text_color('#a3ae9c').truncate().child(task?.title || w.error || 'Siap menerima tugas'));
          })))));
  }
  tabs() {
    const current = spaces().find(s => s.active);
    return h_flex().size_full().px(10).gap(6).items_center().bg('#1d241e').border_b_1().border_color('#354030')
      .children((current?.tabs || []).map(tab => div().id('desk-tab-' + tab.id).px(12).py(7).rounded(4).text_size(11).bg(tab.active ? '#36432a' : '#252e24').text_color(tab.active ? accent : '#b9c6b1').cursor_pointer().on_click(() => run('tab.select', { id: tab.id })).child(tab.name)))
      .child(div().flex_1())
      .child(btn('desk-files', 'Files', () => run('mod.open', { name: 'files' })))
      .child(btn('desk-changes', 'Changes', () => run('mod.open', { name: 'changes' })));
  }
  metric(title, value, detail, color) {
    return v_flex().flex_1().min_w(0).p(13).gap(8).bg('#242c24').border_1().border_color('#414d3c').border_b(3).border_color(color)
      .child(label(title)).child(div().text_size(26).font_bold().text_color(color).child(String(value))).child(div().text_size(10).text_color('#a5b39e').child(detail));
  }
  decision(q, cx) {
    const colors = q.status === 'pending' ? orange : '#8da088';
    return v_flex().p(12).gap(9).bg('#252d23').border_l(3).border_color(colors)
      .child(h_flex().justify_between().child(label(q.kind === 'proposal' ? 'PERSETUJUAN TUGAS' : 'KEPUTUSAN')).child(badge(q.status.toUpperCase(), colors)))
      .child(div().text_size(12).text_color('#e6eddf').child(q.question))
      .when(Boolean(q.detail), el => el.child(div().text_size(11).text_color('#aebaab').child(q.detail)))
      .when(q.status === 'pending', el => el.child(v_flex().gap(5).children(q.choices.map((answer, i) => btn('answer-' + q.id + '-' + i, this.busy ? 'Memproses…' : answer === 'approve' ? 'Setujui & jalankan' : answer === 'reject' ? 'Tolak' : answer, (_e, cx) => this.action(cx, 'answer', { id: q.id, answer }), i === 0)))))
      .when(Boolean(q.answer), el => el.child(div().text_size(11).text_color('#a5b59a').child('Jawaban: ' + q.answer)))
      .when(Boolean(q.error || q.warning), el => el.child(div().text_size(11).text_color(orange).child(q.error || q.warning)));
  }
  board(cx) {
    const data = snapshot(); const workers = liveWorkers(data);
    const pending = data.decisions.filter(q => q.status === 'pending');
    const blocked = workers.filter(w => w.status === 'blocked');
    const running = workers.filter(w => w.status === 'working');
    const section = shared('desk.section') || 'all';
    return v_flex().size_full().bg('#1b221b').text_color('#e2eadd')
      .child(h_flex().h(48).px(16).items_center().justify_between().child(v_flex().gap(3).child(div().font_bold().text_size(13).child('BOARD')).child(label('SEMUA WORKER · LANGSUNG'))).child(div().id('desk-refresh').text_color(accent).cursor_pointer().on_click((_e, cx) => this.refresh(cx)).child('↻')))
      .child(v_flex().flex_1().min_h(0).id('desk-board-scroll').overflow_y_scrollbar().p(14).gap(14)
        .when(Boolean(this.connectionError), el => el.child(div().text_color(orange).text_size(11).child(this.connectionError)))
        .child(v_flex().p(16).gap(9).bg('#273023').border_1().border_color('#52613c').border_b(3).border_color(accent)
          .child(div().font_semibold().text_size(21).child(pending.length + blocked.length ? 'Ada yang perlu kamu jawab' : running.length ? 'Worker sedang bekerja' : 'Ruang kendali siap'))
          .child(div().text_size(12).text_color(accent).child(`${pending.length} keputusan · ${blocked.length} agent menunggu`))
          .child(div().text_size(11).text_color('#aebca4').child('Satu tempat untuk mengarahkan Claude Code dan Codex.'))
          .child(btn('desk-coordinate', '+ Koordinator', () => open('worker', { role: 'coordinator' }), true)))
        .child(h_flex().gap(10).child(this.metric('WORKER AKTIF', running.length, `${workers.length} worker terdaftar`, accent)).child(this.metric('TUGAS SELESAI', data.tasks.filter(t => t.status === 'completed').length, `${data.tasks.length} tugas tercatat`, blue)))
        .child(h_flex().gap(10).child(this.metric('PERLU JAWAB', pending.length + blocked.length, 'Keputusan & izin agent', orange)).child(this.metric('BIAYA / KUOTA', '—', 'Belum tersedia dari provider', purple)))
        .child(h_flex().gap(6).child(btn('desk-section-all', 'Semua', () => setShared('desk.section', 'all'), section === 'all')).child(btn('desk-section-inbox', `Inbox ${pending.length}`, () => setShared('desk.section', 'inbox'), section === 'inbox')).child(btn('desk-section-tasks', 'Tugas', () => setShared('desk.section', 'tasks'), section === 'tasks')))
        .when(section !== 'tasks', el => el.child(v_flex().gap(9).child(label('01 / PERLU JAWAB'))
          .children(blocked.map(w => v_flex().p(12).gap(8).bg('#302b20').border_l(3).border_color(orange).child(div().text_size(12).child(w.name + ' membutuhkan jawaban')).child(div().text_size(10).text_color('#bcb29f').child('Buka terminal untuk membaca pertanyaan atau izin provider.')).child(btn('open-blocked-' + w.id, 'Buka agent →', () => showWorker(w)))))
          .children(pending.map(q => this.decision(q, cx)))
          .when(!pending.length && !blocked.length, el => el.child(div().p(12).bg('#252c23').text_size(11).text_color('#9cae94').child('Inbox bersih. Keputusan dari koordinator akan muncul di sini.')))))
        .when(section !== 'inbox', el => el.child(v_flex().gap(9).child(label('02 / AKTIVITAS WORKER'))
          .children(workers.map(w => {
            const task = data.tasks.filter(t => t.worker === w.id).at(-1);
            return v_flex().p(12).gap(8).bg('#242c23').border_l(2).border_color(providerColor(w.provider))
              .child(h_flex().items_center().gap(8).child(div().flex_1().font_semibold().text_size(12).child(w.name)).child(badge(statusNames[w.status], colorFor(w.status))))
              .child(div().text_size(11).text_color('#abb8a0').child(task?.title || 'Belum ada tugas. Mulai percakapan di terminal.'))
              .when(Boolean(task), el => el.child(label(taskNames[task.status] || task.status)))
              .when(Boolean(task?.summary), el => el.child(div().text_size(10).text_color('#a5b69c').child(task.summary)))
              .child(h_flex().gap(6).child(btn('open-worker-' + w.id, 'Buka →', () => showWorker(w)))
                .when(w.role !== 'coordinator', el => el.child(btn('task-worker-' + w.id, '+ Tugas', () => open('task', { worker: w.id }))))
                .when(w.status === 'offline', el => el.child(btn('restart-worker-' + w.id, 'Mulai', (_e, cx) => this.action(cx, 'restart', { worker: w.id }))))
                .child(btn('stop-worker-' + w.id, w.status === 'offline' ? 'Batal tugas' : 'Stop', (_e, cx) => this.action(cx, 'stop', { worker: w.id }))));
          }))
          .when(!workers.length, el => el.child(div().p(12).text_size(11).text_color('#a4b29b').child('Tambah koordinator untuk membagi pekerjaan, atau worker untuk mulai langsung.')))))
        .when(section === 'inbox', el => el.child(v_flex().gap(9).child(label('RIWAYAT KEPUTUSAN')).children(data.decisions.filter(q => q.status !== 'pending').slice(-8).reverse().map(q => this.decision(q, cx)))))
        .child(div().pt(10).border_t_1().border_color('#394331').text_size(10).text_color('#7e8e76').child('LOKAL · CLAUDE CODE + CODEX · HERDR')));
  }
  dialog(cx) {
    const mode = props().mode; const data = snapshot(); const t = theme();
    const caption = text => div().pt(10).pb(5).text_size(11).text_color('#a9b99d').child(text);
    const frame = v_flex().size_full().p(22).gap(10).bg('#1e271d').text_color('#e0ead8').track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === 'escape') { closeOverlay(props().overlay); cx.stop_propagation(); } });
    if (mode === 'help') return frame.child(div().font_bold().text_size(20).child('Mulai dari sini'))
      .child(div().text_color(accent).text_size(12).child('Satu koordinator. Banyak worker. Kamu pegang keputusan.'))
      .child(div().pt(16).text_size(13).child('1. Tambahkan folder proyek Git lewat + Proyek.'))
      .child(div().text_size(13).child('2. Buat Koordinator, pilih Claude Code atau Codex.'))
      .child(div().text_size(13).child('3. Ketik tugas di terminal, misalnya: “Siapkan worker backend Claude dan frontend Codex untuk proyek ini.”'))
      .child(div().text_size(13).child('4. Baca usulan di Inbox, lalu setujui untuk menjalankannya.'))
      .child(div().text_size(13).child('5. Klik worker untuk melihat pekerjaan dan menjawab izin provider.'))
      .child(div().pt(15).text_color('#a4b39a').text_size(11).child('Worker memakai worktree dari commit HEAD. Perubahan lokal yang belum dikomit tidak ikut disalin. Files dan Changes membuka file serta diff di worktree yang dipilih.'))
      .child(div().text_color('#a4b39a').text_size(11).child('Login dan izin tetap dikelola Claude/Codex. Dashboard tidak melakukan push, merge, atau deploy otomatis.'))
      .child(div().flex_1()).child(btn('close-help', 'Mengerti', () => closeOverlay(props().overlay), true));
    const taskMode = mode === 'task';
    return frame.child(div().font_bold().text_size(19).child(taskMode ? 'Beri tugas ke worker' : 'Siapkan worker'))
      .child(div().text_size(11).text_color('#a6b69b').child(taskMode ? 'Tugas dicatat di board dan dikirim ke sesi worker.' : 'Pilih proyek, provider, dan peran. Setiap worker punya worktree sendiri.'))
      .when(!taskMode, el => el
        .child(caption('PROYEK'))
        .child(h_flex().gap(5).flex_wrap().children(data.projects.map(p => btn('project-' + p.id, p.name, (_e, cx) => { this.project = p.id; cx.notify(); }, this.project === p.id))))
        .when(!data.projects.length, el => el.child(btn('dialog-add-project', '+ Tambahkan proyek dulu', (_e, cx) => this.addProject(cx))))
        .child(caption('PROVIDER'))
        .child(h_flex().gap(8).child(btn('provider-claude', 'Claude Code', (_e, cx) => { this.provider = 'claude'; cx.notify(); }, this.provider === 'claude')).child(btn('provider-codex', 'Codex', (_e, cx) => { this.provider = 'codex'; cx.notify(); }, this.provider === 'codex')))
        .child(caption('PERAN'))
        .child(h_flex().gap(8).child(btn('role-worker', 'Worker', (_e, cx) => { this.role = 'worker'; cx.notify(); }, this.role === 'worker')).child(btn('role-coordinator', 'Koordinator', (_e, cx) => { this.role = 'coordinator'; this.name.set_value('Koordinator'); cx.notify(); }, this.role === 'coordinator')))
        .child(caption('NAMA'))
        .child(Input.new(this.name).h(36).px(10).bg('#151d15').border_1().border_color('#50603f').rounded(4).text_size(12)))
      .when(taskMode, el => el.child(caption('TUGAS')).child(Textarea.new(this.task).h(210).p(10).bg('#151d15').border_1().border_color('#50603f').rounded(4).text_size(12)))
      .child(div().flex_1())
      .when(Boolean(this.error), el => el.child(div().text_color(orange).text_size(11).child(this.error)))
      .child(h_flex().gap(8).justify_end().child(btn('dialog-cancel', 'Batal', () => closeOverlay(props().overlay)))
        .child(btn('dialog-submit', this.busy ? 'Memproses…' : taskMode ? 'Kirim tugas' : 'Mulai sesi', (_e, cx) => {
          if (taskMode) this.action(cx, 'dispatch', { worker: props().worker, task: this.task.value() }, true);
          else this.action(cx, 'start-worker', { name: this.name.value(), project: this.project, provider: this.provider, role: this.role, focus: true }, true);
        }, true)));
  }
  render(cx) {
    if (props()?.mode) return this.dialog(cx);
    const part = props()?.part;
    if (part === 'top') return this.top();
    if (part === 'side') return this.side();
    if (part === 'tabs') return this.tabs();
    return this.board(cx);
  }
}

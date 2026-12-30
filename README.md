# Agent Herness

**Satu ruang kerja native untuk mengarahkan Claude Code dan Codex.**

[![Tests](https://github.com/Yudas1337/agent-herness/actions/workflows/ci.yml/badge.svg)](https://github.com/Yudas1337/agent-herness/actions/workflows/ci.yml)
![Windows x64](https://img.shields.io/badge/platform-Windows_x64-0078D4)
![Node 24+](https://img.shields.io/badge/Node.js-24%2B-43853D)
[![Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)

Dashboard dan workflow lokal di atas [Herdr](https://herdr.dev/): explorer proyek di kiri, terminal agent di tengah, board atau detail worker di kanan. UI memakai mod JavaScript native Herdr; backend memakai Node.js dan SQLite, tanpa dependensi npm tambahan.

![Ringkasan dalam tema Charcoal Lime](docs/screenshots/summary.png)

*Semua screenshot README berasal dari aplikasi native dengan fixture **DATA UJI**. Angka, repo, dan laporan di gambar adalah contoh pemeriksaan tampilan, bukan pekerjaan model atau tagihan nyata.*

## Fitur

| Menu | Kegunaan |
| --- | --- |
| **Inbox** | Tinjau usulan koordinator, jawab pertanyaan, lihat riwayat keputusan. |
| **PR / MR** | Pull request GitHub atau merge request GitLab; filter, cari, buka di browser, jadikan tugas. |
| **Issue** | Issue kedua provider, termasuk host perusahaan yang dikonfigurasi. |
| **Kanban** | Backlog → Siap → Dikerjakan → Review → Selesai; lingkup, prioritas, jenis, dan worker. |
| **Ringkasan** | Grafik 7/14/30 hari: tugas, sesi, inbox, jenis pekerjaan, status, metadata biaya yang tersedia. |
| **Files / Changes** | Jelajahi file dan diff native untuk sesi/worktree terpilih. |
| **Worker** | Ringkas, Detail, Riwayat: laporan publik, branch, HEAD, perubahan Git, tugas, dan aktivitas. |
| **Tema** | 20 palet terang/gelap untuk dashboard dan terminal, tersimpan antarsesi. |

Setiap worker mendapat **Git worktree terpisah**. Usulan koordinator menunggu keputusan pengguna; antrean tugas tersimpan di SQLite dan menunggu provider siap. Maksimal dua tugas tercatat berjalan bersamaan. Login, kepercayaan folder, dan izin tool ditangani provider di terminalnya.

## Instalasi

Prasyarat: **Windows x64**, **Node.js 24+**, **Git for Windows**, serta Claude Code dan/atau Codex CLI yang sudah terinstal dan dapat login dari terminal Windows biasa.

```powershell
git clone https://github.com/Yudas1337/agent-herness.git
cd agent-herness
node scripts/install.mjs
npm start
```

Setelah setup, kamu juga bisa membuka **Buka Agent Desk.cmd** dari Windows Explorer. Gunakan akun Windows biasa yang dipakai untuk login provider.

Setup mengunduh binary resmi Herdr app/core, memverifikasi SHA-256 dari manifest resmi, membuat konfigurasi lokal, dan menyiapkan repo percobaan **Ruang kendali**. Setup tidak memulai model. Binary, data, dan kredensial lokal tidak masuk Git. Periksa kesiapan file dengan `node scripts/install.mjs --check`.

1. Pilih **+ Proyek** dan repo Git lokal dengan minimal satu commit.
2. Pilih **+ Worker** untuk Claude atau Codex. Untuk koordinator, gunakan tombol di board atau command palette **Agent Desk: Tambah koordinator**.
3. Baca dan jawab prompt trust/login langsung di terminal provider.
4. Beri tugas di terminal, atau buat tugas di **Kanban**, lalu pilih **Jalankan** dan worker tujuan.
5. Klik worker untuk memeriksa progres, detail Git, dan riwayat. Tinjau usulan melalui **Inbox**.

Contoh pesan koordinator:

> Untuk proyek ini, usulkan worker backend dengan Claude dan frontend dengan Codex. Jelaskan lingkup tugas dan tunggu keputusan saya di Inbox.

Worktree berasal dari commit HEAD; perubahan lokal yang belum dikomit tidak ikut disalin. Memindahkan kartu hanya mengubah tahap; **Jalankan** mengantrekan eksekusi. Chat langsung di terminal berada di luar batas dua tugas antrean dashboard.

## 20 tema

![Pemilih 20 tema](docs/screenshots/themes.png)

Klik **Tema** atau cari **Agent Desk: Pilih tema** di command palette. Pilihan mengubah mode terang/gelap sekaligus, mempertahankan pengaturan pengguna lainnya.

| Jenis | Pilihan |
| --- | --- |
| Gelap | Charcoal Lime, Midnight Blue, Ocean, Amethyst, Nordic, Mocha, Amber, Solar Dark, Graphite, Cyberpunk, Moss, Rose, Crimson, Slate, Obsidian |
| Terang | Paper, Sand, Arctic, Lavender |
| Kontras tinggi | High Contrast |

<details>
<summary>Lihat Paper, Kanban, dan riwayat worker</summary>

**Tema Paper**

![Ringkasan tema terang](docs/screenshots/light.png)

**Kanban**

![Kanban tugas](docs/screenshots/kanban.png)

**Riwayat worker**

![Laporan publik worker](docs/screenshots/worker.png)

</details>

## GitHub dan GitLab

Tambahkan proyek dengan `remote origin`, buka **PR** atau **Issue**, pilih proyek, lalu **Refresh**. Repo publik dapat dibaca tanpa token. Untuk repo privat:

- Gunakan login `gh` untuk GitHub atau `glab` untuk GitLab yang sudah ada.
- Pilih **Koneksi akun**, isi provider, host, dan token baca. Token disimpan terenkripsi dengan **Windows DPAPI CurrentUser**, terikat akun Windows pemiliknya.
- Environment `GH_TOKEN`/`GITHUB_TOKEN` hanya untuk `github.com` secara default; `GH_HOST`/`GITHUB_HOST` mengikat host lain. Token enterprise `GH_ENTERPRISE_TOKEN`/`GITHUB_ENTERPRISE_TOKEN` memerlukan binding host eksplisit. `GITLAB_TOKEN`/`GLAB_TOKEN` memakai `gitlab.com` atau host pada `GITLAB_HOST`.

GitHub memerlukan izin baca repo, PR, dan issues sesuai jenis token/reponya; GitLab memerlukan `read_api`. Jangan menaruh token dalam source atau command line. Koneksi perlu dikonfigurasi ulang saat pindah komputer/akun Windows.

Integrasi remote memakai GET. Maksimal 300 item per jenis per repo dimuat setiap refresh; hasil parsial diberi label. Cache lama tetap terlihat dengan penanda jika API gagal. Host perusahaan dengan API di root didukung; instalasi pada subpath khusus perlu penyesuaian API base. Dashboard tidak melakukan push, merge, close issue, atau deployment otomatis.

## Ringkasan dan progres

Grafik memakai event tersimpan dengan batas tanggal **Asia/Jakarta**. Data kosong tampil kosong/nol; aktivitas yang belum pernah dicatat tidak direkonstruksi. **Lampu Sehat** menghitung perubahan status, bukan uptime.

Sesi Claude baru melaporkan metadata statusline. Pengamatan biaya pertama menjadi baseline; hanya kenaikan berikutnya masuk grafik. Angka itu **setara API dari CLI, bukan tagihan langganan**. USD Codex dan sisa kuota tidak diestimasi. Worker lama mendapat statusline pada peluncuran sesi berikutnya.

Tracker menyimpan laporan publik, keputusan, dan status tugas; tidak mengambil reasoning internal model. Worker bisa melapor dengan CLI lokal:

```powershell
node scripts/desk.mjs help
node scripts/desk.mjs progress '@progress.json'
```

Contoh `progress.json`:

```json
{
  "worker": "worker-id",
  "phase": "build",
  "next": "Menjalankan pengujian",
  "report": "Validasi form selesai; pengujian sedang dijalankan."
}
```

Gunakan `done`/`fail` sesuai schema `help` untuk hasil tugas. Tugas yang sudah dikirim tidak dikirim ulang otomatis ketika sesi terputus; periksa hasil terakhir sebelum menugaskan ulang.

## Struktur dan data lokal

```text
config/layouts/agent-desk.json  Layout native tiga panel
config/mods/desk/              UI, layar, grafik, tracker, tema
config/themes/                20 palet terminal dan antarmuka
scripts/                      Launcher, CLI, workflow, integrasi, setup
templates/control-room/       Template repo percobaan
tests/                        Tes Node, SQLite, dan Git sementara
docs/                         Verifikasi dan screenshot
```

| Lokasi lokal — diabaikan Git | Isi |
| --- | --- |
| `config-base/runtime.json` | Profil Windows dan override command provider; lihat `runtime.example.json`. |
| `data/desk.sqlite` | Proyek, worker, tugas, keputusan, event, metadata pemakaian. |
| `data/connections.json` | Token terlindungi DPAPI. |
| `data/herdr-core/agent-desk/` | State dan riwayat terminal native. |
| `worktrees/` | Checkout tiap worker; simpan jika masih ada pekerjaan. |
| `runtime/`, `downloads/` | Binary resmi dan arsip rilis. |
| `control-room/` | Repo percobaan lokal. |

Provider native dan instalasi npm umum dideteksi otomatis. Untuk lokasi lain, atur `providers.claude` atau `providers.codex` pada runtime lokal: `{ "command": "C:\\path\\provider.exe", "args": [] }`.

Menutup jendela tidak menghentikan worker/monitor. **Stop** meminta interupsi dan membatalkan tugas antrean. Reboot menghentikan proses; buka launcher, pilih **Mulai** setelah sesi kembali menjadi shell, dan gunakan resume provider bila perlu.

## Pengembangan

```powershell
npm test
node scripts/control.mjs app check "$PWD/config/mods/desk"
```

Tes mencakup SQLite, antrean lintas koneksi, cancellation, worktree, status provider, remote/paginasi, binding host token, cache, tanggal, biaya, installer, dan tema. CI memakai Windows dan Node 24.

Preview native terpisah, tanpa model/proyek nyata:

```powershell
npm run preview:ui
node scripts/preview.mjs do desk.summary
node scripts/preview.mjs shot summary.png
npm run preview:stop
```

Preview memakai app home, state, dan core session terpisah di `.preview/`. Fixture diberi label DATA UJI; aksi kerja nyata dinonaktifkan. Baca [catatan verifikasi](docs/verification.md). Respons model/login kedua provider dan DPAPI akun desktop belum teruji end-to-end dari sesi coding terbatas ini; coba tugas kecil dari Windows biasa setelah login.

## Pemecahan masalah

- **Pipe Access denied**: core dimiliki konteks Windows lain, misalnya elevated/SSH. Hentikan core dari konteks pemiliknya lalu buka launcher dari desktop biasa. Jangan reset kredensial/database provider.
- **Worker belum aktif**: buka terminalnya, periksa login/error, pilih **Mulai** setelah program sebelumnya keluar ke shell.
- **Layout**: **Ctrl+Shift+L** memilih layout; **Ctrl+Alt+Shift+Esc** adalah escape hatch Herdr.
- **Setup belum lengkap**: jalankan ulang `node scripts/install.mjs`. Konfigurasi yang sudah ada dipertahankan.

## Lisensi dan upstream

[Apache-2.0](LICENSE); atribusi pada [NOTICE](NOTICE). Kustomisasi komunitas ini tidak berafiliasi dengan Herdr, Anthropic, atau OpenAI. CLI dan akun model disiapkan terpisah.

Versi awal terverifikasi: Herdr app **0.1.21**, core **0.1.23**. Installer mesin baru mengambil rilis resmi terbaru; kompatibilitas versi selanjutnya perlu diperiksa. Binary tidak disertakan dalam Git. Lisensi dan third-party notices upstream tetap ada dalam hasil ekstraksi.

[Herdr](https://herdr.dev/) · [Panduan](https://herdr.dev/guide/) · [Herdr App](https://github.com/herdrdev/herdr-app) · [Herdr Core](https://github.com/herdrdev/herdr-core).

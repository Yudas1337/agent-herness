# Agent Desk untuk Herdr

Dashboard lokal seperti referensi video: proyek/worker di kiri, sesi Claude atau Codex di tengah, serta board aktivitas dan inbox keputusan di kanan. Ini konfigurasi dan mod untuk **Herdr asli**, bukan aplikasi web pengganti.

## Buka

Klik dua kali **Buka Agent Desk.cmd** di folder ini melalui Windows Explorer. Node.js sudah tersedia pada komputer ini.

Peluncuran pertama merapikan ulang sesi uji `agent-desk` yang dibuat dari sesi coding terbatas, lalu membuka Herdr dengan akses akun Windows kamu. Hanya runtime portable ini yang ditargetkan; aplikasi/akun Claude dan Codex lain tidak dihentikan. Riwayat terminal dan worktree disimpan. Setelah itu launcher hanya membuka dashboard yang sama.

Claude akan meminta konfirmasi kepercayaan folder, dan provider mungkin meminta login. Jawab langsung di terminalnya setelah membaca permintaan tersebut. Izin provider tidak dilewati. Jika sesi belum aktif, pilih **Buka**, baca pesan error/login, lalu gunakan **Mulai** setelah program sebelumnya sudah keluar ke PowerShell.

## Mulai bekerja

1. Klik **+ Proyek** dan pilih repo Git lokal dengan minimal satu commit.
2. **Koordinator** awal memakai Claude Code; **Worker Codex** awal tersedia sebagai sesi terpisah. Keduanya berada di repo percobaan “Ruang kendali”, belum mengerjakan proyek bisnis kamu.
3. Untuk proyek nyata, klik **+ Koordinator** atau **+ Worker**, pilih proyek, provider, dan nama. Kamu boleh memakai koordinator Codex juga.
4. Klik nama koordinator dan beri perintah, misalnya:

   > Lihat proyek yang terdaftar. Untuk proyek X, usulkan worker backend dengan Claude dan frontend dengan Codex. Tuliskan lingkup tugas masing-masing dan tunggu keputusan saya di Inbox.

5. Tinjau usulan di **Inbox**, lalu **Setujui & jalankan** atau **Tolak**. Worker dibuat dalam worktree terpisah dari commit HEAD repo yang dipilih. Perubahan lokal yang belum dikomit tidak ikut disalin.
6. Klik worker untuk berbicara langsung; gunakan **+ Tugas** di kartu worker jika tugas perlu tercatat di board. **Stop** meminta interupsi dan membatalkan tugas tercatat yang masih antre.
7. **Files** dan **Changes** membuka file/diff untuk sesi yang dipilih. Tidak ada push, merge, deployment, atau migrasi otomatis.

Tugas dari board antre sampai provider siap dan maksimal dua tugas tercatat berjalan sekaligus. Proses monitor lokal mengelola antrean, termasuk saat jendela ditutup. Jika monitor tidak berjalan, buka kembali launcher. Chat langsung di terminal tetap memakai perilaku dan kontrol provider masing-masing.

## Yang tampil di board

- Status agent berasal dari Herdr/OSC provider, bukan angka demo. “Belum aktif” berarti proses agent belum tersedia; periksa terminalnya.
- Hasil tugas tercatat ketika worker melaporkan `desk done` atau `desk fail`. Jika worker berhenti tanpa laporan, minta ringkasan dan pencatatan hasil, atau gunakan Stop untuk membatalkan tugas tercatat.
- Inbox aplikasi berisi usulan dan pertanyaan workflow. Persetujuan command/tool bawaan Claude/Codex dijawab di terminal provider; kartu “agent membutuhkan jawaban” membukanya.
- Biaya dan sisa kuota ditandai tidak tersedia. Tidak ada angka perkiraan atau saldo buatan.
- Jika model/proses terputus, tugas yang sudah dikirim tidak dikirim ulang otomatis. Baca hasil terakhir sebelum menugaskan ulang.

## File dan data

| Lokasi | Isi |
|---|---|
| `config/layouts/agent-desk.json` | Layout tiga panel |
| `config/mods/desk/` | Antarmuka dashboard |
| `scripts/` | Launcher, antrean, worker, dan CLI `desk` |
| `config-base/runtime.json` | Path profil Windows pemilik akun CLI; tanpa token |
| `control-room/` | Repo awal untuk pengenalan/percobaan |
| `worktrees/` | Checkout terpisah setiap worker; jangan dihapus jika ada pekerjaan |
| `data/desk.sqlite` | Proyek, worker, tugas, keputusan |
| `data/herdr-core/agent-desk/` | State dan riwayat terminal Herdr |
| `runtime/` | Binary resmi Herdr app dan core, beserta lisensi |

Autentikasi tetap memakai konfigurasi CLI pengguna yang sudah ada. Tidak ada token yang disalin ke workspace. Menutup jendela tidak menghentikan pekerjaan; reboot menghentikan proses. Setelah reboot, native Herdr mengembalikan terminal sebagai shell; klik **Mulai** lalu gunakan `/resume` milik provider bila ingin melanjutkan percakapan sebelumnya.

Layout dan mod bawaan Herdr tetap tersedia lewat **Ctrl+Shift+L**. Mod pribadi `desk` dan layout `agent-desk` tidak mengubah file mod bawaan. Untuk keluar dari masalah layout, Herdr menyediakan **Ctrl+Alt+Shift+Esc**.

## Pengujian

```powershell
node --test tests/*.test.mjs
node scripts/control.mjs app check "$PWD/config/mods/desk"
node scripts/control.mjs app status
```

Lihat [docs/verification.md](docs/verification.md) untuk hasil dan batas pengujian. `node scripts/desk.mjs help` menjelaskan schema CLI untuk koordinator/worker. Pada PowerShell, gunakan argumen `@file.json` untuk payload JSON agar tanda kutip tidak berubah saat memanggil executable.

## Pembaruan dan sumber

Binary awal: Herdr app **0.1.21**, core **0.1.23**. Archive diunduh dari server resmi dan SHA-256 dicocokkan dengan manifest resmi sebelum diekstrak. Update otomatis dimatikan untuk instalasi portable ini; periksa rilis upstream sebelum mengganti binary secara manual. Herdr dilisensikan Apache-2.0; lisensi dan third-party notices berada di direktori runtime.

- https://herdr.dev/
- https://herdr.dev/guide/
- https://github.com/herdrdev/herdr-app
- https://github.com/herdrdev/herdr-core

Folder `../agent-desk` adalah scaffold percobaan awal yang dibatalkan ketika pengguna memilih Herdr. Launcher aplikasi ada di folder **herdr-workspace** ini.

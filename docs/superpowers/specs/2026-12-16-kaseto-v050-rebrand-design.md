# Kaseto v0.5.0: rebrand editorial, logo R1, dan audit state

Tanggal: 2026-12-16 · Status: draft, menunggu persetujuan

## Maksud

Aplikasi baru berganti nama dari "YouTube to MP3 & MP4" menjadi **Kaseto**
(commit `1c46098`). v0.5.0 adalah rilis pertama dengan nama itu, jadi
identitasnya harus utuh sekaligus: logo, ikon, website, dan tampilan app.
Arahnya "signature editorial" yang kalem: terasa seperti sampul kaset (J-card)
atau liner notes, bukan eksentrik.

Rebrand juga jadi kesempatan membereskan state yang jarang dilihat developer
tapi pasti dilihat user: layar pertama instalasi baru, error, offline,
loading, dan antrean kosong. Temuan diambil dari spike yang dijalankan
langsung (lihat "Bukti").

## Tujuan

1. Logo R1 dipakai di app (header, ikon Windows, favicon) dan website.
2. App dan website memakai palet, font, dan aturan warna yang sama.
3. User baru bisa memasang tool dari layar pertama dengan satu tombol.
4. Setiap error menyebut penyebab yang benar dan hanya menawarkan aksi yang
   bisa menolong.
5. Satu penyebab menghasilkan satu pesan, bukan beberapa yang bertumpuk.

## Non-goal

- Tidak mengubah alur konversi, preset, antrean, atau API selain yang
  disebut di sini.
- Tidak mengubah nama teknis `yt-to-mp3` (data dir, exe, folder instalasi,
  AppId, key localStorage `yt2mp3.*`).
- Tidak menambah fitur baru di website (konten tetap, hanya tampilan).
- Tidak memasang tool otomatis tanpa klik user.

## Anti-goal

- Tampilan yang terasa "template AI": krem + serif tebal + terakota, atau
  dekorasi yang tidak membawa informasi.
- Font atau aset yang dimuat dari CDN (CSP app: `font-src 'self'`).
- Rebrand setengah jadi: bagian UI yang masih memakai biru/Archivo lama.

## Pendekatan yang dipertimbangkan

| Bagian | Dipilih | Alternatif | Alasan |
|---|---|---|---|
| Ikon dari R1 | **A.** `scripts/icon` menggambar R1/R3 dan menulis set lengkap ke `packaging/icons/` | B. Set buatan tangan seperti Oktober (SVG baru, ekspor manual Figma/Inkscape); C. render SVG dengan `oksvg` | Bisa diulang tanpa langkah manual; kontrol per piksel untuk 16 px; tanpa dependency baru. Dipilih ulang setelah builder check menemukan bahwa ikon sekarang adalah set buatan tangan yang hanya disalin oleh `scripts/icon`. |
| Install tool di layar pertama | **A.** Frontend memanggil `POST /api/tools/install` berurutan | B. Endpoint baru `install-all` | API sudah cukup; gagal di satu tool cukup diulang untuk tool itu. |
| Website | **A.** Restyle komponen Astro yang ada | B. Tulis ulang dari mockup | i18n, SEO, dan test tetap; struktur konten sudah benar. |
| Token app ↔ website | **A.** Salin token, daftar resmi di dokumen ini | B. Package bersama | Dua repo pribadi; package bersama berlebihan. |

Semua pilihan di atas disetujui Irfan pada 2026-12-16.

## Sistem visual (sumber kebenaran)

### Token warna

Nama token sama dengan yang sudah dipakai app dan website, jadi cukup nilai
yang berganti. `--line-strong` baru.

| Token | Terang | Gelap | Peran |
|---|---|---|---|
| `--paper` | `#e9ebe5` | `#141617` | latar halaman |
| `--surface` | `#f4f5f1` | `#1b1e1f` | kartu, dialog, tabel |
| `--sunken` | `#dfe2db` | `#0f1112` | area cekung, log, skeleton |
| `--ink` | `#1c1e1f` | `#e6e7e2` | teks utama, **tombol aksi utama** |
| `--muted` | `#5d635f` | `#9ba19c` | teks sekunder |
| `--line` | `#cbd0c8` | `#2c3032` | garis pemisah dekoratif |
| `--line-strong` | `#7f867f` | `#6b726d` | **garis tepi input dan kontrol** (≥ 3:1) |
| `--signal` | `#2e4a6b` | `#93acd0` | terpilih, fokus, progres, tautan |
| `--signal-ink` | `#2e4a6b` | `#b3c6e0` | teks berwarna signal |
| `--on-signal` | `#f4f5f1` | `#141617` | teks di atas signal |
| `--amber` | `#93650f` | `#d9a54a` | peringatan |
| `--clip` | `#a8402f` | `#e27a68` | error, aksi destruktif |
| `--shadow` | `none` | `none` | editorial: batas lewat garis, bukan bayangan |
| `--radius` | `8px` | `8px` | |

Kontras teks (diukur): ink 15.3:1, muted 5.6:1, signal 8.3:1, amber 4.7:1,
clip 5.6:1 di terang; semua ≥ 5.7:1 di gelap. `--line-strong` 3.4:1.

**Aturan warna:** tinta (`--ink`) = aksi (Analyze, Convert, Install).
Biru (`--signal`) = keadaan (pilihan aktif, fokus, progres, tautan).
Berlaku untuk semua komponen, termasuk segmented control Audio/Video.

### Tipografi

| Peran | Font | Paket | Pemakaian |
|---|---|---|---|
| Display | Newsreader (variable, opsz) | `@fontsource-variable/newsreader` | Hemat: nama merek, judul kartu, judul bagian, judul dialog, judul bagian Settings |
| Body/UI | Hanken Grotesk (variable) | `@fontsource-variable/hanken-grotesk` | Semua teks lain |
| Utilitas | JetBrains Mono (sudah ada) | `@fontsource-variable/jetbrains-mono` | Angka, durasi, ukuran, header tabel, log |

- Header tabel: mono 11 px, huruf kapital, `letter-spacing: .09em`, muted.
- Archivo dihapus dari app (`@fontsource-variable/archivo` dilepas).
- Font di-bundel, tidak ada `@import` ke Google Fonts.

### Logo

- **R1** (≥ 32 px) dan **R3** (≤ 24 px, tanpa trapesium bawah). Geometri
  di `design-preview/kaseto-logo-k3.html`, viewBox 64:
  - R1: badan `rect x3 y8 w58 h48 rx9`, jendela dilubangi
    `rect x9 y16 w46 h23 rx5.5`, trapesium bawah dilubangi
    `M18.5 56 L22.5 46 H41.5 L45.5 56` (stroke 3), huruf K
    `M17.5 20 V35 M19.4 27.5 L26.5 20 M19.4 27.5 L26.5 35` (stroke 4.2,
    round cap/join), "o" `circle cx42.5 cy27.5 r6.4`.
  - R3: badan `rect x3 y11 w58 h42 rx9`, jendela `rect x9 y20.5 w46 h23
    rx5.5`, K `M17.5 24.5 V39.5 M19.4 32 L26.5 24.5 M19.4 32 L26.5 39.5`,
    o `circle cx42.5 cy32 r6.4`.
- Di UI (header app, header website) logo digambar inline dengan
  `currentColor` sehingga ikut tema.
- **Ikon aplikasi** (ICO, PNG, favicon): *keputusan Claude, bisa dikoreksi*:
  kaset warna `#f4f5f1` di atas tile `#2e4a6b` bersudut bulat, supaya
  terbaca di taskbar terang maupun gelap. Ukuran 16–24 memakai R3.

## Bagian 1: ikon (`scripts/icon`)

Keadaan sekarang: `packaging/icons/` berisi set buatan tangan (commit
`8bcba27`: gradasi biru, segitiga play + bar) dan `scripts/icon` keluar
lebih awal bila `packaging/icons/icon.ico` ada, lalu hanya menyalin set itu
ke `packaging/windows/` dan `web/public/`. Geometri prosedural lama tidak
pernah berjalan.

Yang berubah:

- `scripts/icon` menjadi **pembuat** isi `packaging/icons/`: menggambar
  R1/R3 dan menulis set lengkap dengan nama file yang sama seperti sekarang:
  `icon.svg`, `icon.ico` (16, 24, 32, 48, 64, 128, 256), PNG 16, 32, 48,
  64, 128, 180, 192, 256, 512, `icon-512-maskable.png` (tanpa sudut bulat,
  simbol di dalam ruang aman 80%), `icon-1024.png`, dan
  `icon-1024-fullbleed.png` (tile penuh tanpa sudut, untuk OS yang
  memotong sendiri). Ukuran ≤ 24 px memakai R3.
- Langkah salin yang ada tetap dipakai untuk mendistribusikan set itu;
  pemeriksaan "keluar lebih awal" diganti supaya `make icon` selalu
  menggambar ulang lalu menyalin.
- Geometri lama (sampul + gelombang) dan komentar yang menjelaskannya
  dihapus. `BACA-SAYA.txt` diperbarui: set ini dihasilkan `make icon`,
  jangan diedit manual.
- Primitif yang dibutuhkan: rounded rect, segmen garis berujung bulat
  (capsule), lingkaran, dan pengurangan bentuk (lubang), dengan
  antialiasing. Tanpa dependency baru.
- `web/index.html` dan manifest yang merujuk ikon (mis. `icon-180.png`)
  tetap berfungsi tanpa perubahan nama file.
- Website memakai salinan `favicon.svg`, `favicon.ico`, dan `icon-192.png`
  dari keluaran app.
- Lembar preview (`previewSheet`) dipakai untuk memeriksa 16/24/32/48 px
  sebelum commit.

## Bagian 2: restyle app

Dasarnya spike `spike-editorial.css` (~100 baris), dipindahkan ke file CSS
yang ada sesuai tempatnya (token di `index.css`, dll.), bukan file tambahan.

Selain token dan font, yang harus ikut:

- Serif untuk: `.brand-name`, judul kartu, judul antrean, judul dialog,
  judul grup, **judul bagian di Settings** dan **judul dialog Logs**.
- Header app: logo inline R1 menggantikan `<img src="/icon.svg">`.
- Panel log: warna terminal hard-coded diganti token (`--sunken`, `--ink`,
  `--muted`, `--amber`, `--clip`).
- Sampul placeholder di antrean (`Cover.tsx`): palet baru.
- Input, select, dan kontrol lain memakai `--line-strong` untuk garis tepi.
- Tombol utama memakai ink; segmented control aktif memakai signal.
- Tidak ada `box-shadow` pada kartu/tabel/dialog; batas lewat `--line`.
- Override warna lama di luar `index.css` (mis. `studio.css` menimpa
  `--signal` dengan biru lama di mode gelap) dihapus.
- Spike `spike-editorial.css` hanya referensi (memuat font dari Google
  Fonts, ada di worktree scratchpad), bukan kode yang disalin mentah.

## Bagian 3: state

### 3.1 Layar pertama (tool belum terpasang)

Kondisi: health sudah dimuat dan yt-dlp atau FFmpeg belum siap (termasuk
tool yang tidak ada di folder data maupun di PATH).

- Kartu capture berubah jadi **kartu persiapan**, menggantikan judul
  "Start a new download":
  - Judul serif: "Siapkan Kaseto" / "Set up Kaseto".
  - Teks: Kaseto memakai dua tool gratis, yt-dlp untuk mengambil video dan
    FFmpeg untuk mengonversi. Keduanya diunduh dari sumber resminya dan
    diperiksa checksum-nya.
  - Daftar hanya tool yang belum siap. ffprobe dihitung bagian dari baris
    FFmpeg. Tiap baris: nama, status (menunggu, mengunduh dengan persen,
    memasang, selesai, gagal). "Memasang" adalah label untuk fase
    `extracting` yang sudah ada; tidak ada fase "verifying" terpisah karena
    checksum dihitung selama unduhan. Tidak ada perubahan API.
  - Tombol ink: "Pasang keduanya" (atau "Pasang FFmpeg" jika hanya satu).
  - Tautan sekunder: "Buka pengaturan tool".
- Tombol memanggil `api.installTool` berurutan, yt-dlp lalu FFmpeg, hanya
  untuk yang belum siap. Kemajuan dibaca dari field `progress` di
  `GET /api/tools` seperti yang sudah dipakai Settings.
- Satu tool gagal: barisnya menampilkan pesan dari `messageFor` dan tombol
  "Coba lagi" untuk tool itu saja; tool lain tetap jalan.
- Selama kartu ini tampil: banner `.setup` di atas dan chip "Tools
  incomplete" di header disembunyikan. Input URL nonaktif.
- *Keputusan Claude:* kartu ini juga tampil bila hanya FFmpeg yang belum
  ada, dan analisis ikut nonaktif. Sekarang `canAnalyze` hanya memeriksa
  yt-dlp, sehingga user tanpa FFmpeg bisa menganalisis lalu pasti gagal saat
  konversi (MP3 dan penggabungan MP4 butuh FFmpeg). Memblokir lebih awal
  menghindari jalan buntu itu; alur konversinya sendiri tidak berubah.
- Setelah semua siap: kartu kembali ke keadaan normal tanpa reload.

### 3.2 Error analisis

- **Bug backend:** yt-dlp menulis "This video is unavailable", tapi pola di
  `internal/infrastructure/ytdlp/errors.go` hanya mengenali
  "video unavailable" dan "this video is not available", sehingga jatuh ke
  `DOWNLOAD_FAILED` (transient). Tambah pola `video is unavailable` →
  `CodeVideoUnavailable`, `ClassPermanent`, dengan test di samping test pola
  yang sudah ada (`ytdlp_test.go`).
- Di konteks analisis, `DOWNLOAD_FAILED` ditampilkan sebagai
  "Kaseto tidak bisa membaca video ini. Periksa koneksi lalu coba lagi."
  (key baru, dua bahasa). Kata "Download"/"Unduhan" tidak dipakai di
  analisis.
- Tombol "Coba lagi" disembunyikan untuk kode permanen: `VIDEO_PRIVATE`,
  `VIDEO_UNAVAILABLE`, `GEO_BLOCKED`, `AGE_RESTRICTED`,
  `LIVE_NOT_SUPPORTED`, `UNSUPPORTED_URL`, `INVALID_URL`,
  `PLAYLIST_UNAVAILABLE`, `PLAYLIST_SEED_REQUIRED`. `TOOL_OUTDATED` tetap
  dengan tombol update yang sudah ada.

### 3.3 Input bukan link

- Form URL memakai `noValidate`; tooltip bawaan browser tidak muncul lagi.
- Teks yang bukan URL http(s) ditolak di klien dengan pesan inline milik
  app, dua bahasa: "Tempel link YouTube (youtube.com atau youtu.be)." Link
  non-YouTube tetap divalidasi backend (`UNSUPPORTED_URL`).

### 3.4 Offline / koneksi putus

- Hanya **satu** pesan: banner `app.connectionLost`. Selama terputus, error
  turunan (error kartu capture, error memuat riwayat) tidak ditampilkan.
- Titik status di status bar: hijau saat tersambung, **amber** saat
  "Menyambung ulang…". Hijau sekarang hard-coded `#24b978`; dijadikan token
  `--ok` di app dan website (nilai dipilih builder, kontras ≥ 3:1 terhadap
  `--surface` di kedua tema).
- Setelah tersambung kembali, banner hilang sendiri dan daftar dimuat ulang
  (perilaku sekarang).

### 3.5 Loading analisis

- Skeleton mengikuti layout hasil: blok preview 16:9 di kiri, 4–5 baris
  field di kanan, memakai `--sunken`.
- Judul kartu menjadi "Membaca video…" / "Reading video…" selama analisis.
- Animasi shimmer dimatikan saat `prefers-reduced-motion: reduce`.

### 3.6 Antrean kosong

- Di tengah area tabel: tanda R1 kecil warna muted dan satu kalimat.
  - Tanpa riwayat: "Belum ada unduhan. Hasil konversi akan muncul di sini."
  - Ada filter/pencarian tanpa hasil: pesan "tidak ada yang cocok" yang
    sudah ada, plus tombol "Hapus filter".

### 3.7 Progres dan selesai

- Baris yang sedang diproses: persen (mono) di samping bar, dari field
  `progress` job; tanpa persen jika `progress` null.
- Status selesai: ikon centang kecil + label, warna ink (bukan muted).
- Lebar kolom tabel tetap antar state (`table-layout: fixed` dengan lebar
  kolom eksplisit), supaya kolom tidak bergeser saat isi berubah.

### 3.8 Toast dan preview

- Toast tidak menutup status bar atau pagination: posisinya dinaikkan di
  atas status bar.
- Teks judul yang ditumpuk di atas thumbnail preview diberi scrim gradasi
  agar terbaca di thumbnail terang.

## Bagian 4: website (`yt-to-mp3-site`)

Restyle komponen yang ada mengikuti `design-preview/kaseto-liner-notes.html`:

| Komponen | Perubahan |
|---|---|
| `global.css` | Token di atas; font di-bundel lewat fontsource (bun). Catatan: website sekarang mendeklarasikan Archivo tapi tidak pernah memuatnya. |
| `Header.astro` | Logo inline R1 + nama serif |
| `Hero.astro` | Judul serif, CTA ink; J-card "Side A — Audio / Side B — Video" sebagai elemen khas. Di layar < 900 px J-card turun ke bawah teks hero dan kolomnya fleksibel |
| `HowItWorks.astro` | Daftar bernomor gaya tracklist (urutan memang bermakna) |
| `Features`, `Screenshots`, `Verify`, `Downloads`, `Faq`, `Footer`, `LanguageBanner` | Token, tipografi, garis; konten tetap |

- Konten, i18n key, URL, dan test tetap. Key i18n baru hanya jika J-card
  butuh teks yang belum ada, dan ditambahkan ke EN dan ID.
- Pengecualian konten: jawaban FAQ `faq.a2` (EN dan ID) yang menyuruh
  memasang tool lewat Settings → Tools diperbarui supaya sesuai kartu
  persiapan di layar pertama.
- Favicon dan ikon dari keluaran Bagian 1.

## Batasan

- App `web/` memakai npm (lockfile); website memakai bun.
- CSP app tetap `font-src 'self'`.
- Komentar kode di repo ini berbahasa Indonesia (konvensi repo); commit
  message bahasa Inggris.
- Kenaikan ukuran binary karena font: usahakan < 1 MB; impor hanya subset
  latin dan latin-ext jika fontsource menyediakannya.

## Pengujian

- Backend: test pola error baru (`go test ./internal/infrastructure/ytdlp`).
- Frontend (vitest): kartu persiapan (urutan install, gagal sebagian),
  tombol retry tersembunyi untuk kode permanen, validasi input bukan link,
  error turunan tersembunyi saat offline, empty state dua varian.
- `npm run check:i18n` untuk key baru.
- Website: `bun run check`.
- Manual (Browser pane): first-run dengan tool tersembunyi, video tidak
  ada, offline, terang/gelap, layar sempit.

## Yang diserahkan ke builder

- Pembagian commit dan urutan pengerjaan.
- Nama class CSS dan struktur komponen baru.
- Detail skeleton, ukuran ikon centang, nilai jarak.
- Teks final selain yang dikutip di sini, mengikuti nada yang sama.

## Setelah selesai

Tag `v0.5.0` (draft release) dengan catatan dua bahasa "sekarang bernama
Kaseto". Menunggu izin Irfan.

## Bukti

Spike sekali pakai (worktree terpisah di scratchpad, tidak di-commit):
restyle ~100 baris CSS, diuji pada analisis + konversi nyata, video yang
tidak ada, teks bukan link, backend dimatikan, tool disembunyikan dari PATH,
panel log, dan Settings, terang dan gelap.

# PRD — BranchX Referral Tracking & Reward (MVP)

Dec 6, 2026 · @Gagas Surya Laksana

## Ringkasan

BranchX adalah aplikasi web internal untuk KCP Jakarta Taman Ismail Marzuki (kode unit 12301, Area Cikini) untuk mencatat, memverifikasi, dan memberi reward atas referral produk dari seluruh 23 personel cabang. Aplikasi hanya memakai data yang dicatat cabang sendiri dan tidak bergantung pada data dari pusat.

- **Pencatatan:** setiap referral menyimpan perujuk dan pemroses.
- **Verifikasi:** bukti diperiksa di cabang dengan mekanisme maker–checker.
- **Reward:** hak reward dihitung dari referral terverifikasi.
- **Klaim:** referral terverifikasi bisa diekspor sebagai paket bukti untuk diajukan ke pusat.

## Latar belakang masalah

Pimpinan cabang menilai beberapa produk KCP TIM berkinerja rendah sebagian karena referral yang sudah berhasil dijual cabang tidak terhitung di report pusat.

- Personel cabang menawarkan produk sampai produk diterima nasabah.
- Di report pusat, hasil tersebut tidak tercatat atas nama cabang, sehingga KPI cabang dan personel turun.
- Cabang tidak punya catatan terstruktur untuk membuktikan dan menagih koreksi.
- Data detail per transaksi dari pusat sulit dan lama diperoleh karena birokrasi, jadi solusi harus berjalan dengan data cabang saja.

Pada Dashboard Kinerja minggu ke-3 November 2026, KCP TIM memperoleh total poin 86,507: peringkat 26 dari 34 cabang kelas B.1 dan 97 di seluruh region. Menurut riwayat peringkat, KCP TIM sudah 16 kali masuk Bottom 10 kelas B.1.

Dugaan titik putus atribusi (perlu divalidasi): kode referral tidak wajib diisi di sistem origination, aplikasi diproses unit atau kanal lain, atau ada input manual di pusat.

## Tujuan dan metrik keberhasilan

MVP berhasil jika setiap referral di KCP TIM tercatat dengan perujuk dan pemroses yang jelas, terverifikasi dengan bukti, dan menghasilkan hak reward yang bisa dipertanggungjawabkan.

**Tujuan**

1. Mencatat referral setiap personel sejak penawaran, dengan perujuk dan pemroses yang jelas.
2. Memverifikasi referral di cabang dengan bukti dan mekanisme maker–checker.
3. Menghitung hak reward secara transparan dari referral terverifikasi.
4. Menyediakan paket bukti referral terverifikasi untuk klaim koreksi ke pusat.

**Non-tujuan (di luar MVP)**

- Analisis KPI cabang dan rekonsiliasi dengan file Dashboard Kinerja; kandidat pengembangan berikutnya.
- Meminta data baru atau akses ke sistem pusat.
- Integrasi ke core banking atau sistem origination.
- Pembayaran reward; sistem hanya menghitung hak reward.
- Dipakai di cabang lain; MVP hanya untuk KCP TIM.

**Metrik**

| Metrik | Definisi | Target awal |
| --- | --- | --- |
| Partisipasi perujuk | Personel yang mencatat minimal 1 referral per bulan ÷ 23 personel | Ditetapkan bersama Branch Manager |
| Referral terverifikasi | Jumlah referral Terverifikasi Cabang per bulan | Naik dari baseline Fase 0 |
| Kecepatan verifikasi | Referral Booked yang diverifikasi dalam 3 hari kerja | Ditetapkan setelah baseline |
| Tingkat penolakan | Referral ditolak verifikator ÷ referral yang diajukan | Dipantau; lonjakan berarti bukti atau proses perlu dibenahi |
| Waktu input | Waktu rata-rata mencatat satu referral | Di bawah 1 menit |

## Pengguna dan peran

Seluruh 23 personel KCP TIM bisa menjadi perujuk; peran lain di aplikasi mengikuti fungsi masing-masing di struktur cabang.

| Jabatan (jumlah) | Peran di BranchX | Akses data |
| --- | --- | --- |
| Branch Manager (1) | Pemilik proses: melihat dashboard referral cabang, memutus sengketa, mengajukan paket klaim, memverifikasi referral milik BOS dan BFTM | Semua data cabang |
| Branch Operation Supervisor (1) | Verifikator referral yang diproses CSR, CSA, dan Teller; juga perujuk | Referral tim operasional |
| BFTM (1) | Verifikator referral yang diproses BFTS dan PLA; juga perujuk dan pemroses | Referral tim bisnis |
| BFTS (1), PLA 1 (1) | Perujuk dan pemroses | Referral milik sendiri dan yang ia proses |
| Customer Service Representative (2), Customer Service Administrative (1), Teller (3) | Perujuk dan pemroses | Referral milik sendiri dan yang ia proses |
| Branch Business Control (1) | Admin dan kontrol: kelola data personel, master produk, dan aturan reward, tinjau audit log; tidak menjadi verifikator | Semua data cabang dan konfigurasi |
| Security (5), OB (4), Driver (2) | Perujuk saja: mencatat lead lalu menyerahkan nasabah ke pemroses | Lead milik sendiri |
| Area Head, Area Business Control Manager | Di luar MVP; kandidat akses baca di fase lanjutan | — |

**Aturan peran**

- Satu referral menyimpan dua orang: **perujuk** (yang membawa nasabah) dan **pemroses** (yang membuka atau memproses produk). Keduanya bisa orang yang sama.
- Tidak ada yang boleh memverifikasi referral miliknya sendiri, baik sebagai perujuk maupun pemroses.
- Branch Business Control dipisahkan dari verifikasi supaya fungsi kontrol tetap independen.
- Kotak BBC dan CSA bergaris putus-putus, begitu juga garis BFTM ke Branch Manager; ini menandakan garis lapor yang berbeda. Status kepegawaian Security, OB, dan Driver perlu dikonfirmasi karena menentukan bentuk reward yang boleh diberikan.
- Struktur cabang lain berbeda, jadi peran aplikasi dipetakan per jabatan lewat konfigurasi, bukan ditanam di kode.

## User stories

**Perujuk (semua personel)**

- Sebagai perujuk, saya ingin mencatat lead dari HP dalam kurang dari 1 menit, termasuk jika saya tidak punya akses ke sistem bank.
- Sebagai perujuk, saya ingin memilih pemroses yang menerima nasabah saya, agar referral tidak hilang saat diserahkan.
- Sebagai perujuk, saya ingin melihat status lead dan hak reward saya.

**Pemroses (CSR, CSA, Teller, BFTS, PLA)**

- Sebagai pemroses, saya ingin melihat lead yang diserahkan ke saya dan menandainya Booked dengan bukti (no. rekening, CIF, atau no. aplikasi).

**Verifikator (BOS, BFTM, Branch Manager)**

- Sebagai verifikator, saya ingin antrean referral yang menunggu verifikasi, lalu menyetujui atau menolaknya dengan alasan.

**Branch Manager**

- Sebagai Branch Manager, saya ingin melihat referral per personel, jabatan, dan produk, agar tahu siapa yang aktif dan produk apa yang paling banyak dirujuk.
- Sebagai Branch Manager, saya ingin memantau antrean verifikasi yang tertunda lebih dari 3 hari kerja.
- Sebagai Branch Manager, saya ingin memilih referral terverifikasi dan mengekspornya sebagai paket klaim beserta bukti.
- Sebagai Branch Manager, saya ingin memutus sengketa saat dua personel mengklaim nasabah yang sama.

**Branch Business Control**

- Sebagai BBC, saya ingin mengelola data personel dan peran aplikasinya, agar akses sesuai jabatan.
- Sebagai BBC, saya ingin mengatur daftar produk dan aturan reward, lalu mensimulasikan dampaknya sebelum disimpan.
- Sebagai BBC, saya ingin meninjau audit log verifikasi untuk mendeteksi pola yang janggal.

**Alur utama**

&#91;embedded content: alur referral KCP TIM · dari lead sampai reward\]

Referral baru menjadi hak reward setelah buktinya diverifikasi di cabang; referral yang sama juga bisa diekspor sebagai paket klaim ke pusat.

## Kebutuhan fungsional MVP

MVP terdiri dari enam fitur. P0 wajib ada di rilis pertama, P1 boleh menyusul.

**F1. Pencatatan lead (P0)**

- Semua personel bisa mencatat: produk, data nasabah minimal (CIF jika ada), tanggal, pemroses tujuan, catatan.
- Perujuk otomatis = personel yang login; waktu tercatat otomatis.
- Kombinasi nasabah + produk yang masih aktif tidak bisa dicatat dua kali; konflik diteruskan ke Branch Manager.
- Pemroses juga bisa mencatatkan lead atas nama perujuk saat nasabah datang langsung.
- Tampilan ramah HP; input selesai di bawah 1 menit.

**F2. Proses dan bukti (P0)**

- Status: Lead → Diproses → Booked; status akhir lain: Batal.
- Pemroses menandai Booked dengan no. rekening, CIF, atau no. aplikasi, plus lampiran opsional. Tanpa bukti, status Booked tidak bisa disimpan.
- Riwayat perubahan status tersimpan.

**F3. Verifikasi maker–checker (P0)**

- Referral Booked masuk antrean verifikator sesuai pemrosesnya: BOS untuk CSR, CSA, dan Teller; BFTM untuk BFTS dan PLA; Branch Manager untuk referral milik BOS dan BFTM.
- Verifikator menyetujui atau menolak dengan alasan; hasilnya **Terverifikasi Cabang** atau dikembalikan untuk revisi bukti.
- Sistem menolak verifikasi atas referral milik verifikator sendiri.

**F4. Perhitungan reward (P0)**

- Hak reward per personel per periode dihitung dari referral Terverifikasi Cabang, dibagi antara perujuk dan pemroses.
- Clawback otomatis saat referral dibatalkan dalam masa retensi.
- Simulasi: BBC bisa mengubah aturan dan melihat dampaknya sebelum disimpan.
- Rincian aturan ada di bagian Aturan reward.

**F5. Dashboard referral (P0; leaderboard P1)**

- Branch Manager: referral per personel, jabatan, dan produk; antrean verifikasi; rekap hak reward.
- Personel: referral milik sendiri, status, dan hak reward.
- Leaderboard personel per periode (P1).

**F6. Paket klaim (P1)**

- Branch Manager memilih referral terverifikasi dan mengekspornya ke Excel atau PDF beserta bukti.
- Status klaim (Draft → Diajukan → Diterima / Ditolak) diisi manual.

## Aturan reward dan pendanaan

Sistem menghitung hak reward tanpa terikat sumber dana; siapa yang membayar dan dalam bentuk apa adalah keputusan manajemen, bukan logika aplikasi.

**Syarat kelayakan**

- Referral berstatus Terverifikasi Cabang.
- Satu nasabah per produk hanya memberi reward untuk satu referral.
- Clawback: jika produk ditutup atau batal dalam masa retensi (default 3 bulan, bisa diatur per produk), reward dibatalkan pada periode berikutnya.

**Pembagian perujuk dan pemroses**

- Jika perujuk dan pemroses berbeda orang, hak reward dibagi dengan porsi yang diatur BBC per produk.
- Jika orangnya sama, ia menerima porsi penuh.
- Porsi default belum ditetapkan dan menjadi keputusan Branch Manager.

**Tipe aturan per produk (dikonfigurasi BBC)**

| Tipe | Rumus | Contoh penggunaan |
| --- | --- | --- |
| Poin | Poin per referral, tanpa nilai rupiah | Fase awal, berlaku untuk semua personel |
| Flat | Rp tetap per referral | Tabungan, Livin, merchant |
| Persentase | % × nominal, dengan batas atas | Kredit, deposito |
| Berjenjang | Nilai per referral naik setelah ambang jumlah per periode | Produk yang sedang didorong cabang |

Nilai rupiah dan persentase dalam MVP adalah data simulasi sampai ada keputusan resmi.

**Opsi pendanaan**

| Opsi | Kelebihan | Risiko |
| --- | --- | --- |
| Non-moneter di level cabang | Berjalan tanpa anggaran: poin, rekognisi, pertimbangan penilaian kinerja | Daya dorong lebih kecil |
| Anggaran cabang | Cepat dan dikendalikan cabang | Kewenangan anggaran cabang terbatas; insentif uang wajib mengikuti kebijakan remunerasi dan dikenai PPh 21 |
| Dana area atau region melalui skema insentif yang ada | Seragam dan sesuai kebijakan HC | Perlu persetujuan di luar cabang |

Rekomendasi: fase awal memakai reward poin dan rekognisi untuk semua personel. Bentuk reward bagi personel yang statusnya bukan pegawai organik (kemungkinan Security, OB, Driver) perlu dikonfirmasi ke Branch Manager, karena insentif untuk mereka bisa harus lewat vendor.

## Model data

Sepuluh entitas; referral adalah pusatnya, dan semua data berasal dari cabang sendiri.

| Entitas | Field utama | Relasi |
| --- | --- | --- |
| users | id, nip atau kode personel, nama, jabatan, peran aplikasi, status kepegawaian, aktif | Jabatan dipetakan ke peran lewat konfigurasi |
| products | id, nama, kategori, masa retensi (bulan), aktif | Punya satu aturan reward aktif |
| referrals | id, perujuk\_id, pemroses\_id, product\_id, cif, no\_rekening, no\_aplikasi, nominal, tanggal lead, status, bukti\_url | Milik satu perujuk dan satu pemroses |
| referral\_status\_logs | referral\_id, status lama, status baru, diubah oleh, waktu | Riwayat satu referral |
| verifications | referral\_id, verifikator\_id, hasil, alasan, waktu | Satu referral bisa diverifikasi ulang setelah revisi |
| disputes | id, referral\_id, pengaju\_id, alasan, keputusan, diputus oleh, waktu | Sengketa double-claim |
| claims | id, dibuat oleh, daftar referral\_id, status, catatan hasil, waktu | Memuat banyak referral |
| reward\_rules | product\_id, tipe, nilai, batas atas, ambang jenjang, porsi perujuk, porsi pemroses, berlaku mulai | Milik satu produk |
| reward\_ledger | user\_id, referral\_id, periode, nilai, peran (perujuk/pemroses), status (hak/clawback) | Satu baris per orang per referral layak |
| audit\_logs | user\_id, aksi, entitas, entitas\_id, waktu, IP | Mencatat semua aksi penting |

## Kebutuhan non-fungsional

Aplikasi menyimpan data nasabah, jadi keamanan, privasi, dan pemisahan tugas adalah syarat rilis.

**Keamanan dan privasi**

- Login wajib; idealnya memakai SSO internal bank. Jika belum tersedia, akun dikelola BBC dengan password kuat dan batas percobaan login.
- Akses berbasis peran (RBAC) ditegakkan di sisi server dan database (row-level security), bukan hanya di tampilan.
- Data nasabah dibatasi seperlunya; no. rekening dan CIF disamarkan di tampilan daftar.
- Data nasabah asli tidak dipakai untuk development atau demo; gunakan data dummy dengan struktur yang sama.
- Enkripsi saat transit (HTTPS) dan saat disimpan; lampiran bukti di storage privat dengan tautan yang kedaluwarsa.
- Mengikuti UU Pelindungan Data Pribadi dan kebijakan keamanan informasi bank; hosting harus disetujui unit IT dan keamanan.

**Pemisahan tugas dan audit**

- Tidak ada yang bisa memverifikasi referral miliknya sendiri; aturan ini ditegakkan sistem.
- BBC tidak bisa memverifikasi referral dan tidak bisa mengubah status referral.
- Semua aksi penting tercatat: login, input, ubah status, verifikasi, ubah aturan, ekspor klaim.
- Log audit tidak bisa diubah atau dihapus dari aplikasi.

**Kinerja dan kegunaan**

- Input lead selesai di bawah 1 menit dari HP, cukup sederhana untuk personel tanpa akses sistem bank.
- Antarmuka berbahasa Indonesia.

## Arsitektur dan teknologi

Aplikasi berjalan sepenuhnya lokal di atas Postgres, sehingga data tidak keluar ke cloud publik dan mudah dipindah ke server internal bank.

| Lapisan | Pilihan | Catatan |
| --- | --- | --- |
| Aplikasi | Next.js (App Router) + TypeScript | Frontend dan backend dalam satu repo |
| Database | PostgreSQL 16 lokal lewat Docker Compose | Volume persisten |
| Akses data dan migrasi | Drizzle ORM | Dialect Postgres; skema mengikuti bagian Model data |
| Login | Better Auth | Tabel auth di Postgres yang sama |
| Otorisasi | Row-level security Postgres | Identitas user dikirim per transaksi (`SET LOCAL app.user_id`), ditambah pengecekan di server |
| Lampiran bukti | Folder lokal di luar folder publik; MinIO jika perlu | Hanya bisa diakses lewat route yang terautentikasi |
| Ekspor | exceljs, @react-pdf/renderer | Untuk paket klaim dan rekap reward |
| UI dan form | Tailwind, shadcn/ui, react-hook-form, Zod | Ramah HP |
| Test | Vitest | Termasuk satu test untuk setiap aturan akses |

- Backup memakai `pg_dump` terjadwal.
- Development dan demo memakai data dummy; file atau data nasabah asli tidak masuk repo.
- Demo dijalankan dari laptop; pemakaian sungguhan butuh server yang disetujui IT bank.

## Risiko, asumsi, dan pertanyaan terbuka

Risiko terbesar adalah personel jarang mencatat dan verifikasi yang tidak bermakna; keduanya membuat data dan reward tidak dipercaya.

**Risiko dan mitigasi**

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Personel jarang mencatat | Referral tetap hilang, data tidak lengkap | Input di bawah 1 menit dari HP; pemroses bisa mencatatkan perujuk; dashboard reward pribadi |
| Personel tanpa akses sistem (Security, OB, Driver) tidak tercatat | Kontribusi mereka tidak terlihat | Form sangat singkat; lead bisa dicatat oleh pemroses atas nama mereka |
| Referral fiktif | Reward tidak sah | Wajib bukti, maker–checker, clawback |
| Kolusi pemroses dan verifikator | Verifikasi tidak bermakna | Pemisahan tugas, tinjauan audit log oleh BBC, sampling acak |
| Double-claim antar personel | Konflik internal | Kunci pencatat pertama, sengketa diputus Branch Manager |
| Mis-selling demi reward | Keluhan nasabah | Clawback, reward hanya untuk produk yang bertahan |
| Klaim tidak ditanggapi pusat | Koreksi KPI tidak terjadi | Paket klaim sempit dan lengkap bukti; nilai utama tetap di budaya referral dan reward internal |
| Kebocoran data nasabah | Pelanggaran privasi dan kebijakan bank | RBAC, data minimal, penyamaran, enkripsi, audit log, hosting disetujui IT |

**Asumsi**

- Pemroses bisa melihat no. rekening, CIF, atau no. aplikasi dari produk yang ia proses.
- Branch Manager, BOS, dan BFTM bersedia menjadi verifikator.
- Semua personel punya HP yang bisa membuka aplikasi web.

**Pertanyaan terbuka**

- [ ] Produk apa saja yang masuk MVP?
- [ ] Apa status kepegawaian Security, OB, Driver, dan CSA, dan bentuk reward apa yang boleh untuk mereka?
- [ ] Berapa porsi reward perujuk dan pemroses?
- [ ] Ke mana paket klaim dikirim: area, region, atau unit lain?
- [ ] Di mana aplikasi boleh di-hosting, dan apakah SSO internal bisa dipakai?
- [ ] Apakah “BSM” yang menyampaikan concern awal sama dengan Branch Manager di struktur ini?

## Scope dan rencana rilis

Pengembangan dibagi empat fase, dari validasi alur sampai paket klaim.

1. **Fase 0 — Validasi.** Catat referral secara manual (form sederhana atau Excel) selama 2–4 minggu di KCP TIM untuk mengukur volume referral per personel dan produk. Gate: Branch Manager menyetujui alur dan daftar produk.
2. **Fase 1 — Referral.** F1–F3 dan F5 tanpa rekap reward. Gate: semua jabatan bisa mencatat, dan satu siklus verifikasi berjalan tanpa melanggar pemisahan tugas.
3. **Fase 2 — Reward.** F4, rekap reward di F5, dan leaderboard. Gate: porsi perujuk–pemroses dan bentuk reward disetujui Branch Manager.
4. **Fase 3 — Klaim.** F6.

**Di dalam MVP:** KCP TIM saja, pencatatan referral, verifikasi di cabang, hak reward dalam poin, dashboard referral, Postgres lokal dengan data dummy.

**Di luar MVP:** analisis KPI dan rekonsiliasi dengan Dashboard Kinerja, permintaan data ke pusat, integrasi core banking, pembayaran reward, multi-cabang, aplikasi mobile native.

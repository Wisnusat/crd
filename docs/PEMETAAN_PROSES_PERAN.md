# Pemetaan Proses per Role & Evaluasi Efisiensi — BranchX

Dokumen ini memetakan alur kerja aktual tiap peran (*role*) di **BranchX** (KCP Jakarta Taman Ismail Marzuki) berdasarkan inspeksi langsung terhadap kode sumber (`src/`, `drizzle/`, `scripts/`) serta membandingkannya dengan kebutuhan di [`docs/PRD.md`](./PRD.md) dan [`docs/TECH_SPEC.md`](./TECH_SPEC.md), untuk menilai bagian mana yang sudah efisien dan di mana letak hambatan (*bottleneck*), duplikasi kerja (*rework*), maupun celah alur.

---

## 1. Ringkasan Eksekutif

Secara arsitektural dan kontrol internal, aplikasi sudah **sangat kuat dan efisien dalam menegakkan integritas data dan pemisahan tugas (*maker–checker*)**:
- **Keamanan & isolasi data** berjalan hingga lapisan Postgres via `withUser()` + Row-Level Security (`FORCE ROW LEVEL SECURITY`) untuk peran non-superuser `branchx_app`.
- **State machine (`T1`–`T9`)**, validasi bukti (*magic bytes*), pencegahan duplikat (normalisasi no. HP/CIF), routing verifikator otomatis, dan perhitungan poin/clawback otomatis sudah berjalan konsisten di server.

Namun dari sisi **efisiensi operasional pengguna harian**, masih terdapat **sejumlah hambatan alur (*workflow friction*)** akibat perbedaan antara desain awal di PRD/Tech Spec dan implementasi terkini (khususnya perubahan pada migrasi `0007_admin_records_on_behalf.sql`) serta fitur Fase 2–3 yang belum seluruhnya tersedia di UI:

| Aspek | Status | Ringkasan Temuan |
| --- | --- | --- |
| **Integritas & Kontrol** | ✅ Sangat Baik | Maker–checker, RLS, audit log, dan optimistic locking berjalan ketat di server & DB. |
| **Alur Perujuk (`perujuk`)** | ⚠️ Kurang Efisien | Perujuk non-pemroses tidak bisa memilih pemroses tujuan saat `Catat lead` (semua otomatis ke BFTM) dan harus melakukan langkah kedua (`T3`), serta belum ada halaman `/reward` pribadi. |
| **Alur Pemroses (`pemroses`)** | ⚠️ Cukup, Ada Rework | Tidak bisa mencatat lead atas nama Security/OB/Driver (dipindah ke `bbc`), tidak bisa mengedit no. rekening/CIF/no. aplikasi saat `REVISI`, dan tidak bisa mengembalikan/mengalihkan lead yang salah masuk. |
| **Alur Verifikator (`verifikator`)** | ⚠️ Cukup, Ada Hambatan UX | Lampiran bukti hanya bisa di-download (`attachment`), belum ada preview inline; tidak ada delegasi saat cuti sehingga berisiko menumpuk di 1 orang atau jatuh ke BM. |
| **Alur Branch Manager (`branch_manager`)** | ⚠️ Cukup Efisien | Dashboard & sengketa lengkap, namun BM menjadi fallback default untuk semua referral yang diproses BFTM, belum ada filter periode di `/dashboard`, dan fitur `/klaim` belum tersedia. |
| **Alur BBC (`bbc`)** | ❌ Terbebani Tugas Operasional | BBC menjadi satu-satunya admin yang bisa mencatat atas nama perujuk lain (mengurangi independensi kontrol & jadi bottleneck), serta belum ada UI `/admin/aturan-reward` & penelusuran semua referral. |

---

## 2. Struktur Jabatan, Peran Aplikasi, dan Matriks Akses

### 2.1 Pemetaan Jabatan (23 Personel) ke 5 Peran Aplikasi

Konfigurasi di [`drizzle/0001_config_defaults.sql`](../drizzle/0001_config_defaults.sql) dan [`src/lib/auth/access.ts`](../src/lib/auth/access.ts) mendefinisikan **5 peran aplikasi** (`APP_ROLES`) yang diberikan berdasarkan jabatan:

| Jabatan | Jumlah | Peran Aplikasi | Posisi dalam Proses Utama |
| --- | :---: | --- | --- |
| **Branch Manager (`BM`)** | 1 | `perujuk`, `branch_manager` | Pemilik proses cabang, pemutus sengketa, pengawas SLA, verifikator cadangan (fallback #1) |
| **Branch Operation Supervisor (`BOS`)** | 1 | `perujuk`, `verifikator` | Verifikator tim operasional (`CSR`, `CSA`, `TELLER`) |
| **BFTM** | 1 | `perujuk`, `pemroses`, `verifikator` | Pemroses + verifikator tim bisnis (`BFTS`, `PLA1`), sekaligus penerima default lead non-pemroses |
| **BFTS, PLA 1** | 2 | `perujuk`, `pemroses` | Pemroses produk bisnis |
| **CSR (2), CSA (1), Teller (3)** | 6 | `perujuk`, `pemroses` | Pemroses produk operasional |
| **Branch Business Control (`BBC`)** | 1 | `perujuk`, `bbc` | Administrator sistem, peninjau audit, pencatat lead atas nama orang lain |
| **Security (5), OB (4), Driver (2)** | 11 | `perujuk` | Perujuk murni (menyerahkan prospek nasabah ke pemroses) |

### 2.2 Perbedaan Penting: Spec vs Implementasi Aktual

Beberapa perilaku di kode sumber berbeda dari draf awal di `docs/PRD.md` / `docs/TECH_SPEC.md`:
1. **Pencatatan lead atas nama orang lain & pilihan pemroses (`T1`)**: Di PRD, perujuk bisa memilih pemroses dan pemroses bisa mencatat atas nama perujuk. Di implementasi aktual (`drizzle/0007_admin_records_on_behalf.sql`, `src/domain/referral/state-machine.ts`, dan `src/server/referrals/queries.ts`), **hanya `bbc` yang dapat memilih `referrerId` dan `processorId` saat `T1`**. User lain otomatis menjadi perujuk untuk diri sendiri dan pemrosesnya diisi otomatis (`resolveDefaultProcessor`).
2. **Routing Verifikator BFTM**: Di `verifier_routing`, pemroses `BFTM` dipetakan ke verifikator `BFTM`. Karena aturan maker–checker melarang memverifikasi milik sendiri, setiap referral yang diproses `BFTM` otomatis jatuh ke fallback #1 (`BM` / Branch Manager).
3. **Layar Fase 2 & 3**:
   - **Sudah ada**: Perhitungan reward otomatis saat `T6`, clawback otomatis saat `T9`, dan layar **Papan Peringkat** (`/reward/rekap`) untuk `branch_manager` dan `bbc`.
   - **Belum ada**: Layar **Reward saya** (`/reward`) untuk seluruh staf, layar **Aturan Reward & Simulasi** (`/admin/aturan-reward`) untuk `bbc`, ekspor Excel/PDF di `/reward/rekap`, serta layar **Paket Klaim** (`/klaim`) untuk `branch_manager`.

---

## 3. Alur Proses End-to-End (State Machine `T1`–`T9`)

```mermaid
flowchart LR
    NEW["(Baru)"] -->|"T1: Catat lead (Perujuk / BBC)"| LEAD["LEAD"]
    LEAD -->|"T3: Ganti pemroses (Perujuk / BM)"| LEAD
    LEAD -->|"T2: Ambil lead (Pemroses)"| DIPROSES["DIPROSES"]
    LEAD -->|"T4: Batalkan + alasan (Perujuk / Pemroses / BM)"| BATAL["BATAL (Akhir)"]
    DIPROSES -->|"T4: Batalkan + alasan (Perujuk / Pemroses / BM)"| BATAL
    DIPROSES -->|"T5: Tandai Booked + min. 1 bukti ID (Pemroses)"| BOOKED["BOOKED (Auto-assign Verifikator)"]
    BOOKED -->|"T6: Setujui (Verifikator / BM bukan pihak) -> Hitung Reward"| TERVERIFIKASI["TERVERIFIKASI"]
    BOOKED -->|"T7: Minta revisi + alasan (Verifikator / BM bukan pihak)"| REVISI["REVISI"]
    REVISI -->|"T8: Kirim ulang ke verifikator (Pemroses)"| BOOKED
    TERVERIFIKASI -->|"T9: Batalkan + alasan (Pemroses / BM) -> Clawback jika masa retensi"| BATAL
```

---

## 4. Pemetaan Proses & Evaluasi Efisiensi per Role

---

### Role 1: `perujuk` (Seluruh 23 Personel; 11 Personel Perujuk Murni)

**Siapa saja:** Semua jabatan cabang, termasuk 11 personel non-pemroses (5 Security, 4 OB, 2 Driver) yang seluruh aktivitasnya bergantung pada peran ini.

#### A. Layar & Kemampuan Aktual
- **Beranda (`/`)**: Melihat ringkasan jumlah referral per status (`LEAD`, `DIPROSES`, `BOOKED`, `REVISI`, `TERVERIFIKASI`, `BATAL`) dan tombol `+ Catat lead`.
- **Catat lead (`/referral/baru`)**: Input produk, nama panggilan nasabah (opsional), no. HP / CIF (minimal satu wajib), catatan, dan lampiran bukti opsional (maks 3 file, 5 MB/file).
- **Referral saya (`/referral`)**: Melihat daftar referral tab `"Sebagai perujuk"` (data sensitif HP/CIF/rekening disamarkan `••••1234`), filter status dan produk.
- **Detail referral (`/referral/[id]`)**: Melihat data lengkap, timeline status, bukti lampiran (hanya pengunggah/pencatat yang bisa tambah/hapus saat status masih `LEAD`). Aksi yang tersedia: **Ganti pemroses (`T3`)** saat `LEAD`, dan **Batalkan (`T4`)** saat `LEAD` atau `DIPROSES`.
- **Sengketa (`fileDisputeAction`)**: Tersedia langsung di form `/referral/baru` saat input ditolak karena duplikat (`409 DUPLICATE`).

#### B. Alur Proses Kerja
1. Login di `/login` → tekan `+ Catat lead` di Beranda `/`.
2. Isi produk + no. HP atau CIF (target < 1 menit di layar HP 360px).
3. *Kondisi A (Lolos duplikat)*: Referral tersimpan sebagai `LEAD`.
   - Jika perujuk punya peran `pemroses`, pemroses = dirinya sendiri.
   - Jika perujuk **tidak** punya peran `pemroses` (Security, OB, Driver, BOS, BM, BBC), sistem otomatis menetapkan **BFTM aktif pertama** sebagai pemroses (`DEFAULT_PROCESSOR_POSITION = "BFTM"`).
   - Jika sebenarnya nasabah diserahkan ke CSR/Teller/BFTS/PLA, perujuk harus membuka halaman detail `/referral/[id]` lalu menjalankan aksi **Ganti pemroses (`T3`)** secara terpisah.
4. *Kondisi B (Duplikat)*: Sistem menampilkan nama perujuk pertama & tanggal lead. Perujuk dapat langsung klik **Ajukan sengketa** dan mengisi alasan.
5. Memantau perkembangan status melalui `/referral`.

#### C. Penilaian Efisiensi (`perujuk`)

| Kategori | Temuan Berdasarkan Kode |
| --- | --- |
| **Sudah Efisien ✅** | • Form `/referral/baru` ringkas 1 kolom mobile-first (AC-20).<br>• Normalisasi no. HP (`+62`/`62` → `0`) mencegah duplikasi akibat perbedaan format ketik.<br>• Pengajuan sengketa terintegrasi langsung di alert duplikat tanpa pindah halaman.<br>• Upload bukti sudah bisa dilakukan saat intake (`LEAD`) oleh pencatat (`0006_lead_attachments.sql`). |
| **Belum Efisien / Hambatan ❌** | 1. **Double-handling bagi perujuk non-pemroses (11+ staf)**: Karena pilihan `Pemroses tujuan` di `/referral/baru` disembunyikan untuk non-`bbc` (`lead-form.tsx` baris 42), semua lead dari Security/OB/Driver/BOS/BM otomatis diarahkan ke **BFTM** (`service.ts` baris 140–155). Jika lead tersebut adalah Tabungan/Livin'/Giro yang seharusnya ditangani CSR/Teller, perujuk wajib melakukan langkah kedua (`T3 Ganti pemroses`) di halaman detail. Jika lupa, BFTM menumpuk lead yang salah kamar.<br>2. **Tidak ada bantuan input oleh pemroses**: Karena migrasi `0007_admin_records_on_behalf.sql` membatasi pencatatan atas nama orang lain hanya untuk `bbc`, CSR/Teller di meja layanan tidak bisa membantu mencatat lead atas nama Security/OB/Driver saat nasabah diantar langsung.<br>3. **Tidak ada halaman "Reward saya" (`/reward`)**: Staf tidak bisa melihat poin atau status clawback yang sudah dihasilkan di `reward_ledger`, padahal ini pendorong utama partisipasi pencatatan.<br>4. **Tidak ada pelacakan status sengketa bagi pengaju**: Setelah mengajukan sengketa, pengaju tidak punya halaman untuk memantau apakah sengketanya masih `TERBUKA` atau sudah diputus BM.<br>5. **Tab "Sebagai pemroses" tampil untuk perujuk murni**: Security/OB/Driver tetap melihat tab `"Sebagai pemroses"` di `/referral` yang isinya selalu kosong. |

---

### Role 2: `pemroses` (BFTM, BFTS, PLA 1, CSR, CSA, Teller — 9 Personel)

**Siapa saja:** Staf front-office dan sales yang memproses pembukaan produk nasabah.

#### A. Layar & Kemampuan Aktual
- **Beranda (`/`) & Referral saya (`/referral?tab=pemroses`)**: Melihat referral yang ditugaskan kepadanya sebagai pemroses.
- **Detail referral (`/referral/[id]`)**:
  - **Ambil lead (`T2`)**: `LEAD` → `DIPROSES`.
  - **Unggah/hapus lampiran bukti**: Saat `DIPROSES` atau `REVISI` (maks 3 file JPG/PNG/PDF, 5 MB).
  - **Tandai Booked (`T5`)**: `DIPROSES` → `BOOKED` (wajib mengisi minimal 1 dari `No. rekening`, `CIF`, atau `No. aplikasi`, serta mencentang konfirmasi produk final).
  - **Kirim ulang ke verifikator (`T8`)**: `REVISI` → `BOOKED`.
  - **Batalkan (`T4` atau `T9`)**: Saat `LEAD`, `DIPROSES`, atau `TERVERIFIKASI` (wajib alasan; jika `T9` dalam masa retensi, memicu clawback).

#### B. Alur Proses Kerja
1. Membuka `/referral?tab=pemroses` dan memfilter status `LEAD` atau `REVISI`.
2. Membuka detail referral `LEAD` → klik **Ambil lead (`T2`)** → status menjadi `DIPROSES`.
3. Memproses produk di sistem bank (core banking / origination) secara offline/terpisah.
4. Kembali ke `/referral/[id]` → unggah bukti (jika perlu) → klik **Tandai Booked (`T5`)** → isi no. rekening / CIF / no. aplikasi + centang produk sesuai → server otomatis menetapkan `verifierId` (`pickVerifier`).
5. Jika verifikator mengembalikan ke `REVISI`: membuka detail, membaca alasan revisi, mengganti lampiran bukti, lalu klik **Kirim ulang ke verifikator (`T8`)**.
6. Jika di kemudian hari nasabah menutup/membatalkan produk yang sudah `TERVERIFIKASI`, pemroses menjalankan **Batalkan (`T9`)**.

#### C. Penilaian Efisiensi (`pemroses`)

| Kategori | Temuan Berdasarkan Kode |
| --- | --- |
| **Sudah Efisien ✅** | • Validasi ketat mencegah `BOOKED` tanpa minimal satu ID transaksi (`accountNumber` / `cif` / `applicationNumber`).<br>• Deteksi otomatis `possibleDuplicate` jika CIF yang baru diisi saat `T5` ternyata sudah ada di referral aktif lain.<br>• Optimistic locking pada status mencegah tabrakan update jika dua pihak mengubah status bersamaan. |
| **Belum Efisien / Hambatan ❌** | 1. **Banyak klik untuk skenario "self-referral" (`perujuk = pemroses`)**: Ketika CSR/Teller/BFTS melayani nasabah langsung dan sekaligus mencatat referralnya sendiri, ia harus melalui **3 tahap terpisah**: simpan `LEAD` (`T1`) → buka detail & klik `Ambil lead` (`T2`) → klik `Tandai Booked` (`T5`). Tidak ada opsi langsung ke `DIPROSES` atau `BOOKED` saat input jika sudah memiliki nomor rekening/aplikasi.<br>2. **Data booking tidak bisa diperbaiki saat `REVISI` (`T8`)**: Form `T8` di [`referral-actions.tsx`](../src/app/(app)/referral/[id]/referral-actions.tsx) hanya berupa tombol konfirmasi tanpa input field. Jika verifikator meminta revisi (`T7`) karena salah ketik no. rekening, CIF, atau no. aplikasi (bukan salah file lampiran), pemroses **tidak memiliki cara di UI untuk memperbaikinya**.<br>3. **Beranda (`/`) menyamarkan antrean tugas pemroses**: `referralSummary` di `/` menjumlahkan referral `referrerId = userId OR processorId`, dan link di kartu status mengarah ke `/referral?status=...` (default tab `perujuk`, bukan `pemroses`). Pemroses tidak langsung melihat berapa `LEAD` baru atau `REVISI` yang menunggunya.<br>4. **Perubahan produk final mengharuskan batal & input ulang**: `T5` hanya menyediakan checkbox *"Produk final sudah sesuai"*. Jika nasabah berubah pilihan produk saat diproses (misal Tabungan → Deposito), pemroses harus membatalkan (`T4`) dan membuat lead baru (`T1`).<br>5. **Pemroses tidak bisa mengalihkan lead salah masuk (`T3`)**: Jika BFTM menerima lead otomatis dari perujuk non-pemroses padahal seharusnya diproses CSR, BFTM tidak punya izin `T3` untuk meneruskannya ke CSR (harus minta perujuk atau BM).<br>6. **Tidak ada input `nominal` di UI**: Kolom `nominal` ada di skema DB (`referrals.nominal`) untuk aturan reward `PERSENTASE`, tetapi belum ada inputnya di form `T1` maupun `T5`. |

---

### Role 3: `verifikator` (BOS, BFTM — serta BM sebagai Fallback)

**Siapa saja:** `BOS` (verifikator CSR, CSA, Teller) dan `BFTM` (verifikator BFTS, PLA 1).

#### A. Layar & Kemampuan Aktual
- **Beranda (`/`)**: Melihat teks jumlah `Antrean verifikasi: X`.
- **Antrean verifikasi (`/verifikasi`)**: Melihat daftar referral `BOOKED` yang ditugaskan kepadanya (`verifierId = userId`), terurut FIFO (terlama dulu), dengan badge umur antrean (hari kerja), tanda **Lewat SLA** (> 3 hari kerja), dan tanda **Kemungkinan duplikat**.
- **Detail referral (`/referral/[id]`)**: Melihat data lengkap nasabah + bukti lampiran + riwayat status, lalu menjalankan:
  - **Setujui (`T6`)**: `BOOKED` → `TERVERIFIKASI` (mencatat `verifications` + menghitung `reward_ledger`).
  - **Minta revisi (`T7`)**: `BOOKED` → `REVISI` (wajib alasan).

#### B. Alur Proses Kerja
1. Masuk ke `/verifikasi` dari menu navigasi.
2. Memilih item teratas (FIFO / lewat SLA) → membuka `/referral/[id]`.
3. Memeriksa kesesuaian no. rekening / CIF / no. aplikasi dan mengunduh lampiran bukti untuk verifikasi silang.
4. Memutuskan **Setujui (`T6`)** atau **Minta revisi (`T7`)** dengan alasan.
5. Kembali ke `/verifikasi` untuk item berikutnya.

#### C. Penilaian Efisiensi (`verifikator`)

| Kategori | Temuan Berdasarkan Kode |
| --- | --- |
| **Sudah Efisien ✅** | • Antrean otomatis terurut berdasarkan usia terlama (`enteredQueueAt`) dengan reset jam SLA saat pengiriman ulang `T8`.<br>• Peringatan `Lewat SLA` dan `Kemungkinan duplikat` langsung terlihat di daftar antrean maupun detail.<br>• Maker–checker dijaga ketat di domain, service, dan RLS (`is_eligible_verifier_of`), termasuk saat `T6` otomatis menghitung poin dan pembagian 50:50 atau 100%. |
| **Belum Efisien / Hambatan ❌** | 1. **Tidak ada preview lampiran bukti di browser**: Route `/api/attachments/[id]` selalu mengirim header `Content-Disposition: attachment` ([`route.ts`](../src/app/api/attachments/[id]/route.ts) baris 16). Verifikator harus mengunduh file gambar/PDF ke HP/laptop, membuka aplikasi lain untuk melihatnya, lalu kembali ke browser. Ini memperlambat verifikasi dan menyisakan file data nasabah di perangkat lokal.<br>2. **Tidak ada tautan langsung dari Beranda `/` ke `/verifikasi`**: Indikator `Antrean verifikasi: X` di [`src/app/(app)/page.tsx`](../src/app/(app)/page.tsx) baris 38–40 hanya teks biasa (`<p>`), bukan link/CTA.<br>3. **Risiko penumpukan (Single Point of Failure)**: Setiap tim hanya punya 1 verifikator (`1 BOS`, `1 BFTM`). Tidak ada fitur *out-of-office* / delegasi otomatis sementara jika BOS atau BFTM cuti; BM harus mengalihkan manual satu per satu.<br>4. **Navigasi berulang antar item**: Setelah menyetujui (`T6`) atau meminta revisi (`T7`), verifikator tetap berada di halaman detail dan harus kembali manual ke `/verifikasi` (tidak ada tombol *"Lanjut ke antrean berikutnya"*).<br>5. **SLA belum menghitung hari libur nasional**: `businessDaysBetween` hanya mengecualikan Sabtu–Minggu (`src/domain/referral/sla.ts`), sehingga libur panjang hari kerja memicu flag `Lewat SLA` palsu. |

---

### Role 4: `branch_manager` (1 Personel)

**Siapa saja:** Kepala cabang (`BM`), merangkap `perujuk` dan menjadi verifikator fallback prioritas #1.

#### A. Layar & Kemampuan Aktual
- **Dashboard cabang (`/dashboard`)**:
  - Ringkasan total seluruh referral cabang per status + tautan jika ada sengketa terbuka.
  - Daftar **Antrean lewat SLA** lintas seluruh verifikator cabang.
  - Tabel breakdown **Per personel** (semua staf aktif termasuk yang 0 referral), **Per jabatan**, dan **Per produk**.
- **Sengketa (`/sengketa`)**: Daftar sengketa `TERBUKA` & riwayat keputusan; form putusan (`Tetap ke perujuk pertama` atau `Pindahkan ke pengaju` + catatan wajib).
- **Antrean verifikasi (`/verifikasi`)**: Menangani referral `BOOKED` yang jatuh kepadanya sebagai verifikator (kasus fallback atau pengalihan).
- **Detail referral (`/referral/[id]`)**:
  - Bisa melihat **semua** referral cabang (via RLS).
  - Bisa **Alihkan verifikator** saat `BOOKED` (dengan alasan wajib), **Ganti pemroses (`T3`)** saat `LEAD`, **Batalkan (`T4` / `T9`)**, serta **Setujui/Revisi (`T6`/`T7`)** jika ditugaskan sebagai verifikator.
- **Papan peringkat (`/reward/rekap`)**: Leaderboard bulanan, poin cabang, rasio konversi, tingkat partisipasi staf aktif, adu tim per jabatan, produk penyumbang poin.
- **Audit log (`/admin/audit`)**: Melihat log aktivitas sistem dengan filter user, aksi, tanggal.
- **Paket klaim (`/klaim`)**: Rule akses sudah terdaftar di `access.ts`, namun **halaman belum dibuat**.

#### B. Alur Proses Kerja
1. Pemantauan harian di `/dashboard` untuk mengecek total aktivitas per personel/jabatan/produk serta mendeteksi antrean verifikasi yang melewati SLA (`> 3 hari kerja`).
2. Jika ada antrean macet di verifikator tertentu, membuka detail referral `BOOKED` tersebut dan klik **Alihkan verifikator**.
3. Membuka `/sengketa` bila ada sengketa terbuka dan memutus kepemilikan `referrer_id`.
4. Membuka `/verifikasi` untuk memverifikasi referral fallback (misal referral yang diproses BFTM atau yang dirujuk BOS).
5. Pemantauan bulanan di `/reward/rekap` dan tinjauan kepatuhan di `/admin/audit`.

#### C. Penilaian Efisiensi (`branch_manager`)

| Kategori | Temuan Berdasarkan Kode |
| --- | --- |
| **Sudah Efisien ✅** | • Dashboard 1-halaman menyajikan gambaran partisipasi seluruh 23 staf (termasuk yang 0 referral) dan bottleneck SLA cabang secara instan.<br>• Penegakan aturan saat memutus sengketa (mencegah pemindahan `referrer_id` setelah `TERVERIFIKASI` atau jika pengaju adalah verifikator) menjaga konsistensi `reward_ledger`.<br>• Papan peringkat `/reward/rekap` memberi ringkasan bulanan yang siap pakai untuk briefing cabang (konversi, kontributor aktif, performa tim & produk). |
| **Belum Efisien / Hambatan ❌** | 1. **BM otomatis menjadi verifikator utama untuk semua produk yang diproses BFTM**: Di konfigurasi `verifier_routing`, `BFTM → BFTM`. Karena tidak boleh verifikasi milik sendiri, **100% referral yang diproses BFTM otomatis masuk ke antrean BM** (fallback #1). Jika volume BFTM tinggi, BM terbebani verifikasi harian.<br>2. **Tidak ada daftar pencarian/filter seluruh referral cabang**: BM bisa membaca semua referral di DB dan di `/dashboard`, tapi `/dashboard` hanya menampilkan tabel agregat dan item *overdue*. Untuk mencari 1 referral tertentu yang statusnya `LEAD`/`DIPROSES`/`REVISI`/`TERVERIFIKASI`, BM tidak punya tabel daftar semua referral.<br>3. **Dashboard `/dashboard` belum punya filter periode**: Semua hitungan di `getBranchDashboard` bersifat kumulatif sepanjang waktu, sehingga kurang tajam untuk pemantauan mingguan/bulanan (berbeda dengan `/reward/rekap` yang sudah per bulan).<br>4. **Pengalihan verifikator harus satu per satu**: Tidak ada pengalihan massal di `/dashboard` atau `/verifikasi` bila ada verifikator yang berhalangan.<br>5. **Output akhir belum tersedia (`/klaim` & ekspor Excel/PDF)**: BM belum bisa mengekspor rekap reward dari `/reward/rekap` maupun membuat paket klaim bukti ke pusat di `/klaim`. |

---

### Role 5: `bbc` — Branch Business Control (1 Personel)

**Siapa saja:** Kontrol internal cabang (`BBC`), merangkap `perujuk`. Dilarang memverifikasi atau mengubah status referral (`T2`–`T9`).

#### A. Layar & Kemampuan Aktual
- **Personel (`/admin/user`)**: Membuat akun staf baru, mengubah nama/jabatan/status kepegawaian/status aktif (dengan proteksi anti-self-lockout), dan reset password staf.
- **Produk (`/admin/produk`)**: Tambah/edit/nonaktifkan produk dan masa retensi (produk baru otomatis dibuatkan aturan reward default dari `app_config`).
- **Konfigurasi (`/admin/konfigurasi`)**: Mengubah 8 parameter `app_config` (SLA hari kerja, batas ukuran & jumlah file, MIME type, poin default, porsi perujuk/pemroses default yang otomatis sinkron = 100%, masa retensi default). Melihat (read-only) pemetaan jabatan→peran dan routing verifikator.
- **Audit log (`/admin/audit`)**: Meninjau seluruh log aksi sistem (filter user, aksi, tanggal, maks 200 baris).
- **Papan peringkat (`/reward/rekap`)**: Melihat performa poin bulanan cabang, staf, tim, dan produk.
- **Catat lead (`/referral/baru`)**: Satu-satunya peran yang dapat memilih **Perujuk** (atas nama staf lain) dan **Pemroses tujuan**.

#### B. Alur Proses Kerja
1. Onboarding & pemeliharaan staf di `/admin/user` (buat akun, ubah jabatan bila mutasi, nonaktifkan jika keluar, reset password bila lupa).
2. Pemeliharaan daftar produk di `/admin/produk` & parameter aplikasi di `/admin/konfigurasi`.
3. Tinjauan kontrol berkala di `/admin/audit` dan `/reward/rekap`.
4. *Tugas tambahan aktual*: Menjadi satu-satunya staf yang bisa membantu mencatat lead atas nama staf lain (misalnya Security/OB/Driver) di `/referral/baru`.

#### C. Penilaian Efisiensi (`bbc`)

| Kategori | Temuan Berdasarkan Kode |
| --- | --- |
| **Sudah Efisien ✅** | • Pemisahan fungsi kontrol sangat ketat: BBC tidak bisa menyetujui/mengubah status referral maupun lampiran milik orang lain.<br>• Setiap perubahan admin (user, password, produk, konfigurasi) otomatis tercatat ke `audit_logs` dalam transaksi yang sama.<br>• Proteksi `checkUserEdit` mencegah BBC mengunci dirinya sendiri keluar dari akses admin, dan `planConfigUpdate` menjaga porsi perujuk + pemroses selalu 100%. |
| **Belum Efisien / Hambatan ❌** | 1. **BBC merangkap sebagai operator input bantu untuk staf lain (`0007`)**: Menjadikan `bbc` satu-satunya peran yang bisa mencatat lead atas nama perujuk lain membebani fungsi kontrol independen dengan pekerjaan operasional harian dan menciptakan ketergantungan pada 1 orang jika Security/OB butuh bantuan input.<br>2. **Belum ada layar Manajemen Aturan Reward & Simulasi (`/admin/aturan-reward`)**: Meskipun `schema` dan `formula.ts` sudah mendukung tipe `POIN`, `FLAT`, `PERSENTASE`, `BERJENJANG`, serta histori aturan berdasarkan `effectiveFrom`, BBC belum bisa mengatur atau mensimulasikan aturan per produk melalui UI.<br>3. **Tidak ada layar jelajah semua referral (read-only)**: Di matriks akses (`TECH_SPEC.md`) dan RLS (`referrals_select`), `bbc` berhak melihat semua referral secara read-only. Namun di UI, `/referral` hanya menampilkan referral milik BBC sendiri (`referrerId` / `processorId`), dan `/dashboard` dibatasi hanya untuk `branch_manager`. BBC tidak punya cara praktis membuka detail referral staf lain kecuali menyalin UUID dari audit log.<br>4. **Audit log terbatas 200 baris tanpa ekspor & tanpa link ke entitas**: Di `/admin/audit`, jika melebihi 200 baris tidak ada pagination maupun tombol ekspor CSV/Excel, serta tidak ada filter/tautan berdasarkan `entityId` referral.<br>5. **Pemetaan jabatan–peran & routing verifikator masih read-only**: Perubahan struktur organisasi cabang di `/admin/konfigurasi` belum bisa dilakukan melalui UI. |

---

## 5. Matriks Ringkas Celah & Hambatan Proses (Prioritas Perbaikan)

| Prioritas | Isu / Hambatan | Role Terdampak | Lokasi Kode Terkait | Rekomendasi Perbaikan |
| :---: | --- | --- | --- | --- |
| **P0** | Perujuk non-pemroses tidak bisa pilih pemroses tujuan saat `T1` → semua menumpuk ke `BFTM` & butuh `T3` manual | `perujuk`, `pemroses` (BFTM) | [`lead-form.tsx`](../src/app/(app)/referral/baru/lead-form.tsx), [`service.ts`](../src/server/referrals/service.ts) | Kembalikan pilihan **Pemroses tujuan** (opsional dengan default cerdas) untuk semua perujuk di `/referral/baru` agar lead langsung masuk ke CSR/Teller/BFTS/PLA tanpa `T3`. |
| **P0** | Hanya `bbc` yang bisa input atas nama perujuk lain | `bbc`, `perujuk`, `pemroses` | [`0007_admin_records_on_behalf.sql`](../drizzle/0007_admin_records_on_behalf.sql), [`state-machine.ts`](../src/domain/referral/state-machine.ts) | Pertimbangkan mengizinkan kembali `pemroses` mencatat lead atas nama perujuk (sesuai PRD F1) dengan pencatatan `created_by` & audit log, sehingga BBC fokus ke fungsi kontrol. |
| **P0** | Belum ada layar **Reward saya** (`/reward`) untuk seluruh staf | `perujuk`, `pemroses`, `verifikator` | `src/app/(app)/` (belum ada route `/reward`) | Bangun halaman `/reward` agar setiap staf melihat poin per periode, rincian per referral, dan clawback-nya (RLS `reward_ledger_select` sudah mendukung). |
| **P1** | Bukti lampiran hanya bisa di-download, tidak ada preview inline | `verifikator`, `branch_manager` | [`api/attachments/[id]/route.ts`](../src/app/api/attachments/[id]/route.ts), [`attachments.tsx`](../src/app/(app)/referral/[id]/attachments.tsx) | Tambahkan mode `inline` preview (modal gambar/PDF di browser) dengan header keamanan tetap ketat, sambil tetap menyediakan tombol unduh. |
| **P1** | Data booking (`no. rek`/`CIF`/`no. aplikasi`) tidak bisa diedit saat `REVISI` (`T8`) | `pemroses` | [`referral-actions.tsx`](../src/app/(app)/referral/[id]/referral-actions.tsx), [`service.ts`](../src/server/referrals/service.ts) | Izinkan pemroses mengoreksi `accountNumber`, `cif`, dan `applicationNumber` di dialog aksi `T8` (selain mengganti lampiran). |
| **P1** | BFTM dipetakan ke BFTM di `verifier_routing` → semua proses BFTM jatuh ke BM | `branch_manager`, `verifikator` | [`0001_config_defaults.sql`](../drizzle/0001_config_defaults.sql) | Evaluasi apakah `BFTM` idealnya diverifikasi silang oleh `BOS` (bukan langsung fallback ke `BM`) agar beban verifikasi BM berkurang. |
| **P1** | Beranda `/` tidak membedakan antrean kerja `pemroses` dan teks antrean `verifikator` tidak bisa diklik | `pemroses`, `verifikator` | [`src/app/(app)/page.tsx`](../src/app/(app)/page.tsx), [`queries.ts`](../src/server/referrals/queries.ts) | Pisahkan ringkasan `Sebagai perujuk` vs `Tugas pemroses` (dengan tautan langsung ke `?tab=pemroses&status=LEAD`), dan jadikan angka antrean verifikasi sebagai tombol/link ke `/verifikasi`. |
| **P2** | Tidak ada daftar pencarian semua referral cabang untuk `branch_manager` & `bbc` | `branch_manager`, `bbc` | [`queries.ts`](../src/server/referrals/queries.ts), [`dashboard/page.tsx`](../src/app/(app)/dashboard/page.tsx) | Tambahkan tab/halaman daftar referral cabang (filter periode, status, produk, personel, pencarian) serta filter periode di `/dashboard`. |
| **P2** | Belum ada UI `/admin/aturan-reward`, ekspor Excel/PDF di `/reward/rekap`, dan `/klaim` | `bbc`, `branch_manager` | `src/app/(app)/` | Lanjutkan implementasi Fase 2 penuh (`/admin/aturan-reward` + simulasi, ekspor `/reward/rekap`, input `nominal` opsional) dan Fase 3 (`/klaim`). |

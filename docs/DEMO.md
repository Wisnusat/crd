# BranchX — Skrip demo 10 menit

Untuk: Branch Manager atau mentor. Semua data dummy dari seed (`*@branchx.test`,
password = `SEED_PASSWORD` di `.env`). No. HP dummy berawalan `0800`, no. rekening `999`.

## Persiapan (sebelum demo)

```bash
docker compose up -d
npm run db:migrate
npm run db:seed
npm run dev            # http://localhost:3000
npm run lint && npm run typecheck && npm test   # semua harus hijau
```

Siapkan dua jendela browser (satu biasa, satu incognito) dan satu HP atau
DevTools mode perangkat lebar 360 px.

## Alur (± 10 menit)

| Menit | Akun | Langkah | Yang ditunjukkan | AC |
|---|---|---|---|---|
| 0:00 | — | Buka `/referral` tanpa login | Diarahkan ke `/login` | AC-01 |
| 0:30 | `security1@` | Login, lihat menu; buka `/verifikasi` dan `/admin/user` langsung | Menu Verifikasi/Admin tidak tampil, akses langsung 403 | AC-02 |
| 1:30 | `teller1@` (layar 360 px) | Catat lead: produk Tabungan, no. HP `0800-1234-5678`, pemroses CSR 1 | Form muat tanpa scroll horizontal, selesai < 1 menit; status LEAD, perujuk = Teller 1 | AC-03, AC-20 |
| 2:30 | `teller1@` | Simpan lead tanpa CIF dan no. HP | Pesan "Isi CIF atau no. HP nasabah" | AC-04 |
| 3:00 | `teller2@` | Catat nasabah + produk yang sama dengan format `+62 800-1234-5678` | Ditolak duplikat, nama perujuk pertama + tanggal, tombol Ajukan sengketa | AC-05 |
| 3:45 | `csr1@` | Catat lead atas nama Security 1 | Perujuk = Security 1; di `/admin/audit` pembuat = CSR 1 | AC-07 |
| 4:30 | `csr1@` | Buka lead Teller 1 → Proses → tandai BOOKED tanpa data, lalu dengan no. rek `999…` + unggah bukti | Ditolak dulu, lalu BOOKED dengan verifikator BOS | AC-08, AC-09 |
| 5:30 | `bos@` | `/verifikasi`: minta revisi tanpa alasan, lalu setujui | Revisi ditolak; status TERVERIFIKASI, riwayat status tercatat | AC-13, AC-11 |
| 6:30 | `bos@` | Tunjukkan referral seed BOS-perujuk/CSR-pemroses | Verifikator = Branch Manager | AC-10 |
| 7:00 | `teller1@` | Coba batalkan referral TERVERIFIKASI | Ditolak | AC-15 |
| 7:30 | `bbc@` | Buka referral mana pun | Tidak ada tombol ubah status | AC-18 |
| 8:00 | `bm@` | `/dashboard` | Jumlah per personel, jabatan, produk, status; 3 antrean lewat SLA | AC-19 |
| 9:00 | `bm@` | Sengketa terbuka dari seed → putuskan; alihkan verifikator | Keputusan dan audit log tercatat | — |
| 9:30 | — | Tunjukkan `npm test` (test AC-12, AC-14, AC-16, AC-17 jalan ke Postgres asli dengan RLS) | Request langsung ke server ditolak 403/409 | AC-12, AC-14, AC-16, AC-17 |

AC-06 (catat ulang setelah BATAL) dan AC-12/AC-16 (request langsung) hanya
ditunjukkan lewat test otomatis, karena UI tidak menyediakan tombolnya.

## Cek manual AC-20 di HP

Buka `/referral/baru` di HP atau DevTools lebar 360 px. Pastikan tidak ada
scroll horizontal dan lead tersimpan dalam kurang dari 1 menit. Test
`tests/ui/lead-form-layout.test.ts` hanya menjaga aturan tata letaknya.

## Peta AC ke test

| AC | File test |
|---|---|
| AC-01 | `tests/auth/proxy.test.ts` |
| AC-02 | `tests/auth/access-rules.test.ts`, `tests/access/auth.test.ts` |
| AC-03 … AC-18 | `tests/access/referral-actions.test.ts`, `referral-screens.test.ts`, `verification-queue.test.ts`, `read-access.test.ts` |
| AC-19 | `tests/access/branch-manager.test.ts` |
| AC-20 | `tests/ui/lead-form-layout.test.ts` + cek manual |

Cari dengan `grep -rn "AC-12" tests` untuk melihat test per AC.

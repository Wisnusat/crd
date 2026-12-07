/**
 * Demo login helpers and role-based tutorial content for the login page.
 * Demo accounts are the dummy seed users (*@branchx.test). The password is never
 * hard-coded: it comes from SEED_PASSWORD and is only exposed when DEMO_LOGIN=true.
 */
import type { AppRole } from "@/lib/auth/access";

export interface DemoAccount {
  email: string;
  label: string;
  role: AppRole;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { email: "teller1@branchx.test", label: "Perujuk", role: "perujuk" },
  { email: "csr1@branchx.test", label: "Pemroses", role: "pemroses" },
  { email: "bos@branchx.test", label: "Verifikator", role: "verifikator" },
  { email: "bm@branchx.test", label: "Branch Manager", role: "branch_manager" },
  { email: "bbc@branchx.test", label: "BBC (Admin)", role: "bbc" },
];

export interface RoleTutorial {
  role: AppRole;
  title: string;
  steps: readonly string[];
}

export const ROLE_TUTORIALS: readonly RoleTutorial[] = [
  {
    role: "perujuk",
    title: "Perujuk (semua staf)",
    steps: [
      "Buka menu Catat lead, pilih produk, isi CIF atau no. HP nasabah, lalu pilih pemroses.",
      "Pantau status referral Anda di menu Referral saya (LEAD → DIPROSES → BOOKED → TERVERIFIKASI).",
      "Jika lead ditolak karena duplikat, ajukan sengketa dari pesan penolakan.",
      "Poin reward masuk setelah referral TERVERIFIKASI.",
    ],
  },
  {
    role: "pemroses",
    title: "Pemroses (CSR / Teller)",
    steps: [
      "Buka referral yang ditujukan ke Anda, klik Proses.",
      "Setelah produk dibuka, tandai BOOKED dengan no. rekening dan unggah bukti (maks. 3 file, 5 MB).",
      "Jika diminta REVISI, perbaiki data lalu kirim ulang.",
    ],
  },
  {
    role: "verifikator",
    title: "Verifikator (BOS)",
    steps: [
      "Buka Antrean verifikasi; perhatikan tanda SLA dan kemungkinan duplikat.",
      "Periksa data dan bukti, lalu Setujui atau Minta revisi (wajib isi alasan).",
      "Anda tidak bisa memverifikasi referral di mana Anda perujuk atau pemroses.",
    ],
  },
  {
    role: "branch_manager",
    title: "Branch Manager",
    steps: [
      "Dashboard cabang: rekap per personel, jabatan, produk, status, dan antrean lewat SLA.",
      "Sengketa: putuskan sengketa referral duplikat.",
      "Alihkan verifikator bila diperlukan; lihat Papan peringkat dan Audit log.",
    ],
  },
  {
    role: "bbc",
    title: "BBC (Admin)",
    steps: [
      "Kelola Personel, Produk, dan Konfigurasi poin reward di menu Admin.",
      "Lihat Papan peringkat dan Audit log.",
      "BBC tidak bisa mengubah status referral.",
    ],
  },
];

/** Returns the demo password only when demo login is explicitly enabled. */
export function demoPassword(env: Record<string, string | undefined>): string | null {
  if (env.DEMO_LOGIN !== "true") return null;
  const password = env.SEED_PASSWORD;
  return password && password.length >= 8 ? password : null;
}

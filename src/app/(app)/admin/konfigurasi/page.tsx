import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { isConfigKey } from "@/domain/admin";
import { requireAccess } from "@/lib/auth/session";
import { getConfig } from "@/server/admin/service";
import { ConfigForm } from "./config-form";

const LABEL: Record<string, string> = {
  verification_sla_business_days: "SLA verifikasi (hari kerja)",
  upload_max_bytes: "Ukuran maksimal lampiran (byte)",
  upload_max_files_per_referral: "Jumlah maksimal lampiran per referral",
  upload_allowed_mime_types: "Tipe lampiran yang diizinkan",
  default_reward_points: "Poin default produk baru",
  default_referrer_share: "Porsi default perujuk (%)",
  default_processor_share: "Porsi default pemroses (%)",
  default_retention_months: "Masa retensi default produk baru (bulan)",
};

export default async function Page() {
  const user = await requireAccess("/admin/konfigurasi");
  const cfg = await getConfig(withUser, user.id);
  if (!cfg) notFound();

  return (
    <section className="max-w-3xl">
      <h1 className="text-xl font-semibold">Konfigurasi</h1>

      <h2 className="mt-6 font-semibold">Pengaturan aplikasi</h2>
      <ul className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200">
        {cfg.settings.map((s) => (
          <li key={s.key} className="py-3">
            <p className="font-medium">{LABEL[s.key] ?? s.key}</p>
            {s.description && <p className="text-xs text-neutral-500">{s.description}</p>}
            {isConfigKey(s.key) ? (
              <ConfigForm configKey={s.key} value={s.value} />
            ) : (
              <p className="mt-1 text-sm">{JSON.stringify(s.value)}</p>
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-semibold">Jabatan dan peran</h2>
      <p className="text-xs text-neutral-500">Hanya tampilan; perubahan pemetaan peran di luar cakupan Fase 1.</p>
      <ul className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
        {cfg.positions.map((p) => (
          <li key={p.code} className="flex flex-wrap justify-between gap-x-3 py-2">
            <span>{p.name}</span>
            <span className="text-neutral-600">{p.roles.join(", ")}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-semibold">Routing verifikator</h2>
      <ul className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
        {cfg.routing.map((r) => (
          <li key={r.processorPosition} className="flex flex-wrap justify-between gap-x-3 py-2">
            <span>Pemroses {r.processorPosition}</span>
            <span className="text-neutral-600">diverifikasi {r.verifierPosition}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm">
        Urutan cadangan jika verifikator default adalah perujuk atau pemroses:{" "}
        {cfg.fallbacks.map((f) => f.position).join(" → ")}
      </p>
    </section>
  );
}

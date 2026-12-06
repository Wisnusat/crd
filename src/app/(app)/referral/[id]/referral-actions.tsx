"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ReferralStatus, TransitionId } from "@/domain/referral";
import type { PersonOption } from "@/server/referrals/queries";
import { transitionReferralAction } from "@/server/actions/referral";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

interface ActionDef {
  label: string;
  to: ReferralStatus;
  confirm: string;
  danger?: boolean;
  needsReason?: boolean;
}

const ACTIONS: Record<TransitionId, ActionDef> = {
  T2: { label: "Ambil lead", to: "DIPROSES", confirm: "Ambil lead ini untuk diproses?" },
  T3: { label: "Ganti pemroses", to: "LEAD", confirm: "Pilih pemroses baru." },
  T4: { label: "Batalkan", to: "BATAL", confirm: "Batalkan referral ini? Status Batal tidak bisa dibuka lagi.", danger: true, needsReason: true },
  T5: { label: "Tandai Booked", to: "BOOKED", confirm: "Isi minimal satu: no. rekening, CIF, atau no. aplikasi." },
  T6: { label: "Setujui", to: "TERVERIFIKASI", confirm: "Setujui referral ini sebagai Terverifikasi?" },
  T7: { label: "Minta revisi", to: "REVISI", confirm: "Minta pemroses memperbaiki bukti?", needsReason: true },
  T8: { label: "Kirim ulang ke verifikator", to: "BOOKED", confirm: "Bukti sudah diperbaiki? Referral kembali ke antrean verifikasi." },
  T9: { label: "Batalkan", to: "BATAL", confirm: "Batalkan referral yang sudah Terverifikasi? Reward dalam masa retensi akan di-clawback.", danger: true, needsReason: true },
};

interface Props {
  referralId: string;
  actions: TransitionId[];
  /** Only for T3. */
  processors: PersonOption[];
  currentProcessorId: string;
  knownCif: string | null;
}

function text(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

/**
 * Buttons for the transitions the viewer may start. Each opens a
 * confirmation dialog; reasons are required where the spec says so. The
 * server re-checks permission and state on every submit.
 */
export function ReferralActions({ referralId, actions, processors, currentProcessorId, knownCif }: Props) {
  const router = useRouter();
  const [active, setActive] = useState<TransitionId | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (actions.length === 0) return null;
  const def = active ? ACTIONS[active] : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !def) return;
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = { referralId, to: def.to };

    if (def.needsReason) {
      payload.reason = text(form, "reason");
      if (!payload.reason) return setError("Alasan wajib diisi");
    }
    if (active === "T3") {
      payload.newProcessorId = text(form, "newProcessorId");
      if (!payload.newProcessorId) return setError("Pilih pemroses baru");
    }
    if (active === "T5") {
      payload.accountNumber = text(form, "accountNumber");
      payload.cif = knownCif ?? text(form, "cif");
      payload.applicationNumber = text(form, "applicationNumber");
      payload.productConfirmed = form.get("productConfirmed") === "on";
      if (!payload.accountNumber && !payload.cif && !payload.applicationNumber) {
        return setError("Isi minimal satu: no. rekening, CIF, atau no. aplikasi");
      }
      if (!payload.productConfirmed) return setError("Konfirmasi produk final");
    }

    setError(null);
    setPending(true);
    const res = await transitionReferralAction(payload);
    setPending(false);
    if (!res.ok) return setError(res.message);
    setActive(null);
    router.refresh();
  }

  return (
    <div className="mt-6">
      {!active && (
        <div className="flex flex-wrap gap-2">
          {actions.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setError(null);
                setActive(id);
              }}
              className={
                ACTIONS[id].danger
                  ? `${secondaryButton} flex-1 border-red-300 text-red-700`
                  : `${primaryButton} flex-1`
              }
            >
              {ACTIONS[id].label}
            </button>
          ))}
        </div>
      )}

      {active && def && (
        <form
          role="dialog"
          aria-modal="false"
          aria-labelledby="action-title"
          onSubmit={onSubmit}
          noValidate
          className="space-y-3 rounded-md border border-neutral-300 p-4"
        >
          <h2 id="action-title" className="font-semibold">
            {def.label}
          </h2>
          <p className="text-sm text-neutral-600">{def.confirm}</p>

          {active === "T3" && (
            <div>
              <label htmlFor="newProcessorId" className={labelClass}>
                Pemroses baru
              </label>
              <select id="newProcessorId" name="newProcessorId" defaultValue="" className={inputClass}>
                <option value="" disabled>
                  Pilih pemroses
                </option>
                {processors
                  .filter((p) => p.id !== currentProcessorId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.positionName}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {active === "T5" && (
            <>
              <div>
                <label htmlFor="accountNumber" className={labelClass}>
                  No. rekening
                </label>
                <input id="accountNumber" name="accountNumber" inputMode="numeric" maxLength={30} className={inputClass} />
              </div>
              {knownCif === null && (
                <div>
                  <label htmlFor="cif" className={labelClass}>
                    CIF
                  </label>
                  <input id="cif" name="cif" inputMode="numeric" maxLength={30} className={inputClass} />
                </div>
              )}
              <div>
                <label htmlFor="applicationNumber" className={labelClass}>
                  No. aplikasi
                </label>
                <input id="applicationNumber" name="applicationNumber" maxLength={50} className={inputClass} />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="productConfirmed" className="mt-1" />
                Produk final sudah sesuai
              </label>
            </>
          )}

          {def.needsReason && (
            <div>
              <label htmlFor="reason" className={labelClass}>
                Alasan <span className="text-red-600">*</span>
              </label>
              <textarea id="reason" name="reason" rows={2} maxLength={500} className={inputClass} />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button type="button" onClick={() => setActive(null)} disabled={pending} className={`${secondaryButton} flex-1`}>
              Kembali
            </button>
            <button type="submit" disabled={pending} className={`${primaryButton} flex-1`}>
              {pending ? "Memproses…" : "Konfirmasi"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

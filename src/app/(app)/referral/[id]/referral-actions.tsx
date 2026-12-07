"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ReferralStatus, TransitionId } from "@/domain/referral";
import type { PersonOption } from "@/server/referrals/queries";
import { takeAndBookReferralAction, transitionReferralAction } from "@/server/actions/referral";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

type DialogAction = TransitionId | "T2_T5";

interface ActionDef {
  label: string;
  to: ReferralStatus;
  confirm: string;
  danger?: boolean;
  needsReason?: boolean;
}

const ACTIONS: Record<DialogAction, ActionDef> = {
  T2: { label: "Ambil lead", to: "DIPROSES", confirm: "Ambil lead ini untuk diproses?" },
  T2_T5: {
    label: "Ambil & Tandai Booked",
    to: "BOOKED",
    confirm: "Ambil lead sekaligus tandai Booked. Isi minimal satu: no. rekening, CIF, atau no. aplikasi.",
  },
  T3: { label: "Ganti pemroses", to: "LEAD", confirm: "Pilih pemroses baru." },
  T4: { label: "Batalkan", to: "BATAL", confirm: "Batalkan referral ini? Status Batal tidak bisa dibuka lagi.", danger: true, needsReason: true },
  T5: { label: "Tandai Booked", to: "BOOKED", confirm: "Isi minimal satu: no. rekening, CIF, atau no. aplikasi." },
  T6: { label: "Setujui", to: "TERVERIFIKASI", confirm: "Setujui referral ini sebagai Terverifikasi?" },
  T7: { label: "Minta revisi", to: "REVISI", confirm: "Minta pemroses memperbaiki bukti?", needsReason: true },
  T8: { label: "Kirim ulang ke verifikator", to: "BOOKED", confirm: "Periksa data booking dan bukti sebelum mengirim ulang ke antrean verifikasi." },
  T9: { label: "Batalkan", to: "BATAL", confirm: "Batalkan referral yang sudah Terverifikasi? Reward dalam masa retensi akan di-clawback.", danger: true, needsReason: true },
};

interface Props {
  referralId: string;
  actions: TransitionId[];
  /** Only for T3. */
  processors: PersonOption[];
  currentProcessorId: string;
  knownCif: string | null;
  knownAccountNumber: string | null;
  knownApplicationNumber: string | null;
  /** Open the booking dialog immediately (e.g. ?aksi=booked after fast intake). */
  autoOpenBook?: boolean;
  /** Next item waiting in the viewer's verification queue after T6/T7. */
  nextQueueId?: string | null;
  remainingQueue?: number;
}

function text(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

/**
 * Buttons for the transitions the viewer may start. Each opens a
 * confirmation dialog; reasons are required where the spec says so. The
 * server re-checks permission and state on every submit.
 */
export function ReferralActions({
  referralId,
  actions,
  processors,
  currentProcessorId,
  knownCif,
  knownAccountNumber,
  knownApplicationNumber,
  autoOpenBook = false,
  nextQueueId = null,
  remainingQueue = 0,
}: Props) {
  const router = useRouter();
  const initialDialog: DialogAction | null = autoOpenBook
    ? actions.includes("T2")
      ? "T2_T5"
      : actions.includes("T5")
        ? "T5"
        : null
    : null;
  const [active, setActive] = useState<DialogAction | null>(initialDialog);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifiedDone, setVerifiedDone] = useState<TransitionId | null>(null);

  if (verifiedDone === "T6" || verifiedDone === "T7") {
    return (
      <div className="mt-6 space-y-3 rounded-md border border-emerald-300 bg-emerald-50 p-4 text-sm">
        <p className="font-semibold text-emerald-900">
          {verifiedDone === "T6" ? "Referral disetujui (Terverifikasi)." : "Permintaan revisi dikirim ke pemroses."}
        </p>
        <div className="flex flex-wrap gap-2">
          {nextQueueId ? (
            <Link href={`/referral/${nextQueueId}?from=verifikasi`} className={`${primaryButton} flex-1 text-center`}>
              Lanjut antrean berikutnya ({remainingQueue})
            </Link>
          ) : (
            <p className="w-full text-emerald-800">Tidak ada antrean verifikasi tersisa.</p>
          )}
          <Link href="/verifikasi" className={`${secondaryButton} flex-1 text-center`}>
            Kembali ke antrean
          </Link>
        </div>
      </div>
    );
  }

  if (actions.length === 0) return null;

  // Put "Ambil & Tandai Booked" right next to "Ambil lead" when T2 is available.
  const buttonActions: DialogAction[] = actions.flatMap((id) => (id === "T2" ? (["T2", "T2_T5"] as const) : [id]));
  const def = active ? ACTIONS[active] : null;
  const showsBookingInputs = active === "T5" || active === "T2_T5" || active === "T8";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !def) return;
    const form = new FormData(event.currentTarget);

    if (active === "T2_T5") {
      const accountNumber = text(form, "accountNumber");
      const cif = knownCif ?? text(form, "cif");
      const applicationNumber = text(form, "applicationNumber");
      const productConfirmed = form.get("productConfirmed") === "on";
      if (!accountNumber && !cif && !applicationNumber) {
        return setError("Isi minimal satu: no. rekening, CIF, atau no. aplikasi");
      }
      if (!productConfirmed) return setError("Konfirmasi produk final");
      setError(null);
      setPending(true);
      const res = await takeAndBookReferralAction({
        referralId,
        accountNumber,
        cif,
        applicationNumber,
        productConfirmed,
      });
      setPending(false);
      if (!res.ok) return setError(res.message);
      setActive(null);
      router.refresh();
      return;
    }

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
    if (active === "T8") {
      payload.accountNumber = text(form, "accountNumber");
      payload.cif = text(form, "cif");
      payload.applicationNumber = text(form, "applicationNumber");
      if (!payload.accountNumber && !payload.cif && !payload.applicationNumber) {
        return setError("Isi minimal satu: no. rekening, CIF, atau no. aplikasi");
      }
    }

    setError(null);
    setPending(true);
    const res = await transitionReferralAction(payload);
    setPending(false);
    if (!res.ok) return setError(res.message);
    const finished = active;
    setActive(null);
    if (finished === "T6" || finished === "T7") setVerifiedDone(finished);
    router.refresh();
  }

  return (
    <div className="mt-6">
      {!active && (
        <div className="flex flex-wrap gap-2">
          {buttonActions.map((id) => (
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
                  : id === "T2_T5"
                    ? `${secondaryButton} flex-1`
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

          {showsBookingInputs && (
            <>
              <div>
                <label htmlFor="accountNumber" className={labelClass}>
                  No. rekening
                </label>
                <input
                  id="accountNumber"
                  name="accountNumber"
                  inputMode="numeric"
                  maxLength={30}
                  defaultValue={knownAccountNumber ?? ""}
                  autoFocus={active === "T2_T5" || active === "T5"}
                  className={inputClass}
                />
              </div>
              {(active === "T8" || knownCif === null) && (
                <div>
                  <label htmlFor="cif" className={labelClass}>
                    CIF
                  </label>
                  <input
                    id="cif"
                    name="cif"
                    inputMode="numeric"
                    maxLength={30}
                    defaultValue={knownCif ?? ""}
                    className={inputClass}
                  />
                </div>
              )}
              <div>
                <label htmlFor="applicationNumber" className={labelClass}>
                  No. aplikasi
                </label>
                <input
                  id="applicationNumber"
                  name="applicationNumber"
                  maxLength={50}
                  defaultValue={knownApplicationNumber ?? ""}
                  className={inputClass}
                />
              </div>
              {(active === "T5" || active === "T2_T5") && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="productConfirmed" className="mt-1" />
                  Produk final sudah sesuai
                </label>
              )}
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

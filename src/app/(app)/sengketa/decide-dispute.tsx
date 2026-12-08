"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { DisputeDecision } from "@/domain/referral";
import { decideDisputeAction } from "@/server/actions/referral";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

interface Props {
  disputeId: string;
  referrerName: string;
  claimantName: string;
  /** False when the referral is Terverifikasi or Batal: the server refuses a move. */
  canMove: boolean;
}

/** Decision form for one open dispute. The server re-checks role and state. */
export function DecideDispute({ disputeId, referrerName, claimantName, canMove }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const decision = String(form.get("decision") ?? "") as DisputeDecision;
    const note = String(form.get("note") ?? "").trim();
    if (!decision) return setError("Pilih keputusan");
    if (!note) return setError("Catatan keputusan wajib diisi");
    setPending(true);
    setError(null);
    const res = await decideDisputeAction({ disputeId, decision, note });
    setPending(false);
    if (!res.ok) return setError(res.message);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className={`mt-3 ${secondaryButton}`} onClick={() => setOpen(true)}>
        Putuskan
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3 rounded-md border border-line bg-canvas p-4" noValidate>
      <fieldset className="space-y-2 text-sm">
        <legend className={labelClass}>Keputusan</legend>
        <label className="flex items-start gap-2">
          <input type="radio" name="decision" value="TETAP_PERUJUK_PERTAMA" className="mt-1" />
          <span>Tetap ke perujuk pertama ({referrerName})</span>
        </label>
        <label className={`flex items-start gap-2 ${canMove ? "" : "text-subtle"}`}>
          <input type="radio" name="decision" value="DIPINDAH_KE_PENGAJU" className="mt-1" disabled={!canMove} />
          <span>
            Pindahkan ke pengaju ({claimantName})
            {!canMove && <span className="block text-xs">Tidak bisa: referral sudah Terverifikasi atau Batal.</span>}
          </span>
        </label>
      </fieldset>
      <label className="block">
        <span className={labelClass}>Catatan keputusan</span>
        <textarea name="note" rows={2} maxLength={500} className={inputClass} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Menyimpan…" : "Simpan keputusan"}
        </button>
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => setOpen(false)}>
          Batal
        </button>
      </div>
    </form>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PersonOption } from "@/server/referrals/queries";
import { reassignVerifierAction } from "@/server/actions/referral";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

/** Branch Manager only: move a BOOKED referral to another eligible verifier. */
export function ReassignVerifier({ referralId, candidates }: { referralId: string; candidates: PersonOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const verifierId = String(form.get("verifierId") ?? "");
    const reason = String(form.get("reason") ?? "").trim();
    if (!verifierId) return setError("Pilih verifikator baru");
    if (!reason) return setError("Alasan wajib diisi");
    setPending(true);
    setError(null);
    const res = await reassignVerifierAction({ referralId, verifierId, reason });
    setPending(false);
    if (!res.ok) return setError(res.message);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className={`${secondaryButton} w-full`} onClick={() => setOpen(true)}>
        Alihkan verifikator
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-lg border border-line bg-white p-4 shadow-card" noValidate>
      <h2 className="text-sm font-semibold text-ink">Alihkan verifikator</h2>
      <label className="block">
        <span className={labelClass}>Verifikator baru</span>
        <select name="verifierId" defaultValue="" className={inputClass}>
          <option value="" disabled>
            Pilih verifikator
          </option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.positionName}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={labelClass}>Alasan</span>
        <textarea name="reason" rows={2} maxLength={500} className={inputClass} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={`${primaryButton} flex-1`}>
          {pending ? "Menyimpan…" : "Alihkan"}
        </button>
        <button type="button" disabled={pending} className={`${secondaryButton} flex-1`} onClick={() => setOpen(false)}>
          Batal
        </button>
      </div>
    </form>
  );
}

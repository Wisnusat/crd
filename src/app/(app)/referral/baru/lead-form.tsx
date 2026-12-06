"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createLeadAction, fileDisputeAction } from "@/server/actions/referral";
import type { LeadFormOptions } from "@/server/referrals/queries";
import type { DuplicateInfo } from "@/server/referrals/service";
import { formatDate } from "@/components/referral/format";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

interface Props {
  options: LeadFormOptions;
  currentUserId: string;
}

type Customer = { productId: string; customerPhone: string; cif: string };

function text(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

/**
 * Catat lead (T1). Mobile-first: one column, full-width controls, nothing
 * wider than the viewport at 360 px (AC-20). The server re-validates
 * everything; the client checks are only for fast feedback.
 */
export function LeadForm({ options, currentUserId }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<(DuplicateInfo & { customer: Customer }) | null>(null);
  const [referrerId, setReferrerId] = useState(currentUserId);
  const [processorId, setProcessorId] = useState("");

  const onBehalf = referrerId !== currentUserId;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setDuplicate(null);
    const form = new FormData(event.currentTarget);
    const customer: Customer = {
      productId: text(form, "productId"),
      customerPhone: text(form, "customerPhone"),
      cif: text(form, "cif"),
    };
    if (!customer.productId) return setError("Pilih produk");
    if (!customer.cif && !customer.customerPhone) return setError("Isi CIF atau no. HP nasabah");
    if (!processorId) return setError("Pilih pemroses tujuan");

    setPending(true);
    const res = await createLeadAction({
      ...customer,
      processorId,
      referrerId: onBehalf ? referrerId : null,
      customerNickname: text(form, "customerNickname"),
      notes: text(form, "notes"),
    });
    setPending(false);
    if (res.ok) {
      router.push(`/referral/${res.data.referralId}`);
      return;
    }
    if (res.duplicate) {
      setDuplicate({ ...res.duplicate, customer });
      return;
    }
    setError(res.message);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="productId" className={labelClass}>
            Produk <span className="text-red-600">*</span>
          </label>
          <select id="productId" name="productId" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Pilih produk
            </option>
            {options.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="customerNickname" className={labelClass}>
            Nama panggilan nasabah
          </label>
          <input id="customerNickname" name="customerNickname" maxLength={100} autoComplete="off" className={inputClass} />
        </div>

        <div>
          <label htmlFor="customerPhone" className={labelClass}>
            No. HP nasabah
          </label>
          <input
            id="customerPhone"
            name="customerPhone"
            type="tel"
            inputMode="tel"
            maxLength={30}
            autoComplete="off"
            placeholder="08xx"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="cif" className={labelClass}>
            CIF
          </label>
          <input id="cif" name="cif" inputMode="numeric" maxLength={30} autoComplete="off" className={inputClass} />
          <p className="mt-1 text-xs text-neutral-500">Isi minimal salah satu: no. HP atau CIF.</p>
        </div>

        {options.canRecordForOthers && (
          <div>
            <label htmlFor="referrerId" className={labelClass}>
              Perujuk
            </label>
            <select
              id="referrerId"
              value={referrerId}
              onChange={(e) => {
                setReferrerId(e.target.value);
                // A lead recorded for someone else must be processed by you (T1).
                if (e.target.value !== currentUserId) setProcessorId(currentUserId);
              }}
              className={inputClass}
            >
              {options.referrers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id === currentUserId ? `Saya sendiri (${u.name})` : `${u.name} · ${u.positionName}`}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="processorId" className={labelClass}>
            Pemroses tujuan <span className="text-red-600">*</span>
          </label>
          <select
            id="processorId"
            value={processorId}
            onChange={(e) => setProcessorId(e.target.value)}
            disabled={onBehalf}
            required
            className={`${inputClass} disabled:bg-neutral-100`}
          >
            <option value="" disabled>
              Pilih pemroses
            </option>
            {options.processors.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {u.positionName}
              </option>
            ))}
          </select>
          {onBehalf && (
            <p className="mt-1 text-xs text-neutral-500">Lead atas nama perujuk lain Anda proses sendiri.</p>
          )}
        </div>

        <div>
          <label htmlFor="notes" className={labelClass}>
            Catatan
          </label>
          <textarea id="notes" name="notes" rows={2} maxLength={1000} className={inputClass} />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
          {pending ? "Menyimpan…" : "Simpan lead"}
        </button>
      </form>

      {duplicate && <DuplicateNotice info={duplicate} />}
    </div>
  );
}

function DuplicateNotice({ info }: { info: DuplicateInfo & { customer: Customer } }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function onDispute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = text(new FormData(event.currentTarget), "reason");
    if (!reason) return setMessage({ ok: false, text: "Alasan wajib diisi" });
    setPending(true);
    const res = await fileDisputeAction({ ...info.customer, reason });
    setPending(false);
    setMessage(
      res.ok
        ? { ok: true, text: "Sengketa diajukan. Branch Manager akan memutuskan." }
        : { ok: false, text: res.message },
    );
  }

  return (
    <section role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm">
      <p className="font-medium">Nasabah dan produk ini sudah direferralkan</p>
      <p className="mt-1">
        Perujuk pertama: <strong>{info.referrerName}</strong>, tanggal {formatDate(info.leadDate)}.
      </p>
      {message?.ok ? (
        <p className="mt-3 text-emerald-700">{message.text}</p>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} mt-3 w-full bg-white`}>
          Ajukan sengketa
        </button>
      ) : (
        <form onSubmit={onDispute} className="mt-3 space-y-2" noValidate>
          <label htmlFor="reason" className={labelClass}>
            Alasan sengketa <span className="text-red-600">*</span>
          </label>
          <textarea id="reason" name="reason" rows={2} maxLength={500} className={inputClass} />
          {message && <p className="text-red-600">{message.text}</p>}
          <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
            {pending ? "Mengirim…" : "Kirim sengketa"}
          </button>
        </form>
      )}
    </section>
  );
}

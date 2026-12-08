"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createProductAction, updateProductAction } from "@/server/actions/admin";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

interface Props {
  /** Absent: "add product" form. */
  product?: { id: string; name: string; category: string; retentionMonths: number; active: boolean };
  defaultRetentionMonths: number;
}

export function ProductForm({ product, defaultRetentionMonths }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const fields = {
      name: String(f.get("name") ?? ""),
      category: String(f.get("category") ?? ""),
      retentionMonths: String(f.get("retentionMonths") ?? ""),
    };
    setPending(true);
    setError(null);
    const res = product
      ? await updateProductAction({ productId: product.id, active: f.get("active") === "on", ...fields })
      : await createProductAction(fields);
    setPending(false);
    if (!res.ok) return setError(res.message);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return product ? (
      <button type="button" className="mt-2 text-sm underline" onClick={() => setOpen(true)}>
        Ubah
      </button>
    ) : (
      <button type="button" className={`mt-4 ${primaryButton}`} onClick={() => setOpen(true)}>
        Tambah produk
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className={`${product ? "mt-2" : "mt-4"} space-y-3 rounded-md border border-line bg-canvas p-4`} noValidate>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={labelClass}>Nama produk</span>
          <input name="name" required maxLength={100} defaultValue={product?.name} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Kategori</span>
          <input name="category" required maxLength={100} defaultValue={product?.category} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Masa retensi (bulan)</span>
          <input
            name="retentionMonths"
            type="number"
            inputMode="numeric"
            min={0}
            max={120}
            required
            defaultValue={product?.retentionMonths ?? defaultRetentionMonths}
            className={inputClass}
          />
        </label>
      </div>
      {product && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={product.active} />
          Aktif
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => setOpen(false)}>
          Batal
        </button>
      </div>
    </form>
  );
}

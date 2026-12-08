"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createUserAction } from "@/server/actions/admin";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

interface Props {
  positions: Array<{ code: string; name: string }>;
}

/** New staff account with an initial password. The server re-validates everything. */
export function CreateUserForm({ positions }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const f = new FormData(formEl);
    const input = {
      staffCode: String(f.get("staffCode") ?? ""),
      name: String(f.get("name") ?? ""),
      email: String(f.get("email") ?? ""),
      positionCode: String(f.get("positionCode") ?? ""),
      employmentStatus: String(f.get("employmentStatus") ?? ""),
      password: String(f.get("password") ?? ""),
    };
    setPending(true);
    setError(null);
    const res = await createUserAction(input);
    setPending(false);
    if (!res.ok) return setError(res.message);
    formEl.reset();
    setOpen(false);
    setDone(`Akun ${input.email.trim().toLowerCase()} dibuat. Berikan password awal secara langsung.`);
    router.refresh();
  }

  if (!open) {
    return (
      <div className="mt-4">
        {done && (
          <p role="status" className="mb-2 text-sm text-success-700">
            {done}
          </p>
        )}
        <button type="button" className={primaryButton} onClick={() => (setDone(null), setOpen(true))}>
          Tambah personel
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3 rounded-md border border-line bg-canvas p-4" noValidate>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Nama</span>
          <input name="name" required maxLength={100} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Kode personel</span>
          <input name="staffCode" required maxLength={50} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Email</span>
          <input name="email" type="email" required maxLength={200} autoComplete="off" className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Password awal</span>
          <input
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Jabatan</span>
          <select name="positionCode" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Pilih jabatan
            </option>
            {positions.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Status kepegawaian</span>
          <select name="employmentStatus" defaultValue="ORGANIK" className={inputClass}>
            <option value="ORGANIK">Organik</option>
            <option value="NON_ORGANIK">Non-organik</option>
          </select>
        </label>
      </div>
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

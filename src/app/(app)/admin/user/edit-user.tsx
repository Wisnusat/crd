"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { resetPasswordAction, updateUserAction } from "@/server/actions/admin";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/components/referral/ui";

interface Props {
  user: {
    id: string;
    name: string;
    positionCode: string;
    employmentStatus: "ORGANIK" | "NON_ORGANIK";
    active: boolean;
  };
  positions: Array<{ code: string; name: string }>;
  /** The logged-in BBC: own position and active flag are locked (the server enforces this too). */
  isSelf: boolean;
}

type Mode = "closed" | "edit" | "password";

export function EditUser({ user, positions, isSelf }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("closed");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function open(next: Mode) {
    setError(null);
    setNotice(null);
    setMode(next);
  }

  async function onEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const res = await updateUserAction({
      userId: user.id,
      name: String(f.get("name") ?? ""),
      positionCode: String(f.get("positionCode") ?? ""),
      employmentStatus: String(f.get("employmentStatus") ?? ""),
      active: f.get("active") === "on",
    });
    setPending(false);
    if (!res.ok) return setError(res.message);
    setMode("closed");
    router.refresh();
  }

  async function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const password = String(f.get("password") ?? "");
    if (!window.confirm(`Atur ulang password ${user.name}? Semua sesi login-nya akan berakhir.`)) return;
    setPending(true);
    setError(null);
    const res = await resetPasswordAction({ userId: user.id, password });
    setPending(false);
    if (!res.ok) return setError(res.message);
    setMode("closed");
    setNotice("Password diperbarui.");
  }

  if (mode === "closed") {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
        <button type="button" className="underline" onClick={() => open("edit")}>
          Ubah
        </button>
        <button type="button" className="underline" onClick={() => open("password")}>
          Atur ulang password
        </button>
        {notice && (
          <span role="status" className="text-success-700">
            {notice}
          </span>
        )}
      </div>
    );
  }

  const actions = (
    <>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => setMode("closed")}>
          Batal
        </button>
      </div>
    </>
  );

  if (mode === "password") {
    return (
      <form onSubmit={onPassword} className="mt-2 space-y-3 rounded-md border border-line bg-canvas p-4" noValidate>
        <label className="block">
          <span className={labelClass}>Password baru (min. 8 karakter)</span>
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
        {actions}
      </form>
    );
  }

  return (
    <form onSubmit={onEdit} className="mt-2 space-y-3 rounded-md border border-line bg-canvas p-4" noValidate>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Nama</span>
          <input name="name" required maxLength={100} defaultValue={user.name} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Jabatan</span>
          <select name="positionCode" defaultValue={user.positionCode} disabled={isSelf} className={inputClass}>
            {positions.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
          {/* Disabled selects are not submitted; send the current value instead. */}
          {isSelf && <input type="hidden" name="positionCode" value={user.positionCode} />}
        </label>
        <label className="block">
          <span className={labelClass}>Status kepegawaian</span>
          <select name="employmentStatus" defaultValue={user.employmentStatus} className={inputClass}>
            <option value="ORGANIK">Organik</option>
            <option value="NON_ORGANIK">Non-organik</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-end py-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={user.active} disabled={isSelf} />
          Aktif
          {isSelf && <input type="hidden" name="active" value="on" />}
        </label>
      </div>
      {actions}
    </form>
  );
}

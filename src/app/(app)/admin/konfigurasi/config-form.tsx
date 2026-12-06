"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ALLOWED_MIME_TYPES, type ConfigKey } from "@/domain/admin";
import { updateConfigAction } from "@/server/actions/admin";
import { inputClass, primaryButton } from "@/components/referral/ui";

const MIME_LABEL: Record<(typeof ALLOWED_MIME_TYPES)[number], string> = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "application/pdf": "PDF",
};

interface Props {
  configKey: ConfigKey;
  value: unknown;
}

/** One app_config value. The server validates the key and range. */
export function ConfigForm({ configKey, value }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const isMime = configKey === "upload_allowed_mime_types";
  const current = Array.isArray(value) ? value : [];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const next = isMime ? f.getAll("value").map(String) : String(f.get("value") ?? "");
    setPending(true);
    setMessage(null);
    const res = await updateConfigAction({ key: configKey, value: next });
    setPending(false);
    if (!res.ok) return setMessage({ ok: false, text: res.message });
    setMessage({ ok: true, text: "Tersimpan" });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 flex flex-wrap items-end gap-2" noValidate>
      {isMime ? (
        <fieldset className="flex gap-4 text-sm">
          <legend className="sr-only">Tipe file</legend>
          {ALLOWED_MIME_TYPES.map((m) => (
            <label key={m} className="flex items-center gap-1">
              <input type="checkbox" name="value" value={m} defaultChecked={current.includes(m)} />
              {MIME_LABEL[m]}
            </label>
          ))}
        </fieldset>
      ) : (
        <input
          name="value"
          type="number"
          inputMode="numeric"
          aria-label="Nilai"
          defaultValue={typeof value === "number" || typeof value === "string" ? value : ""}
          className={`${inputClass} mt-0 w-40`}
        />
      )}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Menyimpan…" : "Simpan"}
      </button>
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`w-full text-sm ${message.ok ? "text-green-800" : "text-red-700"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}

"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { deleteAttachmentAction, uploadAttachmentAction } from "@/server/actions/attachment";
import { primaryButton, secondaryButton } from "@/components/referral/ui";

export interface AttachmentView {
  id: string;
  originalName: string;
  sizeLabel: string;
  meta: string;
}

interface Props {
  referralId: string;
  items: AttachmentView[];
  canEdit: boolean;
  maxFiles: number;
  maxMb: number;
}

/**
 * Evidence list with download links. The processor can add or remove files
 * while the referral is Diproses or Revisi; the server re-checks every
 * request (permission, state, size, count and real file type).
 */
export function Attachments({ referralId, items, canEdit, maxFiles, maxMb }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = items.length >= maxFiles;

  async function onUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Pilih file terlebih dahulu");
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      setError(`Ukuran file maksimal ${maxMb} MB`);
      return;
    }
    form.set("referralId", referralId);
    setPending(true);
    setError(null);
    try {
      const res = await uploadAttachmentAction(form);
      if (!res.ok) setError(res.message);
      else {
        if (inputRef.current) inputRef.current.value = "";
        router.refresh();
      }
    } catch {
      setError("Unggah gagal. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  async function onDelete(id: string) {
    if (!window.confirm("Hapus lampiran ini?")) return;
    setPending(true);
    setError(null);
    try {
      const res = await deleteAttachmentAction(id);
      if (!res.ok) setError(res.message);
      else router.refresh();
    } catch {
      setError("Hapus gagal. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-2 text-sm">
      {items.length === 0 ? (
        <p className="text-neutral-500">Belum ada lampiran.</p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {items.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <a href={`/api/attachments/${a.id}`} className="break-words font-medium underline">
                  {a.originalName}
                </a>
                <p className="text-xs text-neutral-500">
                  {a.sizeLabel} · {a.meta}
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={pending}
                  onClick={() => onDelete(a.id)}
                >
                  Hapus
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && !full && (
        <form onSubmit={onUpload} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            ref={inputRef}
            type="file"
            name="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            className="min-w-0 text-sm"
            disabled={pending}
          />
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? "Mengunggah…" : "Unggah"}
          </button>
        </form>
      )}
      {canEdit && (
        <p className="mt-1 text-xs text-neutral-500">
          JPG, PNG, atau PDF; maksimal {maxMb} MB per file, {maxFiles} file per referral.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

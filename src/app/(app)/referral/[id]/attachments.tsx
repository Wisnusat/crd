"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { deleteAttachmentAction, uploadAttachmentAction } from "@/server/actions/attachment";
import { primaryButton, secondaryButton, secondaryButtonSm } from "@/components/referral/ui";
import { FilePicker } from "@/components/referral/file-picker";

export interface AttachmentView {
  id: string;
  originalName: string;
  mimeType: string;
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
 * Evidence list with inline preview and download links. The processor can
 * add or remove files while Diproses or Revisi (and the lead recorder while
 * Lead); the server re-checks every request.
 */
export function Attachments({ referralId, items, canEdit, maxFiles, maxMb }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<File[]>([]);
  const [preview, setPreview] = useState<AttachmentView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = items.length >= maxFiles;

  async function onUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected.length === 0) {
      setError("Pilih file terlebih dahulu");
      return;
    }
    if (selected.some((f) => f.size > maxMb * 1024 * 1024)) {
      setError(`Ukuran file maksimal ${maxMb} MB`);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const failed: File[] = [];
      let message: string | null = null;
      for (const file of selected) {
        const form = new FormData();
        form.set("referralId", referralId);
        form.set("file", file);
        const res = await uploadAttachmentAction(form);
        if (!res.ok) {
          failed.push(file);
          message = res.message;
        }
      }
      // Keep only the files that failed, so the user can fix or retry them.
      setSelected(failed);
      if (message) setError(message);
      router.refresh();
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
      else {
        if (preview?.id === id) setPreview(null);
        router.refresh();
      }
    } catch {
      setError("Hapus gagal. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="text-sm">
      {items.length === 0 ? (
        <p className="text-muted">Belum ada lampiran.</p>
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line">
          {items.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">{a.originalName}</p>
                <p className="text-xs text-muted">
                  {a.sizeLabel} · {a.meta}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button type="button" className={secondaryButtonSm} onClick={() => setPreview(a)}>
                  Pratinjau
                </button>
                <a href={`/api/attachments/${a.id}`} className={secondaryButtonSm}>
                  Unduh
                </a>
                {canEdit && (
                  <button
                    type="button"
                    className={secondaryButtonSm}
                    disabled={pending}
                    onClick={() => onDelete(a.id)}
                  >
                    Hapus
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg bg-white shadow-overlay">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h3 id="preview-title" className="min-w-0 truncate font-semibold">
                {preview.originalName}
              </h3>
              <div className="flex shrink-0 gap-2">
                <a href={`/api/attachments/${preview.id}`} className={secondaryButton}>
                  Unduh
                </a>
                <button type="button" className={primaryButton} onClick={() => setPreview(null)}>
                  Tutup
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-canvas p-3">
              {preview.mimeType === "application/pdf" ? (
                <iframe
                  title={preview.originalName}
                  src={`/api/attachments/${preview.id}?inline=1`}
                  className="h-[70vh] w-full rounded border border-line bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/attachments/${preview.id}?inline=1`}
                  alt={preview.originalName}
                  className="mx-auto max-h-[70vh] w-auto rounded object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {canEdit && !full && (
        <form onSubmit={onUpload} className="mt-3 space-y-2">
          <FilePicker
            id="attachment-files"
            files={selected}
            onChange={setSelected}
            maxFiles={maxFiles - items.length}
            disabled={pending}
          />
          {selected.length > 0 && (
            <button type="submit" className={`${primaryButton} w-full`} disabled={pending}>
              {pending ? "Mengunggah…" : `Unggah ${selected.length} file`}
            </button>
          )}
        </form>
      )}
      {canEdit && (
        <p className="mt-1 text-xs text-muted">
          JPG, PNG, atau PDF; maksimal {maxMb} MB per file, {maxFiles} file per referral.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}

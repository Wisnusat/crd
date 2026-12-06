"use server";

/**
 * Server actions for evidence attachments (T09). The actor is always the
 * session user; the referral id and file are untrusted input checked in the
 * service (permission, state, size, count, magic bytes).
 */
import { revalidatePath } from "next/cache";
import { withUser } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { deleteAttachment, uploadAttachment, type UploadOutput } from "@/server/attachments/service";
import { getFileStorage } from "@/server/attachments/storage";
import type { ActionResult } from "@/server/referrals/service";

const INVALID: ActionResult<never> = {
  ok: false,
  status: 400,
  code: "INVALID_INPUT",
  message: "Data yang dikirim tidak valid",
};

export async function uploadAttachmentAction(form: FormData): Promise<ActionResult<UploadOutput>> {
  const user = await requireUser();
  const referralId = form.get("referralId");
  const file = form.get("file");
  if (typeof referralId !== "string" || !(file instanceof File)) return INVALID;
  // Reject oversize files before reading them into memory; the service re-checks.
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, status: 400, code: "FILE_TOO_LARGE", message: "Ukuran file maksimal 5 MB" };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const res = await uploadAttachment({ withUser, storage: getFileStorage() }, user.id, {
    referralId,
    fileName: file.name,
    bytes,
  });
  if (res.ok) revalidatePath(`/referral/${referralId}`);
  return res;
}

export async function deleteAttachmentAction(attachmentId: unknown): Promise<ActionResult<{ attachmentId: string }>> {
  const user = await requireUser();
  if (typeof attachmentId !== "string") return INVALID;
  const res = await deleteAttachment({ withUser, storage: getFileStorage() }, user.id, attachmentId);
  if (res.ok) revalidatePath("/referral", "layout");
  return res;
}

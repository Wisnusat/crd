/**
 * Evidence attachments (T09): upload, delete, list and download.
 *
 * Everything runs through withUser(), so RLS on referral_attachments and
 * referrals decides what the actor can see; the domain rules in
 * @/domain/attachment decide what they may change. A referral the actor
 * cannot see answers 404, never 403, so its existence is not revealed.
 *
 * actorId must come from the server-side session. No Next.js imports, so
 * tests can call these functions directly as "direct requests".
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx, WithUser } from "@/db/client";
import { appConfig, auditLogs, referralAttachments, referrals, users } from "@/db/schema";
import {
  checkEdit,
  checkUpload,
  limitsFromConfig,
  safeDisplayName,
  type AttachmentLimits,
  type AttachmentType,
} from "@/domain/attachment";
import type { ReferralStatus } from "@/domain/referral";
import type { ActionResult, ErrorStatus } from "@/server/referrals/service";
import type { FileStorage } from "./storage";

export interface AttachmentDeps {
  withUser: WithUser;
  storage: FileStorage;
}

class AttachmentError extends Error {
  constructor(
    readonly status: ErrorStatus,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function fail(status: ErrorStatus, code: string, message: string): never {
  throw new AttachmentError(status, code, message);
}

function toResult(err: unknown): ActionResult<never> {
  if (err instanceof AttachmentError) return { ok: false, status: err.status, code: err.code, message: err.message };
  console.error("attachment action failed", err);
  return { ok: false, status: 500, code: "INTERNAL", message: "Terjadi kesalahan. Coba lagi beberapa saat lagi." };
}

const NOT_FOUND = "Lampiran tidak ditemukan";
const REFERRAL_NOT_FOUND = "Referral tidak ditemukan";
const LIMIT_KEYS = ["upload_max_bytes", "upload_max_files_per_referral", "upload_allowed_mime_types"];

export async function loadLimits(tx: Tx): Promise<AttachmentLimits> {
  const rows = await tx
    .select({ key: appConfig.key, value: appConfig.value })
    .from(appConfig)
    .where(inArray(appConfig.key, LIMIT_KEYS));
  return limitsFromConfig(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

async function requireActiveActor(tx: Tx, actorId: string): Promise<void> {
  const [u] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, actorId), eq(users.active, true)));
  if (!u) fail(403, "FORBIDDEN", "Anda tidak berhak melakukan aksi ini");
}

// ---------------------------------------------------------------------------
// Upload
// ---------------------------------------------------------------------------

export interface UploadInput {
  referralId: string;
  fileName: string;
  bytes: Uint8Array;
}

export interface UploadOutput {
  attachmentId: string;
  originalName: string;
  mimeType: AttachmentType;
  sizeBytes: number;
}

const referralIdSchema = z.uuid();

export async function uploadAttachment(
  deps: AttachmentDeps,
  actorId: string,
  input: UploadInput,
): Promise<ActionResult<UploadOutput>> {
  if (!referralIdSchema.safeParse(input.referralId).success || !(input.bytes instanceof Uint8Array)) {
    return { ok: false, status: 400, code: "INVALID_INPUT", message: "Data yang dikirim tidak valid" };
  }

  let writtenKey: string | null = null;
  try {
    return await deps.withUser(actorId, async (tx) => {
      await requireActiveActor(tx, actorId);
      const [seen] = await tx
        .select({
          id: referrals.id,
          processorId: referrals.processorId,
          createdBy: referrals.createdBy,
          status: referrals.status,
        })
        .from(referrals)
        .where(eq(referrals.id, input.referralId));
      if (!seen) return fail(404, "NOT_FOUND", REFERRAL_NOT_FOUND);

      const edit = checkEdit({ actorId, processorId: seen.processorId, createdBy: seen.createdBy, status: seen.status });
      if (!edit.ok) return fail(edit.status, edit.code, edit.message);

      // Lock the referral so concurrent uploads cannot pass the file-count check together.
      const [row] = await tx
        .select({
          id: referrals.id,
          processorId: referrals.processorId,
          createdBy: referrals.createdBy,
          status: referrals.status,
        })
        .from(referrals)
        .where(eq(referrals.id, input.referralId))
        .for("update");
      if (!row) return fail(404, "NOT_FOUND", REFERRAL_NOT_FOUND);

      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(referralAttachments)
        .where(eq(referralAttachments.referralId, row.id));

      const check = checkUpload({
        actorId,
        processorId: row.processorId,
        createdBy: row.createdBy,
        status: row.status,
        existingCount: n,
        bytes: input.bytes,
        limits: await loadLimits(tx),
      });
      if (!check.ok) return fail(check.status, check.code, check.message);

      const key = deps.storage.newKey(check.type);
      const originalName = safeDisplayName(String(input.fileName ?? ""), check.type);
      await deps.storage.write(key, input.bytes);
      writtenKey = key;

      const [att] = await tx
        .insert(referralAttachments)
        .values({
          referralId: row.id,
          storageKey: key,
          originalName,
          mimeType: check.type,
          sizeBytes: input.bytes.length,
          uploadedBy: actorId,
        })
        .returning({ id: referralAttachments.id });

      await tx.insert(auditLogs).values({
        userId: actorId,
        action: "attachment.upload",
        entity: "referral",
        entityId: row.id,
        details: { attachmentId: att.id, mimeType: check.type, sizeBytes: input.bytes.length },
      });

      return {
        ok: true as const,
        data: { attachmentId: att.id, originalName, mimeType: check.type, sizeBytes: input.bytes.length },
      };
    });
  } catch (err) {
    // The row was rolled back: do not leave an orphan file behind.
    if (writtenKey) await deps.storage.remove(writtenKey).catch(() => undefined);
    return toResult(err);
  }
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

export async function deleteAttachment(
  deps: AttachmentDeps,
  actorId: string,
  attachmentId: string,
): Promise<ActionResult<{ attachmentId: string }>> {
  if (!z.uuid().safeParse(attachmentId).success) {
    return { ok: false, status: 400, code: "INVALID_INPUT", message: "Data yang dikirim tidak valid" };
  }
  try {
    const key = await deps.withUser(actorId, async (tx) => {
      await requireActiveActor(tx, actorId);
      const [att] = await tx
        .select({
          id: referralAttachments.id,
          referralId: referralAttachments.referralId,
          storageKey: referralAttachments.storageKey,
          uploadedBy: referralAttachments.uploadedBy,
          processorId: referrals.processorId,
          createdBy: referrals.createdBy,
          status: referrals.status,
        })
        .from(referralAttachments)
        .innerJoin(referrals, eq(referrals.id, referralAttachments.referralId))
        .where(eq(referralAttachments.id, attachmentId));
      if (!att) return fail(404, "NOT_FOUND", NOT_FOUND);

      const edit = checkEdit({ actorId, processorId: att.processorId, createdBy: att.createdBy, status: att.status });
      if (!edit.ok) return fail(edit.status, edit.code, edit.message);
      if (att.uploadedBy !== actorId) {
        return fail(403, "FORBIDDEN", "Hanya pengunggah yang bisa menghapus lampiran ini");
      }

      const deleted = await tx.delete(referralAttachments).where(eq(referralAttachments.id, att.id));
      if (deleted.rowCount !== 1) fail(409, "CONFLICT", "Lampiran sudah berubah. Muat ulang halaman.");

      await tx.insert(auditLogs).values({
        userId: actorId,
        action: "attachment.delete",
        entity: "referral",
        entityId: att.referralId,
        details: { attachmentId: att.id },
      });
      return att.storageKey;
    });
    // Only after commit: a rolled-back delete keeps its file.
    await deps.storage.remove(key).catch((err) => console.error("attachment file remove failed", err));
    return { ok: true, data: { attachmentId } };
  } catch (err) {
    return toResult(err);
  }
}

// ---------------------------------------------------------------------------
// List (detail page) and download
// ---------------------------------------------------------------------------

export interface AttachmentItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  createdAt: Date;
}

export interface AttachmentPanel {
  items: AttachmentItem[];
  /** Viewer may upload / delete now. */
  canEdit: boolean;
  limits: AttachmentLimits;
}

/** Attachments of a referral the viewer can see, or null when RLS hides it. */
export async function getAttachmentPanel(
  withUser: WithUser,
  userId: string,
  referralId: string,
): Promise<AttachmentPanel | null> {
  if (!z.uuid().safeParse(referralId).success) return null;
  return withUser(userId, async (tx) => {
    const [r] = await tx
      .select({ processorId: referrals.processorId, createdBy: referrals.createdBy, status: referrals.status })
      .from(referrals)
      .where(eq(referrals.id, referralId));
    if (!r) return null;
    const items = await tx
      .select({
        id: referralAttachments.id,
        originalName: referralAttachments.originalName,
        mimeType: referralAttachments.mimeType,
        sizeBytes: referralAttachments.sizeBytes,
        uploadedByName: users.name,
        createdAt: referralAttachments.createdAt,
      })
      .from(referralAttachments)
      .innerJoin(users, eq(users.id, referralAttachments.uploadedBy))
      .where(eq(referralAttachments.referralId, referralId))
      .orderBy(asc(referralAttachments.createdAt), asc(referralAttachments.id));
    return {
      items,
      canEdit: checkEdit({
        actorId: userId,
        processorId: r.processorId,
        createdBy: r.createdBy,
        status: r.status as ReferralStatus,
      }).ok,
      limits: await loadLimits(tx),
    };
  });
}

export interface DownloadFile {
  bytes: Buffer;
  mimeType: AttachmentType;
  originalName: string;
}

/**
 * The file behind an attachment, for a viewer RLS allows to see the
 * referral; null otherwise (the route answers 404). Each download is audited.
 */
export async function getAttachmentDownload(
  deps: AttachmentDeps,
  actorId: string,
  attachmentId: string,
): Promise<DownloadFile | null> {
  if (!z.uuid().safeParse(attachmentId).success) return null;
  return deps.withUser(actorId, async (tx) => {
    const [u] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, actorId), eq(users.active, true)));
    if (!u) return null;
    const [att] = await tx
      .select({
        id: referralAttachments.id,
        referralId: referralAttachments.referralId,
        storageKey: referralAttachments.storageKey,
        mimeType: referralAttachments.mimeType,
        originalName: referralAttachments.originalName,
      })
      .from(referralAttachments)
      .where(eq(referralAttachments.id, attachmentId));
    if (!att) return null;
    const bytes = await deps.storage.read(att.storageKey);
    if (!bytes) return null;
    await tx.insert(auditLogs).values({
      userId: actorId,
      action: "attachment.download",
      entity: "referral",
      entityId: att.referralId,
      details: { attachmentId: att.id },
    });
    return { bytes, mimeType: att.mimeType as AttachmentType, originalName: att.originalName };
  });
}

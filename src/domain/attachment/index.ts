/**
 * Evidence attachment rules (T09). Pure functions, no I/O.
 *
 * - The file type comes from the first bytes of the file (magic bytes), never
 *   from the file name or the browser-supplied MIME type.
 * - Limits (size, count, allowed types) come from app_config and are passed in.
 * - Only the processor may add or remove evidence while the referral is
 *   DIPROSES (before Booked, T5) or REVISI (fixing evidence, T8).
 * - While the referral is still LEAD, the person who recorded the lead
 *   (created_by) may add or remove evidence, so it can be attached at intake.
 */
import type { ReferralStatus } from "@/domain/referral";

export const ATTACHMENT_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;
export type AttachmentType = (typeof ATTACHMENT_TYPES)[number];

export const EXTENSION: Record<AttachmentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

/** Spec defaults; app_config overrides them at runtime. */
export const DEFAULT_LIMITS: AttachmentLimits = {
  maxBytes: 5 * 1024 * 1024,
  maxFiles: 3,
  allowedTypes: [...ATTACHMENT_TYPES],
};

export interface AttachmentLimits {
  maxBytes: number;
  maxFiles: number;
  allowedTypes: AttachmentType[];
}

const SIGNATURES: { type: AttachmentType; bytes: number[] }[] = [
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: "application/pdf", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // "%PDF-"
];

/** Detect the file type from its content, or null when it is not an allowed type. */
export function sniffFileType(bytes: Uint8Array): AttachmentType | null {
  for (const sig of SIGNATURES) {
    if (bytes.length >= sig.bytes.length && sig.bytes.every((b, i) => bytes[i] === b)) return sig.type;
  }
  return null;
}

export function isAttachmentType(v: unknown): v is AttachmentType {
  return typeof v === "string" && (ATTACHMENT_TYPES as readonly string[]).includes(v);
}

/** Statuses in which the processor may add or remove evidence. */
export const EDITABLE_STATUSES: readonly ReferralStatus[] = ["DIPROSES", "REVISI"];

export type AttachmentCheck =
  | { ok: true; type: AttachmentType }
  | { ok: false; status: 400 | 403 | 409; code: string; message: string };

export interface UploadCheckInput {
  actorId: string;
  processorId: string;
  /** Who recorded the lead (referrals.created_by). */
  createdBy: string;
  status: ReferralStatus;
  /** Files already attached to the referral. */
  existingCount: number;
  bytes: Uint8Array;
  limits: AttachmentLimits;
}

/** Can actorId attach these bytes to the referral? Permission, then state, then file. */
export function checkUpload(input: UploadCheckInput): AttachmentCheck {
  const edit = checkEdit(input);
  if (!edit.ok) return edit;
  const { bytes, limits } = input;
  if (bytes.length === 0) return { ok: false, status: 400, code: "EMPTY_FILE", message: "File kosong" };
  if (bytes.length > limits.maxBytes) {
    const mb = Math.floor(limits.maxBytes / (1024 * 1024));
    return { ok: false, status: 400, code: "FILE_TOO_LARGE", message: `Ukuran file maksimal ${mb} MB` };
  }
  if (input.existingCount >= limits.maxFiles) {
    return {
      ok: false,
      status: 409,
      code: "TOO_MANY_FILES",
      message: `Maksimal ${limits.maxFiles} lampiran per referral`,
    };
  }
  const type = sniffFileType(bytes);
  if (!type || !limits.allowedTypes.includes(type)) {
    return { ok: false, status: 400, code: "FILE_TYPE", message: "File harus JPG, PNG, atau PDF" };
  }
  return { ok: true, type };
}

export type EditCheck = { ok: true } | { ok: false; status: 403 | 409; code: string; message: string };

export interface EditCheckInput {
  actorId: string;
  processorId: string;
  createdBy: string;
  status: ReferralStatus;
}

/** The lead's recorder while LEAD; otherwise only the processor, only while DIPROSES or REVISI. */
export function checkEdit(input: EditCheckInput): EditCheck {
  if (input.status === "LEAD" && input.actorId === input.createdBy) return { ok: true };
  if (input.actorId !== input.processorId) {
    return { ok: false, status: 403, code: "FORBIDDEN", message: "Hanya pemroses yang bisa mengubah lampiran" };
  }
  if (!EDITABLE_STATUSES.includes(input.status)) {
    return {
      ok: false,
      status: 409,
      code: "INVALID_STATE",
      message: "Lampiran hanya bisa diubah saat status Lead, Diproses, atau Revisi",
    };
  }
  return { ok: true };
}

/**
 * Display name for a stored file: drop any path, control and quote
 * characters, cap the length. Used only as a label and download name; the
 * file on disk always gets a random name.
 */
export function safeDisplayName(raw: string, type: AttachmentType): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|*?:;]/g, "").trim().slice(0, 120);
  const ext = EXTENSION[type];
  const stem = cleaned.replace(/\.[^.]*$/, "") || "lampiran";
  return `${stem}.${ext}`;
}

/** Read limits from app_config values (jsonb), falling back to the spec defaults. */
export function limitsFromConfig(values: Record<string, unknown>): AttachmentLimits {
  const num = (v: unknown, d: number) => {
    const n = typeof v === "string" ? Number(v) : v;
    return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : d;
  };
  const types = Array.isArray(values.upload_allowed_mime_types)
    ? values.upload_allowed_mime_types.filter(isAttachmentType)
    : DEFAULT_LIMITS.allowedTypes;
  return {
    // The DB check constraint caps size at 5 MB regardless of config.
    maxBytes: Math.min(num(values.upload_max_bytes, DEFAULT_LIMITS.maxBytes), DEFAULT_LIMITS.maxBytes),
    maxFiles: num(values.upload_max_files_per_referral, DEFAULT_LIMITS.maxFiles),
    allowedTypes: types,
  };
}

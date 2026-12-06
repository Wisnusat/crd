/**
 * Admin rules (T12) as pure functions: which app_config keys BBC may edit and
 * what values they accept, and guards on user edits. No database access.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// app_config
// ---------------------------------------------------------------------------

/** Hard upper bounds from AGENTS.md; config may tighten them, never loosen. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_REFERRAL = 3;
export const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;

const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

/**
 * Editable keys and their value schemas. Keys not listed here cannot be
 * edited from the app, even by BBC.
 */
export const CONFIG_SCHEMAS = {
  verification_sla_business_days: int(1, 30),
  upload_max_bytes: int(1, MAX_UPLOAD_BYTES),
  upload_max_files_per_referral: int(1, MAX_FILES_PER_REFERRAL),
  upload_allowed_mime_types: z.array(z.enum(ALLOWED_MIME_TYPES)).min(1).transform((v) => [...new Set(v)]),
  default_reward_points: z.coerce.number().min(0).max(1_000_000),
  default_referrer_share: int(0, 100),
  default_processor_share: int(0, 100),
  default_retention_months: int(0, 120),
} as const;

export type ConfigKey = keyof typeof CONFIG_SCHEMAS;

export function isConfigKey(key: string): key is ConfigKey {
  return Object.hasOwn(CONFIG_SCHEMAS, key);
}

/** Shares are stored as two keys that must always add up to 100. */
const SHARE_PAIR: Partial<Record<ConfigKey, ConfigKey>> = {
  default_referrer_share: "default_processor_share",
  default_processor_share: "default_referrer_share",
};

export type ConfigUpdate = { ok: true; values: Array<{ key: ConfigKey; value: unknown }> } | { ok: false; message: string };

/**
 * Validate a new value for one key. Returns every row to write: changing one
 * share also sets the other share to 100 minus it.
 */
export function planConfigUpdate(key: string, raw: unknown): ConfigUpdate {
  if (!isConfigKey(key)) return { ok: false, message: "Konfigurasi ini tidak bisa diubah" };
  const parsed = CONFIG_SCHEMAS[key].safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Nilai tidak valid untuk konfigurasi ini" };
  const values: Array<{ key: ConfigKey; value: unknown }> = [{ key, value: parsed.data }];
  const pair = SHARE_PAIR[key];
  if (pair) values.push({ key: pair, value: 100 - (parsed.data as number) });
  return { ok: true, values };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export interface UserEditCheck {
  actorId: string;
  targetId: string;
  /** Current values of the target. */
  current: { positionCode: string; active: boolean };
  next: { positionCode: string; active: boolean };
}

/**
 * BBC may not deactivate themselves or change their own position: either
 * could lock the branch out of admin screens.
 */
export function checkUserEdit({ actorId, targetId, current, next }: UserEditCheck): { ok: true } | { ok: false; message: string } {
  if (actorId !== targetId) return { ok: true };
  if (current.active && !next.active) return { ok: false, message: "Anda tidak bisa menonaktifkan akun sendiri" };
  if (current.positionCode !== next.positionCode) {
    return { ok: false, message: "Anda tidak bisa mengubah jabatan sendiri" };
  }
  return { ok: true };
}

/** Lowercase, trimmed email used for uniqueness and login. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

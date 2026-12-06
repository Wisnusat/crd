/** Shared types for referral business rules. Pure: no DB, no framework imports. */

export const REFERRAL_STATUSES = ["LEAD", "DIPROSES", "BOOKED", "REVISI", "TERVERIFIKASI", "BATAL"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export const APP_ROLES = ["perujuk", "pemroses", "verifikator", "branch_manager", "bbc"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export interface Actor {
  id: string;
  roles: readonly AppRole[];
}

/** Participant ids as stored on the referral row (never from form input). */
export interface ReferralParties {
  referrerId: string;
  processorId: string;
  verifierId: string | null;
}

/** Result of a rule check. `status` maps to the HTTP-like code the server returns. */
export type RuleResult =
  | { ok: true }
  | { ok: false; status: 400 | 403 | 409; code: string; message: string };

export const OK: RuleResult = { ok: true };

export function deny(status: 400 | 403 | 409, code: string, message: string): RuleResult {
  return { ok: false, status, code, message };
}

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as readonly string[]).includes(value);
}

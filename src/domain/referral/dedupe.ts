/**
 * Duplicate check (TECH_SPEC "Cek duplikat").
 * Customer key = CIF if given, else normalized phone; combined with product.
 * A referral is a duplicate if another non-BATAL referral has the same key + product.
 */
import type { ReferralStatus } from "./types";

/**
 * Remove spaces, dots and hyphens; replace a leading `+62` or `62` with `0`.
 * Returns null for empty input.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let v = raw.replace(/[\s.\-]/g, "");
  if (v.startsWith("+62")) v = `0${v.slice(3)}`;
  else if (v.startsWith("62")) v = `0${v.slice(2)}`;
  return v === "" ? null : v;
}

function clean(value: string | null | undefined): string | null {
  const v = value?.trim() ?? "";
  return v === "" ? null : v;
}

/** CIF if filled, otherwise the normalized phone. Null if neither is given. */
export function customerKey(input: { cif?: string | null; phone?: string | null }): string | null {
  return clean(input.cif) ?? normalizePhone(input.phone);
}

export interface ExistingReferral {
  id: string;
  customerKey: string;
  productId: string;
  status: ReferralStatus;
}

/** First active (non-BATAL) referral with the same key and product, excluding `excludeId`. */
export function findDuplicate<T extends ExistingReferral>(
  key: string,
  productId: string,
  existing: readonly T[],
  excludeId?: string,
): T | null {
  return (
    existing.find(
      (r) => r.id !== excludeId && r.status !== "BATAL" && r.customerKey === key && r.productId === productId,
    ) ?? null
  );
}

/**
 * Rule 6: when a CIF is first filled in at T5 and matches another active referral
 * for the same product, the referral is flagged `possible_duplicate`.
 */
export function isPossibleDuplicateAtBooking(
  referral: { id: string; productId: string; cifBefore: string | null },
  cifAtBooking: string | null | undefined,
  existing: readonly ExistingReferral[],
): boolean {
  const cif = clean(cifAtBooking);
  if (cif === null || clean(referral.cifBefore) !== null) return false;
  return findDuplicate(cif, referral.productId, existing, referral.id) !== null;
}

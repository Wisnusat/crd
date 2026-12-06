/**
 * Branch Manager decisions (TECH_SPEC "Cek duplikat" 5 and "Penentuan
 * verifikator" 3): decide a dispute and reassign a verifier. Pure: callers
 * load the actor, referral and candidate from the database.
 */
import { isEligibleVerifier } from "./verifier";
import { deny, OK, type Actor, type AppRole, type ReferralParties, type ReferralStatus, type RuleResult } from "./types";

export const DISPUTE_DECISIONS = ["TETAP_PERUJUK_PERTAMA", "DIPINDAH_KE_PENGAJU"] as const;
export type DisputeDecision = (typeof DISPUTE_DECISIONS)[number];
export type DisputeStatus = "TERBUKA" | DisputeDecision;

function requireBranchManager(actor: Actor): RuleResult {
  return actor.roles.includes("branch_manager")
    ? OK
    : deny(403, "FORBIDDEN", "Hanya Branch Manager yang boleh melakukan aksi ini");
}

/**
 * A dispute may be decided once, by the Branch Manager. Moving the referral to
 * the claimant replaces referrer_id, so it is refused when that would break
 * another rule:
 * - TERVERIFIKASI: reward is already in the insert-only ledger for the first
 *   referrer; moving would leave the ledger pointing at the wrong person.
 * - BATAL: the referral is closed.
 * - claimant is the assigned verifier: they would verify their own referral.
 * - claimant is no longer an active user.
 */
export function checkDisputeDecision(input: {
  actor: Actor;
  dispute: { status: DisputeStatus; claimantId: string };
  referral: ReferralParties & { status: ReferralStatus };
  decision: DisputeDecision;
  claimantActive: boolean;
}): RuleResult {
  const role = requireBranchManager(input.actor);
  if (!role.ok) return role;
  if (input.dispute.status !== "TERBUKA") return deny(409, "DISPUTE_CLOSED", "Sengketa ini sudah diputus");
  if (input.decision === "TETAP_PERUJUK_PERTAMA") return OK;

  const { referral, dispute } = input;
  if (referral.status === "TERVERIFIKASI") {
    return deny(409, "ALREADY_VERIFIED", "Referral sudah Terverifikasi; reward sudah tercatat atas nama perujuk pertama");
  }
  if (referral.status === "BATAL") return deny(409, "REFERRAL_CANCELLED", "Referral sudah Batal");
  if (!input.claimantActive) return deny(409, "CLAIMANT_INACTIVE", "Pengaju sudah tidak aktif");
  if (referral.verifierId !== null && referral.verifierId === dispute.claimantId) {
    return deny(409, "CLAIMANT_IS_VERIFIER", "Pengaju adalah verifikator referral ini. Alihkan verifikator dulu.");
  }
  return OK;
}

/** Roles that may be assigned as verifier. */
export const VERIFIER_ROLES: readonly AppRole[] = ["verifikator", "branch_manager"];

/**
 * The Branch Manager may move a BOOKED referral to another eligible verifier:
 * an active user with a verifier role who is neither the referrer nor the
 * processor, and not already the verifier.
 */
export function checkVerifierReassign(input: {
  actor: Actor;
  referral: ReferralParties & { status: ReferralStatus };
  candidate: { id: string; roles: readonly AppRole[] } | null;
}): RuleResult {
  const role = requireBranchManager(input.actor);
  if (!role.ok) return role;
  const { referral, candidate } = input;
  if (referral.status !== "BOOKED") {
    return deny(409, "INVALID_STATE", "Verifikator hanya bisa dialihkan saat referral berstatus Booked");
  }
  if (!candidate || !candidate.roles.some((r) => VERIFIER_ROLES.includes(r))) {
    return deny(400, "INVALID_VERIFIER", "Verifikator baru tidak memenuhi syarat");
  }
  if (!isEligibleVerifier(candidate.id, referral)) {
    return deny(400, "INVALID_VERIFIER", "Verifikator tidak boleh perujuk atau pemroses referral ini");
  }
  if (candidate.id === referral.verifierId) {
    return deny(400, "SAME_VERIFIER", "Pilih verifikator yang berbeda");
  }
  return OK;
}

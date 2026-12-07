/**
 * Referral state machine (TECH_SPEC "State machine referral", T1–T9) and the
 * action permissions from the access matrix. Pure functions.
 *
 * Check order: 409 (transition not in table) -> 403 (actor not allowed)
 * -> 400 (missing reason / data). Identity fields must come from the session
 * and the stored referral row, never from client input.
 */
import { deny, OK, type Actor, type AppRole, type ReferralParties, type ReferralStatus, type RuleResult } from "./types";

export type TransitionId = "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8" | "T9";

interface TransitionDef {
  id: TransitionId;
  from: readonly ReferralStatus[];
  to: ReferralStatus;
}

/** T2–T9. T1 (creation) is handled by checkCreateLead. */
export const TRANSITIONS: readonly TransitionDef[] = [
  { id: "T2", from: ["LEAD"], to: "DIPROSES" },
  { id: "T3", from: ["LEAD"], to: "LEAD" },
  { id: "T4", from: ["LEAD", "DIPROSES"], to: "BATAL" },
  { id: "T5", from: ["DIPROSES"], to: "BOOKED" },
  { id: "T6", from: ["BOOKED"], to: "TERVERIFIKASI" },
  { id: "T7", from: ["BOOKED"], to: "REVISI" },
  { id: "T8", from: ["REVISI"], to: "BOOKED" },
  { id: "T9", from: ["TERVERIFIKASI"], to: "BATAL" },
];

/** The transition for a from/to pair, or null if the pair is not in the table. */
export function findTransition(from: ReferralStatus, to: ReferralStatus): TransitionDef | null {
  return TRANSITIONS.find((t) => t.to === to && t.from.includes(from)) ?? null;
}

const has = (actor: Actor, role: AppRole) => actor.roles.includes(role);
const isReferrer = (a: Actor, p: ReferralParties) => a.id === p.referrerId;
const isProcessor = (a: Actor, p: ReferralParties) => has(a, "pemroses") && a.id === p.processorId;
const isBm = (a: Actor) => has(a, "branch_manager");
/** Assigned verifier with a verifying role, who is neither referrer nor processor. */
const isAssignedVerifier = (a: Actor, p: ReferralParties) =>
  (has(a, "verifikator") || isBm(a)) &&
  p.verifierId !== null &&
  a.id === p.verifierId &&
  a.id !== p.referrerId &&
  a.id !== p.processorId;

const PERMISSIONS: Record<TransitionId, (a: Actor, p: ReferralParties) => boolean> = {
  T2: isProcessor,
  T3: (a, p) => isReferrer(a, p) || isBm(a),
  T4: (a, p) => isReferrer(a, p) || isProcessor(a, p) || isBm(a),
  T5: isProcessor,
  T6: isAssignedVerifier,
  T7: isAssignedVerifier,
  T8: isProcessor,
  T9: (a, p) => isProcessor(a, p) || isBm(a),
};

export interface TransitionPayload {
  reason?: string | null;
  /** T5: at least one identifier is required. */
  accountNumber?: string | null;
  cif?: string | null;
  applicationNumber?: string | null;
  /** T5: final product must be confirmed. */
  productConfirmed?: boolean;
  /** T3: the new processor and their roles (loaded from DB by the server). */
  newProcessor?: { id: string; roles: readonly AppRole[] } | null;
}

const filled = (v: string | null | undefined) => (v?.trim() ?? "") !== "";

function checkPayload(id: TransitionId, p: TransitionPayload, parties: ReferralParties): RuleResult {
  switch (id) {
    case "T4":
    case "T7":
    case "T9":
      return filled(p.reason) ? OK : deny(400, "REASON_REQUIRED", "Alasan wajib diisi");
    case "T5":
      if (!filled(p.accountNumber) && !filled(p.cif) && !filled(p.applicationNumber)) {
        return deny(400, "BOOKING_ID_REQUIRED", "Isi minimal satu: no. rekening, CIF, atau no. aplikasi");
      }
      return p.productConfirmed === true ? OK : deny(400, "PRODUCT_NOT_CONFIRMED", "Konfirmasi produk final");
    case "T3":
      if (!p.newProcessor || !p.newProcessor.roles.includes("pemroses")) {
        return deny(400, "INVALID_PROCESSOR", "Pemroses baru harus berperan pemroses");
      }
      return p.newProcessor.id === parties.processorId
        ? deny(400, "SAME_PROCESSOR", "Pemroses baru sama dengan pemroses saat ini")
        : OK;
    default:
      return OK;
  }
}

export interface TransitionRequest {
  actor: Actor;
  referral: ReferralParties & { status: ReferralStatus };
  to: ReferralStatus;
  payload?: TransitionPayload;
}

export type TransitionCheck = (RuleResult & { ok: false }) | { ok: true; transition: TransitionId };

/** Decide whether a status change is allowed. */
export function checkTransition(req: TransitionRequest): TransitionCheck {
  const { actor, referral, to } = req;
  const def = findTransition(referral.status, to);
  if (!def) {
    return { ok: false, status: 409, code: "INVALID_TRANSITION", message: "Perubahan status tidak diizinkan" };
  }
  if (!PERMISSIONS[def.id](actor, referral)) {
    return { ok: false, status: 403, code: "FORBIDDEN", message: "Anda tidak berhak melakukan aksi ini" };
  }
  const payload = checkPayload(def.id, req.payload ?? {}, referral);
  return payload.ok ? { ok: true, transition: def.id } : payload;
}

/** Transitions the actor may start from the current state (for showing action buttons). */
export function availableTransitions(actor: Actor, referral: ReferralParties & { status: ReferralStatus }): TransitionId[] {
  return TRANSITIONS.filter((t) => t.from.includes(referral.status) && PERMISSIONS[t.id](actor, referral)).map(
    (t) => t.id,
  );
}

// ---------------------------------------------------------------------------
// T1: create lead
// ---------------------------------------------------------------------------

export interface CreateLeadRequest {
  actor: Actor;
  referrerId: string;
  /** Target processor and their roles, loaded from DB by the server. */
  processor: { id: string; roles: readonly AppRole[] } | null;
  cif?: string | null;
  phone?: string | null;
}

/**
 * T1. Anyone may record a lead for themselves (picking any active processor, or
 * letting the server assign the default). Recording on behalf of another
 * referrer is allowed for:
 * - admin (bbc role), with any processor; or
 * - pemroses, provided they are the processor of that lead.
 * Duplicate check is separate (dedupe.ts) because it needs existing rows.
 */
export function checkCreateLead(req: CreateLeadRequest): RuleResult {
  const { actor, referrerId, processor } = req;
  if (referrerId !== actor.id) {
    if (!has(actor, "bbc")) {
      if (!has(actor, "pemroses")) {
        return deny(403, "FORBIDDEN", "Anda tidak berhak mencatat atas nama perujuk lain");
      }
      if (processor?.id !== actor.id) {
        return deny(403, "FORBIDDEN", "Lead atas nama perujuk lain harus Anda proses sendiri");
      }
    }
  }
  if (!filled(req.cif) && !filled(req.phone)) {
    return deny(400, "CUSTOMER_ID_REQUIRED", "Isi CIF atau no. HP nasabah");
  }
  if (!processor || !processor.roles.includes("pemroses")) {
    return deny(400, "INVALID_PROCESSOR", "Pemroses tujuan harus berperan pemroses");
  }
  return OK;
}

// ---------------------------------------------------------------------------
// Reassign verifier (Branch Manager)
// ---------------------------------------------------------------------------

/**
 * Branch Manager may move a referral to another eligible verifier while it waits
 * for verification (BOOKED or REVISI). The new verifier must hold a verifying
 * role and be neither the referrer nor the processor.
 */
export function checkReassignVerifier(req: {
  actor: Actor;
  referral: ReferralParties & { status: ReferralStatus };
  newVerifier: { id: string; roles: readonly AppRole[] } | null;
}): RuleResult {
  const { actor, referral, newVerifier } = req;
  if (referral.status !== "BOOKED" && referral.status !== "REVISI") {
    return deny(409, "INVALID_STATE", "Verifikator hanya bisa dialihkan saat Booked atau Revisi");
  }
  if (!isBm(actor)) return deny(403, "FORBIDDEN", "Anda tidak berhak melakukan aksi ini");
  if (
    !newVerifier ||
    !(newVerifier.roles.includes("verifikator") || newVerifier.roles.includes("branch_manager")) ||
    newVerifier.id === referral.referrerId ||
    newVerifier.id === referral.processorId
  ) {
    return deny(400, "INVALID_VERIFIER", "Verifikator baru tidak memenuhi syarat");
  }
  return OK;
}

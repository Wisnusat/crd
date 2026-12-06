import { describe, expect, it } from "vitest";
import { checkDisputeDecision, checkVerifierReassign, type Actor, type ReferralStatus } from "@/domain/referral";

const bm: Actor = { id: "bm", roles: ["perujuk", "branch_manager"] };
const bos: Actor = { id: "bos", roles: ["perujuk", "verifikator"] };

const referral = (status: ReferralStatus, verifierId: string | null = "bos") => ({
  referrerId: "teller1",
  processorId: "csr1",
  verifierId,
  status,
});

const codeOf = (r: ReturnType<typeof checkDisputeDecision>) => (r.ok ? "OK" : `${r.status} ${r.code}`);

describe("checkDisputeDecision", () => {
  const base = {
    actor: bm,
    dispute: { status: "TERBUKA" as const, claimantId: "teller2" },
    referral: referral("BOOKED"),
    decision: "DIPINDAH_KE_PENGAJU" as const,
    claimantActive: true,
  };

  it("allows the Branch Manager to keep or move an open dispute", () => {
    expect(codeOf(checkDisputeDecision(base))).toBe("OK");
    expect(codeOf(checkDisputeDecision({ ...base, decision: "TETAP_PERUJUK_PERTAMA" }))).toBe("OK");
  });

  it("refuses anyone without the branch_manager role", () => {
    expect(codeOf(checkDisputeDecision({ ...base, actor: bos }))).toBe("403 FORBIDDEN");
  });

  it("refuses a dispute that is already decided", () => {
    const dispute = { status: "TETAP_PERUJUK_PERTAMA" as const, claimantId: "teller2" };
    expect(codeOf(checkDisputeDecision({ ...base, dispute }))).toBe("409 DISPUTE_CLOSED");
  });

  it("refuses moving a verified or cancelled referral", () => {
    expect(codeOf(checkDisputeDecision({ ...base, referral: referral("TERVERIFIKASI") }))).toBe("409 ALREADY_VERIFIED");
    expect(codeOf(checkDisputeDecision({ ...base, referral: referral("BATAL") }))).toBe("409 REFERRAL_CANCELLED");
  });

  it("still allows keeping the first referrer on a verified referral", () => {
    const r = checkDisputeDecision({ ...base, referral: referral("TERVERIFIKASI"), decision: "TETAP_PERUJUK_PERTAMA" });
    expect(r.ok).toBe(true);
  });

  it("refuses moving to a claimant who is the verifier or inactive", () => {
    expect(codeOf(checkDisputeDecision({ ...base, referral: referral("BOOKED", "teller2") }))).toBe(
      "409 CLAIMANT_IS_VERIFIER",
    );
    expect(codeOf(checkDisputeDecision({ ...base, claimantActive: false }))).toBe("409 CLAIMANT_INACTIVE");
  });
});

describe("checkVerifierReassign", () => {
  const base = {
    actor: bm,
    referral: referral("BOOKED"),
    candidate: { id: "bftm", roles: ["perujuk", "pemroses", "verifikator"] as const },
  };

  it("allows the Branch Manager to move a BOOKED referral to an eligible verifier", () => {
    expect(codeOf(checkVerifierReassign(base))).toBe("OK");
    expect(codeOf(checkVerifierReassign({ ...base, candidate: { id: "bm", roles: bm.roles } }))).toBe("OK");
  });

  it("refuses anyone without the branch_manager role", () => {
    expect(codeOf(checkVerifierReassign({ ...base, actor: bos }))).toBe("403 FORBIDDEN");
  });

  it("refuses referrals that are not BOOKED", () => {
    for (const s of ["LEAD", "DIPROSES", "REVISI", "TERVERIFIKASI", "BATAL"] as const) {
      expect(codeOf(checkVerifierReassign({ ...base, referral: referral(s) }))).toBe("409 INVALID_STATE");
    }
  });

  it("refuses the referrer, processor, current verifier, or a user without a verifier role", () => {
    const pick = (id: string, roles: Actor["roles"] = ["verifikator"]) =>
      codeOf(checkVerifierReassign({ ...base, candidate: { id, roles } }));
    expect(pick("teller1")).toBe("400 INVALID_VERIFIER");
    expect(pick("csr1")).toBe("400 INVALID_VERIFIER");
    expect(pick("bos")).toBe("400 SAME_VERIFIER");
    expect(pick("teller2", ["perujuk", "pemroses"])).toBe("400 INVALID_VERIFIER");
    expect(codeOf(checkVerifierReassign({ ...base, candidate: null }))).toBe("400 INVALID_VERIFIER");
  });
});

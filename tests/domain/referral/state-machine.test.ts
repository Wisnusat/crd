import { describe, expect, it } from "vitest";
import {
  availableTransitions,
  checkCreateLead,
  checkReassignVerifier,
  checkTransition,
  findTransition,
  REFERRAL_STATUSES,
  TRANSITIONS,
  type Actor,
  type ReferralStatus,
} from "@/domain/referral";

const referrer: Actor = { id: "sec1", roles: ["perujuk"] };
const processor: Actor = { id: "csr1", roles: ["perujuk", "pemroses"] };
const otherProcessor: Actor = { id: "csr2", roles: ["perujuk", "pemroses"] };
const verifier: Actor = { id: "bos", roles: ["perujuk", "verifikator"] };
const bm: Actor = { id: "bm", roles: ["perujuk", "branch_manager"] };
const bbc: Actor = { id: "bbc", roles: ["perujuk", "bbc"] };
const bftm: Actor = { id: "bftm", roles: ["perujuk", "pemroses", "verifikator"] };

const ref = (status: ReferralStatus, over: Partial<{ referrerId: string; processorId: string; verifierId: string | null }> = {}) => ({
  status,
  referrerId: "sec1",
  processorId: "csr1",
  verifierId: status === "LEAD" || status === "DIPROSES" ? null : "bos",
  ...over,
});

const reason = { reason: "Nasabah membatalkan" };
const booking = { accountNumber: "9990001111", productConfirmed: true };

describe("transition table", () => {
  it("allows exactly the pairs listed in T2–T9", () => {
    const allowed = new Set(TRANSITIONS.flatMap((t) => t.from.map((f) => `${f}>${t.to}`)));
    expect([...allowed].sort()).toEqual(
      [
        "LEAD>DIPROSES", "LEAD>LEAD", "LEAD>BATAL", "DIPROSES>BATAL", "DIPROSES>BOOKED",
        "BOOKED>TERVERIFIKASI", "BOOKED>REVISI", "REVISI>BOOKED", "TERVERIFIKASI>BATAL",
      ].sort(),
    );
    for (const from of REFERRAL_STATUSES) for (const to of REFERRAL_STATUSES) {
      expect(findTransition(from, to) !== null).toBe(allowed.has(`${from}>${to}`));
    }
  });

  it("BATAL is final", () => {
    for (const to of REFERRAL_STATUSES) {
      expect(checkTransition({ actor: bm, referral: ref("BATAL"), to, payload: reason })).toMatchObject({ ok: false, status: 409 });
    }
  });

  it("BOOKED cannot be cancelled", () => {
    expect(checkTransition({ actor: bm, referral: ref("BOOKED"), to: "BATAL", payload: reason })).toMatchObject({ status: 409 });
  });

  it("AC-16: LEAD to TERVERIFIKASI is rejected with 409", () => {
    expect(checkTransition({ actor: verifier, referral: ref("LEAD", { verifierId: "bos" }), to: "TERVERIFIKASI" })).toMatchObject({ ok: false, status: 409 });
  });
});

describe("T2 LEAD -> DIPROSES", () => {
  it("processor may take the lead", () => {
    expect(checkTransition({ actor: processor, referral: ref("LEAD"), to: "DIPROSES" })).toEqual({ ok: true, transition: "T2" });
  });
  it.each([referrer, otherProcessor, verifier, bm, bbc])("$id is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("LEAD"), to: "DIPROSES" })).toMatchObject({ status: 403 });
  });
});

describe("T3 change processor", () => {
  const payload = { newProcessor: { id: "csr2", roles: otherProcessor.roles } };
  it.each([referrer, bm])("$id may change processor", (actor) => {
    expect(checkTransition({ actor, referral: ref("LEAD"), to: "LEAD", payload })).toEqual({ ok: true, transition: "T3" });
  });
  it.each([processor, otherProcessor, verifier, bbc])("$id is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("LEAD"), to: "LEAD", payload })).toMatchObject({ status: 403 });
  });
  it("new processor must have the pemroses role", () => {
    expect(checkTransition({ actor: referrer, referral: ref("LEAD"), to: "LEAD", payload: { newProcessor: { id: "bos", roles: verifier.roles } } })).toMatchObject({ status: 400, code: "INVALID_PROCESSOR" });
    expect(checkTransition({ actor: referrer, referral: ref("LEAD"), to: "LEAD" })).toMatchObject({ status: 400 });
  });
  it("only allowed while LEAD", () => {
    expect(checkTransition({ actor: referrer, referral: ref("DIPROSES"), to: "DIPROSES", payload })).toMatchObject({ status: 409 });
  });
});

describe("T4 cancel before BOOKED", () => {
  it.each(["LEAD", "DIPROSES"] as const)("referrer, processor and BM may cancel from %s", (status) => {
    for (const actor of [referrer, processor, bm]) {
      expect(checkTransition({ actor, referral: ref(status), to: "BATAL", payload: reason })).toEqual({ ok: true, transition: "T4" });
    }
  });
  it.each([otherProcessor, verifier, bbc])("$id is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("LEAD"), to: "BATAL", payload: reason })).toMatchObject({ status: 403 });
  });
  it("reason is required", () => {
    expect(checkTransition({ actor: referrer, referral: ref("LEAD"), to: "BATAL", payload: { reason: "  " } })).toMatchObject({ status: 400, code: "REASON_REQUIRED" });
  });
});

describe("T5 DIPROSES -> BOOKED", () => {
  it("AC-09: processor books with an account number", () => {
    expect(checkTransition({ actor: processor, referral: ref("DIPROSES"), to: "BOOKED", payload: booking })).toEqual({ ok: true, transition: "T5" });
  });
  it("accepts CIF or application number instead", () => {
    for (const p of [{ cif: "CIF1" }, { applicationNumber: "APP1" }]) {
      expect(checkTransition({ actor: processor, referral: ref("DIPROSES"), to: "BOOKED", payload: { ...p, productConfirmed: true } }).ok).toBe(true);
    }
  });
  it("AC-08: rejected without account number, CIF and application number", () => {
    expect(checkTransition({ actor: processor, referral: ref("DIPROSES"), to: "BOOKED", payload: { productConfirmed: true, accountNumber: " " } })).toMatchObject({ ok: false, status: 400, code: "BOOKING_ID_REQUIRED" });
  });
  it("requires product confirmation", () => {
    expect(checkTransition({ actor: processor, referral: ref("DIPROSES"), to: "BOOKED", payload: { accountNumber: "999" } })).toMatchObject({ code: "PRODUCT_NOT_CONFIRMED" });
  });
  it.each([referrer, otherProcessor, verifier, bm, bbc])("$id is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("DIPROSES"), to: "BOOKED", payload: booking })).toMatchObject({ status: 403 });
  });
});

describe("T6/T7 verify or request revision", () => {
  it("AC-11: assigned verifier approves", () => {
    expect(checkTransition({ actor: verifier, referral: ref("BOOKED"), to: "TERVERIFIKASI" })).toEqual({ ok: true, transition: "T6" });
  });
  it("BM may verify when assigned", () => {
    expect(checkTransition({ actor: bm, referral: ref("BOOKED", { verifierId: "bm" }), to: "TERVERIFIKASI" }).ok).toBe(true);
  });
  it("BM may not verify when not assigned", () => {
    expect(checkTransition({ actor: bm, referral: ref("BOOKED"), to: "TERVERIFIKASI" })).toMatchObject({ status: 403 });
  });
  it("AC-12: processor cannot verify own referral even if set as verifier", () => {
    const r = ref("BOOKED", { processorId: "bftm", verifierId: "bftm" });
    expect(checkTransition({ actor: bftm, referral: r, to: "TERVERIFIKASI" })).toMatchObject({ ok: false, status: 403 });
    expect(checkTransition({ actor: bftm, referral: r, to: "REVISI", payload: reason })).toMatchObject({ status: 403 });
  });
  it("referrer cannot verify own referral even if set as verifier", () => {
    const r = ref("BOOKED", { referrerId: "bos", verifierId: "bos" });
    expect(checkTransition({ actor: verifier, referral: r, to: "TERVERIFIKASI" })).toMatchObject({ status: 403 });
  });
  it("assigned user without a verifying role is forbidden", () => {
    expect(checkTransition({ actor: otherProcessor, referral: ref("BOOKED", { verifierId: "csr2" }), to: "TERVERIFIKASI" })).toMatchObject({ status: 403 });
  });
  it.each([referrer, processor, bftm, bbc])("$id (not assigned) is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("BOOKED"), to: "TERVERIFIKASI" })).toMatchObject({ status: 403 });
  });
  it("AC-13: revision without reason is rejected", () => {
    expect(checkTransition({ actor: verifier, referral: ref("BOOKED"), to: "REVISI" })).toMatchObject({ ok: false, status: 400, code: "REASON_REQUIRED" });
    expect(checkTransition({ actor: verifier, referral: ref("BOOKED"), to: "REVISI", payload: reason })).toEqual({ ok: true, transition: "T7" });
  });
});

describe("T8 REVISI -> BOOKED", () => {
  it("AC-14: processor resubmits; verifier stays the same", () => {
    const r = ref("REVISI");
    expect(checkTransition({ actor: processor, referral: r, to: "BOOKED" })).toEqual({ ok: true, transition: "T8" });
    expect(r.verifierId).toBe("bos");
  });
  it.each([referrer, verifier, bm, bbc])("$id is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("REVISI"), to: "BOOKED" })).toMatchObject({ status: 403 });
  });
});

describe("T9 TERVERIFIKASI -> BATAL", () => {
  it.each([processor, bm])("$id may cancel", (actor) => {
    expect(checkTransition({ actor, referral: ref("TERVERIFIKASI"), to: "BATAL", payload: reason })).toEqual({ ok: true, transition: "T9" });
  });
  it("AC-15: referrer cannot cancel a verified referral", () => {
    expect(checkTransition({ actor: referrer, referral: ref("TERVERIFIKASI"), to: "BATAL", payload: reason })).toMatchObject({ ok: false, status: 403 });
  });
  it.each([verifier, otherProcessor, bbc])("$id is forbidden", (actor) => {
    expect(checkTransition({ actor, referral: ref("TERVERIFIKASI"), to: "BATAL", payload: reason })).toMatchObject({ status: 403 });
  });
  it("reason is required", () => {
    expect(checkTransition({ actor: bm, referral: ref("TERVERIFIKASI"), to: "BATAL" })).toMatchObject({ status: 400 });
  });
});

describe("AC-18: BBC cannot change any status", () => {
  it("every valid transition is forbidden for BBC", () => {
    const bbcAsVerifier = { ...bbc };
    for (const t of TRANSITIONS) for (const from of t.from) {
      const r = ref(from, { verifierId: "bbc" });
      expect(checkTransition({ actor: bbcAsVerifier, referral: r, to: t.to, payload: { ...reason, ...booking, newProcessor: { id: "csr2", roles: otherProcessor.roles } } })).toMatchObject({ status: 403 });
    }
  });
});

describe("availableTransitions", () => {
  it("lists actions per role and state", () => {
    expect(availableTransitions(processor, ref("LEAD")).sort()).toEqual(["T2", "T4"]);
    expect(availableTransitions(referrer, ref("LEAD")).sort()).toEqual(["T3", "T4"]);
    expect(availableTransitions(verifier, ref("BOOKED")).sort()).toEqual(["T6", "T7"]);
    expect(availableTransitions(bbc, ref("BOOKED"))).toEqual([]);
    expect(availableTransitions(bm, ref("BATAL"))).toEqual([]);
  });
});

describe("T1 create lead", () => {
  const target = { id: "csr1", roles: processor.roles };
  it("AC-03: referrer records own lead", () => {
    expect(checkCreateLead({ actor: referrer, referrerId: "sec1", processor: target, phone: "080011112222" })).toEqual({ ok: true });
  });
  it("AC-04: rejected without CIF and phone", () => {
    expect(checkCreateLead({ actor: referrer, referrerId: "sec1", processor: target, phone: " ", cif: "" })).toMatchObject({ ok: false, status: 400, message: "Isi CIF atau no. HP nasabah" });
  });
  it("AC-07: admin (bbc) records on behalf of another referrer with any processor", () => {
    expect(checkCreateLead({ actor: bbc, referrerId: "sec1", processor: target, phone: "080011112222" }).ok).toBe(true);
  });
  it("AC-07: processor records on behalf of another referrer when they are the processor", () => {
    expect(checkCreateLead({ actor: processor, referrerId: "sec1", processor: target, phone: "080011112222" }).ok).toBe(true);
    expect(checkCreateLead({ actor: otherProcessor, referrerId: "sec1", processor: target, phone: "080011112222" })).toMatchObject({ status: 403 });
  });
  it.each([referrer, verifier, bm])("$id cannot record on behalf of others", (actor) => {
    expect(checkCreateLead({ actor, referrerId: "someone", processor: { id: actor.id, roles: actor.roles }, phone: "080011112222" })).toMatchObject({ status: 403 });
  });
  it.each([verifier, bm, bbc])("$id may record own lead", (actor) => {
    expect(checkCreateLead({ actor, referrerId: actor.id, processor: target, cif: "CIF1" }).ok).toBe(true);
  });
  it("target processor must have the pemroses role", () => {
    expect(checkCreateLead({ actor: referrer, referrerId: "sec1", processor: { id: "bos", roles: verifier.roles }, phone: "0800" })).toMatchObject({ status: 400, code: "INVALID_PROCESSOR" });
    expect(checkCreateLead({ actor: referrer, referrerId: "sec1", processor: null, phone: "0800" })).toMatchObject({ status: 400 });
  });
});

describe("reassign verifier", () => {
  const newV = { id: "bftm", roles: bftm.roles };
  it("BM reassigns while BOOKED or REVISI", () => {
    expect(checkReassignVerifier({ actor: bm, referral: ref("BOOKED"), newVerifier: newV })).toEqual({ ok: true });
    expect(checkReassignVerifier({ actor: bm, referral: ref("REVISI"), newVerifier: newV })).toEqual({ ok: true });
  });
  it.each([referrer, processor, verifier, bbc])("$id is forbidden", (actor) => {
    expect(checkReassignVerifier({ actor, referral: ref("BOOKED"), newVerifier: newV })).toMatchObject({ status: 403 });
  });
  it("new verifier must be eligible", () => {
    expect(checkReassignVerifier({ actor: bm, referral: ref("BOOKED", { processorId: "bftm" }), newVerifier: newV })).toMatchObject({ status: 400 });
    expect(checkReassignVerifier({ actor: bm, referral: ref("BOOKED"), newVerifier: { id: "csr2", roles: otherProcessor.roles } })).toMatchObject({ status: 400 });
  });
  it("not allowed outside BOOKED/REVISI", () => {
    expect(checkReassignVerifier({ actor: bm, referral: ref("LEAD"), newVerifier: newV })).toMatchObject({ status: 409 });
  });
});

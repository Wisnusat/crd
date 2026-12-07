/**
 * T07: referral status actions (T1–T9) against a real Postgres database, as the
 * non-superuser app role with RLS. Each call is a "direct request": it goes
 * straight to the server-side service with a session user id, no UI involved.
 *
 * Phone numbers use the 0800 dummy prefix (AGENTS.md) instead of the literal
 * numbers in the AC table; the normalization being tested is the same.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, PRODUCT_ID, R, U } from "../helpers/fixtures";
import { createLead, takeAndBookReferral, transitionReferral, type ServiceDeps } from "@/server/referrals/service";
import { referrals } from "@/db/schema";

let t: TestDb;
let deps: ServiceDeps;

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
  deps = { withUser: t.withUser };
}, 60_000);

afterAll(async () => {
  await t?.drop();
});

async function row(id: string) {
  const { rows } = await t.owner.query(
    `select status, referrer_id, processor_id, verifier_id, created_by, possible_duplicate from referrals where id = $1`,
    [id],
  );
  return rows[0] as {
    status: string;
    referrer_id: string;
    processor_id: string;
    verifier_id: string | null;
    created_by: string;
    possible_duplicate: boolean;
  };
}

async function logsOf(id: string) {
  const status = await t.owner.query(
    `select transition, from_status, to_status, changed_by, reason from referral_status_logs where referral_id = $1 order by created_at, id`,
    [id],
  );
  const audit = await t.owner.query(
    `select user_id, action, details from audit_logs where entity_id = $1 order by created_at, id`,
    [id],
  );
  return { status: status.rows, audit: audit.rows };
}

async function lead(actor: string, input: Record<string, unknown>): Promise<string> {
  const res = await createLead(deps, actor, { productId: PRODUCT_ID, ...input });
  if (!res.ok) throw new Error(`createLead failed: ${res.code}`);
  return res.data.referralId;
}

async function move(actor: string, referralId: string, to: string, extra: Record<string, unknown> = {}) {
  return transitionReferral(deps, actor, { referralId, to, ...extra });
}

const booking = { accountNumber: "9990001234", productConfirmed: true };

// ---------------------------------------------------------------------------
// T1
// ---------------------------------------------------------------------------

describe("T1 create lead", () => {
  it("AC-03: referrer records a lead for themselves", async () => {
    const res = await createLead(deps, U.teller2, {
      productId: PRODUCT_ID,
      customerPhone: "0800-3000-0001",
      processorId: U.csr1,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const r = await row(res.data.referralId);
    expect(r).toMatchObject({ status: "LEAD", referrer_id: U.teller2, processor_id: U.csr1, created_by: U.teller2 });
    const logs = await logsOf(res.data.referralId);
    expect(logs.status).toEqual([{ transition: "T1", from_status: null, to_status: "LEAD", changed_by: U.teller2, reason: null }]);
    expect(logs.audit).toMatchObject([{ user_id: U.teller2, action: "referral.T1" }]);
  });

  it("AC-04: lead without CIF and phone is rejected", async () => {
    const res = await createLead(deps, U.teller2, { productId: PRODUCT_ID, processorId: U.csr1 });
    expect(res).toMatchObject({ ok: false, status: 400, message: "Isi CIF atau no. HP nasabah" });
  });

  it("AC-05: same normalized phone + product is a duplicate, showing first referrer and date", async () => {
    await lead(U.security1, { customerPhone: "+62 800-0000-1111", processorId: U.csr1 });
    const res = await createLead(deps, U.teller2, { productId: PRODUCT_ID, customerPhone: "080000001111", processorId: U.csr1 });
    expect(res).toMatchObject({ ok: false, status: 409, code: "DUPLICATE" });
    if (res.ok) return;
    expect(res.duplicate?.referrerName).toBe("Security 1");
    expect(res.duplicate?.leadDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("AC-06: after the first referral is BATAL the customer can be recorded again", async () => {
    const first = await lead(U.security1, { customerPhone: "0800-0000-2222", processorId: U.csr1 });
    expect(await move(U.security1, first, "BATAL", { reason: "Nasabah tidak jadi" })).toMatchObject({ ok: true });
    const again = await createLead(deps, U.teller2, { productId: PRODUCT_ID, customerPhone: "080000002222", processorId: U.csr1 });
    expect(again.ok).toBe(true);
  });

  it("AC-07: admin (bbc) records on behalf of Security 1; audit log records admin as creator", async () => {
    const id = await lead(U.bbc, { referrerId: U.security1, customerPhone: "0800-3000-0007", processorId: U.csr1 });
    expect(await row(id)).toMatchObject({ referrer_id: U.security1, processor_id: U.csr1, created_by: U.bbc });
    const { audit } = await logsOf(id);
    expect(audit).toMatchObject([{ user_id: U.bbc, action: "referral.T1", details: { onBehalfOf: U.security1 } }]);
  });

  it("AC-07: processor (csr1) records on behalf of Security 1 when processing themselves", async () => {
    const id = await lead(U.csr1, { referrerId: U.security1, customerPhone: "0800-3000-0013", processorId: U.csr1 });
    expect(await row(id)).toMatchObject({ referrer_id: U.security1, processor_id: U.csr1, created_by: U.csr1 });
    const { audit } = await logsOf(id);
    expect(audit).toMatchObject([{ user_id: U.csr1, action: "referral.T1", details: { onBehalfOf: U.security1 } }]);
  });

  it("a processor records own lead without picking: referrer and processor are themselves", async () => {
    const id = await lead(U.csr1, { customerPhone: "0800-3000-0011" });
    expect(await row(id)).toMatchObject({ referrer_id: U.csr1, processor_id: U.csr1, created_by: U.csr1 });
  });

  it("a referrer-only user without a processor pick is routed to BFTM", async () => {
    const id = await lead(U.security1, { customerPhone: "0800-3000-0012" });
    expect(await row(id)).toMatchObject({ referrer_id: U.security1, processor_id: U.bftm });
  });

  it("non-admin cannot record on behalf of someone else for another processor", async () => {
    const asSecurity = await createLead(deps, U.security1, {
      productId: PRODUCT_ID, referrerId: U.teller2, customerPhone: "0800-3000-0008", processorId: U.csr1,
    });
    expect(asSecurity).toMatchObject({ ok: false, status: 403 });
    const otherProcessor = await createLead(deps, U.csr1, {
      productId: PRODUCT_ID, referrerId: U.security1, customerPhone: "0800-3000-0008", processorId: U.teller1,
    });
    expect(otherProcessor).toMatchObject({ ok: false, status: 403 });
  });

  it("target processor must hold the pemroses role", async () => {
    const res = await createLead(deps, U.teller2, { productId: PRODUCT_ID, customerPhone: "0800-3000-0009", processorId: U.bos });
    expect(res).toMatchObject({ ok: false, status: 400, code: "INVALID_PROCESSOR" });
  });

  it("invalid input and inactive actors are rejected without details", async () => {
    expect(await createLead(deps, U.teller2, { productId: "not-a-uuid" })).toMatchObject({ ok: false, status: 400, code: "INVALID_INPUT" });
    expect(
      await createLead(deps, U.inactive, { productId: PRODUCT_ID, customerPhone: "0800-3000-0010", processorId: U.csr1 }),
    ).toMatchObject({ ok: false, status: 403 });
  });
});

// ---------------------------------------------------------------------------
// T2–T9: one referral through the happy path, with rejections on the way
// ---------------------------------------------------------------------------

describe("T2–T9 transitions", () => {
  let id: string; // Teller 2 -> CSR 1

  beforeAll(async () => {
    id = await lead(U.teller2, { customerPhone: "0800-4000-0001", processorId: U.csr1 });
  });

  it("T3: referrer changes the processor; new processor must be pemroses", async () => {
    expect(await move(U.teller2, id, "LEAD", { newProcessorId: U.bos })).toMatchObject({ ok: false, status: 400 });
    expect(await move(U.teller2, id, "LEAD", { newProcessorId: U.teller1 })).toMatchObject({ ok: true, data: { transition: "T3" } });
    expect((await row(id)).processor_id).toBe(U.teller1);
    expect(await move(U.bm, id, "LEAD", { newProcessorId: U.csr1 })).toMatchObject({ ok: true });
    expect((await row(id)).processor_id).toBe(U.csr1);
  });

  it("T2: only the target processor takes the lead", async () => {
    expect(await move(U.teller1, id, "DIPROSES")).toMatchObject({ ok: false, status: 404 });
    expect(await move(U.teller2, id, "DIPROSES")).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.csr1, id, "DIPROSES")).toMatchObject({ ok: true, data: { status: "DIPROSES" } });
  });

  it("AC-08: BOOKED without account no., CIF and application no. is rejected", async () => {
    const res = await move(U.csr1, id, "BOOKED", { productConfirmed: true });
    expect(res).toMatchObject({ ok: false, status: 400, code: "BOOKING_ID_REQUIRED" });
    expect((await row(id)).status).toBe("DIPROSES");
  });

  it("AC-09: CSR books with an account number; verifier = BOS", async () => {
    expect(await move(U.csr1, id, "BOOKED", booking)).toMatchObject({ ok: true, data: { status: "BOOKED" } });
    expect(await row(id)).toMatchObject({ status: "BOOKED", verifier_id: U.bos });
  });

  it("AC-13: revision without a reason is rejected", async () => {
    expect(await move(U.bos, id, "REVISI")).toMatchObject({ ok: false, status: 400, code: "REASON_REQUIRED" });
    expect((await row(id)).status).toBe("BOOKED");
  });

  it("AC-14: after REVISI the processor fixes evidence; back to BOOKED with the same verifier", async () => {
    expect(await move(U.bos, id, "REVISI", { reason: "Foto buku tabungan buram" })).toMatchObject({ ok: true });
    const { rows: v } = await t.owner.query(`select verifier_id, result, reason from verifications where referral_id = $1`, [id]);
    expect(v).toEqual([{ verifier_id: U.bos, result: "REVISI", reason: "Foto buku tabungan buram" }]);
    expect(await move(U.teller2, id, "BOOKED")).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.csr1, id, "BOOKED")).toMatchObject({ ok: true, data: { transition: "T8" } });
    expect(await row(id)).toMatchObject({ status: "BOOKED", verifier_id: U.bos });
  });

  it("AC-11: BOS approves; verifications, status log and reward ledger written", async () => {
    expect(await move(U.bos, id, "TERVERIFIKASI")).toMatchObject({ ok: true, data: { transition: "T6" } });
    expect((await row(id)).status).toBe("TERVERIFIKASI");
    const { rows: v } = await t.owner.query(`select result from verifications where referral_id = $1 order by created_at`, [id]);
    expect(v.map((x) => x.result)).toEqual(["REVISI", "DISETUJUI"]);
    const { status, audit } = await logsOf(id);
    expect(status.map((s) => s.transition)).toEqual(["T1", "T3", "T3", "T2", "T5", "T7", "T8", "T6"]);
    expect(audit.map((a) => a.action)).toEqual(status.map((s) => `referral.${s.transition}`));
    const { rows: l } = await t.owner.query(
      `select user_id, role, entry_type, amount::text from reward_ledger where referral_id = $1 order by role`,
      [id],
    );
    expect(l).toEqual([
      { user_id: U.teller2, role: "PERUJUK", entry_type: "HAK", amount: "5.00" },
      { user_id: U.csr1, role: "PEMROSES", entry_type: "HAK", amount: "5.00" },
    ]);
  });

  it("AC-15: referrer cannot cancel a verified referral", async () => {
    expect(await move(U.teller2, id, "BATAL", { reason: "Salah input" })).toMatchObject({ ok: false, status: 403 });
    expect((await row(id)).status).toBe("TERVERIFIKASI");
  });

  it("T9 within retention: processor cancels and every reward row is clawed back", async () => {
    expect(await move(U.csr1, id, "BATAL")).toMatchObject({ ok: false, status: 400 });
    expect(await move(U.csr1, id, "BATAL", { reason: "Rekening ditutup nasabah" })).toMatchObject({ ok: true, data: { transition: "T9" } });
    const { rows } = await t.owner.query(
      `select user_id, amount::text, reverses_id is not null as reverses from reward_ledger where referral_id = $1 and entry_type = 'CLAWBACK' order by role`,
      [id],
    );
    expect(rows).toEqual([
      { user_id: U.teller2, amount: "-5.00", reverses: true },
      { user_id: U.csr1, amount: "-5.00", reverses: true },
    ]);
  });

  it("BATAL is final", async () => {
    expect(await move(U.bm, id, "LEAD", { newProcessorId: U.teller1 })).toMatchObject({ ok: false, status: 409 });
  });

  it("fast-track takeAndBookReferral executes T2+T5 atomically with full logs", async () => {
    const fastId = await lead(U.csr1, { customerPhone: "0800-4000-0099", processorId: U.csr1 });
    expect(await takeAndBookReferral(deps, U.teller2, { referralId: fastId, ...booking })).toMatchObject({ ok: false, status: 404 });
    expect(await takeAndBookReferral(deps, U.csr1, { referralId: fastId, productConfirmed: true })).toMatchObject({ ok: false, status: 400, code: "BOOKING_ID_REQUIRED" });
    const res = await takeAndBookReferral(deps, U.csr1, { referralId: fastId, ...booking });
    expect(res).toMatchObject({ ok: true, data: { status: "BOOKED", transition: "T5" } });
    expect(await row(fastId)).toMatchObject({ status: "BOOKED", verifier_id: U.bos });
    const logs = await logsOf(fastId);
    expect(logs.status.map((s) => s.transition)).toEqual(["T1", "T2", "T5"]);
    expect(logs.audit.map((a) => a.action)).toEqual(["referral.T1", "referral.T2", "referral.T5"]);
  });

  it("T8 allows fixing booking identifiers during REVISI and rejects clearing all IDs", async () => {
    const revId = await lead(U.teller2, { customerPhone: "0800-4000-0098", processorId: U.csr1 });
    await move(U.csr1, revId, "DIPROSES");
    await move(U.csr1, revId, "BOOKED", { accountNumber: "9990009999", productConfirmed: true });
    await move(U.bos, revId, "REVISI", { reason: "No. rekening salah" });
    expect(await move(U.csr1, revId, "BOOKED", { accountNumber: "", cif: "", applicationNumber: "" })).toMatchObject({
      ok: false,
      status: 400,
      code: "BOOKING_ID_REQUIRED",
    });
    expect(await move(U.csr1, revId, "BOOKED", { accountNumber: "9990008888", applicationNumber: "APP-88" })).toMatchObject({
      ok: true,
      data: { transition: "T8", status: "BOOKED" },
    });
    const { rows } = await t.owner.query(`select account_number, application_number from referrals where id = $1`, [revId]);
    expect(rows[0]).toEqual({ account_number: "9990008888", application_number: "APP-88" });
  });
});

describe("verifier routing and self-verification", () => {
  it("AC-10: BOS as referrer, CSR as processor -> verifier = Branch Manager", async () => {
    const id = await lead(U.bos, { customerPhone: "0800-5000-0001", processorId: U.csr1 });
    await move(U.csr1, id, "DIPROSES");
    expect(await move(U.csr1, id, "BOOKED", booking)).toMatchObject({ ok: true });
    expect((await row(id)).verifier_id).toBe(U.bm);
  });

  it("AC-12: BFTM as processor cannot verify by direct request (403, status unchanged)", async () => {
    expect(await move(U.bftm, R.r4, "TERVERIFIKASI")).toMatchObject({ ok: false, status: 403 });
    expect((await row(R.r4)).status).toBe("BOOKED");

    // Even if the row names BFTM as verifier, a processor may never verify their own referral.
    await t.owner.query(`update referrals set verifier_id = $1 where id = $2`, [U.bftm, R.r4]);
    expect(await move(U.bftm, R.r4, "TERVERIFIKASI")).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.bftm, R.r4, "REVISI", { reason: "x" })).toMatchObject({ ok: false, status: 403 });
    expect((await row(R.r4)).status).toBe("BOOKED");
    const { rows } = await t.owner.query(`select count(*)::int as n from verifications where referral_id = $1`, [R.r4]);
    expect(rows[0].n).toBe(0);
    await t.owner.query(`update referrals set verifier_id = $1 where id = $2`, [U.bm, R.r4]);
  });

  it("an unassigned verifier cannot verify", async () => {
    expect(await move(U.bos, R.r3, "TERVERIFIKASI")).toMatchObject({ ok: false, status: 403 });
  });

  it("T5 flags possible duplicate when a new CIF matches another active referral", async () => {
    await lead(U.teller2, { cif: "CIF-DUMMY-01", processorId: U.csr1 });
    const id = await lead(U.security1, { customerPhone: "0800-5000-0002", processorId: U.csr1 });
    await move(U.csr1, id, "DIPROSES");
    expect(await move(U.csr1, id, "BOOKED", { cif: "CIF-DUMMY-01", productConfirmed: true })).toMatchObject({ ok: true });
    expect((await row(id)).possible_duplicate).toBe(true);
  });

  it("T9 after retention: allowed, no clawback", async () => {
    const id = await lead(U.teller1, { customerPhone: "0800-5000-0003", processorId: U.teller1 });
    await move(U.teller1, id, "DIPROSES");
    await move(U.teller1, id, "BOOKED", booking);
    expect((await row(id)).verifier_id).toBe(U.bos);
    expect(await move(U.bos, id, "TERVERIFIKASI")).toMatchObject({ ok: true });
    const later = { ...deps, now: () => new Date(Date.now() + 120 * 24 * 3600 * 1000) };
    expect(await transitionReferral(later, U.teller1, { referralId: id, to: "BATAL", reason: "Tutup rekening" })).toMatchObject({ ok: true });
    const { rows } = await t.owner.query(
      `select entry_type, share_percent::text, amount::text from reward_ledger where referral_id = $1`,
      [id],
    );
    expect(rows).toEqual([{ entry_type: "HAK", share_percent: "100.00", amount: "10.00" }]);
  });
});

describe("invalid transitions and read-only roles", () => {
  it("AC-16: LEAD -> TERVERIFIKASI is rejected with 409", async () => {
    expect(await move(U.bm, R.r1, "TERVERIFIKASI")).toMatchObject({ ok: false, status: 409, code: "INVALID_TRANSITION" });
    expect(await move(U.csr1, R.r1, "BOOKED", booking)).toMatchObject({ ok: false, status: 409 });
    expect((await row(R.r1)).status).toBe("LEAD");
  });

  it("AC-17: Teller 1 only gets referrals where they are referrer or processor", async () => {
    const seen = await t.withUser(U.teller1, (tx) => tx.select({ id: referrals.id }).from(referrals));
    const { rows } = await t.owner.query<{ id: string }>(
      `select id from referrals where $1 in (referrer_id, processor_id, verifier_id)`,
      [U.teller1],
    );
    expect(seen.map((r) => r.id).sort()).toEqual(rows.map((r) => r.id).sort());
    expect(seen.length).toBeGreaterThan(0);
    expect(await move(U.teller1, R.r1, "BATAL", { reason: "x" })).toMatchObject({ ok: false, status: 404 });
  });

  it("AC-18: BBC cannot change the status of any referral", async () => {
    const before = await Promise.all([R.r1, R.r2, R.r3].map(async (id) => (await row(id)).status));
    expect(await move(U.bbc, R.r1, "DIPROSES")).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.bbc, R.r1, "BATAL", { reason: "x" })).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.bbc, R.r1, "LEAD", { newProcessorId: U.teller1 })).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.bbc, R.r2, "TERVERIFIKASI")).toMatchObject({ ok: false, status: 403 });
    expect(await move(U.bbc, R.r3, "REVISI", { reason: "x" })).toMatchObject({ ok: false, status: 403 });
    const after = await Promise.all([R.r1, R.r2, R.r3].map(async (id) => (await row(id)).status));
    expect(after).toEqual(before);
  });
});

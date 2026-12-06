/**
 * T11: Branch Manager dashboard, dispute decisions and verifier reassignment,
 * against a real Postgres database as the app role with RLS. Actions are
 * called directly (as a "direct request"), not through the UI.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, PRODUCT_ID, R, U } from "../helpers/fixtures";
import { getBranchDashboard, listDisputes, listVerifierCandidates } from "@/server/referrals/dashboard";
import { decideDispute, reassignVerifier, transitionReferral, type ServiceDeps } from "@/server/referrals/service";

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

async function openDisputeId(referralId: string): Promise<string> {
  const res = await t.owner.query<{ id: string }>(
    `select id from disputes where referral_id = $1 and status = 'TERBUKA' order by created_at limit 1`,
    [referralId],
  );
  return res.rows[0]!.id;
}

async function newDispute(referralId: string, claimantId: string): Promise<string> {
  const res = await t.owner.query<{ id: string }>(
    `insert into disputes (referral_id, claimant_id, reason) values ($1, $2, 'uji') returning id`,
    [referralId, claimantId],
  );
  return res.rows[0]!.id;
}

const auditCount = async (action: string, entityId: string) =>
  Number(
    (await t.owner.query(`select count(*)::int as n from audit_logs where action = $1 and entity_id = $2`, [action, entityId]))
      .rows[0].n,
  );

describe("dashboard", () => {
  it("AC-19: Branch Manager sees counts per person, position, product and status, plus the overdue queue", async () => {
    // R3 entered BOOKED on Tue 1 Dec, R2 and R4 on Mon 7 Dec; now is Tue 8 Dec.
    await t.owner.query(`update referrals set booked_at = '2026-12-01T02:00:00Z' where id = $1`, [R.r3]);
    await t.owner.query(`update referrals set booked_at = '2026-12-07T02:00:00Z' where id = any($1)`, [[R.r2, R.r4]]);
    const d = await getBranchDashboard(t.withUser, U.bm, new Date("2026-12-08T02:00:00Z"));
    expect(d).not.toBeNull();

    expect(d!.totals).toMatchObject({ LEAD: 1, BOOKED: 3, total: 4 });

    const person = (id: string) => d!.byPerson.find((p) => p.key === id);
    expect(person(U.teller1)).toMatchObject({ label: "Teller 1", counts: { BOOKED: 1, total: 1 } });
    expect(person(U.security1)!.counts).toMatchObject({ LEAD: 1, total: 1 });
    expect(person(U.csr1)!.counts.total).toBe(0); // processor only: counted per referrer
    expect(person(U.inactive)).toBeUndefined(); // inactive with no referrals is hidden

    const position = (label: string) => d!.byPosition.find((p) => p.label === label);
    expect(position("Teller")!.counts).toMatchObject({ BOOKED: 2, total: 2 });

    expect(d!.byProduct).toHaveLength(1);
    expect(d!.byProduct[0]).toMatchObject({ key: PRODUCT_ID, counts: { LEAD: 1, BOOKED: 3, total: 4 } });

    expect(d!.slaDays).toBe(3);
    expect(d!.overdue.map((o) => [o.id, o.businessDaysWaiting, o.verifierName])).toEqual([
      [R.r3, 5, "Branch Manager"],
    ]);
    expect(JSON.stringify(d!.overdue)).not.toContain("080011110003");
    expect(d!.overdue[0]!.phoneMasked).toBe("••••0003");
    expect(d!.openDisputes).toBe(1);
  });

  it("returns nothing for users without the branch_manager role", async () => {
    for (const u of [U.bos, U.bbc, U.bftm, U.csr1, U.teller1, U.security1, U.inactive]) {
      expect(await getBranchDashboard(t.withUser, u)).toBeNull();
      expect(await listDisputes(t.withUser, u)).toBeNull();
      expect(await listVerifierCandidates(t.withUser, u, R.r3)).toEqual([]);
    }
  });
});

describe("dispute list", () => {
  it("lists open disputes with masked customer data", async () => {
    const data = await listDisputes(t.withUser, U.bm);
    expect(data!.open).toHaveLength(1);
    expect(data!.open[0]).toMatchObject({
      referralId: R.r1,
      claimantName: "Teller 2",
      referrerName: "Security 1",
      phoneMasked: "••••0001",
    });
    expect(JSON.stringify(data)).not.toContain("080011110001");
  });
});

describe("decide dispute (direct request)", () => {
  it("refuses non-BM users with 403 and leaves the dispute open", async () => {
    const id = await openDisputeId(R.r1);
    for (const u of [U.bos, U.bbc, U.bftm, U.csr1, U.teller2, U.security1, U.inactive]) {
      const res = await decideDispute(deps, u, { disputeId: id, decision: "DIPINDAH_KE_PENGAJU", note: "x" });
      expect(res).toMatchObject({ ok: false, status: 403 });
    }
    const row = await t.owner.query(`select status from disputes where id = $1`, [id]);
    expect(row.rows[0].status).toBe("TERBUKA");
  });

  it("requires a decision note", async () => {
    const id = await openDisputeId(R.r1);
    const res = await decideDispute(deps, U.bm, { disputeId: id, decision: "TETAP_PERUJUK_PERTAMA", note: " " });
    expect(res).toMatchObject({ ok: false, status: 400, code: "REASON_REQUIRED" });
  });

  it("moves the referral to the claimant, with audit logs in the same transaction", async () => {
    const id = await openDisputeId(R.r1);
    const res = await decideDispute(deps, U.bm, { disputeId: id, decision: "DIPINDAH_KE_PENGAJU", note: "Bukti CCTV" });
    expect(res).toMatchObject({ ok: true, data: { decision: "DIPINDAH_KE_PENGAJU" } });

    const ref = await t.owner.query(`select referrer_id, status from referrals where id = $1`, [R.r1]);
    expect(ref.rows[0]).toEqual({ referrer_id: U.teller2, status: "LEAD" });
    const d = await t.owner.query(`select status, decided_by, decision_note from disputes where id = $1`, [id]);
    expect(d.rows[0]).toEqual({ status: "DIPINDAH_KE_PENGAJU", decided_by: U.bm, decision_note: "Bukti CCTV" });
    expect(await auditCount("dispute.decide", id)).toBe(1);
    expect(await auditCount("referral.referrer_change", R.r1)).toBe(1);
  });

  it("refuses deciding the same dispute twice with 409", async () => {
    const res = await t.owner.query(`select id from disputes where referral_id = $1`, [R.r1]);
    const again = await decideDispute(deps, U.bm, {
      disputeId: res.rows[0].id,
      decision: "TETAP_PERUJUK_PERTAMA",
      note: "ulang",
    });
    expect(again).toMatchObject({ ok: false, status: 409, code: "DISPUTE_CLOSED" });
  });

  it("keeps the first referrer without touching the referral", async () => {
    const id = await newDispute(R.r4, U.security1);
    const res = await decideDispute(deps, U.bm, { disputeId: id, decision: "TETAP_PERUJUK_PERTAMA", note: "Lead pertama sah" });
    expect(res.ok).toBe(true);
    const ref = await t.owner.query(`select referrer_id from referrals where id = $1`, [R.r4]);
    expect(ref.rows[0].referrer_id).toBe(U.teller2);
    expect(await auditCount("referral.referrer_change", R.r4)).toBe(0);
  });

  it("refuses moving to a claimant who is the referral's verifier", async () => {
    const id = await newDispute(R.r2, U.bos); // BOS verifies R2
    const res = await decideDispute(deps, U.bm, { disputeId: id, decision: "DIPINDAH_KE_PENGAJU", note: "x" });
    expect(res).toMatchObject({ ok: false, status: 409, code: "CLAIMANT_IS_VERIFIER" });
    const ref = await t.owner.query(`select referrer_id from referrals where id = $1`, [R.r2]);
    expect(ref.rows[0].referrer_id).toBe(U.teller1);
  });

  it("returns 404 for an unknown dispute without leaking internals", async () => {
    const res = await decideDispute(deps, U.bm, {
      disputeId: "00000000-0000-4000-8000-0000000000ff",
      decision: "TETAP_PERUJUK_PERTAMA",
      note: "x",
    });
    expect(res).toMatchObject({ ok: false, status: 404 });
  });
});

describe("reassign verifier (direct request)", () => {
  it("lists only eligible candidates for the BM", async () => {
    // R3: referrer BOS, processor CSR 1, verifier BM -> only BFTM is left.
    const ids = (await listVerifierCandidates(t.withUser, U.bm, R.r3)).map((c) => c.id);
    expect(ids).toEqual([U.bftm]);
    expect(await listVerifierCandidates(t.withUser, U.bm, R.r1)).toEqual([]); // not BOOKED
  });

  it("refuses non-BM users with 403", async () => {
    for (const u of [U.bos, U.bbc, U.bftm, U.csr1, U.teller1, U.inactive]) {
      const res = await reassignVerifier(deps, u, { referralId: R.r3, verifierId: U.bftm, reason: "x" });
      expect(res).toMatchObject({ ok: false, status: 403 });
    }
  });

  it("refuses the referrer, processor or a non-verifier as the new verifier", async () => {
    for (const v of [U.bos, U.csr1, U.teller1, U.inactive, "u-missing"]) {
      const res = await reassignVerifier(deps, U.bm, { referralId: R.r3, verifierId: v, reason: "x" });
      expect(res).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("refuses referrals that are not BOOKED with 409", async () => {
    const res = await reassignVerifier(deps, U.bm, { referralId: R.r1, verifierId: U.bos, reason: "x" });
    expect(res).toMatchObject({ ok: false, status: 409, code: "INVALID_STATE" });
  });

  it("moves R3 to BFTM, writes an audit log, and the new verifier can verify", async () => {
    const res = await reassignVerifier(deps, U.bm, { referralId: R.r3, verifierId: U.bftm, reason: "BM cuti" });
    expect(res).toMatchObject({ ok: true, data: { verifierId: U.bftm } });
    expect(await auditCount("referral.verifier_reassign", R.r3)).toBe(1);

    const oldVerifier = await transitionReferral(deps, U.bm, { referralId: R.r3, to: "TERVERIFIKASI" });
    expect(oldVerifier.ok).toBe(false);
    const approved = await transitionReferral(deps, U.bftm, { referralId: R.r3, to: "TERVERIFIKASI" });
    expect(approved).toMatchObject({ ok: true });
  });
});

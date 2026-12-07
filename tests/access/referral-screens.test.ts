/**
 * T08: read models behind the referral screens and the "Ajukan sengketa"
 * action, against a real Postgres database as the app role with RLS.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, PRODUCT_ID, R, U } from "../helpers/fixtures";
import {
  getLeadFormOptions,
  getNextVerificationQueue,
  getReferralDetail,
  listFilterSchema,
  listMyDisputes,
  listMyReferrals,
  referralSummary,
} from "@/server/referrals/queries";
import { createLead, fileDispute, type ServiceDeps } from "@/server/referrals/service";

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

const filter = (input: Record<string, unknown>) => listFilterSchema.parse(input);

describe("Referral saya (list)", () => {
  it("AC-17: Teller 1 sees only referrals where they are referrer or processor", async () => {
    const asReferrer = await listMyReferrals(t.withUser, U.teller1, filter({ tab: "perujuk" }));
    const asProcessor = await listMyReferrals(t.withUser, U.teller1, filter({ tab: "pemroses" }));
    expect(asReferrer.map((r) => r.id)).toEqual([R.r2]);
    expect(asProcessor.map((r) => r.id)).toEqual([R.r2]);
  });

  it("splits tabs by role on the referral", async () => {
    const sec = await listMyReferrals(t.withUser, U.security1, filter({ tab: "pemroses" }));
    expect(sec).toEqual([]);
    const csr = await listMyReferrals(t.withUser, U.csr1, filter({ tab: "pemroses" }));
    expect(csr.map((r) => r.id).sort()).toEqual([R.r1, R.r3].sort());
  });

  it("even Branch Manager's list is limited to their own tab", async () => {
    const bm = await listMyReferrals(t.withUser, U.bm, filter({ tab: "perujuk" }));
    expect(bm).toEqual([]);
  });

  it("masks phone and account numbers in the list", async () => {
    const [item] = await listMyReferrals(t.withUser, U.teller1, filter({ tab: "perujuk" }));
    expect(item!.phoneMasked).toBe("••••0002");
    expect(item!.accountMasked).toBe("••••0002");
    expect(JSON.stringify(item)).not.toContain("080011110002");
    expect(JSON.stringify(item)).not.toContain("9990000002");
  });

  it("filters by status and product; invalid filters are ignored", async () => {
    expect(await listMyReferrals(t.withUser, U.csr1, filter({ tab: "pemroses", status: "LEAD" }))).toHaveLength(1);
    expect(await listMyReferrals(t.withUser, U.csr1, filter({ tab: "pemroses", status: "BATAL" }))).toHaveLength(0);
    const f = filter({ tab: "x", status: "NOPE", productId: "1; drop table" });
    expect(f).toEqual({ tab: "perujuk", status: undefined, productId: undefined });
    expect(
      await listMyReferrals(t.withUser, U.csr1, filter({ tab: "pemroses", productId: PRODUCT_ID })),
    ).toHaveLength(2);
  });

  it("summary counts my referrals per status, split by role, and verification queue", async () => {
    const bos = await referralSummary(t.withUser, U.bos);
    expect(bos.byStatus.BOOKED).toBe(1);
    expect(bos.queue).toBe(1);
    expect(bos.isVerifier).toBe(true);
    expect(bos.isProcessor).toBe(false);

    const csr = await referralSummary(t.withUser, U.csr1);
    expect(csr.isProcessor).toBe(true);
    expect(csr.asProcessor.LEAD).toBe(1);
    expect(csr.asReferrer.LEAD).toBe(0);
  });
});

describe("Detail referral", () => {
  it("returns null for a referral the user may not see (no existence leak)", async () => {
    expect(await getReferralDetail(t.withUser, U.teller2, R.r1)).toBeNull();
    expect(await getReferralDetail(t.withUser, U.teller2, "not-a-uuid")).toBeNull();
  });

  it("shows full values and timeline to a party", async () => {
    const d = await getReferralDetail(t.withUser, U.teller1, R.r2);
    expect(d?.customerPhone).toBe("0800-1111-0002");
    expect(d?.accountNumber).toBe("9990000002");
    expect(d?.timeline.map((l) => l.toStatus)).toEqual(["LEAD"]);
  });

  it("offers only the transitions the viewer may start", async () => {
    expect((await getReferralDetail(t.withUser, U.csr1, R.r1))?.actions).toEqual(["T2", "T4"]);
    expect((await getReferralDetail(t.withUser, U.security1, R.r1))?.actions).toEqual(["T3", "T4"]);
    expect((await getReferralDetail(t.withUser, U.bos, R.r2))?.actions).toEqual(["T6", "T7"]);
  });

  it("AC-12: processor gets no verify button on their own referral", async () => {
    expect((await getReferralDetail(t.withUser, U.bftm, R.r4))?.actions).toEqual([]);
  });

  it("AC-18: BBC sees referrals but gets no action buttons", async () => {
    const d = await getReferralDetail(t.withUser, U.bbc, R.r1);
    expect(d).not.toBeNull();
    expect(d?.actions).toEqual([]);
  });
});

describe("Catat lead form options", () => {
  it("referrer-only user can pick target processor but cannot record for others", async () => {
    const o = await getLeadFormOptions(t.withUser, U.security1);
    expect(o.canRecordForOthers).toBe(false);
    expect(o.canPickAnyProcessor).toBe(false);
    expect(o.isProcessor).toBe(false);
    expect(o.referrers).toEqual([]);
    expect(o.processors.map((u) => u.id)).toEqual(expect.arrayContaining([U.csr1, U.bftm, U.teller1, U.teller2]));
    expect(o.products.map((p) => p.id)).toEqual([PRODUCT_ID]);
  });

  it("processor can record on behalf of others (self-processed) and sees referrers", async () => {
    const o = await getLeadFormOptions(t.withUser, U.csr1);
    expect(o.canRecordForOthers).toBe(true);
    expect(o.canPickAnyProcessor).toBe(false);
    expect(o.isProcessor).toBe(true);
    expect(o.referrers.map((u) => u.id)).toContain(U.security1);
  });

  it("AC-07: the admin (bbc) may pick another referrer and any processor", async () => {
    const o = await getLeadFormOptions(t.withUser, U.bbc);
    expect(o.canRecordForOthers).toBe(true);
    expect(o.canPickAnyProcessor).toBe(true);
    expect(o.referrers.map((u) => u.id)).toContain(U.security1);
    expect(o.referrers.map((u) => u.id)).not.toContain(U.inactive);
  });

  it("lists only active users with the pemroses role as processors", async () => {
    const ids = (await getLeadFormOptions(t.withUser, U.bbc)).processors.map((u) => u.id);
    expect(ids).toEqual(expect.arrayContaining([U.csr1, U.bftm, U.teller1, U.teller2]));
    expect(ids).not.toContain(U.security1);
    expect(ids).not.toContain(U.bos);
    expect(ids).not.toContain(U.bm);
  });

  it("getNextVerificationQueue excludes the current referral and returns remaining count", async () => {
    const q = await getNextVerificationQueue(t.withUser, U.bm, R.r3);
    expect(q.nextId).toBe(R.r4);
    expect(q.remaining).toBe(1);
  });
});

describe("Ajukan sengketa", () => {
  const r1Customer = { productId: PRODUCT_ID, customerPhone: "+62 800-1111-0001", reason: "Nasabah datang lewat saya" };

  it("AC-05: duplicate shows first referrer and date, then the user can file a dispute", async () => {
    const lead = await createLead(deps, U.teller1, {
      productId: PRODUCT_ID,
      customerPhone: "080011110001",
      processorId: U.teller1,
    });
    expect(lead.ok).toBe(false);
    if (lead.ok) return;
    expect(lead.status).toBe(409);
    expect(lead.duplicate?.referrerName).toBe("Security 1");
    expect(lead.duplicate?.leadDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const res = await fileDispute(deps, U.teller1, r1Customer);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { rows } = await t.owner.query(
      `select referral_id, claimant_id, status from disputes where id = $1`,
      [res.data.disputeId],
    );
    expect(rows[0]).toEqual({ referral_id: R.r1, claimant_id: U.teller1, status: "TERBUKA" });
    const audit = await t.owner.query(`select user_id, action from audit_logs where entity_id = $1`, [
      res.data.disputeId,
    ]);
    expect(audit.rows).toEqual([{ user_id: U.teller1, action: "dispute.create" }]);

    // Claimant can track their open dispute without leaking hidden referral details.
    const mine = await listMyDisputes(t.withUser, U.teller1);
    expect(mine).toMatchObject([
      { id: res.data.disputeId, referralId: null, productName: null, status: "TERBUKA", reason: r1Customer.reason },
    ]);
  });

  it("rejects a second open dispute by the same user", async () => {
    const res = await fileDispute(deps, U.teller1, r1Customer);
    expect(res).toMatchObject({ ok: false, status: 409, code: "DISPUTE_EXISTS" });
  });

  it("rejects a dispute against your own referral", async () => {
    const res = await fileDispute(deps, U.security1, r1Customer);
    expect(res).toMatchObject({ ok: false, status: 400, code: "OWN_REFERRAL" });
  });

  it("rejects when there is no active referral to contest", async () => {
    const res = await fileDispute(deps, U.teller1, { ...r1Customer, customerPhone: "080099990000" });
    expect(res).toMatchObject({ ok: false, status: 404 });
  });

  it("requires a reason", async () => {
    const res = await fileDispute(deps, U.teller2, { ...r1Customer, reason: "  " });
    expect(res).toMatchObject({ ok: false, status: 400, code: "REASON_REQUIRED" });
  });
});

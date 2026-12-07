/**
 * Personal reward screen (/reward) read model tests against real Postgres + RLS.
 * Ensures every user sees only their own reward ledger rows (even BM/BBC) and
 * customer identifiers remain masked.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, PRODUCT_ID, R, U } from "../helpers/fixtures";
import { periodOf } from "@/lib/dates";
import { getMyReward } from "@/server/reward/my-reward";
import { createLead, transitionReferral } from "@/server/referrals/service";

let t: TestDb;
const now = new Date();
const currentPeriod = periodOf(now);

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
}, 60_000);

afterAll(async () => {
  await t?.drop();
});

describe("Reward saya (/reward)", () => {
  it("returns own HAK rows with masked customer identifiers and excludes other users' rows", async () => {
    const bos = await getMyReward(t.withUser, U.bos, "2026-12-01");
    expect(bos.netPoints).toBe(5);
    expect(bos.earnedPoints).toBe(5);
    expect(bos.clawbackPoints).toBe(0);
    expect(bos.entries).toHaveLength(1);
    expect(bos.entries[0]).toMatchObject({
      referralId: R.r3,
      role: "PERUJUK",
      entryType: "HAK",
      sharePercent: 50,
      points: 5,
      phoneMasked: "••••0003",
    });
    expect(JSON.stringify(bos)).not.toContain("080011110003");

    // BM can read all reward_ledger rows via RLS, yet /reward must scope strictly to BM's own rows.
    const bm = await getMyReward(t.withUser, U.bm, "2026-12-01");
    expect(bm.entries).toEqual([]);
    expect(bm.netPoints).toBe(0);
  });

  it("includes clawback entries in netPoints for the cancellation period", async () => {
    const deps = { withUser: t.withUser, now: () => now };
    const created = await createLead(deps, U.teller2, {
      productId: PRODUCT_ID,
      customerPhone: "0800-7777-0001",
      processorId: U.teller2,
    });
    if (!created.ok) throw new Error(created.message);
    const id = created.data.referralId;

    await transitionReferral(deps, U.teller2, { referralId: id, to: "DIPROSES" });
    await transitionReferral(deps, U.teller2, {
      referralId: id,
      to: "BOOKED",
      accountNumber: "9997770001",
      productConfirmed: true,
    });
    await transitionReferral(deps, U.bos, { referralId: id, to: "TERVERIFIKASI" });

    const beforeCancel = await getMyReward(t.withUser, U.teller2, currentPeriod);
    expect(beforeCancel.netPoints).toBe(10);
    expect(beforeCancel.earnedPoints).toBe(10);

    await transitionReferral(deps, U.teller2, {
      referralId: id,
      to: "BATAL",
      reason: "Nasabah membatalkan rekening",
    });

    const afterCancel = await getMyReward(t.withUser, U.teller2, currentPeriod);
    expect(afterCancel.earnedPoints).toBe(10);
    expect(afterCancel.clawbackPoints).toBe(-10);
    expect(afterCancel.netPoints).toBe(0);
    expect(afterCancel.entries.map((e) => e.entryType)).toContain("CLAWBACK");
  });
});

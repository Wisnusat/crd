/**
 * T10: verification queue read model and the queue -> detail -> approve /
 * revise flow, against a real Postgres database as the app role with RLS.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, PRODUCT_ID, R, U } from "../helpers/fixtures";
import { getReferralDetail, listVerificationQueue } from "@/server/referrals/queries";
import { createLead, transitionReferral, type ServiceDeps } from "@/server/referrals/service";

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

const move = (actor: string, referralId: string, to: string, extra: Record<string, unknown> = {}) =>
  transitionReferral(deps, actor, { referralId, to, ...extra });

const queueIds = async (user: string, now?: Date) =>
  (await listVerificationQueue(t.withUser, user, now)).items.map((i) => i.id);

async function bookedLead(phone: string): Promise<string> {
  const res = await createLead(deps, U.teller2, { productId: PRODUCT_ID, customerPhone: phone, processorId: U.csr1 });
  if (!res.ok) throw new Error(res.code);
  const id = res.data.referralId;
  await move(U.csr1, id, "DIPROSES");
  const booked = await move(U.csr1, id, "BOOKED", { accountNumber: "9990007777", productConfirmed: true });
  if (!booked.ok) throw new Error(booked.code);
  return id;
}

describe("queue contents", () => {
  it("shows only BOOKED referrals assigned to the viewer", async () => {
    expect(await queueIds(U.bos)).toEqual([R.r2]);
    expect((await queueIds(U.bm)).sort()).toEqual([R.r3, R.r4].sort());
    expect(await queueIds(U.bftm)).toEqual([]);
    expect(await queueIds(U.teller1)).toEqual([]);
  });

  it("masks phone, CIF and account numbers", async () => {
    const { items } = await listVerificationQueue(t.withUser, U.bos);
    expect(items[0]).toMatchObject({ phoneMasked: "••••0002", accountMasked: "••••0002" });
    expect(JSON.stringify(items)).not.toContain("9990000002");
    expect(JSON.stringify(items)).not.toContain("080011110002");
  });

  it("reads the SLA from config and flags overdue items in business days", async () => {
    await t.owner.query(`update referrals set booked_at = '2026-12-01T02:00:00Z' where id = $1`, [R.r3]); // Tue
    await t.owner.query(`update referrals set booked_at = '2026-12-07T02:00:00Z' where id = $1`, [R.r4]); // Mon
    const { slaDays, items } = await listVerificationQueue(t.withUser, U.bm, new Date("2026-12-08T02:00:00Z"));
    expect(slaDays).toBe(3);
    expect(items.map((i) => [i.id, i.businessDaysWaiting, i.overdue])).toEqual([
      [R.r3, 5, true],
      [R.r4, 1, false],
    ]);
  });

  it("flags possible duplicates for the verifier", async () => {
    await t.owner.query(`update referrals set possible_duplicate = true where id = $1`, [R.r2]);
    const { items } = await listVerificationQueue(t.withUser, U.bos);
    expect(items[0]!.possibleDuplicate).toBe(true);
    expect((await getReferralDetail(t.withUser, U.bos, R.r2))!.possibleDuplicate).toBe(true);
    await t.owner.query(`update referrals set possible_duplicate = false where id = $1`, [R.r2]);
  });
});

describe("verify from the queue", () => {
  let id: string;

  beforeAll(async () => {
    id = await bookedLead("0800-6100-0001");
  });

  it("new booking appears in the BOS queue with T6 and T7 offered on detail", async () => {
    expect(await queueIds(U.bos)).toContain(id);
    expect((await getReferralDetail(t.withUser, U.bos, id))!.actions.sort()).toEqual(["T6", "T7"]);
  });

  it("AC-13: revision without a reason is rejected and stays in the queue", async () => {
    expect(await move(U.bos, id, "REVISI", { reason: "   " })).toMatchObject({ ok: false, status: 400 });
    expect(await queueIds(U.bos)).toContain(id);
  });

  it("AC-14: revision leaves the queue; resubmission returns to the same verifier with a fresh clock", async () => {
    expect(await move(U.bos, id, "REVISI", { reason: "Bukti kurang jelas" })).toMatchObject({ ok: true });
    expect(await queueIds(U.bos)).not.toContain(id);
    await t.owner.query(`update referrals set booked_at = '2026-01-05T02:00:00Z' where id = $1`, [id]);
    expect(await move(U.csr1, id, "BOOKED")).toMatchObject({ ok: true, data: { transition: "T8" } });
    const item = (await listVerificationQueue(t.withUser, U.bos)).items.find((i) => i.id === id);
    expect(item).toMatchObject({ businessDaysWaiting: 0, overdue: false });
  });

  it("AC-11: BOS approves; referral leaves the queue as TERVERIFIKASI", async () => {
    expect(await move(U.bos, id, "TERVERIFIKASI")).toMatchObject({ ok: true, data: { transition: "T6" } });
    expect(await queueIds(U.bos)).not.toContain(id);
    const d = await getReferralDetail(t.withUser, U.bos, id);
    expect(d!.status).toBe("TERVERIFIKASI");
    expect(d!.verifications.map((v) => v.result)).toEqual(["REVISI", "DISETUJUI"]);
  });

  it("AC-12: processor's referral is never in their queue and direct verify is 403", async () => {
    await t.owner.query(`update referrals set verifier_id = $1 where id = $2`, [U.bftm, R.r4]);
    expect((await getReferralDetail(t.withUser, U.bftm, R.r4))!.actions).not.toContain("T6");
    expect(await move(U.bftm, R.r4, "TERVERIFIKASI")).toMatchObject({ ok: false, status: 403 });
    await t.owner.query(`update referrals set verifier_id = $1 where id = $2`, [U.bm, R.r4]);
  });
});

/**
 * Leaderboard (/reward/rekap) against a real Postgres database as the app role
 * with RLS. Access matrix "Lihat reward": staff see only their own, BM and bbc
 * see everyone, so the leaderboard is BM/bbc only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, R, RULE_ID, U } from "../helpers/fixtures";
import { getLeaderboard } from "@/server/reward/leaderboard";
import { canAccess } from "@/lib/auth/access";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
  // Teller 1 also scored last month; R2 counts as verified this month.
  await t.owner.query(
    `insert into reward_ledger (user_id, referral_id, rule_id, period, role, entry_type, share_percent, base_value, amount)
     values ($1, $2, $3, '2026-11-01', 'PERUJUK', 'HAK', 100, 10, 10),
            ($4, $5, $3, '2026-11-01', 'PERUJUK', 'HAK', 100, 10, 30)`,
    [U.teller1, R.r2, RULE_ID, U.teller2, R.r4],
  );
  await t.owner.query(
    `update referrals set status = 'TERVERIFIKASI', verified_at = '2026-12-03T03:00:00Z' where id = $1`,
    [R.r2],
  );
}, 60_000);

afterAll(async () => {
  await t?.drop();
});

describe("leaderboard access", () => {
  it("route is open to branch_manager and bbc only", () => {
    expect(canAccess("/reward/rekap", ["branch_manager"])).toBe(true);
    expect(canAccess("/reward/rekap", ["bbc"])).toBe(true);
    expect(canAccess("/reward/rekap", ["perujuk", "pemroses", "verifikator"])).toBe(false);
  });

  it.each([U.teller1, U.csr1, U.bos, U.security1])("staff %s gets null (direct call)", async (id) => {
    expect(await getLeaderboard(t.withUser, id, "2026-12-01")).toBeNull();
  });

  it("inactive user gets null", async () => {
    expect(await getLeaderboard(t.withUser, U.inactive, "2026-12-01")).toBeNull();
  });
});

describe("leaderboard content", () => {
  it.each([U.bm, U.bbc])("%s sees every person ranked with movement and streak", async (viewer) => {
    const lb = await getLeaderboard(t.withUser, viewer, "2026-12-01");
    expect(lb).not.toBeNull();
    const byId = new Map(lb!.entries.map((e) => [e.userId, e]));

    expect(lb!.entries[0]).toMatchObject({ userId: U.teller1, rank: 1, points: 10, verified: 1, streak: 2 });
    expect(byId.get(U.teller1)!.movement).toEqual({ kind: "up", by: 1 });
    expect(byId.get(U.bos)).toMatchObject({ rank: 2, points: 5, movement: { kind: "new" } });
    expect(byId.get(U.csr1)).toMatchObject({ rank: 2, points: 5 });
    expect(byId.get(U.teller2)).toMatchObject({ points: 0 });
    expect(byId.has(U.inactive)).toBe(false);

    expect(lb!.branch).toMatchObject({ points: 20, previousPoints: 40, verified: 1, contributors: 3 });
    expect(lb!.products).toEqual([expect.objectContaining({ productName: "Tabungan", points: 20, verified: 1 })]);
    expect(lb!.teams.reduce((a, x) => a + x.points, 0)).toBe(20);
  });

  it("result carries no customer fields", async () => {
    const lb = await getLeaderboard(t.withUser, U.bm, "2026-12-01");
    expect(JSON.stringify(lb)).not.toMatch(/0800|999\d/);
  });
});

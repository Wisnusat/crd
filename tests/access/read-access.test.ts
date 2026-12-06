/**
 * T03: read access per role, enforced by RLS against a real Postgres.
 * Covers the "Lihat referral", "Lihat reward" and "Lihat audit log" rows of
 * the access matrix in docs/TECH_SPEC.md. Write-path cells come in T07.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, R, U } from "../helpers/fixtures";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
}, 60_000);

afterAll(async () => {
  await t?.drop();
});

async function ids(userId: string, query: ReturnType<typeof sql>): Promise<string[]> {
  return t.withUser(userId, async (tx) => {
    const res = await tx.execute<{ id: string }>(query);
    return res.rows.map((r) => String(r.id)).sort();
  });
}

const referralIds = (userId: string) =>
  ids(userId, sql`select id from referrals`);

describe("Lihat referral", () => {
  it("perujuk only (Security 1) sees only referrals where they are referrer", async () => {
    expect(await referralIds(U.security1)).toEqual([R.r1]);
  });

  it("AC-17: Teller 1 sees only referrals where Teller 1 is referrer or processor", async () => {
    expect(await referralIds(U.teller1)).toEqual([R.r2]);
  });

  it("pemroses (CSR 1) also sees referrals they process", async () => {
    expect(await referralIds(U.csr1)).toEqual([R.r1, R.r3]);
  });

  it("verifikator (BOS) also sees referrals assigned to them", async () => {
    expect(await referralIds(U.bos)).toEqual([R.r2, R.r3]);
  });

  it("BFTM sees the referral they process", async () => {
    expect(await referralIds(U.bftm)).toEqual([R.r4]);
  });

  it("branch_manager sees all referrals", async () => {
    expect(await referralIds(U.bm)).toEqual([R.r1, R.r2, R.r3, R.r4]);
  });

  it("bbc sees all referrals", async () => {
    expect(await referralIds(U.bbc)).toEqual([R.r1, R.r2, R.r3, R.r4]);
  });

  it("an inactive user sees nothing, even with a branch_manager position", async () => {
    expect(await referralIds(U.inactive)).toEqual([]);
  });

  it("an unknown user id sees nothing", async () => {
    expect(await referralIds("u-does-not-exist")).toEqual([]);
  });

  it("status logs follow referral visibility", async () => {
    const rows = await t.withUser(U.teller1, async (tx) => {
      const res = await tx.execute<{ referral_id: string }>(
        sql`select referral_id from referral_status_logs`,
      );
      return res.rows.map((r) => r.referral_id);
    });
    expect(rows).toEqual([R.r2]);
  });
});

describe("Lihat reward", () => {
  const ledgerUsers = (userId: string) =>
    t.withUser(userId, async (tx) => {
      const res = await tx.execute<{ user_id: string }>(
        sql`select user_id from reward_ledger order by user_id`,
      );
      return res.rows.map((r) => r.user_id);
    });

  it("perujuk/pemroses/verifikator see only their own ledger rows", async () => {
    expect(await ledgerUsers(U.teller1)).toEqual([U.teller1]);
    expect(await ledgerUsers(U.csr1)).toEqual([U.csr1]);
    expect(await ledgerUsers(U.bos)).toEqual([U.bos]);
    expect(await ledgerUsers(U.security1)).toEqual([]);
  });

  it("branch_manager and bbc see all ledger rows", async () => {
    expect(await ledgerUsers(U.bm)).toHaveLength(3);
    expect(await ledgerUsers(U.bbc)).toHaveLength(3);
  });
});

describe("Lihat audit log", () => {
  const auditCount = (userId: string) =>
    t.withUser(userId, async (tx) => {
      const res = await tx.execute<{ n: number }>(sql`select count(*)::int as n from audit_logs`);
      return res.rows[0]?.n;
    });

  it("only branch_manager and bbc can read audit logs", async () => {
    expect(await auditCount(U.bm)).toBe(1);
    expect(await auditCount(U.bbc)).toBe(1);
    expect(await auditCount(U.csr1)).toBe(0);
    expect(await auditCount(U.bos)).toBe(0);
    expect(await auditCount(U.security1)).toBe(0);
  });
});

describe("Sengketa visibility", () => {
  const disputeCount = (userId: string) =>
    t.withUser(userId, async (tx) => {
      const res = await tx.execute<{ n: number }>(sql`select count(*)::int as n from disputes`);
      return res.rows[0]?.n;
    });

  it("claimant, parties of the contested referral, BM and bbc see the dispute", async () => {
    expect(await disputeCount(U.teller2)).toBe(1); // claimant
    expect(await disputeCount(U.security1)).toBe(1); // first referrer
    expect(await disputeCount(U.bm)).toBe(1);
    expect(await disputeCount(U.bbc)).toBe(1);
    expect(await disputeCount(U.teller1)).toBe(0);
  });
});

describe("Duplicate lookup", () => {
  it("returns only referrer name and lead date for a referral the caller cannot see", async () => {
    const rows = await t.withUser(U.teller2, async (tx) => {
      const res = await tx.execute<{ referral_id: string; referrer_name: string }>(
        sql`select * from app.find_active_duplicate('080011110001', '00000000-0000-4000-9000-000000000001')`,
      );
      return res.rows;
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.referrer_name).toBe("Security 1");
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(["lead_date", "referral_id", "referrer_name"]);
  });
});

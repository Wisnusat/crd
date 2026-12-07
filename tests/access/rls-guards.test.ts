/**
 * T03: structural security checks from the review checklist, plus the
 * write guards RLS itself must enforce regardless of the service layer.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, R, U } from "../helpers/fixtures";

let t: TestDb;

/** Drizzle wraps driver errors; return the underlying Postgres message. */
async function pgErrorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    const cause = (err as { cause?: { message?: string } }).cause;
    return cause?.message ?? (err as Error).message;
  }
  throw new Error("expected the query to fail");
}

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
}, 60_000);

afterAll(async () => {
  await t?.drop();
});

describe("app database role", () => {
  it("is not superuser and has no BYPASSRLS", async () => {
    const { rows } = await t.app.query<{ rolsuper: boolean; rolbypassrls: boolean; current_user: string }>(
      `select current_user, rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
    );
    expect(rows[0]).toEqual({ current_user: "branchx_app", rolsuper: false, rolbypassrls: false });
  });
});

describe("row level security coverage", () => {
  it("every public table has RLS enabled and forced", async () => {
    const { rows } = await t.owner.query<{ relname: string; on: boolean; forced: boolean }>(
      `select c.relname, c.relrowsecurity as on, c.relforcerowsecurity as forced
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(17);
    for (const r of rows) expect({ table: r.relname, on: r.on, forced: r.forced }).toEqual({ table: r.relname, on: true, forced: true });
  });

  it("every public table has a policy for SELECT, INSERT, UPDATE and DELETE", async () => {
    const { rows } = await t.owner.query<{ tablename: string; cmds: string[] }>(
      `select c.relname as tablename,
              coalesce(array_agg(distinct p.cmd order by p.cmd) filter (where p.cmd is not null), '{}') as cmds
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
       where n.nspname = 'public' and c.relkind = 'r'
       group by c.relname`,
    );
    for (const r of rows) {
      expect({ table: r.tablename, cmds: r.cmds }).toEqual({
        table: r.tablename,
        cmds: ["DELETE", "INSERT", "SELECT", "UPDATE"],
      });
    }
  });
});

describe("withUser", () => {
  it("without app.user_id the app role sees no business rows", async () => {
    const { rows } = await t.app.query(`select id from referrals`);
    expect(rows).toEqual([]);
  });

  it("app.user_id is transaction-local and does not leak to the next query on the pool", async () => {
    await t.withUser(U.bm, async (tx) => {
      const res = await tx.execute<{ v: string }>(sql`select current_setting('app.user_id', true) as v`);
      expect(res.rows[0]?.v).toBe(U.bm);
    });
    // Drain every pooled connection and check none keeps the setting.
    const clients = await Promise.all(Array.from({ length: 5 }, () => t.app.connect()));
    try {
      for (const c of clients) {
        const { rows } = await c.query<{ v: string | null }>(
          `select nullif(current_setting('app.user_id', true), '') as v`,
        );
        expect(rows[0]?.v).toBeNull();
      }
    } finally {
      clients.forEach((c) => c.release());
    }
  });

  it("rejects an empty user id", async () => {
    await expect(t.withUser("", async () => 1)).rejects.toThrow(/userId is required/);
  });
});

describe("insert-only tables", () => {
  it("reward_ledger cannot be updated or deleted by the app role", async () => {
    expect(await pgErrorOf(t.withUser(U.bm, (tx) => tx.execute(sql`update reward_ledger set amount = 999`)))).toMatch(/permission denied/);
    expect(await pgErrorOf(t.withUser(U.bm, (tx) => tx.execute(sql`delete from reward_ledger`)))).toMatch(/permission denied/);
  });

  it("audit_logs cannot be updated or deleted by the app role", async () => {
    expect(await pgErrorOf(t.withUser(U.bbc, (tx) => tx.execute(sql`update audit_logs set action = 'x'`)))).toMatch(/permission denied/);
    expect(await pgErrorOf(t.withUser(U.bbc, (tx) => tx.execute(sql`delete from audit_logs`)))).toMatch(/permission denied/);
  });

  it("referrals cannot be deleted by the app role", async () => {
    expect(await pgErrorOf(t.withUser(U.bm, (tx) => tx.execute(sql`delete from referrals`)))).toMatch(/permission denied/);
  });
});

describe("row-level write guards", () => {
  async function updatedCount(userId: string, referralId: string): Promise<number> {
    return t.withUser(userId, async (tx) => {
      const res = await tx.execute(
        sql`update referrals set notes = 'x' where id = ${referralId}`,
      );
      return res.rowCount ?? 0;
    });
  }

  it("AC-18 (RLS layer): bbc cannot update a referral it is not party to", async () => {
    expect(await updatedCount(U.bbc, R.r1)).toBe(0);
  });

  it("a user cannot update another user's referral", async () => {
    expect(await updatedCount(U.teller1, R.r1)).toBe(0);
  });

  it("the processor can update their own referral row", async () => {
    expect(await updatedCount(U.csr1, R.r1)).toBe(1);
  });

  it("AC-12 (RLS layer): a processor who is not an eligible verifier cannot insert a verification", async () => {
    expect(await pgErrorOf(t.withUser(U.teller1, (tx) =>
        tx.execute(
          sql`insert into verifications (referral_id, verifier_id, result) values (${R.r2}, ${U.teller1}, 'DISETUJUI')`,
        ),
      ))).toMatch(/row-level security/);
  });

  it("the assigned verifier can insert a verification", async () => {
    const n = await t.withUser(U.bos, async (tx) => {
      const res = await tx.execute(
        sql`insert into verifications (referral_id, verifier_id, result) values (${R.r2}, ${U.bos}, 'DISETUJUI')`,
      );
      return res.rowCount;
    });
    expect(n).toBe(1);
  });

  it("perujuk-only user cannot record a lead on behalf of someone else", async () => {
    expect(await pgErrorOf(t.withUser(U.security1, (tx) =>
        tx.execute(sql`
          insert into referrals (referrer_id, processor_id, created_by, product_id, customer_phone_normalized, customer_key)
          values (${U.teller1}, ${U.csr1}, ${U.security1}, '00000000-0000-4000-9000-000000000001', '080099990001', '080099990001')`),
      ))).toMatch(/row-level security/);
  });

  it("a processor cannot record a lead on behalf of someone else for another processor", async () => {
    expect(await pgErrorOf(t.withUser(U.csr1, (tx) =>
        tx.execute(sql`
          insert into referrals (referrer_id, processor_id, created_by, product_id, customer_phone_normalized, customer_key)
          values (${U.security1}, ${U.teller1}, ${U.csr1}, '00000000-0000-4000-9000-000000000001', '080099990003', '080099990003')`),
      ))).toMatch(/row-level security/);
  });

  it("a processor can record a lead on behalf of someone else when they are the processor", async () => {
    const n = await t.withUser(U.csr1, async (tx) => {
      const res = await tx.execute(sql`
        insert into referrals (referrer_id, processor_id, created_by, product_id, customer_phone_normalized, customer_key)
        values (${U.security1}, ${U.csr1}, ${U.csr1}, '00000000-0000-4000-9000-000000000001', '080099990004', '080099990004')`);
      return res.rowCount;
    });
    expect(n).toBe(1);
  });

  it("created_by cannot be spoofed to another user", async () => {
    expect(await pgErrorOf(t.withUser(U.csr1, (tx) =>
        tx.execute(sql`
          insert into referrals (referrer_id, processor_id, created_by, product_id, customer_phone_normalized, customer_key)
          values (${U.security1}, ${U.csr1}, ${U.bm}, '00000000-0000-4000-9000-000000000001', '080099990002', '080099990002')`),
      ))).toMatch(/row-level security/);
  });

  it("audit log rows can only be written for the session user", async () => {
    expect(await pgErrorOf(t.withUser(U.csr1, (tx) =>
        tx.execute(sql`insert into audit_logs (user_id, action, entity) values (${U.bm}, 'x', 'y')`),
      ))).toMatch(/row-level security/);
  });

  it("non-bbc users cannot change configuration", async () => {
    expect(await pgErrorOf(t.withUser(U.bm, (tx) =>
        tx.execute(sql`insert into position_roles (position_code, role) values ('OB', 'verifikator')`),
      ))).toMatch(/row-level security/);
  });
});

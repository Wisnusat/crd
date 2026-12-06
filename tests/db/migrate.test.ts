/**
 * T02: migrations must run from an empty database.
 * Creates a throwaway database, applies every migration in drizzle/, checks
 * the result, then drops the database. Needs Postgres from docker compose.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";

process.loadEnvFile?.(".env");
const ownerUrl = process.env.DATABASE_URL_OWNER;
if (!ownerUrl) throw new Error("DATABASE_URL_OWNER is not set in .env");

const dbName = `branchx_migrate_test_${randomBytes(4).toString("hex")}`;
const testUrl = (() => {
  const u = new URL(ownerUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
})();

let pool: Pool;

async function admin(query: string) {
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(query);
  } finally {
    await client.end();
  }
}

beforeAll(async () => {
  await admin(`CREATE DATABASE "${dbName}"`);
  pool = new Pool({ connectionString: testUrl });
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
}, 60_000);

afterAll(async () => {
  await pool?.end();
  await admin(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
});

describe("migrations from an empty database", () => {
  it("creates every table from the PRD plus config tables", async () => {
    const { rows } = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`,
    );
    expect(rows.map((r) => r.table_name)).toEqual(
      expect.arrayContaining([
        "users",
        "products",
        "referrals",
        "referral_attachments",
        "referral_status_logs",
        "verifications",
        "disputes",
        "claims",
        "claim_items",
        "reward_rules",
        "reward_ledger",
        "audit_logs",
        "positions",
        "position_roles",
        "verifier_routing",
        "verifier_fallbacks",
        "app_config",
      ]),
    );
  });

  it("defines referral_status enum in state-machine order", async () => {
    const { rows } = await pool.query<{ v: string }>(
      `SELECT unnest(enum_range(NULL::referral_status))::text AS v`,
    );
    expect(rows.map((r) => r.v)).toEqual([
      "LEAD",
      "DIPROSES",
      "BOOKED",
      "REVISI",
      "TERVERIFIKASI",
      "BATAL",
    ]);
  });

  it("loads position -> role mapping from TECH_SPEC", async () => {
    const { rows } = await pool.query<{ position_code: string; roles: string[] }>(
      `SELECT position_code, array_agg(role::text ORDER BY role) AS roles
       FROM position_roles GROUP BY position_code`,
    );
    const map = Object.fromEntries(rows.map((r) => [r.position_code, r.roles]));
    expect(map.BM).toEqual(["perujuk", "branch_manager"]);
    expect(map.BOS).toEqual(["perujuk", "verifikator"]);
    expect(map.BFTM).toEqual(["perujuk", "pemroses", "verifikator"]);
    expect(map.BBC).toEqual(["perujuk", "bbc"]);
    expect(map.SECURITY).toEqual(["perujuk"]);
    expect(Object.keys(map)).toHaveLength(12);
  });

  it("loads verifier routing and fallback order", async () => {
    const routing = await pool.query<{ p: string; v: string }>(
      `SELECT processor_position_code AS p, verifier_position_code AS v FROM verifier_routing`,
    );
    const map = Object.fromEntries(routing.rows.map((r) => [r.p, r.v]));
    expect(map).toMatchObject({
      CSR: "BOS",
      CSA: "BOS",
      TELLER: "BOS",
      BFTS: "BFTM",
      PLA1: "BFTM",
      BFTM: "BFTM",
    });
    const fallbacks = await pool.query<{ position_code: string }>(
      `SELECT position_code FROM verifier_fallbacks ORDER BY priority`,
    );
    expect(fallbacks.rows.map((r) => r.position_code)).toEqual(["BM", "BOS", "BFTM"]);
  });

  it("blocks a second active referral for the same customer and product", async () => {
    const { rows } = await pool.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'referrals_active_customer_product_uq'`,
    );
    expect(rows[0]?.indexdef).toMatch(/UNIQUE/);
    expect(rows[0]?.indexdef).toMatch(/BATAL/);
  });
});

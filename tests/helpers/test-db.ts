/**
 * Throwaway database per test file: create, migrate (incl. RLS + app role),
 * then hand back an owner pool for fixtures and an app-role withUser.
 */
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createDb, makeWithUser, type Db, type WithUser } from "@/db/client";
import { runMigrations } from "../../scripts/migrate";

process.loadEnvFile?.(".env");

export interface TestDb {
  owner: pg.Pool;
  app: pg.Pool;
  appDb: Db;
  withUser: WithUser;
  drop: () => Promise<void>;
}

function withDatabase(url: string, dbName: string): string {
  const u = new URL(url);
  u.pathname = `/${dbName}`;
  return u.toString();
}

async function adminQuery(ownerUrl: string, query: string): Promise<void> {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(query);
  } finally {
    await client.end();
  }
}

export async function createTestDb(): Promise<TestDb> {
  const ownerUrl = process.env.DATABASE_URL_OWNER;
  const appUrl = process.env.DATABASE_URL;
  if (!ownerUrl || !appUrl) throw new Error("DATABASE_URL_OWNER and DATABASE_URL must be set");

  const dbName = `branchx_test_${randomBytes(4).toString("hex")}`;
  await adminQuery(ownerUrl, `CREATE DATABASE "${dbName}"`);

  const testOwnerUrl = withDatabase(ownerUrl, dbName);
  const testAppUrl = withDatabase(appUrl, dbName);
  await runMigrations(testOwnerUrl, testAppUrl);

  const owner = new pg.Pool({ connectionString: testOwnerUrl });
  const { db: appDb, pool: app } = createDb(testAppUrl);

  return {
    owner,
    app,
    appDb,
    withUser: makeWithUser(appDb),
    drop: async () => {
      await app.end();
      await owner.end();
      await adminQuery(ownerUrl, `DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    },
  };
}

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
  /** Owner connection string of the throwaway database. */
  ownerUrl: string;
  owner: pg.Pool;
  app: pg.Pool;
  appDb: Db;
  withUser: WithUser;
  /** Better Auth's role (branchx_auth) on the same throwaway database. */
  auth: pg.Pool;
  authDb: Db;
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
  // Tests create and drop whole databases: they use their own TEST_* URLs
  // (local Docker) and never fall back to the app's Supabase project.
  const ownerUrl = process.env.TEST_DATABASE_URL_OWNER;
  const appUrl = process.env.TEST_DATABASE_URL;
  const authUrl = process.env.TEST_AUTH_DATABASE_URL;
  if (!ownerUrl || !appUrl || !authUrl) {
    throw new Error("TEST_DATABASE_URL_OWNER, TEST_DATABASE_URL and TEST_AUTH_DATABASE_URL must be set");
  }

  const dbName = `branchx_test_${randomBytes(4).toString("hex")}`;
  await adminQuery(ownerUrl, `CREATE DATABASE "${dbName}"`);

  const testOwnerUrl = withDatabase(ownerUrl, dbName);
  const testAppUrl = withDatabase(appUrl, dbName);
  const testAuthUrl = withDatabase(authUrl, dbName);
  await runMigrations(testOwnerUrl, testAppUrl, testAuthUrl);

  const owner = new pg.Pool({ connectionString: testOwnerUrl });
  const { db: appDb, pool: app } = createDb(testAppUrl);
  const { db: authDb, pool: auth } = createDb(testAuthUrl);

  return {
    ownerUrl: testOwnerUrl,
    owner,
    app,
    appDb,
    withUser: makeWithUser(appDb),
    auth,
    authDb,
    drop: async () => {
      await app.end();
      await auth.end();
      await owner.end();
      await adminQuery(ownerUrl, `DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    },
  };
}

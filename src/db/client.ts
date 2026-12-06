/**
 * Database access for the app (T03).
 *
 * The app connects as `branchx_app` (DATABASE_URL): not superuser, no
 * BYPASSRLS. Every business-data query must go through withUser(), which
 * opens a transaction and sets app.user_id transaction-locally, so RLS
 * policies see the caller and the value never leaks to another request
 * through the connection pool.
 *
 * userId must come from the server-side session, never from client input.
 */
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type WithUser = <T>(userId: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;

export function createDb(connectionString: string): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString });
  return { db: drizzle(pool, { schema }), pool };
}

/** Build a withUser bound to a specific Db (used by tests with their own database). */
export function makeWithUser(db: Db): WithUser {
  return async (userId, fn) => {
    if (typeof userId !== "string" || userId.trim() === "") {
      throw new Error("withUser: userId is required");
    }
    return db.transaction(async (tx) => {
      // set_config(..., true) is the parameterized form of SET LOCAL:
      // the value is reset when this transaction ends.
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
      return fn(tx);
    });
  };
}

let appDb: Db | undefined;

function getAppDb(): Db {
  if (!appDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    appDb = createDb(url).db;
  }
  return appDb;
}

/** Run fn inside a transaction as userId, with RLS applied. */
export const withUser: WithUser = (userId, fn) => makeWithUser(getAppDb())(userId, fn);

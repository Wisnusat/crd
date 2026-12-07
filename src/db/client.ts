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
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema> & { $client: Pool };
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type WithUser = <T>(userId: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;

export function createDb(connectionString: string): { db: Db; pool: Pool } {
  // Keep idle connections for 5 minutes (pg default: 10 s). Reconnecting to
  // the Supabase pooler costs a TLS handshake, which users feel on every
  // navigation after a short pause.
  const pool = new Pool({ connectionString, idleTimeoutMillis: 300_000, keepAlive: true });
  return { db: drizzle(pool, { schema }), pool };
}

/**
 * Build a withUser bound to a specific Db (used by tests with their own database).
 *
 * BEGIN and set_config go out in one simple-protocol query, so a withUser
 * costs one round trip less than db.transaction() + a separate set_config.
 * The user id is sent as an escaped literal (simple protocol has no params).
 * fn gets a Db bound to the transaction's connection; nested transactions
 * (savepoints) are not supported, and no caller uses them.
 */
export function makeWithUser(db: Db): WithUser {
  const pool = db.$client;
  return async (userId, fn) => {
    if (typeof userId !== "string" || userId.trim() === "") {
      throw new Error("withUser: userId is required");
    }
    const client = await pool.connect();
    let broken = false;
    try {
      // set_config(..., true) is the transaction-local form of SET LOCAL:
      // the value is reset when this transaction ends.
      await client.query(
        `begin; select set_config('app.user_id', ${client.escapeLiteral(userId)}, true)`,
      );
      const tx = drizzle(client, { schema }) as unknown as Tx;
      const result = await fn(tx);
      await client.query("commit");
      return result;
    } catch (error) {
      try {
        await client.query("rollback");
      } catch {
        broken = true;
      }
      throw error;
    } finally {
      client.release(broken);
    }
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

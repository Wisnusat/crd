/**
 * Apply migrations as the owner, then give branchx_app its login password
 * from DATABASE_URL (so no password is ever written in a migration).
 * Usage: npm run db:migrate
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

process.loadEnvFile?.(".env");

/**
 * Role name from a connection URL. The Supabase pooler (Supavisor) wants the
 * user as "<role>.<project-ref>"; the role itself is the part before the dot.
 */
export function roleOf(url: string): string {
  return decodeURIComponent(new URL(url).username).split(".")[0];
}

function loginFor(url: string, expectedRole: string, envName: string): string {
  const u = new URL(url);
  if (roleOf(url) !== expectedRole) {
    throw new Error(`${envName} must connect as ${expectedRole}`);
  }
  const password = decodeURIComponent(u.password);
  if (!password) throw new Error(`${envName} must include a password`);
  return password;
}

export async function runMigrations(
  ownerUrl: string,
  appUrl: string,
  authUrl: string,
): Promise<void> {
  const appPassword = loginFor(appUrl, "branchx_app", "DATABASE_URL");
  const authPassword = loginFor(authUrl, "branchx_auth", "AUTH_DATABASE_URL");

  const pool = new pg.Pool({ connectionString: ownerUrl });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    const client = await pool.connect();
    try {
      await client.query(
        `ALTER ROLE branchx_app LOGIN PASSWORD ${client.escapeLiteral(appPassword)}`,
      );
      await client.query(
        `ALTER ROLE branchx_auth LOGIN PASSWORD ${client.escapeLiteral(authPassword)}`,
      );
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

/**
 * Create the private evidence bucket on Supabase Storage if missing, and
 * refuse to continue if an existing bucket of that name is public.
 */
export async function ensurePrivateBucket(url: string, serviceKey: string, bucket: string): Promise<void> {
  const base = `${url.replace(/\/+$/, "")}/storage/v1`;
  const headers = { authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "content-type": "application/json" };
  const got = await fetch(`${base}/bucket/${encodeURIComponent(bucket)}`, { headers });
  if (got.ok) {
    const info = (await got.json()) as { public?: boolean };
    if (info.public !== false) throw new Error(`Storage bucket "${bucket}" is public; make it private`);
    return;
  }
  const created = await fetch(`${base}/bucket`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      id: bucket,
      name: bucket,
      public: false,
      // Defence in depth; the app checks size and magic bytes itself.
      file_size_limit: 5 * 1024 * 1024,
      allowed_mime_types: ["application/octet-stream"],
    }),
  });
  if (!created.ok) throw new Error(`Could not create storage bucket: HTTP ${created.status}`);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const ownerUrl = process.env.DATABASE_URL_OWNER;
  const appUrl = process.env.DATABASE_URL;
  const authUrl = process.env.AUTH_DATABASE_URL;
  if (!ownerUrl || !appUrl || !authUrl) {
    console.error("DATABASE_URL_OWNER, DATABASE_URL and AUTH_DATABASE_URL must be set in .env");
    process.exit(1);
  }
  runMigrations(ownerUrl, appUrl, authUrl)
    .then(() => console.log("Migrations applied; branchx_app and branchx_auth logins enabled."))
    .then(async () => {
      if (process.env.STORAGE_DRIVER !== "supabase") return;
      const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET } = process.env;
      if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_STORAGE_BUCKET) {
        throw new Error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_STORAGE_BUCKET must be set");
      }
      await ensurePrivateBucket(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET);
      console.log(`Private storage bucket "${SUPABASE_STORAGE_BUCKET}" ready.`);
    })
    .catch((err: unknown) => {
      console.error("Migration failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}

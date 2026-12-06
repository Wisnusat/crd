/**
 * Apply migrations as the owner, then give branchx_app its login password
 * from DATABASE_URL (so no password is ever written in a migration).
 * Usage: npm run db:migrate
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

process.loadEnvFile?.(".env");

function loginFor(url: string, expectedRole: string, envName: string): string {
  const u = new URL(url);
  if (decodeURIComponent(u.username) !== expectedRole) {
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
    .catch((err: unknown) => {
      console.error("Migration failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}

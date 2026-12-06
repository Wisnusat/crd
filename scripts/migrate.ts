/**
 * Apply migrations as the owner, then give branchx_app its login password
 * from DATABASE_URL (so no password is ever written in a migration).
 * Usage: npm run db:migrate
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

process.loadEnvFile?.(".env");

export async function runMigrations(ownerUrl: string, appUrl: string): Promise<void> {
  const app = new URL(appUrl);
  const appUser = decodeURIComponent(app.username);
  const appPassword = decodeURIComponent(app.password);
  if (appUser !== "branchx_app") {
    throw new Error("DATABASE_URL must connect as branchx_app");
  }
  if (!appPassword) throw new Error("DATABASE_URL must include a password");

  const pool = new pg.Pool({ connectionString: ownerUrl });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    const client = await pool.connect();
    try {
      await client.query(
        `ALTER ROLE branchx_app LOGIN PASSWORD ${client.escapeLiteral(appPassword)}`,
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
  if (!ownerUrl || !appUrl) {
    console.error("DATABASE_URL_OWNER and DATABASE_URL must be set in .env");
    process.exit(1);
  }
  runMigrations(ownerUrl, appUrl)
    .then(() => console.log("Migrations applied; branchx_app login enabled."))
    .catch((err: unknown) => {
      console.error("Migration failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}

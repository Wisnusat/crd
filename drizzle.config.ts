import { defineConfig } from "drizzle-kit";

// Migrations run as the owner role; the app never uses this connection.
process.loadEnvFile?.(".env");
const url = process.env.DATABASE_URL_OWNER;
if (!url) throw new Error("DATABASE_URL_OWNER is not set in .env");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
  strict: true,
});

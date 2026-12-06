/**
 * Better Auth factory (T04). Kept free of Next.js imports so tests can build
 * an instance against their own throwaway database.
 *
 * - Email + password only; self sign-up disabled (accounts are created by BBC/seed).
 * - Uses the branchx_auth database role, which sees only active users and the
 *   auth_* tables.
 * - Cookies: HttpOnly and SameSite=Lax (Better Auth defaults); Secure whenever
 *   BETTER_AUTH_URL is https.
 */
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Db } from "@/db/client";
import { authAccounts, authSessions, authVerifications, users } from "@/db/schema";

export interface CreateAuthOptions {
  db: Db;
  secret: string;
  baseURL: string;
  plugins?: BetterAuthOptions["plugins"];
}

export function createAuth({ db, secret, baseURL, plugins = [] }: CreateAuthOptions) {
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must be at least 32 characters");
  return betterAuth({
    appName: "BranchX",
    secret,
    baseURL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        users,
        auth_sessions: authSessions,
        auth_accounts: authAccounts,
        auth_verifications: authVerifications,
      },
    }),
    user: {
      modelName: "users",
      // Columns owned by BranchX. input: false means no auth endpoint can set them.
      additionalFields: {
        staffCode: { type: "string", required: true, input: false },
        positionCode: { type: "string", required: true, input: false },
        employmentStatus: { type: "string", required: false, input: false },
        active: { type: "boolean", required: false, input: false },
      },
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
    },
    session: {
      modelName: "auth_sessions",
      expiresIn: 60 * 60 * 12, // 12 hours: one working day
      updateAge: 60 * 60, // refresh at most hourly
    },
    account: { modelName: "auth_accounts" },
    verification: { modelName: "auth_verifications" },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
    },
    rateLimit: { enabled: true, window: 60, max: 20 },
    advanced: {
      cookiePrefix: "branchx",
      useSecureCookies: baseURL.startsWith("https://"),
    },
    telemetry: { enabled: false },
    plugins,
  });
}

export type Auth = ReturnType<typeof createAuth>;

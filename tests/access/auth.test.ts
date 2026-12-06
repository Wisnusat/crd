/**
 * T04: Better Auth against a real database through the branchx_auth role.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "better-auth/crypto";
import { createAuth, type Auth } from "@/lib/auth/create-auth";
import { loadUser } from "@/lib/auth/user";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { insertFixtures, U } from "../helpers/fixtures";

const PASSWORD = "test-password-123";
let t: TestDb;
let auth: Auth;

beforeAll(async () => {
  t = await createTestDb();
  await insertFixtures(t.owner);
  const hash = await hashPassword(PASSWORD);
  for (const id of [U.security1, U.bm, U.inactive]) {
    await t.owner.query(
      `insert into auth_accounts (id, account_id, provider_id, user_id, password)
       values ($1, $2, 'credential', $2, $3)`,
      [`acc-${id}`, id, hash],
    );
  }
  auth = createAuth({
    db: t.authDb,
    secret: "x".repeat(32),
    baseURL: "http://localhost:3000",
  });
}, 60_000);

afterAll(async () => {
  await t?.drop();
});

async function signIn(email: string, password: string) {
  return auth.api.signInEmail({ body: { email, password }, asResponse: true });
}

describe("login", () => {
  it("an active user logs in with email + password and gets an HttpOnly, SameSite=Lax cookie", async () => {
    const res = await signIn("security1@branchx.test", PASSWORD);
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/branchx\.session_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const token = cookie.match(/branchx\.session_token=([^;]+)/)?.[1];
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: `branchx.session_token=${token}` }),
    });
    expect(session?.user.id).toBe(U.security1);
  });

  it("rejects a wrong password", async () => {
    const res = await signIn("security1@branchx.test", "wrong-password");
    expect(res.status).toBe(401);
  });

  it("rejects an inactive user even with the right password", async () => {
    const res = await signIn("old-bm@branchx.test", PASSWORD);
    expect(res.status).toBe(401);
  });

  it("has no self sign-up", async () => {
    const res = await auth.api.signUpEmail({
      body: { email: "new@branchx.test", password: PASSWORD, name: "Baru" },
      asResponse: true,
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const { rows } = await t.owner.query(`select 1 from users where email = 'new@branchx.test'`);
    expect(rows).toHaveLength(0);
  });
});

describe("roles from the session user", () => {
  it("AC-02: Security resolves to perujuk only", async () => {
    const user = await loadUser(t.withUser, U.security1);
    expect(user?.roles).toEqual(["perujuk"]);
  });

  it("Branch Manager resolves to perujuk + branch_manager", async () => {
    const user = await loadUser(t.withUser, U.bm);
    expect(user?.roles.sort()).toEqual(["branch_manager", "perujuk"]);
  });

  it("an inactive user resolves to nothing", async () => {
    expect(await loadUser(t.withUser, U.inactive)).toBeNull();
  });
});

describe("role separation", () => {
  it("branchx_auth cannot read business tables", async () => {
    await expect(t.auth.query(`select * from referrals`)).rejects.toThrow(/permission denied/);
    await expect(t.auth.query(`select * from audit_logs`)).rejects.toThrow(/permission denied/);
  });

  it("branchx_auth cannot write users", async () => {
    await expect(t.auth.query(`update users set name = 'x'`)).rejects.toThrow(/permission denied/);
  });

  it("branchx_app cannot read password hashes or session tokens", async () => {
    await expect(t.app.query(`select * from auth_accounts`)).rejects.toThrow(/permission denied/);
    await expect(t.app.query(`select * from auth_sessions`)).rejects.toThrow(/permission denied/);
  });

  it("branchx_auth is not superuser and has no BYPASSRLS", async () => {
    const { rows } = await t.auth.query(
      `select rolsuper, rolbypassrls from pg_roles where rolname = current_user`,
    );
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
  });
});

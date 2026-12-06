import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });

describe("proxy", () => {
  it("AC-01: redirects any page except /login to /login when not logged in", () => {
    for (const path of ["/", "/referral", "/verifikasi", "/admin/user", "/dashboard"]) {
      const res = proxy(req(path));
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/login");
    }
  });

  it("lets /login and /api/auth through without a session", () => {
    expect(proxy(req("/login")).headers.get("location")).toBeNull();
    expect(proxy(req("/api/auth/sign-in/email")).headers.get("location")).toBeNull();
  });

  it("does not treat look-alike paths as public", () => {
    expect(proxy(req("/login-bypass")).status).toBe(307);
  });

  it("lets a request with a session cookie reach the page (which re-verifies it)", () => {
    const res = proxy(req("/referral", "branchx.session_token=abc.def"));
    expect(res.headers.get("location")).toBeNull();
  });
});

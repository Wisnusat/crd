import { describe, expect, it } from "vitest";
import { APP_ROLES } from "@/lib/auth/access";
import { DEMO_ACCOUNTS, ROLE_TUTORIALS, demoPassword } from "@/app/login/demo-accounts";

describe("demo login", () => {
  it("hides the password unless DEMO_LOGIN=true", () => {
    expect(demoPassword({ SEED_PASSWORD: "secret-123" })).toBeNull();
    expect(demoPassword({ DEMO_LOGIN: "1", SEED_PASSWORD: "secret-123" })).toBeNull();
    expect(demoPassword({ DEMO_LOGIN: "true" })).toBeNull();
    expect(demoPassword({ DEMO_LOGIN: "true", SEED_PASSWORD: "secret-123" })).toBe("secret-123");
  });

  it("covers every role with a demo account and a tutorial", () => {
    for (const role of APP_ROLES) {
      expect(DEMO_ACCOUNTS.some((a) => a.role === role)).toBe(true);
      expect(ROLE_TUTORIALS.some((t) => t.role === role)).toBe(true);
    }
    expect(DEMO_ACCOUNTS.every((a) => a.email.endsWith("@branchx.test"))).toBe(true);
  });
});

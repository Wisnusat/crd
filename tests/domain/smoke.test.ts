import { describe, expect, it } from "vitest";
import { APP_TIMEZONE } from "@/lib/env";

describe("toolchain smoke test", () => {
  it("resolves the @/ path alias and runs TypeScript", () => {
    expect(APP_TIMEZONE).toBe("Asia/Jakarta");
  });
});

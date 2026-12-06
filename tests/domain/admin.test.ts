import { describe, expect, it } from "vitest";
import { checkUserEdit, isConfigKey, normalizeEmail, planConfigUpdate } from "@/domain/admin";

describe("planConfigUpdate", () => {
  it("accepts a valid SLA and coerces strings from the form", () => {
    expect(planConfigUpdate("verification_sla_business_days", "5")).toEqual({
      ok: true,
      values: [{ key: "verification_sla_business_days", value: 5 }],
    });
  });

  it("rejects unknown keys", () => {
    expect(isConfigKey("database_url")).toBe(false);
    expect(planConfigUpdate("database_url", "x").ok).toBe(false);
  });

  it("never lets upload limits exceed the AGENTS.md maximums", () => {
    expect(planConfigUpdate("upload_max_bytes", 5 * 1024 * 1024 + 1).ok).toBe(false);
    expect(planConfigUpdate("upload_max_files_per_referral", 4).ok).toBe(false);
    expect(planConfigUpdate("upload_max_files_per_referral", 2).ok).toBe(true);
  });

  it("only allows JPG, PNG and PDF types", () => {
    expect(planConfigUpdate("upload_allowed_mime_types", ["image/gif"]).ok).toBe(false);
    expect(planConfigUpdate("upload_allowed_mime_types", []).ok).toBe(false);
    expect(planConfigUpdate("upload_allowed_mime_types", ["image/png", "image/png"])).toEqual({
      ok: true,
      values: [{ key: "upload_allowed_mime_types", value: ["image/png"] }],
    });
  });

  it("keeps the two default shares summing to 100", () => {
    expect(planConfigUpdate("default_referrer_share", 70)).toEqual({
      ok: true,
      values: [
        { key: "default_referrer_share", value: 70 },
        { key: "default_processor_share", value: 30 },
      ],
    });
    expect(planConfigUpdate("default_processor_share", 101).ok).toBe(false);
  });

  it("rejects non-integers where integers are required", () => {
    expect(planConfigUpdate("verification_sla_business_days", 1.5).ok).toBe(false);
    expect(planConfigUpdate("verification_sla_business_days", "abc").ok).toBe(false);
  });
});

describe("checkUserEdit", () => {
  const base = { positionCode: "BBC", active: true };

  it("lets BBC edit other users freely", () => {
    expect(checkUserEdit({ actorId: "a", targetId: "b", current: base, next: { positionCode: "OB", active: false } }).ok).toBe(true);
  });

  it("blocks deactivating yourself", () => {
    expect(checkUserEdit({ actorId: "a", targetId: "a", current: base, next: { ...base, active: false } }).ok).toBe(false);
  });

  it("blocks changing your own position", () => {
    expect(checkUserEdit({ actorId: "a", targetId: "a", current: base, next: { ...base, positionCode: "OB" } }).ok).toBe(false);
  });

  it("allows other edits to yourself", () => {
    expect(checkUserEdit({ actorId: "a", targetId: "a", current: base, next: base }).ok).toBe(true);
  });
});

it("normalizeEmail trims and lowercases", () => {
  expect(normalizeEmail("  Baru@BranchX.test ")).toBe("baru@branchx.test");
});

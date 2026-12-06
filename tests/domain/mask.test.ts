import { describe, expect, it } from "vitest";
import { maskTail } from "@/lib/mask";

describe("maskTail", () => {
  it("keeps only the last 4 digits of a phone number", () => {
    expect(maskTail("0800-1111-0001")).toBe("••••0001");
  });
  it("masks account numbers and CIF", () => {
    expect(maskTail("9990001234")).toBe("••••1234");
    expect(maskTail("CIF7788")).toBe("••••7788");
  });
  it("returns null for empty values", () => {
    expect(maskTail(null)).toBeNull();
    expect(maskTail(undefined)).toBeNull();
    expect(maskTail("  ")).toBeNull();
  });
  it("never shows more than 4 characters of a short value", () => {
    expect(maskTail("12")).toBe("••••12");
  });
});

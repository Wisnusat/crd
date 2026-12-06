import { describe, expect, it } from "vitest";
import { DEFAULT_VERIFICATION_SLA_DAYS, queueAge, slaDaysFromConfig } from "@/domain/referral";

// 2026-12-07 is a Monday. Times are UTC; Jakarta is UTC+7.
const at = (iso: string) => new Date(iso);

describe("verification SLA", () => {
  it("same day is 0 business days, not overdue", () => {
    expect(queueAge(at("2026-12-07T02:00:00Z"), at("2026-12-07T09:00:00Z"), 3)).toEqual({ businessDays: 0, overdue: false });
  });

  it("exactly 3 business days is still within SLA", () => {
    expect(queueAge(at("2026-12-07T02:00:00Z"), at("2026-12-10T02:00:00Z"), 3)).toEqual({ businessDays: 3, overdue: false });
  });

  it("4th business day is overdue", () => {
    expect(queueAge(at("2026-12-07T02:00:00Z"), at("2026-12-11T02:00:00Z"), 3).overdue).toBe(true);
  });

  it("weekends do not count", () => {
    // Friday -> next Wednesday = Mon, Tue, Wed = 3
    expect(queueAge(at("2026-12-11T02:00:00Z"), at("2026-12-16T02:00:00Z"), 3)).toEqual({ businessDays: 3, overdue: false });
  });

  it("uses the Jakarta calendar day", () => {
    // 2026-12-07 18:00 UTC is already Tuesday in Jakarta.
    expect(queueAge(at("2026-12-07T17:30:00Z"), at("2026-12-07T18:00:00Z"), 3).businessDays).toBe(0);
    expect(queueAge(at("2026-12-07T10:00:00Z"), at("2026-12-07T18:00:00Z"), 3).businessDays).toBe(1);
  });

  it("invalid config falls back to the default", () => {
    expect(slaDaysFromConfig(5)).toBe(5);
    expect(slaDaysFromConfig("4")).toBe(4);
    for (const v of [null, 0, -1, 1.5, "x", {}, 99]) expect(slaDaysFromConfig(v)).toBe(DEFAULT_VERIFICATION_SLA_DAYS);
  });
});

import { describe, expect, it } from "vitest";
import { addMonths, businessDaysBetween, jakartaDate, periodOf, subtractBusinessDays } from "@/lib/dates";

describe("Jakarta dates", () => {
  it("uses UTC+7 for the calendar date", () => {
    expect(jakartaDate(new Date("2026-12-06T16:59:00Z"))).toBe("2026-12-06");
    expect(jakartaDate(new Date("2026-12-06T17:00:00Z"))).toBe("2026-12-07");
  });

  it("period is the first day of the Jakarta month", () => {
    expect(periodOf(new Date("2026-11-30T18:00:00Z"))).toBe("2026-12-01");
    expect(periodOf(new Date("2026-11-30T16:00:00Z"))).toBe("2026-11-01");
  });

  it("counts Monday–Friday only", () => {
    // Fri 2026-12-04 -> Wed 2026-12-09: Mon, Tue, Wed = 3
    expect(businessDaysBetween(new Date("2026-12-04T03:00:00Z"), new Date("2026-12-09T03:00:00Z"))).toBe(3);
    expect(businessDaysBetween(new Date("2026-12-07T03:00:00Z"), new Date("2026-12-07T09:00:00Z"))).toBe(0);
  });

  it("subtracts business days, skipping weekends", () => {
    // Mon 2026-12-07 minus 1 business day = Fri 2026-12-04
    expect(jakartaDate(subtractBusinessDays(new Date("2026-12-07T03:00:00Z"), 1))).toBe("2026-12-04");
  });

  it("adds months with day clamping", () => {
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("2026-09-15", 3)).toBe("2026-12-15");
  });
});

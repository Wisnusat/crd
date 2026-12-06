import { describe, expect, it } from "vitest";
import {
  activeRule,
  baseValue,
  clawbackEntries,
  fromCents,
  isWithinRetention,
  splitReward,
  toCents,
  type RewardRule,
} from "@/domain/reward";

const rule = (over: Partial<RewardRule> = {}): RewardRule => ({
  id: "rule-1",
  type: "POIN",
  value: "10.00",
  cap: null,
  tierThreshold: null,
  tierValue: null,
  referrerShare: "50.00",
  processorShare: "50.00",
  effectiveFrom: "2026-01-01",
  ...over,
});

describe("decimal helpers", () => {
  it("round-trips cents", () => {
    expect(toCents("10")).toBe(1000);
    expect(toCents("0.5")).toBe(50);
    expect(toCents("-3.25")).toBe(-325);
    expect(fromCents(-325)).toBe("-3.25");
    expect(fromCents(5)).toBe("0.05");
  });
});

describe("activeRule", () => {
  const rules = [rule({ id: "a", effectiveFrom: "2026-01-01" }), rule({ id: "b", effectiveFrom: "2026-06-01" })];
  it("picks the latest rule effective on the date", () => {
    expect(activeRule(rules, "2026-05-31")?.id).toBe("a");
    expect(activeRule(rules, "2026-06-01")?.id).toBe("b");
    expect(activeRule(rules, "2025-12-31")).toBeNull();
  });
});

describe("baseValue", () => {
  it("POIN and FLAT use the rule value", () => {
    expect(baseValue(rule(), { nominal: null, verifiedCount: 0 })).toBe("10.00");
    expect(baseValue(rule({ type: "FLAT", value: "25000" }), { nominal: null, verifiedCount: 0 })).toBe("25000.00");
  });
  it("PERSENTASE is nominal × percent, capped", () => {
    const r = rule({ type: "PERSENTASE", value: "1.5", cap: "100000" });
    expect(baseValue(r, { nominal: "2000000", verifiedCount: 0 })).toBe("30000.00");
    expect(baseValue(r, { nominal: "100000000", verifiedCount: 0 })).toBe("100000.00");
    expect(baseValue(r, { nominal: null, verifiedCount: 0 })).toBe("0.00");
  });
  it("BERJENJANG switches to the tier value at the threshold", () => {
    const r = rule({ type: "BERJENJANG", value: "10", tierThreshold: 5, tierValue: "15" });
    expect(baseValue(r, { nominal: null, verifiedCount: 4 })).toBe("10.00");
    expect(baseValue(r, { nominal: null, verifiedCount: 5 })).toBe("15.00");
  });
});

describe("splitReward", () => {
  it("one 100% row when referrer = processor", () => {
    expect(splitReward(rule(), { referrerId: "a", processorId: "a" }, () => "10.00")).toEqual([
      { userId: "a", role: "PERUJUK", sharePercent: "100.00", baseValue: "10.00", amount: "10.00" },
    ]);
  });
  it("two rows by share otherwise", () => {
    const rows = splitReward(rule({ referrerShare: "60", processorShare: "40" }), { referrerId: "a", processorId: "b" }, () => "10.00");
    expect(rows.map((r) => [r.userId, r.role, r.amount])).toEqual([
      ["a", "PERUJUK", "6.00"],
      ["b", "PEMROSES", "4.00"],
    ]);
  });
});

describe("clawback", () => {
  const verifiedAt = new Date("2026-09-10T03:00:00Z");
  it("retention is 3 months, exclusive of the anniversary date (Jakarta)", () => {
    expect(isWithinRetention(verifiedAt, new Date("2026-12-09T17:00:00Z"), 3)).toBe(false); // 10 Dec Jakarta
    expect(isWithinRetention(verifiedAt, new Date("2026-12-09T10:00:00Z"), 3)).toBe(true); // 9 Dec Jakarta
  });
  const rows = [
    { id: "l1", userId: "a", ruleId: "r", role: "PERUJUK" as const, entryType: "HAK" as const, sharePercent: "50.00", baseValue: "10.00", amount: "5.00" },
    { id: "l2", userId: "b", ruleId: "r", role: "PEMROSES" as const, entryType: "HAK" as const, sharePercent: "50.00", baseValue: "10.00", amount: "5.00" },
  ];
  it("reverses every HAK row in the T9 month", () => {
    const out = clawbackEntries(rows, { verifiedAt, cancelledAt: new Date("2026-11-30T18:00:00Z"), retentionMonths: 3 });
    expect(out.map((e) => [e.userId, e.amount, e.reversesId, e.period])).toEqual([
      ["a", "-5.00", "l1", "2026-12-01"],
      ["b", "-5.00", "l2", "2026-12-01"],
    ]);
  });
  it("no clawback after retention", () => {
    expect(clawbackEntries(rows, { verifiedAt, cancelledAt: new Date("2027-01-01T00:00:00Z"), retentionMonths: 3 })).toEqual([]);
  });
});

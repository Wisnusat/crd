import { describe, expect, it } from "vitest";
import {
  displayPoints,
  initials,
  leagueFor,
  parsePeriodParam,
  rankEntries,
  rankMovement,
  streakMonths,
} from "@/domain/reward";

describe("rankEntries", () => {
  it("sorts by points, then verified, and ties share a rank (1, 1, 3)", () => {
    const r = rankEntries([
      { userId: "c", name: "Citra", points: "5.00", verified: 1 },
      { userId: "a", name: "Adi", points: "10.00", verified: 1 },
      { userId: "b", name: "Budi", points: "10.00", verified: 1 },
      { userId: "d", name: "Dewi", points: "10.00", verified: 2 },
    ]);
    expect(r.map((e) => [e.userId, e.rank])).toEqual([
      ["d", 1],
      ["a", 2],
      ["b", 2],
      ["c", 4],
    ]);
  });

  it("puts negative totals (clawback) last", () => {
    const r = rankEntries([
      { userId: "x", name: "X", points: "-5.00", verified: 0 },
      { userId: "y", name: "Y", points: "0", verified: 0 },
    ]);
    expect(r.map((e) => e.userId)).toEqual(["y", "x"]);
    expect(r[1]!.displayPoints).toBe(-5);
  });
});

describe("displayPoints", () => {
  it("rounds half away from zero", () => {
    expect(displayPoints("2.50")).toBe(3);
    expect(displayPoints("2.49")).toBe(2);
    expect(displayPoints("-2.50")).toBe(-3);
  });
});

describe("leagueFor", () => {
  it("maps points to league and progress", () => {
    expect(leagueFor(0)).toMatchObject({ code: "PERUNGGU", percent: 0, next: { code: "PERAK", pointsNeeded: 20 } });
    expect(leagueFor(35)).toMatchObject({ code: "PERAK", percent: 50, next: { code: "EMAS", pointsNeeded: 15 } });
    expect(leagueFor(50).code).toBe("EMAS");
    expect(leagueFor(250)).toMatchObject({ code: "BERLIAN", next: null, percent: 100 });
    expect(leagueFor(-10).code).toBe("PERUNGGU");
  });
});

describe("rankMovement", () => {
  it("lower rank number is up", () => {
    expect(rankMovement(2, 5)).toEqual({ kind: "up", by: 3 });
    expect(rankMovement(4, 1)).toEqual({ kind: "down", by: 3 });
    expect(rankMovement(3, 3)).toEqual({ kind: "same" });
    expect(rankMovement(3, undefined)).toEqual({ kind: "new" });
  });
});

describe("streakMonths", () => {
  it("counts consecutive months ending at the period, across years", () => {
    const s = new Set(["2026-01-01", "2025-12-01", "2025-11-01", "2025-09-01"]);
    expect(streakMonths(s, "2026-01-01")).toBe(3);
    expect(streakMonths(s, "2026-02-01")).toBe(0);
  });
});

describe("parsePeriodParam", () => {
  it("accepts YYYY-MM only", () => {
    expect(parsePeriodParam("2026-12")).toBe("2026-12-01");
    expect(parsePeriodParam("2026-13")).toBeNull();
    expect(parsePeriodParam("2026-12-01")).toBeNull();
    expect(parsePeriodParam("x'; drop")).toBeNull();
    expect(parsePeriodParam(undefined)).toBeNull();
  });
});

describe("initials", () => {
  it("takes first letters of two words", () => {
    expect(initials("teller satu dua")).toBe("TS");
    expect(initials("BOS")).toBe("B");
  });
});

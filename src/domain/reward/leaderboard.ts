/**
 * Leaderboard rules for the reward recap screen (/reward/rekap): ranking,
 * leagues, rank movement and streaks. Pure functions, no I/O.
 *
 * Points are the monthly sum of reward_ledger.amount (HAK minus CLAWBACK),
 * shown rounded to whole points (TECH_SPEC "Rumus reward" rule 4).
 */
import { addMonths } from "@/lib/dates";
import { toCents } from "./formula";

export interface ScoreInput {
  userId: string;
  name: string;
  /** Decimal string, e.g. "15.00". */
  points: string;
  /** Referrals that reached TERVERIFIKASI in the period, as referrer. */
  verified: number;
}

export interface RankedEntry extends ScoreInput {
  /** Competition ranking: ties share a rank, next rank skips (1, 1, 3). */
  rank: number;
  displayPoints: number;
}

/** Whole points, rounded half away from zero. */
export function displayPoints(points: string): number {
  const cents = toCents(points);
  return Math.sign(cents) * Math.round(Math.abs(cents) / 100);
}

/**
 * Sort by points (desc), then verified referrals (desc), then name.
 * Ties on points and verified share a rank.
 */
export function rankEntries(entries: readonly ScoreInput[]): RankedEntry[] {
  const sorted = [...entries].sort(
    (a, b) =>
      toCents(b.points) - toCents(a.points) || b.verified - a.verified || a.name.localeCompare(b.name, "id"),
  );
  const ranked: RankedEntry[] = [];
  sorted.forEach((e, i) => {
    const prev = ranked[i - 1];
    const tied = prev !== undefined && toCents(prev.points) === toCents(e.points) && prev.verified === e.verified;
    ranked.push({ ...e, rank: tied ? prev.rank : i + 1, displayPoints: displayPoints(e.points) });
  });
  return ranked;
}

export const LEAGUES = [
  { code: "PERUNGGU", label: "Perunggu", minPoints: 0 },
  { code: "PERAK", label: "Perak", minPoints: 20 },
  { code: "EMAS", label: "Emas", minPoints: 50 },
  { code: "BERLIAN", label: "Berlian", minPoints: 100 },
] as const;

export type LeagueCode = (typeof LEAGUES)[number]["code"];

export interface LeagueProgress {
  code: LeagueCode;
  label: string;
  /** Next league, or null at the top. */
  next: { code: LeagueCode; label: string; pointsNeeded: number } | null;
  /** 0–100 progress from this league's floor to the next. 100 at the top. */
  percent: number;
}

/** League for a month's whole points. Negative points count as 0. */
export function leagueFor(points: number): LeagueProgress {
  const p = Math.max(0, points);
  let idx = 0;
  LEAGUES.forEach((l, i) => {
    if (p >= l.minPoints) idx = i;
  });
  const cur = LEAGUES[idx]!;
  const nxt = LEAGUES[idx + 1];
  if (!nxt) return { code: cur.code, label: cur.label, next: null, percent: 100 };
  const percent = Math.floor(((p - cur.minPoints) / (nxt.minPoints - cur.minPoints)) * 100);
  return {
    code: cur.code,
    label: cur.label,
    next: { code: nxt.code, label: nxt.label, pointsNeeded: nxt.minPoints - p },
    percent,
  };
}

export type Movement = { kind: "up" | "down"; by: number } | { kind: "same" } | { kind: "new" };

/**
 * Rank change against the previous period. "new" when the person had no
 * points last period (not ranked then).
 */
export function rankMovement(current: number, previous: number | undefined): Movement {
  if (previous === undefined) return { kind: "new" };
  if (current < previous) return { kind: "up", by: previous - current };
  if (current > previous) return { kind: "down", by: current - previous };
  return { kind: "same" };
}

/**
 * Consecutive months with points > 0, ending at `period` (YYYY-MM-01).
 * `positivePeriods` holds every period where the person's total was > 0.
 */
export function streakMonths(positivePeriods: ReadonlySet<string>, period: string): number {
  let n = 0;
  let p = period;
  while (positivePeriods.has(p)) {
    n += 1;
    p = addMonths(p, -1);
  }
  return n;
}

/** Validates "YYYY-MM" from a query string; returns "YYYY-MM-01" or null. */
export function parsePeriodParam(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return `${value}-01`;
}

/** Initials for the avatar bubble: first letter of the first two words. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

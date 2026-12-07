/**
 * Read model for the reward recap / leaderboard screen (/reward/rekap).
 * Every query runs through withUser(); the function also checks for the
 * branch_manager or bbc role and returns null for anyone else, so staff never
 * see other people's reward (TECH_SPEC access matrix: "Lihat reward").
 *
 * No customer data is read here. No Next.js imports.
 */
import { and, asc, count, eq, gte, lte, sql, sum } from "drizzle-orm";
import type { Tx, WithUser } from "@/db/client";
import { positions, products, referrals, rewardLedger, users } from "@/db/schema";
import {
  displayPoints,
  leagueFor,
  rankEntries,
  rankMovement,
  streakMonths,
  type LeagueProgress,
  type Movement,
} from "@/domain/reward";
import { addMonths } from "@/lib/dates";
import { rolesOf } from "@/server/referrals/queries";

/** Months of history read for streaks (current month included). */
const STREAK_WINDOW_MONTHS = 12;

export interface LeaderboardEntry {
  userId: string;
  name: string;
  positionName: string;
  rank: number;
  points: number;
  verified: number;
  movement: Movement;
  league: LeagueProgress;
  streak: number;
}

export interface TeamEntry {
  positionCode: string;
  positionName: string;
  points: number;
  members: number;
  /** Points per member, rounded. */
  average: number;
}

export interface ProductEntry {
  productId: string;
  productName: string;
  points: number;
  verified: number;
}

export interface BranchStats {
  points: number;
  previousPoints: number;
  leads: number;
  verified: number;
  cancelled: number;
  /** Staff with points > 0 this period / active staff. */
  contributors: number;
  activeStaff: number;
}

export interface Leaderboard {
  period: string;
  previousPeriod: string;
  branch: BranchStats;
  entries: LeaderboardEntry[];
  teams: TeamEntry[];
  products: ProductEntry[];
}

/** First day of the Jakarta month of a timestamptz column, as a date. */
const jakartaPeriod = (col: typeof referrals.verifiedAt | typeof referrals.cancelledAt) =>
  sql<string>`date_trunc('month', ${col} AT TIME ZONE 'Asia/Jakarta')::date`;

async function canSeeAll(tx: Tx, userId: string): Promise<boolean> {
  const roles = await rolesOf(tx, userId);
  return roles.includes("branch_manager") || roles.includes("bbc");
}

/**
 * Points, ranking, leagues and streaks for one period (YYYY-MM-01), plus
 * branch totals, team (position) totals and product totals.
 * Returns null for anyone without branch_manager or bbc.
 */
export async function getLeaderboard(
  withUser: WithUser,
  userId: string,
  period: string,
): Promise<Leaderboard | null> {
  return withUser(userId, async (tx) => {
    if (!(await canSeeAll(tx, userId))) return null;
    const previousPeriod = addMonths(period, -1);
    const windowStart = addMonths(period, -(STREAK_WINDOW_MONTHS - 1));

    const ledger = await tx
      .select({ userId: rewardLedger.userId, period: rewardLedger.period, total: sum(rewardLedger.amount) })
      .from(rewardLedger)
      .where(and(gte(rewardLedger.period, windowStart), lte(rewardLedger.period, period)))
      .groupBy(rewardLedger.userId, rewardLedger.period);

    const verifiedPeriod = jakartaPeriod(referrals.verifiedAt);
    const verifiedRows = await tx
      .select({ referrerId: referrals.referrerId, n: count() })
      .from(referrals)
      .where(and(eq(referrals.status, "TERVERIFIKASI"), sql`${verifiedPeriod} = ${period}::date`))
      .groupBy(referrals.referrerId);

    const people = await tx
      .select({
        id: users.id,
        name: users.name,
        active: users.active,
        positionCode: users.positionCode,
        positionName: positions.name,
      })
      .from(users)
      .innerJoin(positions, eq(positions.code, users.positionCode))
      .orderBy(asc(users.staffCode));

    const totals = new Map<string, Map<string, string>>(); // userId -> period -> total
    for (const r of ledger) {
      const byPeriod = totals.get(r.userId) ?? new Map<string, string>();
      byPeriod.set(r.period, r.total ?? "0");
      totals.set(r.userId, byPeriod);
    }
    const pointsOf = (id: string, p: string) => totals.get(id)?.get(p) ?? "0";
    const verifiedBy = new Map(verifiedRows.map((r) => [r.referrerId, Number(r.n)]));

    // Inactive people only appear if they earned (or lost) points this period.
    const shown = people.filter((p) => p.active || pointsOf(p.id, period) !== "0");
    const personById = new Map(shown.map((p) => [p.id, p]));

    const current = rankEntries(
      shown.map((p) => ({ userId: p.id, name: p.name, points: pointsOf(p.id, period), verified: verifiedBy.get(p.id) ?? 0 })),
    );
    const previous = rankEntries(
      shown
        .filter((p) => pointsOf(p.id, previousPeriod) !== "0")
        .map((p) => ({ userId: p.id, name: p.name, points: pointsOf(p.id, previousPeriod), verified: 0 })),
    );
    const prevRank = new Map(previous.map((e) => [e.userId, e.rank]));

    const entries: LeaderboardEntry[] = current.map((e) => {
      const positive = new Set(
        [...(totals.get(e.userId) ?? new Map<string, string>())].filter(([, v]) => displayPoints(v) > 0).map(([k]) => k),
      );
      return {
        userId: e.userId,
        name: e.name,
        positionName: personById.get(e.userId)!.positionName,
        rank: e.rank,
        points: e.displayPoints,
        verified: e.verified,
        movement: e.displayPoints > 0 || prevRank.has(e.userId) ? rankMovement(e.rank, prevRank.get(e.userId)) : { kind: "same" },
        league: leagueFor(e.displayPoints),
        streak: streakMonths(positive, period),
      };
    });

    const teamMap = new Map<string, TeamEntry>();
    for (const p of shown) {
      const t = teamMap.get(p.positionCode) ?? {
        positionCode: p.positionCode,
        positionName: p.positionName,
        points: 0,
        members: 0,
        average: 0,
      };
      t.points += displayPoints(pointsOf(p.id, period));
      if (p.active) t.members += 1;
      teamMap.set(p.positionCode, t);
    }
    const teams = [...teamMap.values()]
      .map((t) => ({ ...t, average: t.members > 0 ? Math.round(t.points / t.members) : 0 }))
      .sort((a, b) => b.points - a.points || a.positionName.localeCompare(b.positionName, "id"));

    const productRows = await tx
      .select({ productId: products.id, productName: products.name, total: sum(rewardLedger.amount) })
      .from(rewardLedger)
      .innerJoin(referrals, eq(referrals.id, rewardLedger.referralId))
      .innerJoin(products, eq(products.id, referrals.productId))
      .where(eq(rewardLedger.period, period))
      .groupBy(products.id, products.name);
    const productVerified = await tx
      .select({ productId: referrals.productId, n: count() })
      .from(referrals)
      .where(and(eq(referrals.status, "TERVERIFIKASI"), sql`${verifiedPeriod} = ${period}::date`))
      .groupBy(referrals.productId);
    const pv = new Map(productVerified.map((r) => [r.productId, Number(r.n)]));
    const productEntries = productRows
      .map((r) => ({
        productId: r.productId,
        productName: r.productName,
        points: displayPoints(r.total ?? "0"),
        verified: pv.get(r.productId) ?? 0,
      }))
      .filter((r) => r.points !== 0 || r.verified > 0)
      .sort((a, b) => b.points - a.points);

    const leadPeriod = sql`date_trunc('month', ${referrals.leadDate})::date`;
    const [leadRow] = await tx
      .select({ n: count() })
      .from(referrals)
      .where(sql`${leadPeriod} = ${period}::date`);
    const cancelledPeriod = jakartaPeriod(referrals.cancelledAt);
    const [cancelRow] = await tx
      .select({ n: count() })
      .from(referrals)
      .where(and(eq(referrals.status, "BATAL"), sql`${cancelledPeriod} = ${period}::date`));

    const sumPoints = (p: string) => shown.reduce((acc, s) => acc + displayPoints(pointsOf(s.id, p)), 0);
    const branch: BranchStats = {
      points: sumPoints(period),
      previousPoints: sumPoints(previousPeriod),
      leads: Number(leadRow?.n ?? 0),
      verified: [...verifiedBy.values()].reduce((a, b) => a + b, 0),
      cancelled: Number(cancelRow?.n ?? 0),
      contributors: entries.filter((e) => e.points > 0).length,
      activeStaff: shown.filter((p) => p.active).length,
    };

    return { period, previousPeriod, branch, entries, teams, products: productEntries };
  });
}

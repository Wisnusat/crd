/**
 * Read model for the personal reward screen (/reward). Runs through withUser()
 * and explicitly scopes by userId so even BM/BBC see only their own rewards here.
 * Customer identifiers are masked just like list views. No Next.js imports.
 */
import { and, desc, eq } from "drizzle-orm";
import type { WithUser } from "@/db/client";
import { products, referrals, rewardLedger } from "@/db/schema";
import { displayPoints, fromCents, leagueFor, toCents, type LeagueProgress } from "@/domain/reward";
import { addMonths } from "@/lib/dates";
import { maskTail } from "@/lib/mask";

export interface MyRewardEntry {
  id: string;
  referralId: string;
  productName: string;
  customerNickname: string | null;
  phoneMasked: string | null;
  cifMasked: string | null;
  role: "PERUJUK" | "PEMROSES";
  entryType: "HAK" | "CLAWBACK";
  sharePercent: number;
  points: number;
  createdAt: Date;
}

export interface MyRewardSummary {
  period: string;
  previousPeriod: string;
  netPoints: number;
  earnedPoints: number;
  clawbackPoints: number;
  league: LeagueProgress;
  entries: MyRewardEntry[];
}

export async function getMyReward(
  withUser: WithUser,
  userId: string,
  period: string,
): Promise<MyRewardSummary> {
  return withUser(userId, async (tx) => {
    const rows = await tx
      .select({
        id: rewardLedger.id,
        referralId: rewardLedger.referralId,
        productName: products.name,
        customerNickname: referrals.customerNickname,
        customerPhone: referrals.customerPhone,
        cif: referrals.cif,
        role: rewardLedger.role,
        entryType: rewardLedger.entryType,
        sharePercent: rewardLedger.sharePercent,
        amount: rewardLedger.amount,
        createdAt: rewardLedger.createdAt,
      })
      .from(rewardLedger)
      .innerJoin(referrals, eq(referrals.id, rewardLedger.referralId))
      .innerJoin(products, eq(products.id, referrals.productId))
      .where(and(eq(rewardLedger.userId, userId), eq(rewardLedger.period, period)))
      .orderBy(desc(rewardLedger.createdAt), desc(rewardLedger.id));

    let netCents = 0;
    let earnedCents = 0;
    let clawbackCents = 0;

    const entries: MyRewardEntry[] = rows.map((r) => {
      const cents = toCents(r.amount);
      netCents += cents;
      if (r.entryType === "HAK") earnedCents += cents;
      else clawbackCents += cents;
      return {
        id: r.id,
        referralId: r.referralId,
        productName: r.productName,
        customerNickname: r.customerNickname,
        phoneMasked: maskTail(r.customerPhone),
        cifMasked: maskTail(r.cif),
        role: r.role,
        entryType: r.entryType,
        sharePercent: Math.round(toCents(r.sharePercent) / 100),
        points: displayPoints(r.amount),
        createdAt: r.createdAt,
      };
    });

    const netPoints = displayPoints(fromCents(netCents));
    return {
      period,
      previousPeriod: addMonths(period, -1),
      netPoints,
      earnedPoints: displayPoints(fromCents(earnedCents)),
      clawbackPoints: displayPoints(fromCents(clawbackCents)),
      league: leagueFor(netPoints),
      entries,
    };
  });
}

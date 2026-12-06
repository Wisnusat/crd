/**
 * Read models for the Branch Manager screens (T11): branch dashboard,
 * dispute list and verifier candidates. Every query runs through withUser(),
 * and each one also checks the branch_manager role so it returns nothing for
 * anyone else, even if a page guard is missed.
 *
 * List views mask phone, CIF and account numbers. No Next.js imports.
 */
import { and, asc, count, desc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Tx, WithUser } from "@/db/client";
import { appConfig, disputes, positionRoles, positions, products, referrals, users } from "@/db/schema";
import {
  queueAge,
  slaDaysFromConfig,
  VERIFIER_ROLES,
  type DisputeStatus,
  type ReferralStatus,
} from "@/domain/referral";
import { maskTail } from "@/lib/mask";
import { enteredQueueAtSql, LIST_LIMIT, rolesOf, type PersonOption } from "./queries";

const referrer = alias(users, "referrer");
const processor = alias(users, "processor");
const verifier = alias(users, "verifier");
const claimant = alias(users, "claimant");
const decider = alias(users, "decider");

async function isBranchManager(tx: Tx, userId: string): Promise<boolean> {
  return (await rolesOf(tx, userId)).includes("branch_manager");
}

async function readSlaDays(tx: Tx): Promise<number> {
  const [cfg] = await tx
    .select({ value: appConfig.value })
    .from(appConfig)
    .where(eq(appConfig.key, "verification_sla_business_days"));
  return slaDaysFromConfig(cfg?.value);
}

// ---------------------------------------------------------------------------
// Dashboard cabang
// ---------------------------------------------------------------------------

export type StatusCounts = Record<ReferralStatus, number> & { total: number };

export interface CountRow {
  key: string;
  label: string;
  /** Position name, for the per-person table. */
  sublabel?: string;
  counts: StatusCounts;
}

export interface OverdueItem {
  id: string;
  productName: string;
  customerNickname: string | null;
  phoneMasked: string | null;
  referrerName: string;
  processorName: string;
  verifierName: string | null;
  enteredQueueAt: Date;
  businessDaysWaiting: number;
}

export interface BranchDashboard {
  slaDays: number;
  totals: StatusCounts;
  byPerson: CountRow[];
  byPosition: CountRow[];
  byProduct: CountRow[];
  overdue: OverdueItem[];
  openDisputes: number;
}

function emptyCounts(): StatusCounts {
  return { LEAD: 0, DIPROSES: 0, BOOKED: 0, REVISI: 0, TERVERIFIKASI: 0, BATAL: 0, total: 0 };
}

function addCount(target: StatusCounts, status: ReferralStatus, n: number): void {
  target[status] += n;
  target.total += n;
}

/**
 * Referral counts per person (as referrer), position, product and status,
 * plus the BOOKED referrals past the verification SLA. People and products
 * with no referrals still appear, with zero counts, so the BM sees who is
 * not recording referrals. Returns null for anyone without branch_manager.
 */
export async function getBranchDashboard(
  withUser: WithUser,
  userId: string,
  now: Date = new Date(),
): Promise<BranchDashboard | null> {
  return withUser(userId, async (tx) => {
    if (!(await isBranchManager(tx, userId))) return null;
    const slaDays = await readSlaDays(tx);

    const grouped = await tx
      .select({
        referrerId: referrals.referrerId,
        productId: referrals.productId,
        status: referrals.status,
        n: count(),
      })
      .from(referrals)
      .groupBy(referrals.referrerId, referrals.productId, referrals.status);

    const people = await tx
      .select({ id: users.id, name: users.name, active: users.active, positionCode: users.positionCode, positionName: positions.name })
      .from(users)
      .innerJoin(positions, eq(positions.code, users.positionCode))
      .orderBy(asc(users.staffCode));
    const productRows = await tx
      .select({ id: products.id, name: products.name, active: products.active })
      .from(products)
      .orderBy(asc(products.name));

    const totals = emptyCounts();
    const byPerson = new Map<string, CountRow>();
    const byPosition = new Map<string, CountRow>();
    const byProduct = new Map<string, CountRow>();
    const personById = new Map(people.map((p) => [p.id, p]));
    const usedPeople = new Set(grouped.map((g) => g.referrerId));
    const usedProducts = new Set(grouped.map((g) => g.productId));

    for (const p of people) {
      if (!p.active && !usedPeople.has(p.id)) continue;
      byPerson.set(p.id, { key: p.id, label: p.name, sublabel: p.positionName, counts: emptyCounts() });
      if (!byPosition.has(p.positionCode)) {
        byPosition.set(p.positionCode, { key: p.positionCode, label: p.positionName, counts: emptyCounts() });
      }
    }
    for (const pr of productRows) {
      if (!pr.active && !usedProducts.has(pr.id)) continue;
      byProduct.set(pr.id, { key: pr.id, label: pr.name, counts: emptyCounts() });
    }

    for (const g of grouped) {
      const n = Number(g.n);
      addCount(totals, g.status, n);
      const person = byPerson.get(g.referrerId);
      if (person) addCount(person.counts, g.status, n);
      const pos = personById.get(g.referrerId)?.positionCode;
      const position = pos ? byPosition.get(pos) : undefined;
      if (position) addCount(position.counts, g.status, n);
      const product = byProduct.get(g.productId);
      if (product) addCount(product.counts, g.status, n);
    }

    const enteredQueueAt = enteredQueueAtSql();
    const booked = await tx
      .select({
        id: referrals.id,
        productName: products.name,
        customerNickname: referrals.customerNickname,
        customerPhone: referrals.customerPhone,
        referrerName: referrer.name,
        processorName: processor.name,
        verifierName: verifier.name,
        enteredQueueAt,
      })
      .from(referrals)
      .innerJoin(products, eq(products.id, referrals.productId))
      .innerJoin(referrer, eq(referrer.id, referrals.referrerId))
      .innerJoin(processor, eq(processor.id, referrals.processorId))
      .leftJoin(verifier, eq(verifier.id, referrals.verifierId))
      .where(eq(referrals.status, "BOOKED"))
      .orderBy(asc(enteredQueueAt), asc(referrals.id));

    const overdue: OverdueItem[] = [];
    for (const { customerPhone, ...r } of booked) {
      const age = queueAge(r.enteredQueueAt, now, slaDays);
      if (!age.overdue) continue;
      overdue.push({ ...r, phoneMasked: maskTail(customerPhone), businessDaysWaiting: age.businessDays });
      if (overdue.length >= LIST_LIMIT) break;
    }

    const [open] = await tx.select({ n: count() }).from(disputes).where(eq(disputes.status, "TERBUKA"));

    const byTotalDesc = (a: CountRow, b: CountRow) => b.counts.total - a.counts.total;
    return {
      slaDays,
      totals,
      byPerson: [...byPerson.values()].sort(byTotalDesc),
      byPosition: [...byPosition.values()].sort(byTotalDesc),
      byProduct: [...byProduct.values()].sort(byTotalDesc),
      overdue,
      openDisputes: Number(open?.n ?? 0),
    };
  });
}

// ---------------------------------------------------------------------------
// Sengketa
// ---------------------------------------------------------------------------

export interface DisputeItem {
  id: string;
  status: DisputeStatus;
  reason: string;
  createdAt: Date;
  claimantName: string;
  referralId: string;
  referralStatus: ReferralStatus;
  productName: string;
  customerNickname: string | null;
  phoneMasked: string | null;
  cifMasked: string | null;
  leadDate: string;
  referrerName: string;
  processorName: string;
  decisionNote: string | null;
  decidedByName: string | null;
  decidedAt: Date | null;
}

/** Open disputes first (oldest first), then recent decisions. Null for non-BM. */
export async function listDisputes(
  withUser: WithUser,
  userId: string,
): Promise<{ open: DisputeItem[]; decided: DisputeItem[] } | null> {
  return withUser(userId, async (tx) => {
    if (!(await isBranchManager(tx, userId))) return null;
    const base = () =>
      tx
        .select({
          id: disputes.id,
          status: disputes.status,
          reason: disputes.reason,
          createdAt: disputes.createdAt,
          claimantName: claimant.name,
          referralId: referrals.id,
          referralStatus: referrals.status,
          productName: products.name,
          customerNickname: referrals.customerNickname,
          customerPhone: referrals.customerPhone,
          cif: referrals.cif,
          leadDate: referrals.leadDate,
          referrerName: referrer.name,
          processorName: processor.name,
          decisionNote: disputes.decisionNote,
          decidedByName: decider.name,
          decidedAt: disputes.decidedAt,
        })
        .from(disputes)
        .innerJoin(referrals, eq(referrals.id, disputes.referralId))
        .innerJoin(products, eq(products.id, referrals.productId))
        .innerJoin(claimant, eq(claimant.id, disputes.claimantId))
        .innerJoin(referrer, eq(referrer.id, referrals.referrerId))
        .innerJoin(processor, eq(processor.id, referrals.processorId))
        .leftJoin(decider, eq(decider.id, disputes.decidedBy));

    const toItem = ({ customerPhone, cif, ...r }: Awaited<ReturnType<typeof base>>[number]): DisputeItem => ({
      ...r,
      phoneMasked: maskTail(customerPhone),
      cifMasked: maskTail(cif),
    });

    const open = await base()
      .where(eq(disputes.status, "TERBUKA"))
      .orderBy(asc(disputes.createdAt), asc(disputes.id))
      .limit(LIST_LIMIT);
    const decided = await base()
      .where(ne(disputes.status, "TERBUKA"))
      .orderBy(desc(disputes.decidedAt), desc(disputes.id))
      .limit(50);
    return { open: open.map(toItem), decided: decided.map(toItem) };
  });
}

// ---------------------------------------------------------------------------
// Alihkan verifikator
// ---------------------------------------------------------------------------

/**
 * Active users with a verifier role who may verify this referral: not the
 * referrer, processor or current verifier. Empty unless the viewer is a BM
 * and the referral is BOOKED.
 */
export async function listVerifierCandidates(
  withUser: WithUser,
  userId: string,
  referralId: string,
): Promise<PersonOption[]> {
  return withUser(userId, async (tx) => {
    if (!(await isBranchManager(tx, userId))) return [];
    const [row] = await tx
      .select({
        referrerId: referrals.referrerId,
        processorId: referrals.processorId,
        verifierId: referrals.verifierId,
        status: referrals.status,
      })
      .from(referrals)
      .where(eq(referrals.id, referralId));
    if (!row || row.status !== "BOOKED") return [];
    const excluded = new Set([row.referrerId, row.processorId, row.verifierId].filter((v): v is string => v !== null));
    const rows = await tx
      .selectDistinct({ id: users.id, name: users.name, positionName: positions.name, staffCode: users.staffCode })
      .from(users)
      .innerJoin(positions, eq(positions.code, users.positionCode))
      .innerJoin(positionRoles, eq(positionRoles.positionCode, users.positionCode))
      .where(and(eq(users.active, true), inArray(positionRoles.role, [...VERIFIER_ROLES])))
      .orderBy(asc(users.staffCode));
    return rows.filter((r) => !excluded.has(r.id)).map(({ id, name, positionName }) => ({ id, name, positionName }));
  });
}

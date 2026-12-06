/**
 * Reward formula (TECH_SPEC "Rumus reward") and clawback (TECH_SPEC "Clawback").
 * Pure functions. Values are decimal strings with 2 decimals, matching numeric(14,2).
 * Arithmetic is done in integer hundredths to avoid floating point drift.
 */
import { addMonths, jakartaDate, periodOf } from "@/lib/dates";

export type RewardType = "POIN" | "FLAT" | "PERSENTASE" | "BERJENJANG";
export type LedgerRole = "PERUJUK" | "PEMROSES";

export interface RewardRule {
  id: string;
  type: RewardType;
  value: string;
  cap: string | null;
  tierThreshold: number | null;
  tierValue: string | null;
  referrerShare: string;
  processorShare: string;
  effectiveFrom: string;
}

/** Parse a decimal string into integer hundredths (cents). */
export function toCents(value: string): number {
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!m) throw new Error(`invalid decimal: ${value}`);
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] ? -cents : cents;
}

export function fromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** cents × percent / 100, rounded half away from zero to whole cents. */
function percentOf(cents: number, percent: string): number {
  const raw = (cents * toCents(percent)) / 10_000;
  return Math.sign(raw) * Math.round(Math.abs(raw));
}

/** The rule in force for a product on `date` (latest effectiveFrom <= date), or null. */
export function activeRule<T extends Pick<RewardRule, "effectiveFrom">>(rules: readonly T[], date: string): T | null {
  return (
    rules
      .filter((r) => r.effectiveFrom <= date)
      .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0] ?? null
  );
}

/**
 * Base value per type (rule 2).
 * - POIN, FLAT: the rule value.
 * - PERSENTASE: nominal × value%, capped by `cap` when set. Missing nominal = 0.
 * - BERJENJANG: tierValue once `verifiedCount` (that person's verified referrals for
 *   the same product in the same period, before this one) reaches tierThreshold.
 */
export function baseValue(rule: RewardRule, ctx: { nominal: string | null; verifiedCount: number }): string {
  switch (rule.type) {
    case "POIN":
    case "FLAT":
      return fromCents(toCents(rule.value));
    case "PERSENTASE": {
      const raw = percentOf(toCents(ctx.nominal ?? "0"), rule.value);
      const capped = rule.cap === null ? raw : Math.min(raw, toCents(rule.cap));
      return fromCents(capped);
    }
    case "BERJENJANG": {
      const tierReached =
        rule.tierThreshold !== null && rule.tierValue !== null && ctx.verifiedCount >= rule.tierThreshold;
      return fromCents(toCents(tierReached && rule.tierValue !== null ? rule.tierValue : rule.value));
    }
  }
}

export interface LedgerEntry {
  userId: string;
  role: LedgerRole;
  sharePercent: string;
  baseValue: string;
  amount: string;
}

/**
 * Split (rule 3): one 100% row when referrer = processor, otherwise one row per
 * person with their share. `baseFor` gives each person's base value (they can
 * differ for BERJENJANG).
 */
export function splitReward(
  rule: RewardRule,
  parties: { referrerId: string; processorId: string },
  baseFor: (userId: string) => string,
): LedgerEntry[] {
  if (parties.referrerId === parties.processorId) {
    const base = baseFor(parties.referrerId);
    return [{ userId: parties.referrerId, role: "PERUJUK", sharePercent: "100.00", baseValue: base, amount: base }];
  }
  const row = (userId: string, role: LedgerRole, share: string): LedgerEntry => {
    const base = baseFor(userId);
    return {
      userId,
      role,
      sharePercent: fromCents(toCents(share)),
      baseValue: base,
      amount: fromCents(percentOf(toCents(base), share)),
    };
  };
  return [
    row(parties.referrerId, "PERUJUK", rule.referrerShare),
    row(parties.processorId, "PEMROSES", rule.processorShare),
  ];
}

/**
 * Clawback rule 2–3: T9 on a Jakarta date before verifiedDate + retentionMonths
 * is inside retention. On the anniversary date itself retention has ended.
 */
export function isWithinRetention(verifiedAt: Date, cancelledAt: Date, retentionMonths: number): boolean {
  const end = addMonths(jakartaDate(verifiedAt), retentionMonths);
  return jakartaDate(cancelledAt) < end;
}

export interface ExistingLedgerRow {
  id: string;
  userId: string;
  ruleId: string;
  role: LedgerRole;
  entryType: "HAK" | "CLAWBACK";
  sharePercent: string;
  baseValue: string;
  amount: string;
}

/**
 * One negative row per HAK row of the referral, in the T9 month. BATAL is final,
 * so this runs at most once per referral.
 * Returns [] outside retention.
 */
export function clawbackEntries(
  rows: readonly ExistingLedgerRow[],
  opts: { verifiedAt: Date; cancelledAt: Date; retentionMonths: number },
): Array<Omit<ExistingLedgerRow, "id" | "entryType"> & { entryType: "CLAWBACK"; reversesId: string; period: string }> {
  if (!isWithinRetention(opts.verifiedAt, opts.cancelledAt, opts.retentionMonths)) return [];
  const period = periodOf(opts.cancelledAt);
  return rows
    .filter((r) => r.entryType === "HAK")
    .map((r) => ({
      userId: r.userId,
      ruleId: r.ruleId,
      role: r.role,
      entryType: "CLAWBACK" as const,
      sharePercent: r.sharePercent,
      baseValue: r.baseValue,
      amount: fromCents(-toCents(r.amount)),
      reversesId: r.id,
      period,
    }));
}

/**
 * Verification SLA (TECH_SPEC: 3 business days, Monday–Friday, national
 * holidays not counted in MVP). Pure: callers pass `now`.
 */
import { businessDaysBetween } from "@/lib/dates";

export const DEFAULT_VERIFICATION_SLA_DAYS = 3;

export interface QueueAge {
  /** Business days the referral has waited since it (last) entered BOOKED. */
  businessDays: number;
  /** True once the wait is longer than the SLA. */
  overdue: boolean;
}

export function queueAge(enteredQueueAt: Date, now: Date, slaDays: number): QueueAge {
  const businessDays = businessDaysBetween(enteredQueueAt, now);
  return { businessDays, overdue: businessDays > slaDays };
}

/** Reads the configured SLA; anything invalid falls back to the default. */
export function slaDaysFromConfig(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 30 ? n : DEFAULT_VERIFICATION_SLA_DAYS;
}

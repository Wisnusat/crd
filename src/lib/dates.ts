/**
 * Calendar helpers in Asia/Jakarta (UTC+7, no DST). All BranchX dates and
 * reward periods use this zone (TECH_SPEC: Keputusan default).
 * Business days are Monday–Friday; national holidays are not counted in MVP.
 */

export const APP_TIMEZONE = "Asia/Jakarta";
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD of the instant in Jakarta. */
export function jakartaDate(instant: Date): string {
  return new Date(instant.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10);
}

/** First day of the Jakarta calendar month of the instant, as YYYY-MM-01. */
export function periodOf(instant: Date): string {
  return `${jakartaDate(instant).slice(0, 7)}-01`;
}

/** Day of week (0 = Sunday) in Jakarta. */
function jakartaDay(instant: Date): number {
  return new Date(instant.getTime() + JAKARTA_OFFSET_MS).getUTCDay();
}

function isBusinessDay(instant: Date): boolean {
  const d = jakartaDay(instant);
  return d !== 0 && d !== 6;
}

/**
 * Number of business days after `from`'s Jakarta date up to and including
 * `to`'s Jakarta date. Same day = 0.
 */
export function businessDaysBetween(from: Date, to: Date): number {
  const start = Date.parse(`${jakartaDate(from)}T00:00:00Z`);
  const end = Date.parse(`${jakartaDate(to)}T00:00:00Z`);
  let count = 0;
  for (let t = start + DAY_MS; t <= end; t += DAY_MS) {
    const day = new Date(t).getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

/** The instant moved back by n business days (same time of day). n = 0 returns the same instant. */
export function subtractBusinessDays(instant: Date, n: number): Date {
  let result = new Date(instant.getTime());
  let left = n;
  while (left > 0) {
    result = new Date(result.getTime() - DAY_MS);
    if (isBusinessDay(result)) left -= 1;
  }
  return result;
}

/** Add whole calendar months to a Jakarta date (YYYY-MM-DD), clamping the day. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

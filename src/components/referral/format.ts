import { APP_TIMEZONE } from "@/lib/dates";

const dateFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIMEZONE });
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIMEZONE,
});

/** "YYYY-MM-DD" (a Jakarta calendar date) to "6 Des 2026". */
export function formatDate(isoDate: string): string {
  // Noon UTC keeps the same calendar day in Asia/Jakarta (UTC+7).
  const d = new Date(`${isoDate}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? isoDate : dateFmt.format(d);
}

export function formatDateTime(instant: Date): string {
  return dateTimeFmt.format(instant);
}

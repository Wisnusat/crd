/**
 * Masking for list views (AGENTS.md): account numbers, CIF and phone numbers
 * show only their last 4 digits, e.g. "••••1234". Full values appear only on
 * the detail screen, for users allowed to see the referral.
 */
const MASK = "••••";

export function maskTail(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const digits = value.replace(/\D/g, "");
  const source = digits.length > 0 ? digits : value.trim();
  if (source === "") return null;
  return `${MASK}${source.slice(-4)}`;
}

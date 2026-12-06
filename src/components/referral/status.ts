import type { ReferralStatus } from "@/domain/referral";

/** UI labels (Bahasa Indonesia) and badge colours per status. */
export const STATUS_LABEL: Record<ReferralStatus, string> = {
  LEAD: "Lead",
  DIPROSES: "Diproses",
  BOOKED: "Booked",
  REVISI: "Revisi",
  TERVERIFIKASI: "Terverifikasi",
  BATAL: "Batal",
};

export const STATUS_CLASS: Record<ReferralStatus, string> = {
  LEAD: "bg-sky-100 text-sky-800",
  DIPROSES: "bg-indigo-100 text-indigo-800",
  BOOKED: "bg-amber-100 text-amber-800",
  REVISI: "bg-orange-100 text-orange-800",
  TERVERIFIKASI: "bg-emerald-100 text-emerald-800",
  BATAL: "bg-neutral-200 text-neutral-700",
};

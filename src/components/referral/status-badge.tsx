import type { ReferralStatus } from "@/domain/referral";
import { STATUS_CLASS, STATUS_LABEL } from "./status";

export function StatusBadge({ status }: { status: ReferralStatus }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

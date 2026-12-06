import Link from "next/link";
import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { listDisputes, type DisputeItem } from "@/server/referrals/dashboard";
import { StatusBadge } from "@/components/referral/status-badge";
import { formatDate, formatDateTime } from "@/components/referral/format";
import { DecideDispute } from "./decide-dispute";

const DECISION_LABEL = {
  TERBUKA: "Terbuka",
  TETAP_PERUJUK_PERTAMA: "Tetap ke perujuk pertama",
  DIPINDAH_KE_PENGAJU: "Dipindah ke pengaju",
} as const;

function DisputeSummary({ d }: { d: DisputeItem }) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/referral/${d.referralId}`} className="min-w-0 font-medium underline">
          {d.productName}
          {d.customerNickname ? ` · ${d.customerNickname}` : ""}
        </Link>
        <StatusBadge status={d.referralStatus} />
      </div>
      <p className="mt-0.5 text-xs text-neutral-500">
        {[d.phoneMasked && `HP ${d.phoneMasked}`, d.cifMasked && `CIF ${d.cifMasked}`].filter(Boolean).join(" · ")}
      </p>
      <dl className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-neutral-500">Perujuk pertama</dt>
          <dd>
            {d.referrerName} · lead {formatDate(d.leadDate)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Pengaju</dt>
          <dd>
            {d.claimantName} · {formatDateTime(d.createdAt)}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-sm">
        <span className="text-xs text-neutral-500">Alasan pengaju: </span>
        {d.reason}
      </p>
    </>
  );
}

export default async function DisputesPage() {
  const user = await requireAccess("/sengketa");
  const data = await listDisputes(withUser, user.id);
  if (!data) notFound();

  return (
    <section className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold">Sengketa</h1>
      <p className="mt-1 text-sm text-neutral-600">{data.open.length} sengketa terbuka</p>

      {data.open.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">Tidak ada sengketa terbuka.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.open.map((d) => (
            <li key={d.id} className="rounded-md border border-neutral-200 p-3">
              <DisputeSummary d={d} />
              <DecideDispute
                disputeId={d.id}
                referrerName={d.referrerName}
                claimantName={d.claimantName}
                canMove={d.referralStatus !== "TERVERIFIKASI" && d.referralStatus !== "BATAL"}
              />
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-semibold">Keputusan terakhir</h2>
      {data.decided.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">Belum ada keputusan.</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {data.decided.map((d) => (
            <li key={d.id} className="rounded-md border border-neutral-200 p-3">
              <DisputeSummary d={d} />
              <p className="mt-2 rounded bg-neutral-50 p-2 text-sm">
                <span className="font-medium">{DECISION_LABEL[d.status]}</span>
                {d.decidedByName && ` oleh ${d.decidedByName}`}
                {d.decidedAt && ` · ${formatDateTime(d.decidedAt)}`}
                {d.decisionNote && <span className="block text-neutral-700">Catatan: {d.decisionNote}</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

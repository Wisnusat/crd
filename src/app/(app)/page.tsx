import Link from "next/link";
import { withUser } from "@/db/client";
import { REFERRAL_STATUSES } from "@/domain/referral";
import { requireUser } from "@/lib/auth/session";
import { referralSummary } from "@/server/referrals/queries";
import { STATUS_LABEL } from "@/components/referral/status";

function StatusGrid({
  counts,
  tab,
  highlightStatuses = [],
}: {
  counts: Record<(typeof REFERRAL_STATUSES)[number], number>;
  tab: "perujuk" | "pemroses";
  highlightStatuses?: readonly (typeof REFERRAL_STATUSES)[number][];
}) {
  return (
    <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {REFERRAL_STATUSES.map((s) => {
        const activeAlert = highlightStatuses.includes(s) && counts[s] > 0;
        return (
          <li key={s}>
            <Link
              href={`/referral?tab=${tab}&status=${s}`}
              className={`block rounded-md border p-3 hover:bg-neutral-50 ${
                activeAlert ? "border-amber-400 bg-amber-50/50" : "border-neutral-200"
              }`}
            >
              <span className="block text-2xl font-semibold tabular-nums">{counts[s]}</span>
              <span className="text-xs text-neutral-600">{STATUS_LABEL[s]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function HomePage() {
  const user = await requireUser();
  const summary = await referralSummary(withUser, user.id);

  return (
    <section>
      <h1 className="text-xl font-semibold">Beranda</h1>
      <p className="mt-2 text-sm text-neutral-600">Halo, {user.name}.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/referral/baru"
          className="flex-1 rounded-md bg-neutral-900 px-4 py-3 text-center font-medium text-white"
        >
          + Catat lead
        </Link>
        <Link
          href="/reward"
          className="rounded-md border border-neutral-300 px-4 py-3 text-center text-sm font-medium hover:bg-neutral-50"
        >
          Reward saya
        </Link>
      </div>

      {summary.isVerifier && (
        <Link
          href="/verifikasi"
          className={`mt-4 flex items-center justify-between rounded-md border p-3 hover:bg-neutral-50 ${
            summary.overdueQueue > 0 ? "border-red-300 bg-red-50/60" : "border-neutral-200"
          }`}
        >
          <div>
            <p className="text-sm font-semibold">Antrean verifikasi</p>
            <p className="text-xs text-neutral-600">
              {summary.queue === 0 ? "Tidak ada referral menunggu" : `${summary.queue} menunggu verifikasi Anda`}
              {summary.overdueQueue > 0 && (
                <span className="font-medium text-red-700"> · {summary.overdueQueue} lewat SLA</span>
              )}
            </p>
          </div>
          <span className="text-sm font-medium underline">Buka →</span>
        </Link>
      )}

      {summary.isBranchManager && summary.openDisputes > 0 && (
        <Link
          href="/sengketa"
          className="mt-3 flex items-center justify-between rounded-md border border-amber-300 bg-amber-50 p-3 text-sm hover:bg-amber-100/70"
        >
          <span className="font-medium text-amber-900">{summary.openDisputes} sengketa terbuka menunggu keputusan</span>
          <span className="font-medium text-amber-900 underline">Putus →</span>
        </Link>
      )}

      {summary.isProcessor && (
        <>
          <h2 className="mt-6 text-sm font-semibold">Tugas pemroses</h2>
          <StatusGrid
            counts={summary.asProcessor}
            tab="pemroses"
            highlightStatuses={["LEAD", "REVISI"]}
          />
        </>
      )}

      <h2 className="mt-6 text-sm font-semibold">Referral saya (sebagai perujuk)</h2>
      <StatusGrid counts={summary.asReferrer} tab="perujuk" />
    </section>
  );
}

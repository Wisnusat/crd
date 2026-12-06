import Link from "next/link";
import { withUser } from "@/db/client";
import { REFERRAL_STATUSES } from "@/domain/referral";
import { requireUser } from "@/lib/auth/session";
import { referralSummary } from "@/server/referrals/queries";
import { STATUS_LABEL } from "@/components/referral/status";

export default async function HomePage() {
  const user = await requireUser();
  const summary = await referralSummary(withUser, user.id);
  const canVerify = user.roles.includes("verifikator") || user.roles.includes("branch_manager");

  return (
    <section>
      <h1 className="text-xl font-semibold">Beranda</h1>
      <p className="mt-2 text-sm text-neutral-600">Halo, {user.name}.</p>

      <Link
        href="/referral/baru"
        className="mt-4 block rounded-md bg-neutral-900 px-4 py-3 text-center font-medium text-white"
      >
        + Catat lead
      </Link>

      <h2 className="mt-6 text-sm font-semibold">Referral saya</h2>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {REFERRAL_STATUSES.map((s) => (
          <li key={s}>
            <Link href={`/referral?status=${s}`} className="block rounded-md border border-neutral-200 p-3">
              <span className="block text-2xl font-semibold">{summary.byStatus[s]}</span>
              <span className="text-xs text-neutral-600">{STATUS_LABEL[s]}</span>
            </Link>
          </li>
        ))}
      </ul>

      {canVerify && (
        <p className="mt-6 text-sm">
          Antrean verifikasi: <strong>{summary.queue}</strong>
        </p>
      )}
    </section>
  );
}

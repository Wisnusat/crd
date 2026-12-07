import Link from "next/link";
import { withUser } from "@/db/client";
import { parsePeriodParam } from "@/domain/reward";
import { addMonths, periodOf } from "@/lib/dates";
import { requireUser } from "@/lib/auth/session";
import { getMyReward } from "@/server/reward/my-reward";
import { formatDateTime } from "@/components/referral/format";

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function monthLabel(period: string): string {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${period}T00:00:00Z`),
  );
}

const toParam = (period: string) => period.slice(0, 7);

export default async function MyRewardPage({ searchParams }: PageProps<"/reward">) {
  const user = await requireUser();
  const sp = await searchParams;
  const currentPeriod = periodOf(new Date());
  const requested = parsePeriodParam(first(sp.periode));
  const period = requested && requested <= currentPeriod ? requested : currentPeriod;

  const summary = await getMyReward(withUser, user.id, period);
  const nextPeriod = addMonths(period, 1);

  return (
    <section className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Reward saya</h1>
          <p className="text-sm text-neutral-600">{monthLabel(period)}</p>
        </div>
        <nav aria-label="Pilih periode" className="flex items-center gap-1">
          <Link
            href={`/reward?periode=${toParam(summary.previousPeriod)}`}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
          >
            ‹ Sebelumnya
          </Link>
          {period < currentPeriod && (
            <Link
              href={`/reward?periode=${toParam(nextPeriod)}`}
              className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50"
            >
              Berikutnya ›
            </Link>
          )}
        </nav>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-md border border-neutral-200 p-4">
          <dt className="text-xs text-neutral-500">Total poin bersih</dt>
          <dd className="mt-1 text-3xl font-semibold tabular-nums">{summary.netPoints}</dd>
          <dd className="mt-1 text-xs text-neutral-600">
            Liga {summary.league.label}
            {summary.league.next
              ? ` · ${summary.league.next.pointsNeeded} poin lagi ke ${summary.league.next.label}`
              : " · Liga tertinggi"}
          </dd>
        </div>
        <div className="rounded-md border border-neutral-200 p-4">
          <dt className="text-xs text-neutral-500">Hak poin</dt>
          <dd className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">+{summary.earnedPoints}</dd>
        </div>
        <div className="rounded-md border border-neutral-200 p-4">
          <dt className="text-xs text-neutral-500">Clawback</dt>
          <dd className="mt-1 text-2xl font-semibold text-rose-700 tabular-nums">{summary.clawbackPoints}</dd>
        </div>
      </dl>

      <h2 className="mt-6 text-sm font-semibold">Rincian per referral</h2>
      {summary.entries.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">Belum ada poin tercatat pada periode ini.</p>
      ) : (
        <ul className="mt-2 divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {summary.entries.map((e) => {
            const isClawback = e.entryType === "CLAWBACK";
            return (
              <li key={e.id}>
                <Link href={`/referral/${e.referralId}`} className="flex items-start justify-between gap-2 px-3 py-3 hover:bg-neutral-50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {e.productName}
                      {e.customerNickname ? ` · ${e.customerNickname}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {[e.phoneMasked && `HP ${e.phoneMasked}`, e.cifMasked && `CIF ${e.cifMasked}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {e.role === "PERUJUK" ? "Sebagai perujuk" : "Sebagai pemroses"} ({e.sharePercent}%) ·{" "}
                      {formatDateTime(e.createdAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`block text-base font-semibold tabular-nums ${
                        isClawback ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {e.points > 0 ? `+${e.points}` : e.points} poin
                    </span>
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        isClawback ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {isClawback ? "Clawback" : "Hak"}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

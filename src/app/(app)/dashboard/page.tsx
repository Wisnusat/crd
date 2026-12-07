import Link from "next/link";
import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { REFERRAL_STATUSES } from "@/domain/referral";
import { requireAccess } from "@/lib/auth/session";
import { getBranchDashboard, type CountRow, type StatusCounts } from "@/server/referrals/dashboard";
import { STATUS_CLASS, STATUS_LABEL } from "@/components/referral/status";
import { formatDateTime } from "@/components/referral/format";

function CountTable({ title, firstColumn, rows }: { title: string; firstColumn: string; rows: CountRow[] }) {
  return (
    <section className="mt-8">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 overflow-x-auto rounded-md border border-neutral-200">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-neutral-50 text-left text-xs text-neutral-600">
            <tr>
              <th className="px-3 py-2 font-medium">{firstColumn}</th>
              {REFERRAL_STATUSES.map((s) => (
                <th key={s} className="px-2 py-2 text-right font-medium">
                  {STATUS_LABEL[s]}
                </th>
              ))}
              <th className="px-3 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((r) => (
              <tr key={r.key} className={r.counts.total === 0 ? "text-neutral-400" : ""}>
                <td className="px-3 py-2">
                  <span className="font-medium">{r.label}</span>
                  {r.sublabel && <span className="block text-xs text-neutral-500">{r.sublabel}</span>}
                </td>
                {REFERRAL_STATUSES.map((s) => (
                  <td key={s} className="px-2 py-2 text-right tabular-nums">
                    {r.counts[s]}
                  </td>
                ))}
                <td className="px-3 py-2 text-right font-medium tabular-nums">{r.counts.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StatusTiles({ totals }: { totals: StatusCounts }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      <div className="rounded-md border border-neutral-200 p-3">
        <dt className="text-xs text-neutral-500">Total referral</dt>
        <dd className="text-2xl font-semibold tabular-nums">{totals.total}</dd>
      </div>
      {REFERRAL_STATUSES.map((s) => (
        <div key={s} className="rounded-md border border-neutral-200 p-3">
          <dt>
            <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_CLASS[s]}`}>{STATUS_LABEL[s]}</span>
          </dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{totals[s]}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function DashboardPage() {
  const user = await requireAccess("/dashboard");
  const d = await getBranchDashboard(withUser, user.id);
  if (!d) notFound();

  return (
    <section>
      <h1 className="text-xl font-semibold">Dashboard cabang</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Semua referral cabang, dihitung per perujuk.
        {d.openDisputes > 0 && (
          <>
            {" "}
            <Link href="/sengketa" className="font-medium text-amber-800 underline">
              {d.openDisputes} sengketa terbuka
            </Link>
          </>
        )}
      </p>

      <StatusTiles totals={d.totals} />

      <section className="mt-8">
        <h2 className="font-semibold">
          Antrean lewat SLA <span className="font-normal text-neutral-600">({d.slaDays} hari kerja)</span>
        </h2>
        {d.overdue.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">Tidak ada antrean verifikasi yang lewat SLA.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-200 rounded-md border border-neutral-200">
            {d.overdue.map((r) => (
              <li key={r.id}>
                <Link href={`/referral/${r.id}?from=dashboard`} className="block border-l-4 border-red-500 px-3 py-3 hover:bg-neutral-50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {r.productName}
                        {r.customerNickname ? ` · ${r.customerNickname}` : ""}
                        {r.phoneMasked ? ` · HP ${r.phoneMasked}` : ""}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-neutral-500">
                        Perujuk: {r.referrerName} · Pemroses: {r.processorName}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Verifikator: {r.verifierName ?? "—"} · Masuk antrean {formatDateTime(r.enteredQueueAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                      {r.businessDaysWaiting} hari kerja
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CountTable title="Per personel" firstColumn="Personel" rows={d.byPerson} />
      <CountTable title="Per jabatan" firstColumn="Jabatan" rows={d.byPosition} />
      <CountTable title="Per produk" firstColumn="Produk" rows={d.byProduct} />
    </section>
  );
}

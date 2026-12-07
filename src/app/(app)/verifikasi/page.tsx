import Link from "next/link";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { LIST_LIMIT, listVerificationQueue } from "@/server/referrals/queries";
import { formatDateTime } from "@/components/referral/format";

export default async function VerificationQueuePage() {
  const user = await requireAccess("/verifikasi");
  const { slaDays, items } = await listVerificationQueue(withUser, user.id);
  const overdueCount = items.filter((i) => i.overdue).length;

  return (
    <section>
      <h1 className="text-xl font-semibold">Antrean verifikasi</h1>
      <p className="mt-1 text-sm text-neutral-600">
        {items.length} referral menunggu verifikasi Anda · SLA {slaDays} hari kerja
        {overdueCount > 0 && <span className="font-medium text-red-700"> · {overdueCount} lewat SLA</span>}
      </p>

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">Tidak ada referral yang menunggu verifikasi.</p>
      ) : (
        <ul className="mt-4 divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                href={`/referral/${r.id}?from=verifikasi`}
                className={`block px-3 py-3 hover:bg-neutral-50 ${r.overdue ? "border-l-4 border-red-500" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {r.productName}
                      {r.customerNickname ? ` · ${r.customerNickname}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {[r.phoneMasked && `HP ${r.phoneMasked}`, r.cifMasked && `CIF ${r.cifMasked}`, r.accountMasked && `Rek ${r.accountMasked}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-neutral-500">
                      Perujuk: {r.referrerName} · Pemroses: {r.processorName}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">Masuk antrean {formatDateTime(r.enteredQueueAt)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        r.overdue ? "bg-red-100 text-red-800" : "bg-neutral-100 text-neutral-700"
                      }`}
                    >
                      {r.overdue ? "Lewat SLA · " : ""}
                      {r.businessDaysWaiting} hari kerja
                    </span>
                    {r.possibleDuplicate && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Kemungkinan duplikat
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length === LIST_LIMIT && (
        <p className="mt-2 text-xs text-neutral-500">Menampilkan {LIST_LIMIT} referral terlama.</p>
      )}
    </section>
  );
}

import Link from "next/link";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { LIST_LIMIT, listVerificationQueue } from "@/server/referrals/queries";
import { formatDateTime } from "@/components/referral/format";
import { AlertTriangle, ChevronRight, ClipboardCheck, Clock, Copy } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatTile } from "@/components/ui/stat-tile";

export default async function VerificationQueuePage() {
  const user = await requireAccess("/verifikasi");
  const { slaDays, items } = await listVerificationQueue(withUser, user.id);
  const overdueCount = items.filter((i) => i.overdue).length;

  return (
    <section>
      <PageHeader
        title="Antrean verifikasi"
        description="Referral BOOKED yang menunggu pemeriksaan Anda. Urut dari yang paling lama menunggu."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile label="Menunggu" value={items.length} accent="brand" />
        <StatTile
          label="Lewat SLA"
          value={overdueCount}
          accent={overdueCount > 0 ? "danger" : undefined}
          caption={overdueCount > 0 ? "Segera diperiksa" : "Semua dalam SLA"}
        />
        <StatTile label="SLA" value={`${slaDays} hari`} caption="hari kerja" />
      </div>

      {items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<ClipboardCheck aria-hidden="true" className="size-5" />}
            title="Antrean kosong"
            description="Tidak ada referral yang menunggu verifikasi Anda."
          />
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-lg border border-line bg-white shadow-card">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                href={`/referral/${r.id}?from=verifikasi`}
                className={`group block px-4 py-3 transition-colors hover:bg-brand-50/50 focus-visible:bg-brand-50 focus-visible:outline-none ${
                  r.overdue ? "border-l-4 border-l-danger-700" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {r.productName}
                      {r.customerNickname ? ` · ${r.customerNickname}` : ""}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-muted">
                      {[r.phoneMasked && `HP ${r.phoneMasked}`, r.cifMasked && `CIF ${r.cifMasked}`, r.accountMasked && `Rek ${r.accountMasked}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      Perujuk: {r.referrerName} · Pemroses: {r.processorName}
                    </p>
                    <p className="mt-0.5 text-xs text-subtle">Masuk antrean {formatDateTime(r.enteredQueueAt)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
                        r.overdue
                          ? "bg-danger-50 text-danger-700 ring-red-200"
                          : "bg-canvas text-muted ring-line-strong"
                      }`}
                    >
                      {r.overdue ? (
                        <AlertTriangle aria-hidden="true" className="size-3" />
                      ) : (
                        <Clock aria-hidden="true" className="size-3" />
                      )}
                      {r.overdue ? "Lewat SLA · " : ""}
                      {r.businessDaysWaiting} hari kerja
                    </span>
                    {r.possibleDuplicate && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-700 ring-1 ring-gold-100 ring-inset">
                        <Copy aria-hidden="true" className="size-3" />
                        Kemungkinan duplikat
                      </span>
                    )}
                  </div>
                  <ChevronRight
                    aria-hidden="true"
                    className="mt-1 hidden size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 sm:block"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length === LIST_LIMIT && (
        <p className="mt-2 text-xs text-muted">Menampilkan {LIST_LIMIT} referral terlama.</p>
      )}
    </section>
  );
}

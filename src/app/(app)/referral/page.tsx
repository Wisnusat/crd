import Link from "next/link";
import { withUser } from "@/db/client";
import { REFERRAL_STATUSES, type DisputeStatus } from "@/domain/referral";
import { requireUser } from "@/lib/auth/session";
import {
  LIST_LIMIT,
  listFilterSchema,
  listMyDisputes,
  listMyReferrals,
  listProducts,
  type ListTab,
} from "@/server/referrals/queries";
import { StatusBadge } from "@/components/referral/status-badge";
import { STATUS_LABEL } from "@/components/referral/status";
import { formatDate, formatDateTime } from "@/components/referral/format";
import { inputClass, secondaryButton } from "@/components/referral/ui";

const TABS: Array<{ id: ListTab; label: string }> = [
  { id: "perujuk", label: "Sebagai perujuk" },
  { id: "pemroses", label: "Sebagai pemroses" },
];

const DISPUTE_BADGE: Record<DisputeStatus, { label: string; cls: string }> = {
  TERBUKA: { label: "Menunggu keputusan", cls: "bg-amber-100 text-amber-800" },
  TETAP_PERUJUK_PERTAMA: { label: "Tetap ke perujuk pertama", cls: "bg-neutral-100 text-neutral-700" },
  DIPINDAH_KE_PENGAJU: { label: "Dipindah ke Anda", cls: "bg-emerald-100 text-emerald-800" },
};

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ReferralListPage({ searchParams }: PageProps<"/referral">) {
  const user = await requireUser();
  const sp = await searchParams;
  const filter = listFilterSchema.parse({
    tab: first(sp.tab),
    status: first(sp.status) || undefined,
    productId: first(sp.productId) || undefined,
  });
  const canProcess = user.roles.includes("pemroses") || filter.tab === "pemroses";
  const visibleTabs = canProcess ? TABS : TABS.filter((t) => t.id === "perujuk");

  const [items, products, myDisputes] = await Promise.all([
    listMyReferrals(withUser, user.id, filter),
    listProducts(withUser, user.id),
    listMyDisputes(withUser, user.id),
  ]);

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Referral saya</h1>
        <Link href="/referral/baru" className="rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white">
          + Catat lead
        </Link>
      </div>

      {visibleTabs.length > 1 && (
        <nav aria-label="Tab referral" className="mt-4 flex border-b border-neutral-200">
          {visibleTabs.map((tab) => (
            <Link
              key={tab.id}
              href={`/referral?tab=${tab.id}`}
              aria-current={filter.tab === tab.id ? "page" : undefined}
              className={`flex-1 border-b-2 px-2 py-2 text-center text-sm ${
                filter.tab === tab.id ? "border-neutral-900 font-medium" : "border-transparent text-neutral-500"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}

      <form method="get" className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:items-end">
        <input type="hidden" name="tab" value={filter.tab} />
        <label className="min-w-0 text-xs">
          Status
          <select name="status" defaultValue={filter.status ?? ""} className={inputClass}>
            <option value="">Semua</option>
            {REFERRAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs">
          Produk
          <select name="productId" defaultValue={filter.productId ?? ""} className={inputClass}>
            <option value="">Semua</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={`${secondaryButton} col-span-2 py-2 text-sm`}>
          Terapkan filter
        </button>
      </form>

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">Belum ada referral.</p>
      ) : (
        <ul className="mt-4 divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/referral/${r.id}`} className="block px-3 py-3 hover:bg-neutral-50">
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
                      {filter.tab === "perujuk" ? `Pemroses: ${r.processorName}` : `Perujuk: ${r.referrerName}`} ·{" "}
                      {formatDate(r.leadDate)}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length === LIST_LIMIT && (
        <p className="mt-2 text-xs text-neutral-500">Menampilkan {LIST_LIMIT} referral terbaru. Gunakan filter.</p>
      )}

      {myDisputes.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold">Sengketa yang saya ajukan</h2>
          <ul className="mt-2 divide-y divide-neutral-200 rounded-md border border-neutral-200 text-sm">
            {myDisputes.map((d) => {
              const badge = DISPUTE_BADGE[d.status];
              return (
                <li key={d.id} className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{d.productName ?? "Referral duplikat"}</p>
                      <p className="mt-0.5 text-xs text-neutral-500">Diajukan {formatDateTime(d.createdAt)}</p>
                    </div>
                    <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-700">Alasan: {d.reason}</p>
                  {d.decisionNote && <p className="mt-1 text-xs text-neutral-600">Catatan BM: {d.decisionNote}</p>}
                  {d.referralId && (
                    <Link href={`/referral/${d.referralId}`} className="mt-1 inline-block text-xs font-medium underline">
                      Lihat referral →
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </section>
  );
}

import Link from "next/link";
import { withUser } from "@/db/client";
import { REFERRAL_STATUSES } from "@/domain/referral";
import { requireUser } from "@/lib/auth/session";
import { LIST_LIMIT, listFilterSchema, listMyReferrals, listProducts, type ListTab } from "@/server/referrals/queries";
import { StatusBadge } from "@/components/referral/status-badge";
import { STATUS_LABEL } from "@/components/referral/status";
import { formatDate } from "@/components/referral/format";
import { inputClass, secondaryButton } from "@/components/referral/ui";

const TABS: Array<{ id: ListTab; label: string }> = [
  { id: "perujuk", label: "Sebagai perujuk" },
  { id: "pemroses", label: "Sebagai pemroses" },
];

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
  const [items, products] = await Promise.all([
    listMyReferrals(withUser, user.id, filter),
    listProducts(withUser, user.id),
  ]);

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Referral saya</h1>
        <Link href="/referral/baru" className="rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white">
          + Catat lead
        </Link>
      </div>

      <nav aria-label="Tab referral" className="mt-4 flex border-b border-neutral-200">
        {TABS.map((tab) => (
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
    </section>
  );
}

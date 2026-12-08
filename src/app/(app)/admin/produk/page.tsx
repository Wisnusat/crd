import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { listProducts } from "@/server/admin/service";
import { ProductForm } from "./product-form";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  const user = await requireAccess("/admin/produk");
  const data = await listProducts(withUser, user.id);
  if (!data) notFound();

  return (
    <section className="max-w-4xl">
      <PageHeader
        title="Produk"
        description="Produk baru otomatis mendapat aturan reward default dari Konfigurasi. Produk nonaktif tidak bisa dipilih di lead baru."
      />

      <ProductForm defaultRetentionMonths={data.defaultRetentionMonths} />

      <h2 className="mt-8 mb-3 text-sm font-semibold text-ink">
        Daftar produk <span className="font-normal text-muted">({data.products.length})</span>
      </h2>
      <ul className="divide-y divide-line rounded-lg border border-line bg-white shadow-card">
        {data.products.map((p) => (
          <li key={p.id} className={`px-4 py-3 ${p.active ? "" : "bg-canvas text-muted"}`}>
            <p className="font-medium">
              {p.name}
              {!p.active && (
                <span className="ml-2 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600 ring-1 ring-neutral-300 ring-inset">
                  Nonaktif
                </span>
              )}
            </p>
            <p className="text-xs text-muted">
              {p.category} · retensi {p.retentionMonths} bulan
            </p>
            <ProductForm product={p} defaultRetentionMonths={data.defaultRetentionMonths} />
          </li>
        ))}
      </ul>
    </section>
  );
}

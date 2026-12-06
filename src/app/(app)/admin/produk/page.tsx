import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { listProducts } from "@/server/admin/service";
import { ProductForm } from "./product-form";

export default async function Page() {
  const user = await requireAccess("/admin/produk");
  const data = await listProducts(withUser, user.id);
  if (!data) notFound();

  return (
    <section className="max-w-3xl">
      <h1 className="text-xl font-semibold">Produk</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Produk baru otomatis mendapat aturan reward default dari Konfigurasi. Produk nonaktif tidak bisa dipilih di
        lead baru.
      </p>

      <ProductForm defaultRetentionMonths={data.defaultRetentionMonths} />

      <ul className="mt-6 divide-y divide-neutral-200 border-y border-neutral-200">
        {data.products.map((p) => (
          <li key={p.id} className={`py-3 ${p.active ? "" : "text-neutral-500"}`}>
            <p className="font-medium">
              {p.name}
              {!p.active && <span className="ml-2 rounded bg-neutral-200 px-1.5 text-xs">Nonaktif</span>}
            </p>
            <p className="text-xs text-neutral-500">
              {p.category} · retensi {p.retentionMonths} bulan
            </p>
            <ProductForm product={p} defaultRetentionMonths={data.defaultRetentionMonths} />
          </li>
        ))}
      </ul>
    </section>
  );
}

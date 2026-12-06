import { requireAccess } from "@/lib/auth/session";

export default async function Page() {
  await requireAccess("/verifikasi");
  return (
    <section>
      <h1 className="text-xl font-semibold">Antrean verifikasi</h1>
      <p className="mt-2 text-sm text-neutral-600">Halaman ini menyusul di T10.</p>
    </section>
  );
}

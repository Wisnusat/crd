import { requireUser } from "@/lib/auth/session";

export default async function HomePage() {
  const user = await requireUser();
  return (
    <section>
      <h1 className="text-xl font-semibold">Beranda</h1>
      <p className="mt-2 text-sm text-neutral-600">Halo, {user.name}.</p>
      {/* Ringkasan referral per status menyusul di T08. */}
    </section>
  );
}

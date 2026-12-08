import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { listUsers } from "@/server/admin/service";
import { CreateUserForm } from "./create-user-form";
import { EditUser } from "./edit-user";
import { PageHeader } from "@/components/ui/page-header";

const EMPLOYMENT_LABEL = { ORGANIK: "Organik", NON_ORGANIK: "Non-organik" } as const;

export default async function Page() {
  const user = await requireAccess("/admin/user");
  const data = await listUsers(withUser, user.id);
  if (!data) notFound();
  const positions = data.positions.map((p) => ({ code: p.code, name: p.name }));

  return (
    <section className="max-w-4xl">
      <PageHeader
        title="Personel"
        description="Peran aplikasi mengikuti jabatan. Akun nonaktif tidak bisa login."
      />

      <CreateUserForm positions={positions} />

      <h2 className="mt-8 mb-3 text-sm font-semibold text-ink">
        Daftar personel <span className="font-normal text-muted">({data.users.length})</span>
      </h2>
      <ul className="divide-y divide-line rounded-lg border border-line bg-white shadow-card">
        {data.users.map((u) => (
          <li key={u.id} className={`px-4 py-3 ${u.active ? "" : "bg-canvas text-muted"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="font-medium">
                {u.name}
                {!u.active && (
                  <span className="ml-2 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600 ring-1 ring-neutral-300 ring-inset">
                    Nonaktif
                  </span>
                )}
              </p>
              <p className="font-mono text-xs text-muted">{u.staffCode}</p>
            </div>
            <p className="text-sm break-all text-ink">{u.email}</p>
            <p className="text-xs text-muted">
              {u.positionName} · {EMPLOYMENT_LABEL[u.employmentStatus]} ·{" "}
              {data.positions.find((p) => p.code === u.positionCode)?.roles.join(", ")}
            </p>
            <EditUser user={u} positions={positions} isSelf={u.id === user.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}

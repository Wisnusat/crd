import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { listUsers } from "@/server/admin/service";
import { CreateUserForm } from "./create-user-form";
import { EditUser } from "./edit-user";

const EMPLOYMENT_LABEL = { ORGANIK: "Organik", NON_ORGANIK: "Non-organik" } as const;

export default async function Page() {
  const user = await requireAccess("/admin/user");
  const data = await listUsers(withUser, user.id);
  if (!data) notFound();
  const positions = data.positions.map((p) => ({ code: p.code, name: p.name }));

  return (
    <section className="max-w-3xl">
      <h1 className="text-xl font-semibold">Personel</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Peran aplikasi mengikuti jabatan. Akun nonaktif tidak bisa login.
      </p>

      <CreateUserForm positions={positions} />

      <ul className="mt-6 divide-y divide-neutral-200 border-y border-neutral-200">
        {data.users.map((u) => (
          <li key={u.id} className={`py-3 ${u.active ? "" : "text-neutral-500"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="font-medium">
                {u.name}
                {!u.active && <span className="ml-2 rounded bg-neutral-200 px-1.5 text-xs">Nonaktif</span>}
              </p>
              <p className="text-xs text-neutral-500">{u.staffCode}</p>
            </div>
            <p className="text-sm break-all">{u.email}</p>
            <p className="text-xs text-neutral-500">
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

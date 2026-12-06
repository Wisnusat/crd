import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { AUDIT_LIMIT, listAuditLogs } from "@/server/admin/service";
import { formatDateTime } from "@/components/referral/format";
import { inputClass, labelClass, primaryButton } from "@/components/referral/ui";

function first(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== "" ? s : undefined;
}

/** Audit log for bbc and branch_manager. Filters travel as query params (GET form). */
export default async function Page({ searchParams }: PageProps<"/admin/audit">) {
  const user = await requireAccess("/admin/audit");
  const sp = await searchParams;
  const filter = {
    userId: first(sp.user),
    action: first(sp.aksi),
    from: first(sp.dari),
    to: first(sp.sampai),
  };
  const page = await listAuditLogs(withUser, user.id, filter);
  if (!page) notFound();

  return (
    <section className="max-w-4xl">
      <h1 className="text-xl font-semibold">Audit log</h1>

      <form method="get" className="mt-4 grid grid-cols-1 gap-3 rounded-md bg-neutral-50 p-3 sm:grid-cols-5">
        <label className="block">
          <span className={labelClass}>User</span>
          <select name="user" defaultValue={filter.userId ?? ""} className={inputClass}>
            <option value="">Semua</option>
            {page.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Aksi</span>
          <select name="aksi" defaultValue={filter.action ?? ""} className={inputClass}>
            <option value="">Semua</option>
            {page.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Dari tanggal</span>
          <input type="date" name="dari" defaultValue={filter.from} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Sampai tanggal</span>
          <input type="date" name="sampai" defaultValue={filter.to} className={inputClass} />
        </label>
        <div className="flex items-end">
          <button type="submit" className={`w-full ${primaryButton}`}>
            Terapkan
          </button>
        </div>
      </form>

      {page.truncated && (
        <p className="mt-3 text-sm text-neutral-600">
          Menampilkan {AUDIT_LIMIT} aksi terbaru. Persempit filter untuk melihat yang lebih lama.
        </p>
      )}

      {page.rows.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-600">Tidak ada aksi yang cocok.</p>
      ) : (
        <ul className="mt-4 divide-y divide-neutral-200 border-y border-neutral-200">
          {page.rows.map((r) => (
            <li key={r.id} className="py-2 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="font-medium">{r.action}</span>
                <span className="text-xs text-neutral-500">{formatDateTime(r.createdAt)}</span>
              </div>
              <p className="text-neutral-700">
                {r.userName ?? "Sistem"} · {r.entity}
                {r.entityId ? ` ${r.entityId}` : ""}
              </p>
              {r.details != null && (
                <pre className="mt-1 overflow-x-auto rounded bg-neutral-50 p-2 text-xs whitespace-pre-wrap break-all">
                  {JSON.stringify(r.details)}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

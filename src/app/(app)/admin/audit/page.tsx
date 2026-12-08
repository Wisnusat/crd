import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { requireAccess } from "@/lib/auth/session";
import { AUDIT_LIMIT, listAuditLogs } from "@/server/admin/service";
import { formatDateTime } from "@/components/referral/format";
import { inputClass, labelClass, primaryButton } from "@/components/referral/ui";
import { Filter, ScrollText } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";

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
    <section className="max-w-5xl">
      <PageHeader title="Audit log" description="Jejak setiap perubahan data dan status, hanya bisa ditambah." />

      <form
        method="get"
        className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-white p-4 shadow-card sm:grid-cols-5"
      >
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
            <Filter aria-hidden="true" className="size-4" />
            Terapkan
          </button>
        </div>
      </form>

      {page.truncated && (
        <div className="mt-4">
          <Alert tone="info">
            Menampilkan {AUDIT_LIMIT} aksi terbaru. Persempit filter untuk melihat yang lebih lama.
          </Alert>
        </div>
      )}

      {page.rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<ScrollText aria-hidden="true" className="size-5" />}
            title="Tidak ada aksi yang cocok"
            description="Ubah filter user, aksi, atau rentang tanggal."
          />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line bg-white shadow-card">
          {page.rows.map((r) => (
            <li key={r.id} className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-mono text-[13px] font-medium text-brand-800">{r.action}</span>
                <span className="text-xs text-muted tabular-nums">{formatDateTime(r.createdAt)}</span>
              </div>
              <p className="mt-0.5 text-ink">
                {r.userName ?? "Sistem"} · {r.entity}
                {r.entityId ? ` ${r.entityId}` : ""}
              </p>
              {r.details != null && (
                <details className="group mt-1.5">
                  <summary className="cursor-pointer text-xs font-medium text-brand-700 select-none hover:text-brand-900">
                    Detail
                  </summary>
                  <pre className="mt-1.5 overflow-x-auto rounded-md border border-line bg-canvas p-2 font-mono text-xs whitespace-pre-wrap break-all text-ink">
                    {JSON.stringify(r.details, null, 2)}
                  </pre>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

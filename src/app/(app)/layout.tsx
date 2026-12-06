import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { visibleNav } from "@/lib/auth/access";
import { signOutAction } from "@/server/actions/auth";

/**
 * Shell for every logged-in screen. Sidebar on desktop, bottom nav on mobile.
 * The menu only lists screens the user's roles may open (AC-02).
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const nav = visibleNav(user.roles);

  return (
    <div className="flex min-h-screen flex-1 flex-col md:flex-row">
      <aside className="hidden w-56 shrink-0 border-r border-neutral-200 p-4 md:block">
        <p className="font-semibold">BranchX</p>
        <p className="mt-1 text-xs text-neutral-500">
          {user.name} · {user.positionName}
        </p>
        <nav aria-label="Menu utama" className="mt-6 space-y-1">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded px-2 py-1.5 text-sm hover:bg-neutral-100"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <form action={signOutAction} className="mt-6">
          <button type="submit" className="text-sm text-neutral-600 underline">
            Keluar
          </button>
        </form>
      </aside>

      <header className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 md:hidden">
        <span className="font-semibold">BranchX</span>
        <form action={signOutAction}>
          <button type="submit" className="text-sm text-neutral-600 underline">
            Keluar
          </button>
        </form>
      </header>

      <main className="flex-1 px-4 py-6 pb-24 md:pb-6">{children}</main>

      <nav
        aria-label="Menu bawah"
        className="fixed inset-x-0 bottom-0 flex overflow-x-auto border-t border-neutral-200 bg-white md:hidden"
      >
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 px-3 py-3 text-xs whitespace-nowrap"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

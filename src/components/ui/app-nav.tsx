"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  ClipboardCheck,
  FilePlus2,
  Gift,
  House,
  ListChecks,
  Menu,
  Package,
  Scale,
  ScrollText,
  Settings,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { NavItem } from "@/lib/auth/access";

const ICON: Record<string, LucideIcon> = {
  "/": House,
  "/referral": ListChecks,
  "/referral/baru": FilePlus2,
  "/reward": Gift,
  "/verifikasi": ClipboardCheck,
  "/dashboard": BarChart3,
  "/reward/rekap": Trophy,
  "/sengketa": Scale,
  "/admin/user": Users,
  "/admin/produk": Package,
  "/admin/konfigurasi": Settings,
  "/admin/audit": ScrollText,
};

/** Daily work vs. branch oversight/admin. Grouping is presentation only; access.ts decides visibility. */
const WORK = new Set(["/", "/referral", "/referral/baru", "/reward", "/verifikasi"]);

/** The most specific nav href that contains the current path (so /referral/baru does not light up /referral). */
function activeHref(pathname: string, items: readonly NavItem[]): string | null {
  let best: string | null = null;
  for (const { href } of items) {
    const hit = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
    if (hit && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

function Icon({ href, className }: { href: string; className: string }) {
  const C = ICON[href] ?? ListChecks;
  return <C aria-hidden="true" className={className} />;
}

export function SidebarNav({ items }: { items: readonly NavItem[] }) {
  const active = activeHref(usePathname(), items);
  const groups = [
    { title: "Kerja", items: items.filter((i) => WORK.has(i.href)) },
    { title: "Cabang", items: items.filter((i) => !WORK.has(i.href)) },
  ].filter((g) => g.items.length > 0);

  return (
    <nav aria-label="Menu utama" className="space-y-6">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-3 text-[11px] font-semibold tracking-wider text-brand-100/70 uppercase">{g.title}</p>
          <ul className="mt-2 space-y-0.5">
            {g.items.map((item) => {
              const isActive = item.href === active;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                      isActive
                        ? "bg-brand-800 font-medium text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gold-500"
                        : "text-brand-100 hover:bg-brand-800/60 hover:text-white"
                    }`}
                  >
                    <Icon href={item.href} className="size-4 shrink-0" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

const MOBILE_PRIMARY = ["/", "/referral", "/referral/baru", "/reward"];

/** Bottom bar: four fixed destinations + "Lainnya" sheet for the rest. No sideways scrolling. */
export function MobileNav({ items }: { items: readonly NavItem[] }) {
  const active = activeHref(usePathname(), items);
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const primary = items.filter((i) => MOBILE_PRIMARY.includes(i.href));
  const rest = items.filter((i) => !MOBILE_PRIMARY.includes(i.href));
  const restActive = rest.some((i) => i.href === active);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const tab = (isActive: boolean) =>
    `flex flex-1 flex-col items-center gap-0.5 px-1 pt-2 pb-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-700 ${
      isActive ? "text-brand-800" : "text-muted hover:text-brand-800"
    }`;

  return (
    <>
      <nav
        aria-label="Menu bawah"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {primary.map((item) => {
          const isActive = item.href === active;
          return (
            <Link key={item.href} href={item.href} aria-current={isActive ? "page" : undefined} className={tab(isActive)}>
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full ${isActive ? "bg-brand-50" : ""}`}
              >
                <Icon href={item.href} className="size-5" />
              </span>
              <span className="text-center leading-tight">{item.label}</span>
            </Link>
          );
        })}
        {rest.length > 0 && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className={tab(restActive)}
          >
            <span className={`flex h-7 w-12 items-center justify-center rounded-full ${restActive ? "bg-brand-50" : ""}`}>
              <Menu aria-hidden="true" className="size-5" />
            </span>
            <span>Lainnya</span>
          </button>
        )}
      </nav>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu lainnya">
          <button
            type="button"
            aria-label="Tutup menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/50"
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-xl bg-white pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-overlay">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold text-ink">Menu lainnya</p>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup"
                className="flex size-11 items-center justify-center rounded-md text-muted hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <ul className="px-2 py-2">
              {rest.map((item) => {
                const isActive = item.href === active;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-3 rounded-md px-3 py-3 text-sm ${
                        isActive ? "bg-brand-50 font-medium text-brand-800" : "text-ink hover:bg-canvas"
                      }`}
                    >
                      <Icon href={item.href} className="size-5 text-brand-700" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

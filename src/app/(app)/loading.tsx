/**
 * Instant loading state for every logged-in screen.
 *
 * All screens are dynamic (per-user, RLS-scoped queries to Supabase), so
 * without this boundary a navigation waits for every database round trip
 * before anything changes. With it, the layout (sidebar) stays and this
 * skeleton shows immediately; <Link> prefetch also loads it ahead of time.
 */
export default function AppLoading() {
  return (
    <section aria-busy="true" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Memuat…</span>
      <div className="h-6 w-48 rounded bg-neutral-200" />
      <div className="mt-3 h-4 w-72 max-w-full rounded bg-neutral-100" />
      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-20 rounded-md border border-neutral-200 bg-neutral-50" />
        ))}
      </div>
      <div className="mt-6 space-y-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-10 rounded bg-neutral-100" />
        ))}
      </div>
    </section>
  );
}

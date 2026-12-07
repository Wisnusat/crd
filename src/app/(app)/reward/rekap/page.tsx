import Link from "next/link";
import { notFound } from "next/navigation";
import { withUser } from "@/db/client";
import { initials, parsePeriodParam, type LeagueCode, type Movement } from "@/domain/reward";
import { addMonths, periodOf } from "@/lib/dates";
import { requireAccess } from "@/lib/auth/session";
import { getLeaderboard, type LeaderboardEntry, type TeamEntry } from "@/server/reward/leaderboard";

const LEAGUE_STYLE: Record<LeagueCode, { badge: string; ring: string; icon: string }> = {
  PERUNGGU: { badge: "bg-orange-100 text-orange-800", ring: "ring-orange-300", icon: "🥉" },
  PERAK: { badge: "bg-slate-200 text-slate-800", ring: "ring-slate-300", icon: "🥈" },
  EMAS: { badge: "bg-amber-100 text-amber-800", ring: "ring-amber-400", icon: "🥇" },
  BERLIAN: { badge: "bg-cyan-100 text-cyan-800", ring: "ring-cyan-400", icon: "💎" },
};

/** Bubble colors cycle by rank so each row is easy to tell apart (Kahoot style). */
const AVATAR_COLORS = ["bg-rose-500", "bg-sky-500", "bg-amber-500", "bg-emerald-500", "bg-violet-500", "bg-fuchsia-500"];

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function monthLabel(period: string): string {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${period}T00:00:00Z`),
  );
}

const toParam = (period: string) => period.slice(0, 7);

function Avatar({ name, index, size = "md" }: { name: string; index: number; size?: "md" | "lg" }) {
  const dims = size === "lg" ? "h-16 w-16 text-xl" : "h-10 w-10 text-sm";
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${dims} ${AVATAR_COLORS[index % AVATAR_COLORS.length]}`}
    >
      {initials(name)}
    </span>
  );
}

function MovementTag({ m }: { m: Movement }) {
  switch (m.kind) {
    case "up":
      return <span className="text-xs font-bold text-emerald-600" title={`Naik ${m.by} peringkat`}>▲ {m.by}</span>;
    case "down":
      return <span className="text-xs font-bold text-rose-600" title={`Turun ${m.by} peringkat`}>▼ {m.by}</span>;
    case "new":
      return <span className="rounded bg-violet-100 px-1.5 text-[10px] font-bold text-violet-700">BARU</span>;
    case "same":
      return <span className="text-xs text-neutral-400" title="Peringkat tetap">–</span>;
  }
}

function Streak({ months }: { months: number }) {
  if (months < 2) return null;
  return (
    <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700" title={`${months} bulan berturut-turut dapat poin`}>
      🔥 {months}
    </span>
  );
}

const PODIUM = [
  { place: 2, height: "h-24", color: "bg-slate-300", text: "text-slate-700", delay: "[animation-delay:150ms]" },
  { place: 1, height: "h-36", color: "bg-amber-400", text: "text-amber-900", delay: "[animation-delay:0ms]" },
  { place: 3, height: "h-16", color: "bg-orange-300", text: "text-orange-900", delay: "[animation-delay:300ms]" },
] as const;

function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  const scorers = entries.filter((e) => e.points > 0);
  if (scorers.length === 0) {
    return (
      <p className="py-10 text-center text-white/80">
        Belum ada poin di periode ini. Siapa yang jadi juara pertama? 🚀
      </p>
    );
  }
  return (
    <div className="flex items-end justify-center gap-2 pt-6 sm:gap-4">
      {PODIUM.map((slot) => {
        const idx = slot.place - 1;
        const e = scorers[idx];
        return (
          <div key={slot.place} className={`flex w-28 flex-col items-center sm:w-36 bx-rise ${slot.delay}`}>
            {e ? (
              <>
                {slot.place === 1 && <span className="bx-bounce text-3xl" aria-hidden>👑</span>}
                <Avatar name={e.name} index={idx} size="lg" />
                <p className="mt-2 w-full truncate text-center text-sm font-bold text-white">{e.name}</p>
                <p className="text-xs text-white/70">{e.positionName}</p>
                <p className="mt-1 text-lg font-black text-white tabular-nums">{e.points} poin</p>
              </>
            ) : (
              <p className="text-xs text-white/50">—</p>
            )}
            <div
              className={`mt-2 flex w-full items-start justify-center rounded-t-lg pt-2 text-3xl font-black shadow-inner ${slot.height} ${slot.color} ${slot.text}`}
            >
              {slot.place}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LeagueBar({ e }: { e: LeaderboardEntry }) {
  const style = LEAGUE_STYLE[e.league.code];
  return (
    <div className="mt-1 flex items-center gap-2">
      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${style.badge}`}>
        {style.icon} {e.league.label}
      </span>
      {e.league.next ? (
        <span className="flex flex-1 items-center gap-2">
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-200" role="progressbar" aria-valuenow={e.league.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Menuju liga ${e.league.next.label}`}>
            <span className="bx-grow block h-full rounded-full bg-emerald-500" style={{ width: `${e.league.percent}%` }} />
          </span>
          <span className="hidden text-[11px] text-neutral-500 sm:inline">
            {e.league.next.pointsNeeded} lagi ke {e.league.next.label}
          </span>
        </span>
      ) : (
        <span className="text-[11px] font-medium text-cyan-700">Liga tertinggi!</span>
      )}
    </div>
  );
}

function Ranking({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol className="mt-3 space-y-2">
      {entries.map((e, i) => {
        const top = e.points > 0 && e.rank <= 3;
        return (
          <li
            key={e.userId}
            className={`bx-slide flex items-center gap-3 rounded-xl border-2 bg-white px-3 py-2.5 ${top ? "border-amber-300" : "border-neutral-200"} ${e.points <= 0 ? "opacity-60" : ""}`}
            style={{ animationDelay: `${Math.min(i, 20) * 40}ms` }}
          >
            <span className="w-7 text-center text-lg font-black text-neutral-500 tabular-nums">{e.rank}</span>
            <Avatar name={e.name} index={i} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2">
                <span className="truncate font-bold">{e.name}</span>
                <MovementTag m={e.movement} />
                <Streak months={e.streak} />
              </p>
              <p className="truncate text-xs text-neutral-500">
                {e.positionName} · {e.verified} referral terverifikasi
              </p>
              <LeagueBar e={e} />
            </div>
            <span className="shrink-0 text-right">
              <span className="block text-xl font-black tabular-nums">{e.points}</span>
              <span className="text-[10px] font-bold text-neutral-400 uppercase">poin</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function TeamBattle({ teams }: { teams: TeamEntry[] }) {
  const max = Math.max(1, ...teams.map((t) => t.points));
  const colors = ["bg-rose-500", "bg-sky-500", "bg-amber-500", "bg-emerald-500"];
  return (
    <ul className="mt-3 space-y-3">
      {teams.map((t, i) => (
        <li key={t.positionCode}>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-bold">
              {i === 0 && t.points > 0 ? "🏆 " : ""}
              {t.positionName}
            </span>
            <span className="tabular-nums">
              <span className="font-black">{t.points}</span>
              <span className="text-xs text-neutral-500"> · {t.members} org · rata-rata {t.average}</span>
            </span>
          </div>
          <div className="mt-1 h-4 overflow-hidden rounded-full bg-neutral-100">
            <div
              className={`bx-grow h-full rounded-full ${colors[i % colors.length]}`}
              style={{ width: `${Math.max(0, (t.points / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
      <dt className="text-xs font-medium text-white/70">{label}</dt>
      <dd className="mt-1 text-2xl font-black text-white tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-white/80">{hint}</dd>}
    </div>
  );
}

export default async function RewardLeaderboardPage({ searchParams }: PageProps<"/reward/rekap">) {
  const user = await requireAccess("/reward/rekap");
  const sp = await searchParams;
  const currentPeriod = periodOf(new Date());
  const requested = parsePeriodParam(first(sp.periode));
  const period = requested && requested <= currentPeriod ? requested : currentPeriod;

  const lb = await getLeaderboard(withUser, user.id, period);
  if (!lb) notFound();

  const { branch } = lb;
  const delta = branch.points - branch.previousPoints;
  const conversion = branch.leads > 0 ? Math.round((branch.verified / branch.leads) * 100) : 0;
  const nextPeriod = addMonths(period, 1);

  return (
    <section className="mx-auto max-w-5xl">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-violet-700 via-fuchsia-600 to-rose-500 p-4 shadow-lg sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold tracking-widest text-white/70 uppercase">Papan peringkat</p>
            <h1 className="text-2xl font-black text-white sm:text-3xl">Performa {monthLabel(period)}</h1>
          </div>
          <nav aria-label="Pilih periode" className="flex items-center gap-1">
            <Link
              href={`/reward/rekap?periode=${toParam(lb.previousPeriod)}`}
              className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-bold text-white hover:bg-white/30"
            >
              ‹ Sebelumnya
            </Link>
            {period < currentPeriod && (
              <Link
                href={`/reward/rekap?periode=${toParam(nextPeriod)}`}
                className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-bold text-white hover:bg-white/30"
              >
                Berikutnya ›
              </Link>
            )}
          </nav>
        </div>

        <Podium entries={lb.entries} />

        <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label="Total poin cabang"
            value={branch.points}
            hint={
              delta === 0 ? "sama dgn bulan lalu" : delta > 0 ? `▲ ${delta} dari bulan lalu` : `▼ ${-delta} dari bulan lalu`
            }
          />
          <Stat label="Referral terverifikasi" value={branch.verified} hint={`${branch.cancelled} batal`} />
          <Stat label="Lead baru" value={branch.leads} hint={`konversi ${conversion}%`} />
          <Stat
            label="Personel aktif menyumbang"
            value={`${branch.contributors}/${branch.activeStaff}`}
            hint={
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/20">
                <span
                  className="bx-grow block h-full rounded-full bg-lime-300"
                  style={{ width: `${branch.activeStaff ? (branch.contributors / branch.activeStaff) * 100 : 0}%` }}
                />
              </span>
            }
          />
        </dl>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section>
          <h2 className="text-lg font-black">Peringkat personel</h2>
          <p className="text-xs text-neutral-500">
            Poin = hak reward bulan ini dikurangi clawback. Liga: Perunggu 0 · Perak 20 · Emas 50 · Berlian 100 poin.
          </p>
          <Ranking entries={lb.entries} />
        </section>

        <aside className="space-y-6">
          <section className="rounded-2xl border-2 border-neutral-200 p-4">
            <h2 className="text-lg font-black">Adu tim per jabatan</h2>
            <TeamBattle teams={lb.teams} />
          </section>
          <section className="rounded-2xl border-2 border-neutral-200 p-4">
            <h2 className="text-lg font-black">Produk penyumbang poin</h2>
            {lb.products.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-500">Belum ada.</p>
            ) : (
              <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                {lb.products.map((p) => (
                  <li key={p.productId} className="flex justify-between py-1.5">
                    <span className="font-medium">{p.productName}</span>
                    <span className="tabular-nums">
                      <span className="font-black">{p.points}</span>
                      <span className="text-xs text-neutral-500"> poin · {p.verified} ref</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}

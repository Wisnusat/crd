# AGENTS.md — BranchX

Instructions for any AI coding agent working in this repository. Read this file and
`docs/TECH_SPEC.md` before every task. If `docs/PRD.md` and `docs/TECH_SPEC.md`
disagree, `docs/TECH_SPEC.md` wins.

## What this project is

BranchX is an internal web app for one bank branch (KCP Jakarta Taman Ismail Marzuki).
It records product referrals from all 23 branch staff, verifies them inside the branch
(maker–checker), and calculates reward points. Scope is **referral + reward only**.

## How to work

1. Work on **exactly one task** (T01–T13 in `docs/TECH_SPEC.md`) per session.
2. Before coding, restate the task's "done when" criteria in one short list.
3. When the task is done, **stop** and report:
   - files created or changed,
   - tests added and their result,
   - decisions you made that the spec did not cover,
   - anything left unfinished.
4. At checkpoint tasks (T03, T07, T09, T13) stop and wait for human review.
   Do not start the next task on your own.
5. If the spec is ambiguous, pick the most restrictive / safest option, note it in your
   report, and continue. Do not invent new features.

## Hard rules

- **No real data.** Never add real customer data, real staff names, account numbers,
  or files from the bank (e.g. `*.xlsx` dashboards) to the repo, seed, tests, or fixtures.
  Dummy phone numbers start with `0800`, dummy account numbers with `999`.
- **No external calls** except Supabase. No third-party APIs, analytics, telemetry or
  CDNs at runtime. The only cloud service is Supabase: Postgres (via its pooler) and a
  private Storage bucket, both reached from the server only. The Supabase Data API
  and Supabase Auth are not used. Tests run on local Postgres in Docker.
- **Out of scope:** KPI analysis, dashboard reconciliation, integration with core banking
  or head-office systems, payments. Do not build them.
- **Secrets** come from `.env` only. Never hard-code passwords, keys, or connection strings.
- **No new dependency** without stating why in the task report.

## Security rules (non-negotiable)

- All business-data queries go through `withUser(userId, fn)` in `src/db/client.ts`,
  which opens a transaction and runs `SET LOCAL app.user_id = '<id>'` first.
- The app connects as a non-superuser Postgres role **without BYPASSRLS**.
  Every business table has `ENABLE` and `FORCE ROW LEVEL SECURITY` with policies
  for SELECT, INSERT, UPDATE, and DELETE.
- User identity always comes from the server-side session, never from form input,
  URL params, or headers sent by the client.
- Status transitions are allowed **only** as listed in the state machine table
  (T1–T9). Anything else returns 409. Permission failures return 403.
- Nobody may verify a referral where they are the referrer or the processor.
  Enforce this on the server and test it with a direct request, not only through the UI.
- `reward_ledger` and `audit_logs` are insert-only for the app role.
- Every status change writes `referral_status_logs` and `audit_logs` in the same
  transaction as the change.
- File uploads: check type by magic bytes, max 5 MB, max 3 files per referral,
  random file names, stored outside `public/`, served only through an
  access-checked route.
- Mask account numbers, CIF, and phone numbers in all list views (`••••1234`).
- Error messages shown to users must not leak SQL, stack traces, or internal IDs.

## Testing rules

- Business rules live in `src/domain/` as pure functions with unit tests in `tests/domain/`.
- Every cell of the access matrix has a test in `tests/access/` that runs against a real
  Postgres database (not mocks).
- Acceptance criteria AC-01 … AC-20 must each map to at least one test, named with
  the AC id (e.g. `it("AC-12: processor cannot verify own referral")`).
- A task is not done until `npm run lint`, `npm run typecheck`, and `npm test` pass.

## Stack and conventions

- Next.js (App Router) + TypeScript strict, Postgres on Supabase (Docker Compose for tests), Drizzle ORM,
  Better Auth (email + password), Zod, Tailwind + shadcn/ui, react-hook-form, Vitest.
- DB names snake_case, TS camelCase. Referral status is a Postgres enum:
  `LEAD, DIPROSES, BOOKED, REVISI, TERVERIFIKASI, BATAL`.
- UI text in Bahasa Indonesia; code, identifiers, and commit messages in English.
- Small commits per task, Conventional Commits format.
- Timezone `Asia/Jakarta` for all dates and reward periods.

## Commands

```bash
docker compose up -d      # start local Postgres (tests only)
npm run db:migrate        # apply migrations incl. RLS to Supabase, create bucket
npm run db:seed           # load dummy data
npm run dev               # http://localhost:3000
npm test                  # Vitest
npm run lint && npm run typecheck
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

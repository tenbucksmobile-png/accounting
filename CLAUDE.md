# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

**Tenbucks Accounting** — a private, SA-compliant accounting web app with two areas:

| Area | Entity in the database | What it covers |
|---|---|---|
| **tenbucks-mobile** | `tenbucks-mobile (Pty) Ltd` (company, IT14 / IRP6) | The app company's books: bank, expense claims, month-end closes, management reports, company tax |
| **Wealth Builder** | `Wealth Builder` (personal, ITR12) | Maria's personal investments, each on its own tab: EasyEquities, Loan to Marius, Property — Stand, Crypto (Binance) |

Maria J. Bonthuys is the sole shareholder and director of tenbucks-mobile and owns all the investments. **Keep personal details (ID numbers, loan terms, family information) out of this file — the GitHub repo is public.** They belong in Supabase.

The Bonthuys Family Trust and Bonthuys Developments were never formed and were **removed** in Nov 2026 (migration 007). A trust may be set up later, once tenbucks-mobile earns revenue — start that from scratch; git history before commit `d1472b1` has the old trust design.

This is a **completely separate project from fizzog-mobile**. No shared code, no shared Supabase project.

---

## Commands

```bash
npm install
npm run dev           # localhost:3000 — needs SITE_PASSWORD, COOKIE_SECRET and SUPABASE_SERVICE_ROLE_KEY in .env.local
npm run build         # production build + type check (no separate lint/test step)
vercel --prod --yes   # deploy to production — the ONLY way production updates (see Deployment)
```

There is no ESLint config and no test suite. `npm run build` is the only correctness gate.

Run migrations in **Supabase SQL Editor** (never via CLI — apply each file manually in order):
```
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_phase2_ledger_assets.sql
supabase/migrations/003_phase3_tax_engine.sql
supabase/migrations/004_trust_phase5.sql            (historical — tables dropped by 007)
supabase/migrations/005_structure_correction.sql
supabase/migrations/006_refocus_tenbucks.sql
supabase/migrations/007_remove_trust_and_developments.sql   ← deletes Trust + Developments, drops trust/S7C tables, renames the personal entity to "Wealth Builder" (safe to re-run)
supabase/migrations/008_loans.sql                          ← loans + loan_repayments (terms entered as data, not in repo)
supabase/migrations/009_lock_down_rls.sql                  ← RLS deny-all for anon; run only after deploying with SUPABASE_SERVICE_ROLE_KEY
supabase/migrations/010_provisional_tax_submission.sql     ← provisional_tax.submitted_date + submission_reference; removes pre-incorporation 2025/26 rows
supabase/migrations/011_tax_assessments.sql                ← SARS ITR14 assessments per year (feeds the IRP6 basic amount)
```

### tenbucks-mobile books (Mar–Nov 2026)

`Accounts/post-restated-mar-nov-2026.sql` is **generated** by `tools/gen_books.py` (with `tools/sql_header.sql`) from the FNB statements and `statements/marius-expense-claims-draft.csv` (git-ignored, private). The generator also writes the `Accounts/Month-End-Close-*-2026.html` files (March–November) and asserts that bank = FNB at every month-end and the trial balance balances. Regenerate with `python tools/gen_books.py .` — never hand-edit the SQL. Re-running the SQL **deletes and reposts every tenbucks-mobile entry dated 1 Mar – 30 Nov 2026**; record anything after November in the app.

To add a month: append that month's claims to the CSV (receipts are in the bonti27 mailbox, label "tenbucks"), then in `gen_books.py` add the month to `MONTHS`, its FNB statement to `FNB` (and `LAST_DAY`), and the bank items (EQ-, RB-, REF-, fees). November 2026 was posted to the live database through the service-role REST API (the same entries the script contains).

**Accounting treatment (owner decisions, 29 Nov 2026):**
- Every R9,800 payment into tenbucks-mobile is an **owner capital contribution by Maria (3010)**, not revenue — the bank narratives ("Licensefee_Ic…", "Rental…") are wrong. INV-2026-001/002/003 are cancelled.
- Company costs Marius pays personally (Claude, Expo, Kling, Hetzner, Domains.co.za, Apple/Google developer fees, refurbishment labour…) are **expense claims**: Dr expense / Cr **2010 Expense Claims Payable**.
- The R3,500 transfers to Marius are **reimbursements** (Dr 2010 / Cr 1000), **not consulting fees**.
- Post by **explicit account code**, never by `ILIKE` name matching (the old scripts picked the wrong accounts that way). The three old `post-*.sql` scripts are marked SUPERSEDED.

Reference prefixes: `EQ-` contribution · `EC-` expense claim · `RB-` reimbursement · `BF-` bank fees · `ADV-` advertising · `REF-` refurbishment · `CLOSE-` month-end close.

---

## Stack

- **Next.js 16.2.7** (App Router, TypeScript, Turbopack, React 19)
- **Supabase** — PostgreSQL + RLS via `@supabase/ssr`. Project ref: `wrzfgvxcnuyyzvwijqzb`. Free-tier projects pause after inactivity — restore from the Supabase dashboard if the domain stops resolving.
- **Shadcn UI v4** — uses `@base-ui/react` (NOT Radix). **`asChild` prop does not exist** on Button. Use styled `<Link>` instead: `<Link className="inline-flex items-center ... bg-primary ...">`
- **Tailwind CSS v4**
- **Vercel** — https://tenbucks-accounting.vercel.app

### Critical: Select `onValueChange` type

Shadcn v4 `Select.onValueChange` signature is `(value: string | null) => void`. Always write:
```tsx
onValueChange={(v: string | null) => setState(v ?? 'fallback')}
```

---

## Architecture

### Data access — server only

**The browser never talks to Supabase.** Since migration 009 the database denies the public (anon) key completely (RLS on, no policies, privileges revoked), and the app uses the **service role key** server-side only:
- `src/lib/supabase/admin.ts` — `adminClient()`; service role, throws if imported in the browser. Env: `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) + `SUPABASE_SERVICE_ROLE_KEY` (**never** prefix it `NEXT_PUBLIC_`).
- `src/lib/supabase/server.ts` — `createClient()` for server components; calls `connection()` so financial pages always render per request (never prerendered at build).
- `src/app/actions.ts` — **all writes** (and the few client-side reads) as server actions. Each checks the session cookie (`assertAuthed` in `src/lib/auth.ts`), validates input, and returns `{ ok, data } | { ok: false, error }`. Add a specific, validated action for each new kind of write — never a generic "run this query" action.

**Verifying data from the command line:** the anon key is refused (`42501 permission denied`) since migration 009 — use `SUPABASE_SERVICE_ROLE_KEY` from `.env.local` against the REST API, and never print it.

Pages are async server components that read via `createClient()` and pass props down. Dialogs and forms live in `'use client'` files beside the page and call the server actions, then `router.refresh()`.

### Navigation

`src/components/nav-sidebar.tsx` has two groups, one per area above. Tabs not built yet are marked `soon: true` (EasyEquities, Loan to Marius, Property — Stand, Crypto).

| Route | Purpose |
|---|---|
| `/dashboard` | tenbucks-mobile overview: bank, YTD result, owner equity, expense-claims balance, monthly P&L, spend by category |
| `/dashboard/transactions` | Double-entry journal + new entry form |
| `/dashboard/expense-claims` | Marius's claims and reimbursements, running balance; add claim / record reimbursement |
| `/dashboard/import` | Bank CSV import (FNB/ABSA/Nedbank/Standard Bank) |
| `/dashboard/accounts` | Chart of accounts |
| `/dashboard/management-reports` | IFRS income statement, balance sheet, cash flow (HTML via `/api/reports/management`) |
| `/dashboard/reports` | Tax — tenbucks-mobile only: ITR14 computation, s20 assessed loss, full-year projection, IRP6 tracker (records **submission** separately from payment, so nil returns show as done) |
| `/api/reports/irp6?year=2027&period=1` | Printable IRP6 working paper from the ledger: P1 uses books to the end of month 6 (31 Aug), P2 the books to date; nil estimate when a loss is projected; director sign-off block |
| `/dashboard/assets` | Asset register (property, shares, CGT base cost) — to be split into the Wealth Builder tabs |
| `/dashboard/entities` | Entity list (not in the menu) |

### Ledger helpers (`src/lib/tenbucks.ts`)

`loadCompanyLedger`, `balance`, `monthlyPL`, `expensesByAccount`, `CLAIM_ACCOUNTS`, and `companyTax(entries, start, end, cit, adjustments, cutoff?)` — the single source for the ITR14 computation and straight-line projection used by both the Tax page and the IRP6 working paper. P&L figures **exclude `CLOSE-` entries**, because month-end closes zero income/expense accounts into 3100 Retained Earnings.

### Type system

`src/types/database.ts` contains all hand-written TypeScript interfaces (`Entity`, `Account`, `JournalEntry`, `Asset`, etc.). The `Database` export at the bottom is a stub — the typed Supabase client is **not** wired up. Server components therefore use `as any` when reading Supabase query results; this is intentional and expected.

### Authentication

Password gate via `src/middleware.ts` — runs on every request, checks an HttpOnly signed cookie (`tenbucks-auth`). Login at `/login`, logout via `GET /api/auth/logout`. Two Vercel env vars required: `SITE_PASSWORD` and `COOKIE_SECRET`; if either is missing the middleware **fails closed** (redirects everything to `/login`). Cookie is valid for 30 days. Changing either env var + redeploying invalidates all sessions.

### Accounts folder

`Accounts/` contains documents and SQL scripts — **not** application code:
- Month-end closes: `Month-End-Close-{Month}-2026.html` (generated) — open in Chrome → Print → Save as PDF
- `post-restated-mar-nov-2026.sql` (generated) — the current posting script
- `INV-2026-00x-*.html` — cancelled invoices, kept for the record

---

## Database Schema

### Core (001–003)
| Table | Purpose |
|---|---|
| `entities` | tenbucks-mobile (company) and Wealth Builder (personal). |
| `accounts` | Chart of accounts per entity. tenbucks-mobile key codes: 1000 Bank · 2010 Expense Claims Payable · 3000 Share Capital · 3010 Owner Capital Contributions · 3100 Retained Earnings · 5000 Bank Charges · 5050 Advertising · 5060 Software, AI & Dev Tools · 5070 Hosting & Domains · 5080 Developer Accounts & App Store Fees · 5090 Company Formation · 5410 Office Refurbishment. |
| `journal_entries` / `journal_lines` | Double-entry journal. CHECK: debit > 0 OR credit > 0, not both. |
| `assets`, `asset_property_details`, `asset_improvements`, `asset_share_lots` | Asset register — Maria's stand and EasyEquities. The EasyEquities lot is a placeholder until real lots are imported. |
| `tax_rates` | SA brackets + CIT rate by tax year (2025–2027 seeded). |
| `provisional_tax` | IRP6 P1/P2 for tenbucks-mobile. |
| `income_adjustments` | Manual tax add-backs/deductions per entity per year. |

The trust tables (`trust_*`) and Section 7C tables (`section7c_*`, `official_rates`) were **dropped** by migration 007.

---

## Key Business Rules (SA Tax)

- **SA tax year**: 1 March – end of February. "Tax year 2027" = 1 Mar 2026 – 28 Feb 2027.
- **CIT**: 27% flat on company taxable income. Assessed losses carry forward (s20) while the company keeps trading.
- **IRP6**: a company is a provisional taxpayer even with a loss — P1 (end of month 6, 31 Aug) and P2 (year end) must be submitted, with nil estimates if no tax is due.
  - **Basic amount**: taxable income per the latest preceding assessment issued ≥14 days before the IRP6 due date; +8% per year if that assessment is more than one year old; nil if none or an assessed loss.
  - **Underestimation penalty test** (on the P2 estimate of taxable income): actual ≤ R1m → estimate ≥ 90% of actual **or** ≥ basic amount; actual > R1m → estimate ≥ 80% of actual.
  - All of this lives in `src/lib/provisional.ts` (`dueDates`, `basicAmount`, `penaltyTest`, `selectableTaxYears`); `src/lib/provisional-db.ts` creates each year's P1/P2 rows on demand (`ensureProvisionalRows`) and loads assessments.
- **CGT inclusion**: 40% individual, 80% company. Annual exclusion R40,000 for individuals.
- **Interest income** (e.g. Maria's loan to Marius) is taxable in the lender's ITR12, after the annual interest exemption.
- **Donations tax**: 20% above the R100,000 annual exemption per donor.
- **DWT**: 20% on dividends declared by a company.

### Tax library (`src/lib/tax.ts`)

`calcIndividualTax`, `marginalRate`, `calcCGT`, `taxYearRange(year)` (handles 29 Feb), `currentTaxYear()`, `fmtZAR(n, decimals)`, `annualise`.

---

## Deployment

- **Live URL**: https://tenbucks-accounting.vercel.app
- **GitHub**: https://github.com/tenbucksmobile-png/accounting — **public**
- **Vercel project**: tenbucksmobile-8550s-projects/tenbucks-accounting (deploy with the tenbucksmobile Vercel account)
- Env vars in Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Sensitive), `SITE_PASSWORD`, `COOKIE_SECRET`. `NEXT_PUBLIC_SUPABASE_ANON_KEY` is no longer used.
- **The Vercel ↔ GitHub integration is disconnected** (found Nov 2026: production was a 180-day-old build despite pushes). `git push` only saves code; deploy with `vercel --prod --yes` while logged in to the **tenbucksmobile** Vercel account (`vercel whoami` → `tenbucksmobile-8550`). Reconnect under Vercel → Settings → Git to restore auto-deploy.
- After deploying, check `/dashboard` and `/dashboard/loan` return `307 → /login` when signed out.
- **Supabase keep-alive:** `vercel.json` schedules four daily Vercel crons (00:00, 06:00, 12:00, 18:00 UTC; free on Hobby, where each entry may run once a day) to `/api/keepalive`, which reads one id from each of `entities`, `accounts` and `journal_entries` so the free-tier project isn't paused for low activity (one query a day still drew a Supabase warning, Dec 2026). The route is exempt from the password gate, needs no secret and returns only `{ ok, at }`. Changes take effect only once deployed, it reduces the risk of a pause but can't guarantee against one, and it can't wake a project that's already paused.
- `statements/` (bank statements, expense-claim data) is git-ignored — never commit it

---

## Roadmap

| Area | Status |
|---|---|
| tenbucks-mobile: ledger, overview, expense claims, tax, management reports | ✅ Done |
| tenbucks-mobile: in-app month-end close (replace generated HTML) | Next |
| Wealth Builder — Property (Stand) tab | Next |
| Wealth Builder — Loan to Marius tab (simple interest, actual/365, repayments → interest first; `src/lib/loans.ts`, migration 008) | ✅ Done |
| Wealth Builder — Crypto tab | Needs current Binance holdings |
| Wealth Builder — EasyEquities tab | Waiting for EasyEquities to come back online |
| Security: server-only data access, RLS deny-all for anon (migration 009) | ✅ Done |
| IRP6 2026/27: P1 (due 31 Aug 2026, overdue) and P2 (due 28 Feb 2027) — nil returns, submitted by the director on eFiling | Pending |
| Provisional tax for future years: rows created per year, dynamic year list, basic amount from recorded assessments, R1m/90%/80% penalty test | ✅ Done |
| SARS year-end pack (AFS, tax computation, director's resolution) | Before Feb 2028 ITR14 deadline |

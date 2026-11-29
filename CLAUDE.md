# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

**Tenbucks Accounting** — a private SA-compliant accounting web application for the Bonthuys family structure.

### The People
- **Maria J. Bonthuys** — founder of the trust, director and 100% owner of tenbucks-mobile (Pty) Ltd, personal owner of the vacant land and EasyEquities portfolio (pending transfer to trust)
- **Marius Bonthuys** — Maria's son, trustee (not the founder), earns R65k/month from personal employment, R10m life policy pending cession to trust
- **Dajahn Nume Bonthuys** — primary beneficiary (adult, Marius's son), no Section 7(3) attribution
- **Shone Riani Bonthuys** — primary beneficiary (minor, Marius's daughter), Section 7(3) applies while under 18 — distributions taxed at Marius's marginal rate

### The Entities
| Entity | Type | Owner | Status |
|---|---|---|---|
| Bonthuys Family Trust | trust | — | **Not yet registered** — pending Letters of Authority, Master of the High Court |
| tenbucks-mobile (Pty) Ltd | company | Maria J. Bonthuys | Active — to be transferred to trust post-registration |
| Maria J. Bonthuys (Personal) | personal | — | Pre-transfer asset tracking only |
| Bonthuys Developments (Pty) Ltd | company | Future: trust | **Not yet incorporated** — buy-renovate-sell division |

### The Strategy
The trust is the long-term holding structure. It does not accumulate cash — it acts as:
1. **A balance sheet** for capital assets (property, shares, company stakes) held indefinitely with no tax while held
2. **A conduit** for income — all rental income, management fees, dividends must be distributed to beneficiaries before 28 February each year to avoid the 45% trust flat rate

**Future property purchases (rental apartments) go directly into the trust** — never into tenbucks-mobile or Bonthuys Developments. The property trading/renovation business stays in Bonthuys Developments. These two must never mix (SARS mixed-intention test).

This is a **completely separate project from fizzog-mobile**. No shared code, no shared Supabase project.

---

## Commands

```bash
npm install
npm run dev           # localhost:3000
npm run build         # production build + type check (no separate lint/test step)
vercel --prod --yes   # deploy to production
```

There is no ESLint config and no test suite. `npm run build` is the only correctness gate.

Run migrations in **Supabase SQL Editor** (never via CLI — apply each file manually in order):
```
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_phase2_ledger_assets.sql
supabase/migrations/003_phase3_tax_engine.sql
supabase/migrations/004_trust_phase5.sql
supabase/migrations/005_structure_correction.sql   ← run this to apply the corrected ownership structure
supabase/migrations/006_refocus_tenbucks.sql      ← deactivates Trust + Bonthuys Developments (trust deferred)
```

Run the accounting SQL script in **Supabase SQL Editor** (it replaces all earlier posting scripts):
```
Accounts/post-restated-mar-oct-2026.sql   ← full restatement, 13 Mar – 31 Oct 2026, reconciles to FNB R50,759.26
```
**Accounting treatment (owner decisions, 29 Nov 2026):** every R9,800 payment into tenbucks-mobile is an **owner capital contribution by Maria J. Bonthuys (3010)**, not revenue — regardless of the bank narrative ("Licensefee_Ic…", "Rental…" are wrong). Maria owns and controls the company. Company costs that Marius pays personally (Claude, Expo, Kling, Hetzner, Domains.co.za, Apple/Google developer fees, etc.) are booked as monthly **expense claims** (`EC-YYYY-MM`: Dr expense / Cr 2010 Expense Claims Payable); the R3,500 payments to Marius are **reimbursements** (`RB-…`: Dr 2010 / Cr Bank), **not consulting fees**. INV-2026-001/002/003 are cancelled. The SQL and month-end closes are generated from one data set (FNB statements + `statements/marius-expense-claims-draft.csv`, git-ignored). The three older `post-*.sql` scripts are marked SUPERSEDED — do not run. Post by explicit account code, never by `ILIKE` name match (the old scripts' pattern matching picked 4000 Fizzog revenue and 5800 Management Fees by mistake).

---

## Stack

- **Next.js 16.2.7** (App Router, TypeScript, Turbopack, React 19)
- **Supabase** — PostgreSQL + RLS via `@supabase/ssr`. Project ref: `wrzfgvxcnuyyzvwijqzb`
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

### Server vs. client component pattern

All dashboard `page.tsx` files are **async server components** that fetch data using `@/lib/supabase/server` (`createClient` from SSR package, uses cookies). They pass data down as props to client components.

Interactive mutations (buttons that open dialogs, forms that write to Supabase) live in separate `'use client'` files alongside the server page — e.g., `add-payment-button.tsx`, `add-loan-button.tsx`, `add-share-lot-button.tsx`. These call `@/lib/supabase/client` (browser client) directly — **there are no API routes**. All Supabase access goes either through the server client (SSR reads) or the browser client (client-component writes) using the anon key + RLS.

After a mutation, client components call `router.refresh()` to re-run the server component and show updated data.

### Type system

`src/types/database.ts` contains all hand-written TypeScript interfaces (`Entity`, `Account`, `JournalEntry`, `Asset`, etc.). The `Database` export at the bottom is a stub (`Record<string, never>`) — the typed Supabase client is **not** wired up. Server components therefore use `as any` when reading Supabase query results; this is intentional and expected.

### Authentication (Phase 6)

Password gate via `src/middleware.ts` — runs on every request, checks an HttpOnly signed cookie (`tenbucks-auth`). Login at `/login`, logout via `GET /api/auth/logout`. Two Vercel env vars required: `SITE_PASSWORD` and `COOKIE_SECRET`. Cookie is valid for 30 days. Changing either env var + redeploying invalidates all existing sessions.

### Accounts folder

`Accounts/` contains client-facing documents and Supabase SQL scripts — **not** application code. Files stored here:
- Invoices: `INV-YYYY-NNN-Client-Month.html` — open in Chrome → Print → Save as PDF to send
- Month-end close statements: `Month-End-Close-MMM-YYYY.html` — IFRS closing summaries with signature blocks
- SQL scripts: `post-*.sql` — run in Supabase SQL Editor to post journal entries

Invoice numbering convention: `INV-{year}-{sequence}` (e.g. `INV-2026-001`). Consulting fees: `CF-{year}-{sequence}`. Bank fees: `BF-{year}-{month}`. Closing entries: `CLOSE-{year}-{month}`.

### File layout

```
src/
├── app/
│   ├── dashboard/
│   │   ├── layout.tsx             — Sidebar + main layout shell
│   │   ├── page.tsx               — Dashboard: S7C exposure + entity summary
│   │   ├── entities/              — Entity list + [id] detail with chart of accounts
│   │   ├── accounts/              — Full chart of accounts (all entities)
│   │   ├── loans/                 — Section 7C loan tracker + annual exemption + write-down plan
│   │   ├── assets/                — Asset register (property, shares, CGT base cost) + [id] detail
│   │   ├── transactions/          — Double-entry journal ledger + new entry form
│   │   ├── import/                — Bank CSV import (FNB/ABSA/Nedbank/Standard Bank) — client component
│   │   ├── reports/               — Tax engine: IT14, IT12T, IRP6, CGT, what-if
│   │   └── trust/                 — Trust structure, beneficiary tax planner, distribution resolutions, life insurance
│   └── page.tsx                   — Redirects to /dashboard
├── components/
│   ├── nav-sidebar.tsx            — Sidebar navigation
│   └── ui/                        — Shadcn components
├── lib/
│   ├── supabase/client.ts         — Browser Supabase client (use in 'use client' components)
│   ├── supabase/server.ts         — Server Supabase client (async, uses cookies())
│   └── tax.ts                     — SA tax calculation utilities
└── types/
    └── database.ts                — All TypeScript interfaces
```

---

## Database Schema

Three migrations, all applied manually via Supabase SQL Editor.

### Core tables (001)
| Table | Purpose |
|---|---|
| `entities` | All entities. After migration 005: 4 entities — Trust, tenbucks-mobile, Maria (Personal), Bonthuys Developments. |
| `accounts` | Chart of accounts per entity (double-entry, SA GAAP). Trust has additional property accounts added by migration 005. |
| `official_rates` | SARS official interest rate (Section 7C). **Update quarterly** by inserting a new row. Currently 9.25%. |
| `section7c_loans` | Natural person loans to trust-connected entities. The seeded R345k loan is **deactivated** (migration 005) — the land has not been transferred. Re-activate when an actual S7C loan is made. |
| `section7c_payments` | Interest payments per loan per tax year. |

### Ledger + assets (002)
| Table | Purpose |
|---|---|
| `journal_entries` | Double-entry journal header (entity, date, description, source). |
| `journal_lines` | Debit/credit lines per entry. CHECK: debit > 0 OR credit > 0, not both. |
| `assets` | Asset register. After migration 005: Vacant Land + EasyEquities are assigned to **Maria J. Bonthuys (Personal)** — not yet transferred to any other entity. |
| `asset_property_details` | Property-specific: address, ERF, transfer duty, S13 building allowance rate. |
| `asset_improvements` | Capital improvements (add to CGT base cost). |
| `asset_share_lots` | Per-lot share tracking with ZAR cost base + foreign currency support. EasyEquities lot is a placeholder — update with actual lots from EasyEquities history. |

### Tax engine (003)
| Table | Purpose |
|---|---|
| `tax_rates` | SA tax brackets + CIT/trust flat rates by tax year (2025–2027 seeded). |
| `provisional_tax` | IRP6 P1/P2 records for tenbucks-mobile. P1 due 31 Aug 2026, P2 due 28 Feb 2027. |
| `income_adjustments` | Manual tax add-backs/deductions per entity per year. |

### Trust structure (004 + 005)
| Table | Purpose |
|---|---|
| `trust_trustees` | After migration 005: Maria Bonthuys (Founder & Trustee), Marius Bonthuys (Trustee — son of founder), Tanja Van Holdt (Independent Trustee, Attorney). |
| `trust_beneficiaries` | After migration 005: Dajahn Nume Bonthuys (adult, no S7(3)) + Shone Riani Bonthuys (minor, S7(3) applies). **DOBs are placeholder dates — update from birth certificates before first use.** |
| `trust_life_policies` | After migration 005: Marius's R10m policy seeded with `trust_owns_policy = false` (currently in his estate). Update to `true` and add policy number/premium after cession to trust. |
| `trust_distribution_resolutions` | Formal trustee resolutions per beneficiary per tax year. `income_character` tracks S25B character (rental/dividend/capital_gain/other). Must be passed before 28 Feb each year. |

---

## Trust Deed

**File:** `Accounts/TrustDeed-Bonthuys-Family-Trust-2026.html` — open in Chrome → Print → Save as PDF for submission.

**Status:** Draft — not yet signed or registered. Pending submission to the **Master of the High Court** (not the magistrate).

### Still to be completed before signing
| Field | Where in deed |
|---|---|
| Maria's ID number | Clause 2.1 (definition of Founder) + signature block |
| Marius's ID number | Clause 7.1 |
| Tanja Van Holdt's ID number + law firm | Clause 7.1 |
| Dajahn Nume Bonthuys — exact DOB + ID | Clause 6.1(b) |
| Shone Riani Bonthuys — exact DOB + ID | Clause 6.1(a) |
| Signing date and place | Clause 20 / cover page |
| Trust IT number | Cover page + Annexure E (assigned by SARS after registration) |

### Key clauses
- **Clause 6.2 — Secondary beneficiaries:** Cascades through the Bonthuys bloodline in five tiers — (1) descendants of Shone and Dajahn; (2) other lineal descendants of Maria; (3) siblings of Marius and their descendants; (4) siblings of Maria and their descendants; (5) any blood relative of Maria within the 4th degree of consanguinity. No NGO fallback.
- **Clause 9.2 — Investment property:** Rental apartments are acquired directly in the trust (not in any company). Trust holds them as capital assets. The buy-and-hold portfolio must never mix with trading stock in Bonthuys Developments.
- **Clause 12 — Annual income distribution:** Trustees are directed to distribute all trust income to beneficiaries before 28 February each SA tax year to avoid the 45% undistributed income rate. Income retains its character (S25B) when distributed. Minor beneficiary distributions (Shone) should be minimised while she is under 18 — prefer Dajahn (adult, no Section 7(3) attribution).
- **Clause 8.2 — Independent trustee veto:** Tanja Van Holdt must sign every significant decision: property acquisition/disposal over R500k, loans to connected persons, capital distributions over R500k, amendments, new beneficiaries.
- **Clause 5 — Non-domination:** Maria as Founder-Trustee must not unilaterally direct trust decisions after Letters of Authority are issued — this is the primary sham trust risk. All decisions must be genuine joint trustee resolutions with Tanja signing.

### What the deed does NOT contain — by design
The deed does not name tenbucks-mobile or any specific asset as a trust holding. This is intentional — assets enter and leave a trust over its lifetime and naming them creates rigidity requiring Master approval to amend. Specific ownership is recorded via:
- tenbucks-mobile's **share register at CIPC** (lists the trust as shareholder post-transfer)
- **CIPC Beneficial Ownership Register** (FICA 2023 requirement — filed post-registration)
- **Trust financial statements** (balance sheet shows "Investment in tenbucks-mobile")

### Post-registration action sequence
1. Open trust bank account in trust's name
2. Register with SARS → receive IT12T number → update deed cover page
3. File Beneficial Ownership Register with CIPC
4. Transfer tenbucks-mobile shares to trust (do while company equity is low — currently ~R25k retained earnings)
5. Cede Marius's R10m life policy to trust; trust pays premiums → update `trust_owns_policy = true`
6. Execute management fee service agreement between tenbucks-mobile and trust
7. Maria and Marius each donate R100k to trust annually (within exemption, no donations tax)
8. Trust purchases first rental apartment directly (trust takes bond, Maria + Marius as sureties)

---

## Key Business Rules (SA Tax)

- **SA tax year**: 1 March – 28 February. "Tax year 2027" = 1 Mar 2026 – 28 Feb 2027.
- **CIT**: 27% flat on company taxable income.
- **Trust**: 45% flat on undistributed income; distributions taxed at beneficiary marginal rate.
- **CGT inclusion**: 40% (individual), 80% (company + trust). Annual exclusion R40,000 individual only.
- **Section 7C**: Loans from natural persons to trust-connected entities must charge SARS official rate (currently 9.25%). Shortfall = deemed donation. First R100,000 of donations per year is exempt. See `loans/page.tsx` for the 5-year write-down plan logic.
- **Section 13 building allowance**: 2% p.a. residential, 5% commercial, 0% vacant land.
- **IRP6 safe harbour**: P1 + P2 must be ≥ 80% of actual annual tax to avoid 20% underpayment penalty.
- **DWT**: 20% on dividends declared by company.
- **Donations tax**: 20% on donations above R100,000 annual exemption.

---

## Tax Calculation Library (`src/lib/tax.ts`)

Key functions used across the reports page:
- `calcIndividualTax(income, brackets)` — raw tax before rebates
- `marginalRate(income, brackets)` — marginal rate for a given income
- `calcCGT(gain, rateRow, entityTaxRate)` — CGT after inclusion rate and annual exclusion
- `taxYearRange(year)` — returns `{ start: 'YYYY-03-01', end: 'YYYY-02-28' }`
- `currentTaxYear()` — returns current SA tax year number
- `fmtZAR(n)` — formats as South African Rand
- `annualise(amount, daysElapsed)` — projects YTD figure to full year

---

## App structure after the Nov 2026 refocus

The trust was never formed (deferred until tenbucks-mobile earns revenue). Migration `006_refocus_tenbucks.sql` deactivates the Trust and Bonthuys Developments entities (data kept). The sidebar (`nav-sidebar.tsx`) has two groups:
- **tenbucks-mobile:** Overview (`/dashboard`), Transactions, Expense Claims, Import Bank CSV, Chart of Accounts, Management Reports, Tax (`/dashboard/reports`).
- **Maria — Investments** (all in Maria J. Bonthuys's name), separate tabs, marked *Soon* until built: EasyEquities, Loan to Marius (R250,000 @ 7% simple p.a. from Jan 2023), Property — Stand (R345,000, paid off), Crypto (Binance).

The old `/dashboard/trust`, `/dashboard/loans` (S7C) and `/dashboard/entities` routes still exist but are not in the menu.

`src/lib/tenbucks.ts` holds the shared ledger helpers (`loadCompanyLedger`, `balance`, `monthlyPL`, `expensesByAccount`). P&L figures **exclude `CLOSE-` entries**, because month-end closes zero the income/expense accounts into 3100.

**Expense Claims** (`/dashboard/expense-claims`) posts claims (`EC-yyyymmdd-xxxx`: Dr expense / Cr 2010) and reimbursements (`RB-…`: Dr 2010 / Cr 1000) through the browser client. Mar–Oct 2026 entries come from `tools/gen_books.py`, and re-running that SQL deletes and reposts everything dated 1 Mar – 31 Oct 2026, so enter anything later than October in the app instead.

**Tax** (`/dashboard/reports`) is tenbucks-mobile only: ITR14 computation, assessed loss brought/carried forward (s20), straight-line full-year projection, `IrpTracker` for IRP6. The what-if simulator and the hard-coded personal salary/rental figures were removed.

---

## Section 7C Tracker Logic

The annual R100,000 donations tax exemption is tracked across all active loans combined:
1. All loans' projected interest shortfalls are summed
2. The sum is compared to R100,000
3. Remaining exemption = available for principal write-offs at zero tax
4. `buildWriteDownPlan()` in `loans/page.tsx` generates the N-year zero-tax elimination table

---

## Known Entities & Assets

After migration 005, the system reflects the **actual current ownership**:

| Entity | Type | Tax return | Owner / Status |
|---|---|---|---|
| Bonthuys Family Trust | trust | IT12T | Founder: Maria J. Bonthuys — not yet registered |
| tenbucks-mobile (Pty) Ltd | company | IT14 / IRP6 | Maria J. Bonthuys — pending trust transfer |
| Maria J. Bonthuys (Personal) | personal | IT12 | Pre-transfer asset tracking |
| Bonthuys Developments (Pty) Ltd | company | IT14 / IRP6 | Not yet incorporated |

| Asset | Current entity | Type | Cost base | Status |
|---|---|---|---|---|
| Vacant Land | Maria J. Bonthuys (Personal) | property | R345,000 | Maria's personal asset — pending trust transfer |
| EasyEquities USD Portfolio | Maria J. Bonthuys (Personal) | shares | R200,000 | Maria's personal asset — pending trust transfer |

EasyEquities share lot is a placeholder — replace with actual lots. Each needs: purchase date, quantity, USD price per unit, ZAR/USD rate on that date.

### Life Insurance
Marius Bonthuys holds a R10m life policy. Currently outside the trust (`trust_owns_policy = false`). **Required action**: cede to trust after registration — saves R2m in estate duty. Trust must then pay premiums from trust funds.

### Trustees (corrected)
| Name | Role |
|---|---|
| Maria J. Bonthuys | Founder & Trustee |
| Marius Bonthuys | Trustee (son of founder) |
| Tanja Van Holdt | Independent Trustee (Attorney) |

### Beneficiaries (corrected)
| Name | Status | Section 7(3) |
|---|---|---|
| Dajahn Nume Bonthuys | Adult (major) | Not applicable |
| Shone Riani Bonthuys | Minor | Applies — distributions taxed at Marius's marginal rate while under 18 |

---

## Deployment

- **Live URL**: https://tenbucks-accounting.vercel.app
- **GitHub**: https://github.com/tenbucksmobile-png/accounting
- **Vercel project**: tenbucksmobile-8550s-projects/tenbucks-accounting
- Env vars set in Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SITE_PASSWORD`, `COOKIE_SECRET`
- Every `git push origin master` auto-deploys via Vercel GitHub integration
- GitHub repo is **public** (financial data lives in Supabase, not in the repo)

---

## Phase Roadmap

| Phase | Status | Contents |
|---|---|---|
| 1 | ✅ Done | Entities, Chart of Accounts, Section 7C loan tracker |
| 2 | ✅ Done | Journal ledger, asset register, bank CSV import |
| 3 | ✅ Done | Tax engine, IRP6 tracker, what-if simulator |
| 4 | Deferred | SARS-ready PDF report exports (IT14, IT12T, CGT schedule) — data is ready, needs PDF rendering layer |
| 5 | ✅ Done | Trust structure: trustee register, beneficiary tax planner, distribution resolutions (S25B), life insurance register (estate duty flags) |
| 6 | ✅ Done | Password protection — middleware cookie gate, `/login` page, `SITE_PASSWORD` + `COOKIE_SECRET` env vars |

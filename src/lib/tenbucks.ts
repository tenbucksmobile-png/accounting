// Shared ledger helpers for tenbucks-mobile (Pty) Ltd pages.
// Server-side only: pass in the SSR Supabase client.

export const COMPANY_NAME = 'tenbucks-mobile (Pty) Ltd';

export const ACC = {
  bank: '1000',
  claims: '2010',
  shareCapital: '3000',
  contributions: '3010',
  retained: '3100',
} as const;

/** Expense accounts a claim can be booked to (code → label). */
export const CLAIM_ACCOUNTS: { code: string; name: string }[] = [
  { code: '5060', name: 'Software, AI & Development Tools' },
  { code: '5070', name: 'Hosting & Domains' },
  { code: '5080', name: 'Developer Accounts & App Store Fees' },
  { code: '5050', name: 'Advertising & Marketing' },
  { code: '5410', name: 'Office Refurbishment' },
  { code: '5090', name: 'Company Formation Costs' },
  { code: '5000', name: 'Bank Charges' },
];

export interface LedgerLine {
  code: string;
  name: string;
  type: string;
  debit: number;
  credit: number;
  description: string | null;
}

export interface LedgerEntry {
  id: string;
  entry_date: string;
  reference: string | null;
  description: string;
  lines: LedgerLine[];
}

export const isClose = (e: LedgerEntry) => (e.reference ?? '').startsWith('CLOSE-');

export async function loadCompanyLedger(supabase: any) {
  const { data: company } = await supabase
    .from('entities').select('id,name').eq('name', COMPANY_NAME).single();
  if (!company) return { company: null, entries: [] as LedgerEntry[], accounts: [] as any[] };

  const [{ data: rows }, { data: accounts }] = await Promise.all([
    supabase
      .from('journal_entries')
      .select('id,entry_date,reference,description,journal_lines(debit,credit,description,account:accounts(code,name,type))')
      .eq('entity_id', company.id)
      .order('entry_date', { ascending: true })
      .limit(5000),
    supabase.from('accounts').select('id,code,name,type').eq('entity_id', company.id).order('code'),
  ]);

  const entries: LedgerEntry[] = (rows ?? []).map((e: any) => ({
    id: e.id,
    entry_date: e.entry_date,
    reference: e.reference,
    description: e.description,
    lines: (e.journal_lines ?? []).map((l: any) => ({
      code: l.account?.code ?? '',
      name: l.account?.name ?? '',
      type: l.account?.type ?? '',
      debit: Number(l.debit ?? 0),
      credit: Number(l.credit ?? 0),
      description: l.description,
    })),
  }));

  return { company, entries, accounts: accounts ?? [] };
}

/** Debit-minus-credit balance of an account code, optionally up to a date. */
export function balance(entries: LedgerEntry[], code: string, upTo?: string) {
  let b = 0;
  for (const e of entries) {
    if (upTo && e.entry_date > upTo) continue;
    for (const l of e.lines) if (l.code === code) b += l.debit - l.credit;
  }
  return Math.round(b * 100) / 100;
}

/** Income and expenses per calendar month, excluding month-end closing entries. */
export function monthlyPL(entries: LedgerEntry[], from: string, to: string) {
  const months = new Map<string, { income: number; expenses: number }>();
  for (const e of entries) {
    if (isClose(e) || e.entry_date < from || e.entry_date > to) continue;
    const key = e.entry_date.slice(0, 7);
    const m = months.get(key) ?? { income: 0, expenses: 0 };
    for (const l of e.lines) {
      if (l.type === 'income') m.income += l.credit - l.debit;
      if (l.type === 'expense') m.expenses += l.debit - l.credit;
    }
    months.set(key, m);
  }
  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, income: v.income, expenses: v.expenses, net: v.income - v.expenses }));
}

/** Expense totals per account for a period, excluding closing entries. */
export function expensesByAccount(entries: LedgerEntry[], from: string, to: string) {
  const totals = new Map<string, { name: string; amount: number }>();
  for (const e of entries) {
    if (isClose(e) || e.entry_date < from || e.entry_date > to) continue;
    for (const l of e.lines) {
      if (l.type !== 'expense') continue;
      const t = totals.get(l.code) ?? { name: l.name, amount: 0 };
      t.amount += l.debit - l.credit;
      totals.set(l.code, t);
    }
  }
  return [...totals.entries()]
    .map(([code, t]) => ({ code, ...t }))
    .filter((t) => Math.abs(t.amount) > 0.004)
    .sort((a, b) => b.amount - a.amount);
}

export const monthLabel = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });

import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Landmark, TrendingDown, Wallet, Receipt } from 'lucide-react';
import { currentTaxYear, taxYearRange, fmtZAR } from '@/lib/tax';
import {
  loadCompanyLedger, balance, monthlyPL, expensesByAccount, monthLabel, isClose, ACC,
} from '@/lib/tenbucks';

export default async function OverviewPage() {
  const supabase = await createClient();
  const { company, entries } = await loadCompanyLedger(supabase);

  if (!company) {
    return <div className="p-8 text-sm text-muted-foreground">tenbucks-mobile (Pty) Ltd not found in entities.</div>;
  }

  const taxYear = currentTaxYear();
  const { start, end } = taxYearRange(taxYear);
  const today = new Date().toISOString().slice(0, 10);

  const bank = balance(entries, ACC.bank);
  const equityIn = -(balance(entries, ACC.shareCapital) + balance(entries, ACC.contributions));
  const claimsBal = -balance(entries, ACC.claims); // + owed to Marius, − reimbursed ahead
  const months = monthlyPL(entries, start, end);
  const ytdIncome = months.reduce((s, m) => s + m.income, 0);
  const ytdExpenses = months.reduce((s, m) => s + m.expenses, 0);
  const ytdNet = ytdIncome - ytdExpenses;
  const byAccount = expensesByAccount(entries, start, end);
  const lastEntry = entries.filter((e) => !isClose(e)).at(-1);
  const recent = entries.filter((e) => !isClose(e)).slice(-8).reverse();

  const cards = [
    { title: 'Bank (FNB)', icon: Landmark, value: fmtZAR(bank, 2), note: lastEntry ? `Ledger to ${lastEntry.entry_date}` : 'No entries', tone: '' },
    { title: `Net ${ytdNet < 0 ? 'loss' : 'profit'} ${taxYear - 1}/${String(taxYear).slice(2)}`, icon: TrendingDown,
      value: fmtZAR(Math.abs(ytdNet), 2), note: ytdIncome ? `Revenue ${fmtZAR(ytdIncome, 2)}` : 'No revenue yet', tone: ytdNet < 0 ? 'text-red-600' : 'text-green-600' },
    { title: 'Owner equity in', icon: Wallet, value: fmtZAR(equityIn, 2), note: 'Maria J. Bonthuys — share capital + contributions', tone: '' },
    { title: 'Expense claims — Marius', icon: Receipt,
      value: fmtZAR(Math.abs(claimsBal), 2),
      note: claimsBal > 0 ? 'Owed to Marius' : claimsBal < 0 ? 'Reimbursed ahead of claims' : 'Settled',
      tone: claimsBal < 0 ? 'text-amber-600' : '' },
  ];

  return (
    <div className="p-8 max-w-5xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold">tenbucks-mobile (Pty) Ltd</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Tax year {taxYear - 1}/{taxYear} · 1 Mar {taxYear - 1} – 28 Feb {taxYear} · as at {today}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-8 lg:grid-cols-4">
        {cards.map(({ title, icon: Icon, value, note, tone }) => (
          <Card key={title}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Icon className="h-4 w-4" /> {title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className={`text-2xl font-bold ${tone}`}>{value}</p>
              <p className="text-xs text-muted-foreground mt-1">{note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Month by month</CardTitle></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-6 py-2 text-left font-medium text-muted-foreground">Month</th>
                  <th className="px-6 py-2 text-right font-medium text-muted-foreground">Revenue</th>
                  <th className="px-6 py-2 text-right font-medium text-muted-foreground">Expenses</th>
                  <th className="px-6 py-2 text-right font-medium text-muted-foreground">Net</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month} className="border-b last:border-0">
                    <td className="px-6 py-2">{monthLabel(m.month)}</td>
                    <td className="px-6 py-2 text-right tabular-nums">{fmtZAR(m.income, 2)}</td>
                    <td className="px-6 py-2 text-right tabular-nums">{fmtZAR(m.expenses, 2)}</td>
                    <td className={`px-6 py-2 text-right tabular-nums ${m.net < 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {m.net < 0 ? `(${fmtZAR(-m.net, 2)})` : fmtZAR(m.net, 2)}
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold bg-muted/30">
                  <td className="px-6 py-2">Year to date</td>
                  <td className="px-6 py-2 text-right tabular-nums">{fmtZAR(ytdIncome, 2)}</td>
                  <td className="px-6 py-2 text-right tabular-nums">{fmtZAR(ytdExpenses, 2)}</td>
                  <td className={`px-6 py-2 text-right tabular-nums ${ytdNet < 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {ytdNet < 0 ? `(${fmtZAR(-ytdNet, 2)})` : fmtZAR(ytdNet, 2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Where the money went (year to date)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {byAccount.map((a) => (
              <div key={a.code}>
                <div className="flex justify-between text-sm">
                  <span>{a.name}</span>
                  <span className="tabular-nums">{fmtZAR(a.amount, 2)}</span>
                </div>
                <div className="h-1.5 rounded bg-muted mt-1">
                  <div className="h-1.5 rounded bg-primary" style={{ width: `${Math.max(2, (a.amount / (byAccount[0]?.amount || 1)) * 100)}%` }} />
                </div>
              </div>
            ))}
            {byAccount.length === 0 && <p className="text-sm text-muted-foreground">No expenses this tax year.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent entries</CardTitle>
          <Link href="/dashboard/transactions" className="text-xs text-primary hover:underline">All transactions →</Link>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <tbody>
              {recent.map((e) => {
                const bankMove = e.lines.filter((l) => l.code === ACC.bank).reduce((s, l) => s + l.debit - l.credit, 0);
                const amount = e.lines.reduce((s, l) => s + l.debit, 0);
                return (
                  <tr key={e.id} className="border-b last:border-0">
                    <td className="px-6 py-2 text-muted-foreground whitespace-nowrap">{e.entry_date}</td>
                    <td className="px-6 py-2">
                      {e.description}
                      <span className="ml-2 text-xs text-muted-foreground">{e.reference}</span>
                    </td>
                    <td className={`px-6 py-2 text-right tabular-nums ${bankMove > 0 ? 'text-green-600' : ''}`}>
                      {fmtZAR(bankMove ? Math.abs(bankMove) : amount, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

import { createClient } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtZAR } from '@/lib/tax';
import { loadCompanyLedger, balance, monthLabel, ACC, CLAIM_ACCOUNTS } from '@/lib/tenbucks';
import { ClaimActions } from './claim-actions';

export default async function ExpenseClaimsPage() {
  const supabase = await createClient();
  const { company, entries } = await loadCompanyLedger(supabase);
  if (!company) return <div className="p-8 text-sm text-muted-foreground">Company not found.</div>;

  // Every entry touching 2010 is either a claim (credit) or a reimbursement (debit)
  const movements = entries
    .filter((e) => e.lines.some((l) => l.code === ACC.claims))
    .map((e) => {
      const claimed = e.lines.filter((l) => l.code === ACC.claims).reduce((s, l) => s + l.credit, 0);
      const repaid = e.lines.filter((l) => l.code === ACC.claims).reduce((s, l) => s + l.debit, 0);
      return { e, claimed, repaid, items: e.lines.filter((l) => l.code !== ACC.claims && l.code !== ACC.bank) };
    });

  const totalClaimed = movements.reduce((s, m) => s + m.claimed, 0);
  const totalRepaid = movements.reduce((s, m) => s + m.repaid, 0);
  const owed = -balance(entries, ACC.claims); // + owed to Marius, − reimbursed ahead

  let running = 0;
  const rows = movements.map((m) => {
    running += m.claimed - m.repaid;
    return { ...m, running };
  });

  return (
    <div className="p-8 max-w-5xl">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Expense Claims — Marius Bonthuys</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Company costs Marius pays personally, and the company&apos;s reimbursements to him.
          </p>
        </div>
        <ClaimActions companyId={company.id} accounts={CLAIM_ACCOUNTS} />
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground">Total claimed</p>
          <p className="text-xl font-bold tabular-nums">{fmtZAR(totalClaimed, 2)}</p>
        </CardContent></Card>
        <Card><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground">Total reimbursed</p>
          <p className="text-xl font-bold tabular-nums">{fmtZAR(totalRepaid, 2)}</p>
        </CardContent></Card>
        <Card className={owed < 0 ? 'border-amber-400' : ''}><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground">
            {owed > 0 ? 'Company owes Marius' : owed < 0 ? 'Reimbursed ahead of claims' : 'Balance'}
          </p>
          <p className={`text-xl font-bold tabular-nums ${owed < 0 ? 'text-amber-600' : ''}`}>{fmtZAR(Math.abs(owed), 2)}</p>
          {owed < 0 && <p className="text-xs text-muted-foreground mt-1">Next claims are covered until this is used up — pause the R3,500 or pay actual claims.</p>}
        </CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Claims and reimbursements</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">Date</th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">Description</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Claimed</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Reimbursed</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Owed to Marius</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ e, claimed, repaid, items, running }) => (
                <tr key={e.id} className="border-b last:border-0 align-top">
                  <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">{e.entry_date}</td>
                  <td className="px-4 py-2">
                    <p>{e.description} <span className="text-xs text-muted-foreground">{e.reference}</span></p>
                    {claimed > 0 && items.length > 0 && (
                      <details className="mt-1">
                        <summary className="text-xs text-primary cursor-pointer">
                          {items.length} item{items.length > 1 ? 's' : ''} · {monthLabel(e.entry_date.slice(0, 7))}
                        </summary>
                        <ul className="mt-1 space-y-0.5">
                          {items.map((l, i) => (
                            <li key={i} className="flex justify-between gap-4 text-xs text-muted-foreground">
                              <span>{l.description ?? l.name}</span>
                              <span className="tabular-nums whitespace-nowrap">{fmtZAR(l.debit, 2)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{claimed ? fmtZAR(claimed, 2) : ''}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{repaid ? fmtZAR(repaid, 2) : ''}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${running < 0 ? 'text-amber-600' : ''}`}>
                    {running < 0 ? `(${fmtZAR(-running, 2)})` : fmtZAR(running, 2)}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">No claims yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground mt-3">
        Brackets = the company has reimbursed more than has been claimed. Keep the receipt for every claim (bonti27 mailbox, label &ldquo;tenbucks&rdquo;).
      </p>
    </div>
  );
}

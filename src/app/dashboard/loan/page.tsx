import { createClient } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fmtZAR } from '@/lib/tax';
import { loanPosition, type Loan, type Repayment } from '@/lib/loans';
import { LoanActions } from './loan-actions';

const WEALTH_BUILDER = 'Wealth Builder';

export default async function LoanPage() {
  const supabase = await createClient();
  const { data: entity } = await supabase.from('entities').select('id').eq('name', WEALTH_BUILDER).maybeSingle();
  const { data: loanRows, error } = await supabase
    .from('loans').select('*').eq('is_active', true).order('start_date');

  if (error) {
    return (
      <div className="p-8 max-w-3xl text-sm">
        <h1 className="text-2xl font-bold mb-2">Loan to Marius</h1>
        <p className="text-muted-foreground">
          The loans tables don&apos;t exist yet — run <code>supabase/migrations/008_loans.sql</code> in the Supabase SQL Editor.
        </p>
      </div>
    );
  }

  const loan = (loanRows ?? [])[0] as Loan | undefined;
  const { data: payRows } = loan
    ? await supabase.from('loan_repayments').select('*').eq('loan_id', loan.id).order('payment_date')
    : { data: [] as any[] };
  const repayments = (payRows ?? []) as Repayment[];

  const today = new Date().toISOString().slice(0, 10);

  if (!loan) {
    return (
      <div className="p-8 max-w-3xl">
        <h1 className="text-2xl font-bold">Loan to Marius</h1>
        <p className="text-muted-foreground text-sm mt-1 mb-6">No loan set up yet.</p>
        {entity && <LoanActions mode="setup" entityId={(entity as any).id} />}
      </div>
    );
  }

  const pos = loanPosition(loan, repayments, today);
  const ratePct = (Number(loan.annual_rate) * 100).toLocaleString('en-ZA', { maximumFractionDigits: 3 });
  const start = new Date(`${loan.start_date}T00:00:00`).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });

  const cards = [
    { title: 'Capital lent', value: fmtZAR(Number(loan.principal), 2), note: `From ${start}` },
    { title: 'Capital outstanding', value: fmtZAR(pos.principalOutstanding, 2), note: `${ratePct}% simple interest p.a.` },
    { title: 'Interest owed (unpaid)', value: fmtZAR(pos.unpaidInterest, 2), note: `Accrues ${fmtZAR(pos.dailyInterest, 2)} per day` },
    { title: 'Total owed today', value: fmtZAR(pos.totalOwed, 2), note: `As at ${today}` },
  ];

  return (
    <div className="p-8 max-w-5xl">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Loan to {loan.borrower_name}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Wealth Builder · lender: Maria J. Bonthuys · simple interest on outstanding capital, actual/365 days
          </p>
        </div>
        <LoanActions mode="repay" loanId={loan.id} />
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.title}>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{c.title}</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold tabular-nums">{c.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{c.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Interest by SA tax year</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">Tax year</th>
                <th className="px-4 py-2 text-left font-medium text-muted-foreground">Period</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Days</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Interest</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Repaid</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Capital at end</th>
                <th className="px-4 py-2 text-right font-medium text-muted-foreground">Unpaid interest at end</th>
              </tr>
            </thead>
            <tbody>
              {pos.years.map((y) => (
                <tr key={y.taxYear} className="border-b last:border-0">
                  <td className="px-4 py-2 font-medium whitespace-nowrap">
                    {y.taxYear - 1}/{String(y.taxYear).slice(2)}
                    {y.partial && <span className="ml-2 text-xs text-muted-foreground">(to date)</span>}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground whitespace-nowrap">{y.from} – {y.to}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{y.days}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{fmtZAR(y.interest, 2)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{y.repaid ? fmtZAR(y.repaid, 2) : '—'}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{fmtZAR(y.principalEnd, 2)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{fmtZAR(y.unpaidInterestEnd, 2)}</td>
                </tr>
              ))}
              <tr className="font-semibold bg-muted/30">
                <td className="px-4 py-2" colSpan={3}>Total to {today}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtZAR(pos.totalInterest, 2)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{pos.totalRepaid ? fmtZAR(pos.totalRepaid, 2) : '—'}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtZAR(pos.principalOutstanding, 2)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtZAR(pos.unpaidInterest, 2)}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Repayments</CardTitle></CardHeader>
          <CardContent className="p-0">
            {repayments.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">No repayments recorded.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {repayments.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="px-6 py-2 text-muted-foreground whitespace-nowrap">{r.payment_date}</td>
                      <td className="px-6 py-2">{r.notes ?? ''}</td>
                      <td className="px-6 py-2 text-right tabular-nums">{fmtZAR(Number(r.amount), 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card className="bg-muted/30">
          <CardContent className="pt-5 pb-5 text-xs text-muted-foreground space-y-2">
            <p className="font-semibold text-sm text-foreground">Tax notes</p>
            <p>The interest is Maria&apos;s income in her ITR12 for each tax year <strong>as it accrues</strong>, even though Marius has not paid it.</p>
            <p>Individuals get an annual interest exemption (all SA interest combined): <strong>R23,800</strong> under 65, <strong>R34,500</strong> from 65. Only interest above that is taxed.</p>
            <p>The loan is between two individuals, so Section 7C (trust loans) does not apply. Marius gets no tax deduction for the interest.</p>
            <p>Repayments are applied to unpaid interest first, then to capital.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

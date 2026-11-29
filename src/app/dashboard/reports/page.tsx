import { createClient } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { taxYearRange, currentTaxYear, fmtZAR } from '@/lib/tax';
import { loadCompanyLedger, monthlyPL, isClose } from '@/lib/tenbucks';
import { IrpTracker } from './irp-tracker';
import { TaxYearSelector } from './tax-year-selector';

const DAY = 86_400_000;

export default async function TaxPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const params = await searchParams;
  const taxYear = parseInt(params.year ?? String(currentTaxYear()));
  const { start, end } = taxYearRange(taxYear);

  const supabase = await createClient();
  const { company, entries } = await loadCompanyLedger(supabase);
  if (!company) return <div className="p-8 text-sm text-muted-foreground">Company not found.</div>;

  const [{ data: rate }, { data: provTax }, { data: adjustments }] = await Promise.all([
    supabase.from('tax_rates').select('flat_rate').eq('tax_year', taxYear).eq('entity_type', 'company').maybeSingle(),
    supabase.from('provisional_tax').select('*').eq('entity_id', company.id).eq('tax_year', taxYear).order('period'),
    supabase.from('income_adjustments').select('*').eq('entity_id', company.id).eq('tax_year', taxYear),
  ]);
  const cit = Number((rate as any)?.flat_rate ?? 0.27);

  // ── Accounting result for the year (closing entries excluded) ─────────
  const months = monthlyPL(entries, start, end);
  const revenue = months.reduce((s, m) => s + m.income, 0);
  const expenses = months.reduce((s, m) => s + m.expenses, 0);
  const accountingResult = revenue - expenses;
  const adjTotal = (adjustments ?? []).reduce((s: number, a: any) => s + Number(a.amount ?? 0), 0);

  // ── Assessed loss brought forward = cumulative tax result of earlier years ─
  let priorResult = 0;
  for (const e of entries) {
    if (isClose(e) || e.entry_date >= start) continue;
    for (const l of e.lines) {
      if (l.type === 'income') priorResult += l.credit - l.debit;
      if (l.type === 'expense') priorResult -= l.debit - l.credit;
    }
  }
  const lossBroughtForward = Math.max(0, -priorResult);

  const taxableBeforeLoss = accountingResult + adjTotal;
  const taxable = taxableBeforeLoss - lossBroughtForward;
  const taxPayable = Math.max(0, taxable) * cit;
  const lossCarriedForward = Math.max(0, -taxable);

  // ── Full-year projection for IRP6 ─────────────────────────────────────
  const yearStart = new Date(`${start}T00:00:00`);
  const yearEnd = new Date(`${end}T00:00:00`);
  const firstEntry = entries.find((e) => e.entry_date >= start && e.entry_date <= end && !isClose(e));
  const tradingStart = firstEntry && new Date(`${firstEntry.entry_date}T00:00:00`) > yearStart
    ? new Date(`${firstEntry.entry_date}T00:00:00`) : yearStart;
  const lastEntry = [...entries].reverse().find((e) => e.entry_date >= start && e.entry_date <= end && !isClose(e));
  const asAt = lastEntry ? new Date(`${lastEntry.entry_date}T00:00:00`) : yearStart;
  const elapsed = Math.max(1, Math.round((asAt.getTime() - tradingStart.getTime()) / DAY) + 1);
  const totalDays = Math.round((yearEnd.getTime() - tradingStart.getTime()) / DAY) + 1;
  const projectedTaxable = (taxableBeforeLoss / elapsed) * totalDays - lossBroughtForward;
  const projectedTax = Math.max(0, projectedTaxable) * cit;

  const p1 = (provTax ?? []).find((p: any) => p.period === 1) as any ?? null;
  const p2 = (provTax ?? []).find((p: any) => p.period === 2) as any ?? null;
  const totalPaid = Number(p1?.amount_paid ?? 0) + Number(p2?.amount_paid ?? 0);
  const safe80pct = totalPaid >= projectedTax * 0.8;
  const p2TargetAmount = Math.max(0, projectedTax - Number(p1?.amount_paid ?? 0));

  const row = (label: string, value: number, opts: { bold?: boolean; neg?: boolean; muted?: boolean } = {}) => (
    <div className={`flex justify-between py-1.5 text-sm ${opts.bold ? 'font-semibold border-t mt-1 pt-2' : ''} ${opts.muted ? 'text-muted-foreground' : ''}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value < 0 || opts.neg ? `(${fmtZAR(Math.abs(value), 2)})` : fmtZAR(value, 2)}</span>
    </div>
  );

  return (
    <div className="p-8 max-w-4xl">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tax — tenbucks-mobile (Pty) Ltd</h1>
          <p className="text-muted-foreground text-sm mt-1">
            ITR14 company return · year of assessment 1 Mar {taxYear - 1} – 28 Feb {taxYear}
            {lastEntry && <> · books to {lastEntry.entry_date}</>}
          </p>
        </div>
        <TaxYearSelector currentYear={taxYear} />
      </div>

      <div className="grid gap-6 md:grid-cols-2 mb-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Tax computation (year to date)</CardTitle></CardHeader>
          <CardContent>
            {row('Revenue', revenue)}
            {row('Less: deductible expenses', expenses, { neg: true })}
            {row('Accounting result', accountingResult, { bold: true })}
            {adjTotal !== 0 && row('Tax adjustments (add-backs / deductions)', adjTotal)}
            {row('Assessed loss brought forward (s20)', lossBroughtForward, { neg: true, muted: lossBroughtForward === 0 })}
            {row('Taxable income / (assessed loss)', taxable, { bold: true })}
            {row(`Company tax @ ${(cit * 100).toFixed(0)}%`, taxPayable, { bold: true })}
            {lossCarriedForward > 0 && (
              <p className="text-xs text-muted-foreground mt-3">
                Assessed loss of <strong>{fmtZAR(lossCarriedForward, 2)}</strong> carries forward to set off against future
                app revenue — provided the company keeps trading (keep evidence of development, store listings, ads).
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Full-year projection</CardTitle></CardHeader>
          <CardContent>
            {row('Projected taxable income / (loss)', projectedTaxable, { bold: true })}
            {row('Projected company tax', projectedTax, { bold: true })}
            <div className="mt-3 flex flex-wrap gap-2">
              {projectedTax === 0
                ? <Badge className="bg-green-100 text-green-700 border-green-300">No tax expected — file nil IRP6 returns</Badge>
                : <Badge className="bg-amber-100 text-amber-700 border-amber-300">Provisional tax payable</Badge>}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Straight-line projection from {firstEntry && firstEntry.entry_date > start ? firstEntry.entry_date : start} to {end}. A company is a provisional
              taxpayer even with a loss: IRP6 returns must still be <strong>submitted</strong> on eFiling (with a nil estimate).
            </p>
          </CardContent>
        </Card>
      </div>

      <IrpTracker
        p1={p1}
        p2={p2}
        annualisedTax={projectedTax}
        totalPaid={totalPaid}
        safe80pct={safe80pct}
        taxYear={taxYear}
        companyId={company.id}
        p2TargetAmount={p2TargetAmount}
      />

      <Card className="mt-6 bg-muted/30">
        <CardContent className="pt-5 pb-5 text-xs text-muted-foreground space-y-1.5">
          <p className="font-semibold text-sm text-foreground">Year-end checklist (ITR14)</p>
          <p>1. Close every month (Management Reports) and reconcile the bank to the FNB statement.</p>
          <p>2. Annual financial statements approved and signed by the director (Maria J. Bonthuys); owner-managed company — no audit or review expected.</p>
          <p>3. Director&apos;s resolution confirming the R9,800 payments are capital contributions (bank narratives say &ldquo;license fee&rdquo;).</p>
          <p>4. Expense-claim receipts for every cost Marius paid personally.</p>
          <p>5. ITR14 on eFiling within 12 months of year-end (28 Feb {taxYear + 1}).</p>
        </CardContent>
      </Card>
    </div>
  );
}

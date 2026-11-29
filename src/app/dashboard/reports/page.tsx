import { createClient } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { taxYearRange, currentTaxYear, fmtZAR } from '@/lib/tax';
import { loadCompanyLedger, companyTax } from '@/lib/tenbucks';
import { basicAmount, penaltyTest, selectableTaxYears } from '@/lib/provisional';
import { ensureProvisionalRows, loadAssessments } from '@/lib/provisional-db';
import { IrpTracker } from './irp-tracker';
import { TaxYearSelector } from './tax-year-selector';
import { AssessmentCard } from './assessment-card';

export default async function TaxPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const params = await searchParams;
  const taxYear = parseInt(params.year ?? String(currentTaxYear()));
  const { start, end } = taxYearRange(taxYear);

  const supabase = await createClient();
  const { company, entries } = await loadCompanyLedger(supabase);
  if (!company) return <div className="p-8 text-sm text-muted-foreground">Company not found.</div>;

  await ensureProvisionalRows(supabase, company.id, taxYear);
  const { rows: assessments, ready: assessmentsReady } = await loadAssessments(supabase, company.id);

  const [{ data: rate }, { data: provTax }, { data: adjustments }] = await Promise.all([
    supabase.from('tax_rates').select('flat_rate').eq('tax_year', taxYear).eq('entity_type', 'company').maybeSingle(),
    supabase.from('provisional_tax').select('*').eq('entity_id', company.id).eq('tax_year', taxYear).order('period'),
    supabase.from('income_adjustments').select('*').eq('entity_id', company.id).eq('tax_year', taxYear),
  ]);
  const cit = Number((rate as any)?.flat_rate ?? 0.27);

  const adjTotal = (adjustments ?? []).reduce((s: number, a: any) => s + Number(a.amount ?? 0), 0);
  const tx = companyTax(entries, start, end, cit, adjTotal);
  const {
    revenue, expenses, accountingResult, lossBroughtForward, taxable, taxPayable, lossCarriedForward,
    projectedTaxable, projectedTax,
  } = tx;
  const lastEntry = tx.booksTo ? { entry_date: tx.booksTo } : null;

  const p1 = (provTax ?? []).find((p: any) => p.period === 1) as any ?? null;
  const p2 = (provTax ?? []).find((p: any) => p.period === 2) as any ?? null;
  const totalPaid = Number(p1?.amount_paid ?? 0) + Number(p2?.amount_paid ?? 0);
  const p2TargetAmount = Math.max(0, projectedTax - Number(p1?.amount_paid ?? 0));
  const estimatedTaxable = Math.max(0, projectedTaxable);

  // Basic amount per period + underestimation penalty test on the P2 estimate
  const basic = { 1: basicAmount(assessments, taxYear, 1), 2: basicAmount(assessments, taxYear, 2) };
  const p2Estimate = p2?.submitted_date ? Number(p2.estimated_taxable_income ?? 0) : estimatedTaxable;
  const penalty = penaltyTest(projectedTaxable, p2Estimate, basic[2].amount);
  const thisYearAssessment = assessments.find((a) => a.tax_year === taxYear) ?? null;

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
            ITR14 company return · year of assessment 1 Mar {taxYear - 1} – {end}
            {lastEntry && <> · books to {lastEntry.entry_date}</>}
          </p>
        </div>
        <TaxYearSelector currentYear={taxYear} years={selectableTaxYears(currentTaxYear())} />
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
              Straight-line projection from {tx.tradingStart} to {end}. A company is a provisional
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
        penalty={penalty}
        basic={{ 1: { amount: basic[1].amount, explanation: basic[1].explanation }, 2: { amount: basic[2].amount, explanation: basic[2].explanation } }}
        taxYear={taxYear}
        companyId={company.id}
        p2TargetAmount={p2TargetAmount}
        estimatedTaxable={estimatedTaxable}
      />

      <AssessmentCard
        entityId={company.id}
        taxYear={taxYear}
        ready={assessmentsReady}
        assessment={thisYearAssessment}
        books={{ taxable, taxPayable }}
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

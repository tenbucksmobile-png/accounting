import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loadCompanyLedger, companyTax, monthLabel } from '@/lib/tenbucks';
import { taxYearRange } from '@/lib/tax';
import { basicAmount, penaltyTest, dueDates } from '@/lib/provisional';
import { ensureProvisionalRows, loadAssessments } from '@/lib/provisional-db';

// IRP6 provisional tax working paper for tenbucks-mobile — printable HTML.
// GET /api/reports/irp6?year=2027&period=1   (behind the password middleware)

const zar = (n: number) =>
  `R ${Math.abs(n).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const money = (n: number) => (n < 0 ? `(${zar(n)})` : zar(n));
const longDate = (s: string) =>
  new Date(`${s}T00:00:00Z`).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));


const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;color:#1a1a1a;background:#fff}
.page{max-width:800px;margin:0 auto;padding:48px}
.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;padding-bottom:18px;border-bottom:3px solid #1a1a1a}
.co{font-size:18px;font-weight:700}.sub{font-size:11px;color:#666;margin-top:4px}
.doc{text-align:right}.doc h1{font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:1px}
.doc .period{font-size:18px;font-weight:700;margin-top:4px}.doc .ref{font-size:11px;color:#888;margin-top:4px}
.section{margin-bottom:24px}
.st{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:#888;margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #e8e8e8}
table{width:100%;border-collapse:collapse}
th{font-size:11px;font-weight:600;color:#888;text-align:left;padding:6px 10px;border-bottom:1px solid #e8e8e8}
td{padding:7px 10px;border-bottom:1px solid #f0f0f0}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.sub-row td{font-weight:600;background:#f9f9f9;border-top:1px solid #ccc}
.total td{font-weight:700;border-top:2px solid #1a1a1a;border-bottom:none;font-size:14px}
.box{border:2px solid #1a1a1a;border-radius:6px;padding:14px 18px;margin-bottom:24px}
.box .row{display:flex;justify-content:space-between;padding:5px 0;font-size:14px}
.box .row.big{font-weight:700;font-size:16px;border-top:1px solid #ccc;margin-top:6px;padding-top:9px}
.note{padding:12px 16px;background:#f8fafc;border-left:3px solid #94a3b8;font-size:11px;color:#475569;line-height:1.6;margin-bottom:24px}
.note p+p{margin-top:6px}
.fill{display:inline-block;min-width:220px;border-bottom:1px solid #999}
.sig{margin-top:40px;display:grid;grid-template-columns:1fr 1fr;gap:40px}
.sig div{padding-top:30px;border-top:1px solid #1a1a1a;font-size:11px;color:#888}
.sig b{display:block;color:#1a1a1a;font-size:12px;font-weight:400;margin-top:4px}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.page{padding:28px;max-width:100%}}
`;

export async function GET(req: NextRequest) {
  const year = parseInt(req.nextUrl.searchParams.get('year') ?? '', 10);
  const period = parseInt(req.nextUrl.searchParams.get('period') ?? '', 10);
  if (!Number.isInteger(year) || year < 2020 || year > 2100 || ![1, 2].includes(period)) {
    return NextResponse.json({ error: 'year and period (1 or 2) are required' }, { status: 400 });
  }

  const supabase = await createClient();
  const { company, entries } = await loadCompanyLedger(supabase);
  if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 });

  const { start, end } = taxYearRange(year);
  await ensureProvisionalRows(supabase, company.id, year);
  const { rows: assessments } = await loadAssessments(supabase, company.id);
  const [{ data: rate }, { data: prov }, { data: adj }] = await Promise.all([
    supabase.from('tax_rates').select('flat_rate').eq('tax_year', year).eq('entity_type', 'company').maybeSingle(),
    supabase.from('provisional_tax').select('*').eq('entity_id', company.id).eq('tax_year', year),
    supabase.from('income_adjustments').select('amount').eq('entity_id', company.id).eq('tax_year', year),
  ]);
  const cit = Number((rate as any)?.flat_rate ?? 0.27);
  const adjustments = (adj ?? []).reduce((s: number, a: any) => s + Number(a.amount ?? 0), 0);

  const cutoff = period === 1 ? dueDates(year)[1] : end;
  const tx = companyTax(entries, start, end, cit, adjustments, cutoff);
  const row = (prov ?? []).find((p: any) => p.period === period) as any;
  const p1 = (prov ?? []).find((p: any) => p.period === 1) as any;

  const estimatedTaxable = Math.max(0, tx.projectedTaxable);
  const estimatedTax = estimatedTaxable * cit;
  const p1Paid = period === 2 ? Number(p1?.amount_paid ?? 0) : 0;
  const payable = period === 1 ? estimatedTax * 0.5 : Math.max(0, estimatedTax - p1Paid);
  const today = new Date().toISOString().slice(0, 10);
  const nil = estimatedTaxable === 0;
  const basic = basicAmount(assessments, year, period as 1 | 2);
  const penalty = penaltyTest(tx.projectedTaxable, estimatedTaxable, basic.amount);

  const monthRows = tx.months.map((m) => `
    <tr><td>${monthLabel(m.month)}</td><td class="n">${money(m.income)}</td><td class="n">${money(m.expenses)}</td><td class="n">${money(m.net)}</td></tr>`).join('');

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>IRP6 P${period} ${year - 1}-${String(year).slice(2)} — tenbucks-mobile</title><style>${CSS}</style></head><body><div class="page">

<div class="header">
  <div>
    <div class="co">${esc(company.name)}</div>
    <div class="sub">Provisional tax working paper — internal record supporting the IRP6 return</div>
    <div class="sub">Income tax reference: <span class="fill">&nbsp;</span></div>
  </div>
  <div class="doc">
    <h1>IRP6 — Period ${period}</h1>
    <div class="period">Year of assessment ${year - 1}/${String(year).slice(2)}</div>
    <div class="ref">1 March ${year - 1} – ${longDate(end)} · prepared ${longDate(today)}</div>
  </div>
</div>

<div class="box">
  <div class="row"><span>Estimated taxable income for the year (enter on the IRP6)</span><span>${zar(estimatedTaxable)}</span></div>
  <div class="row"><span>Normal tax on estimate @ ${(cit * 100).toFixed(0)}%</span><span>${zar(estimatedTax)}</span></div>
  ${period === 2 ? `<div class="row"><span>Less: paid with P1</span><span>${money(-p1Paid)}</span></div>` : `<div class="row"><span>P1 portion (50% of the estimated tax)</span><span>${zar(estimatedTax * 0.5)}</span></div>`}
  <div class="row big"><span>Amount payable with this return</span><span>${zar(payable)}</span></div>
</div>

${nil ? `<div class="note"><p><strong>Nil return.</strong> The company expects an assessed loss for the year, so the estimated taxable income is R0.00 and no provisional tax is payable. The return must still be submitted — a company is a provisional taxpayer whether or not tax is due.</p></div>` : ''}

<div class="section">
  <div class="st">Actual results — ${longDate(tx.tradingStart)} to ${longDate(tx.booksTo ?? tx.cutoff)}</div>
  <table>
    <thead><tr><th>Month</th><th class="n">Revenue</th><th class="n">Expenses</th><th class="n">Net</th></tr></thead>
    <tbody>${monthRows || '<tr><td colspan="4">No transactions in this period.</td></tr>'}
      <tr class="total"><td>Total</td><td class="n">${money(tx.revenue)}</td><td class="n">${money(tx.expenses)}</td><td class="n">${money(tx.accountingResult)}</td></tr>
    </tbody>
  </table>
</div>

<div class="section">
  <div class="st">Estimate for the full year of assessment</div>
  <table><tbody>
    <tr><td>Accounting result to ${longDate(tx.booksTo ?? tx.cutoff)}</td><td class="n">${money(tx.accountingResult)}</td></tr>
    <tr><td>Tax adjustments (add-backs / deductions)</td><td class="n">${money(tx.adjustments)}</td></tr>
    <tr class="sub-row"><td>Taxable result to date (${tx.elapsedDays} days)</td><td class="n">${money(tx.taxableBeforeLoss)}</td></tr>
    <tr><td>Projected for the full year — straight line over ${tx.totalDays} days to ${longDate(end)}</td><td class="n">${money(tx.projectedTaxableBeforeLoss)}</td></tr>
    <tr><td>Less: assessed loss brought forward (s20)</td><td class="n">${money(-tx.lossBroughtForward)}</td></tr>
    <tr class="sub-row"><td>Projected taxable income / (assessed loss)</td><td class="n">${money(tx.projectedTaxable)}</td></tr>
    <tr class="total"><td>Estimated taxable income for the IRP6 (nil if a loss)</td><td class="n">${zar(estimatedTaxable)}</td></tr>
  </tbody></table>
</div>

<div class="section">
  <div class="st">Basic amount and penalties</div>
  <table><tbody>
    <tr><td>Basic amount — ${esc(basic.explanation)}</td><td class="n">${zar(basic.amount)}</td></tr>
    ${period === 2 ? `<tr><td>Underestimation penalty test — ${esc(penalty.rule)}</td><td class="n">${penalty.ok ? 'Met' : 'At risk'}</td></tr>
    <tr><td colspan="2" style="font-size:11px;color:#666">${esc(penalty.detail)}</td></tr>` : ''}
    <tr><td>Status in the app</td><td class="n">${row?.submitted_date ? `Submitted ${longDate(row.submitted_date)}${row.submission_reference ? ` · ref ${esc(row.submission_reference)}` : ''}` : `Not yet recorded as submitted (due ${row ? longDate(row.due_date) : '—'})`}</td></tr>
  </tbody></table>
</div>

<div class="note">
  <p><strong>Basis of preparation.</strong> Figures come from the company's double-entry ledger (FNB Gold Business account and expense claims), excluding month-end closing entries.</p>
  <p>Monthly payments of R9,800 by the shareholder are <strong>capital contributions</strong> recorded in equity — they are not income and are excluded from taxable income. Company costs paid personally by M. Bonthuys are company expenses (expense claims), reimbursed by the company.</p>
  <p>The full-year figure projects the result to date in a straight line from the first transaction to year end. Revise it on P2 if revenue starts or costs change materially.</p>
  ${period === 1 ? `<p>P1 uses the books to ${longDate(tx.cutoff)} (six months into the year of assessment).</p>` : ''}
</div>

<div class="sig">
  <div>Prepared by<b>Marius Bonthuys</b><br>Date: ____________________</div>
  <div>Approved and submitted by — Director / Public officer<b>Maria J. Bonthuys</b><br>Date: ____________________</div>
</div>

</div></body></html>`;

  return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

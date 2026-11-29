// Provisional tax (IRP6) rules for a company with a March–February year of assessment.
// Shared by the Tax page, the IRP6 tracker and the IRP6 working paper.

export interface Assessment {
  tax_year: number;
  assessed_taxable_income: number;   // negative = assessed loss
  normal_tax: number | null;
  assessment_date: string;           // date SARS issued the assessment
  reference: string | null;
}

/** First year of assessment of tenbucks-mobile (incorporated 12 March 2026). */
export const FIRST_TAX_YEAR = 2027;

const lastDayOfMonth = (y: number, month1: number) =>
  new Date(Date.UTC(y, month1, 0)).toISOString().slice(0, 10); // month1 is 1-based

/** P1 = end of the 6th month of the year (31 Aug); P2 = last day of the year (end Feb). */
export function dueDates(taxYear: number) {
  return { 1: lastDayOfMonth(taxYear - 1, 8), 2: lastDayOfMonth(taxYear, 2) } as Record<1 | 2, string>;
}

const addDays = (iso: string, days: number) => {
  const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
};

export interface BasicAmount {
  amount: number;
  basisYear: number | null;   // year of the assessment used
  uplifted: boolean;          // 8% p.a. increase applied
  explanation: string;
}

/**
 * Basic amount for an IRP6 period (Fourth Schedule, par. 1): taxable income per the latest
 * preceding assessment issued at least 14 days before the IRP6 due date. If that assessment
 * is for a year more than one year before the current year, it is increased by 8% for each
 * year from the end of that year to the end of the current year. Nil if no such assessment
 * or if it was an assessed loss.
 */
export function basicAmount(assessments: Assessment[], taxYear: number, period: 1 | 2): BasicAmount {
  const cutoff = addDays(dueDates(taxYear)[period], -14);
  const usable = assessments
    .filter((a) => a.tax_year < taxYear && a.assessment_date <= cutoff)
    .sort((a, b) => b.tax_year - a.tax_year || b.assessment_date.localeCompare(a.assessment_date));
  const latest = usable[0];
  if (!latest) {
    return {
      amount: 0, basisYear: null, uplifted: false,
      explanation: taxYear === FIRST_TAX_YEAR
        ? 'Nil — first year of assessment'
        : 'Nil — no earlier assessment issued at least 14 days before the due date',
    };
  }
  const base = Math.max(0, Number(latest.assessed_taxable_income));
  const gap = taxYear - latest.tax_year;
  const uplifted = gap > 1 && base > 0;
  const amount = uplifted ? base * (1 + 0.08 * gap) : base;
  const yr = `${latest.tax_year - 1}/${String(latest.tax_year).slice(2)}`;
  return {
    amount, basisYear: latest.tax_year, uplifted,
    explanation: base === 0
      ? `Nil — ${yr} assessment was an assessed loss`
      : `${yr} assessed taxable income${uplifted ? ` + 8% × ${gap} years` : ''}`,
  };
}

export interface PenaltyTest {
  ok: boolean;
  rule: string;
  detail: string;
}

/**
 * Underestimation penalty test (Fourth Schedule, par. 20) on the P2 estimate of taxable income:
 *  • actual taxable income ≤ R1m: no penalty if the estimate is ≥ 90% of actual OR ≥ the basic amount
 *  • actual taxable income  > R1m: no penalty if the estimate is ≥ 80% of actual
 * `actual` is the current projection until the year is final.
 */
export function penaltyTest(actualTaxable: number, estimate: number, basic: number): PenaltyTest {
  const actual = Math.max(0, actualTaxable);
  const est = Math.max(0, estimate);
  if (actual === 0) {
    return { ok: true, rule: 'No taxable income', detail: 'No penalty — no tax is payable for the year.' };
  }
  if (actual <= 1_000_000) {
    const ok = est >= actual * 0.9 || est >= basic;
    return {
      ok, rule: 'Taxable income up to R1 million: 90% of actual or the basic amount',
      detail: ok
        ? 'Estimate is high enough — no underestimation penalty.'
        : `Raise the P2 estimate to at least the lower of 90% of the projection and the basic amount (R${Math.ceil(Math.min(actual * 0.9, Math.max(basic, 0))).toLocaleString('en-ZA')}).`,
    };
  }
  const ok = est >= actual * 0.8;
  return {
    ok, rule: 'Taxable income above R1 million: 80% of actual',
    detail: ok
      ? 'Estimate is high enough — no underestimation penalty.'
      : `Raise the P2 estimate to at least 80% of the projection (R${Math.ceil(actual * 0.8).toLocaleString('en-ZA')}).`,
  };
}

/** Tax years the app offers: first year of assessment to next year. */
export function selectableTaxYears(current: number) {
  const out: number[] = [];
  for (let y = FIRST_TAX_YEAR; y <= Math.max(current + 1, FIRST_TAX_YEAR); y++) out.push(y);
  return out;
}

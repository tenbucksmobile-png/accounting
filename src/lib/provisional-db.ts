// Server-side data helpers for provisional tax. Use with the service-role client.
import { dueDates, FIRST_TAX_YEAR, type Assessment } from './provisional';

/** Create the P1/P2 rows for a tax year if they don't exist yet (idempotent). */
export async function ensureProvisionalRows(supabase: any, entityId: string, taxYear: number) {
  if (taxYear < FIRST_TAX_YEAR) return;
  const due = dueDates(taxYear);
  await supabase.from('provisional_tax').upsert(
    [1, 2].map((period) => ({
      entity_id: entityId, tax_year: taxYear, period, due_date: due[period as 1 | 2], amount_paid: 0,
    })),
    { onConflict: 'entity_id,tax_year,period', ignoreDuplicates: true },
  );
}

/** All SARS assessments for an entity; [] if migration 011 hasn't been run yet. */
export async function loadAssessments(supabase: any, entityId: string): Promise<{ rows: Assessment[]; ready: boolean }> {
  const { data, error } = await supabase
    .from('tax_assessments')
    .select('tax_year,assessed_taxable_income,normal_tax,assessment_date,reference')
    .eq('entity_id', entityId)
    .order('tax_year');
  if (error) return { rows: [], ready: false };
  return {
    ready: true,
    rows: (data ?? []).map((a: any) => ({
      ...a,
      assessed_taxable_income: Number(a.assessed_taxable_income),
      normal_tax: a.normal_tax == null ? null : Number(a.normal_tax),
    })),
  };
}

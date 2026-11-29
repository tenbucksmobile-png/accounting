'use server';

// Every database write (and the few client-side reads) goes through these server actions.
// Each one checks the session cookie, validates its input and uses the service-role client.
// The browser never receives a Supabase key.

import { adminClient } from '@/lib/supabase/admin';
import { assertAuthed } from '@/lib/auth';

export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function money(v: unknown, field: string, { allowZero = false } = {}): number {
  const n = Math.round(Number(v) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) throw new Error(`${field}: enter an amount${allowZero ? '' : ' above zero'}`);
  return n;
}
function num(v: unknown, field: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${field}: enter a valid number`);
  return n;
}
function date(v: unknown, field = 'Date'): string {
  if (typeof v !== 'string' || !DATE.test(v)) throw new Error(`${field}: enter a valid date`);
  return v;
}
function id(v: unknown, field = 'id'): string {
  if (typeof v !== 'string' || !UUID.test(v)) throw new Error(`Invalid ${field}`);
  return v;
}
function text(v: unknown, max = 500): string | null {
  if (v == null) return null;
  const s = String(v).trim().slice(0, max);
  return s || null;
}

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    await assertAuthed();
    return { ok: true, data: await fn() };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Something went wrong' };
  }
}

// ── Reads used by client forms ─────────────────────────────────────────

export async function listActiveEntities() {
  return run(async () => {
    const { data, error } = await adminClient().from('entities').select('id,name').eq('is_active', true).order('name');
    if (error) throw error;
    return data as { id: string; name: string }[];
  });
}

export async function listAccounts(entityId: string) {
  return run(async () => {
    const { data, error } = await adminClient()
      .from('accounts').select('id,code,name,type,entity_id')
      .eq('entity_id', id(entityId, 'entity')).eq('is_active', true).order('code');
    if (error) throw error;
    return data as { id: string; code: string; name: string; type: string; entity_id: string }[];
  });
}

// ── Journal ────────────────────────────────────────────────────────────

export interface LineInput { accountId: string; debit: number; credit: number; description?: string | null }

async function insertJournal(
  entityId: string, entryDate: string, description: string, reference: string | null,
  source: 'manual' | 'import', lines: LineInput[], reconciled = false,
): Promise<string> {
  const db = adminClient();
  const clean = lines
    .map((l) => ({
      account_id: id(l.accountId, 'account'),
      debit: money(l.debit || 0, 'Debit', { allowZero: true }),
      credit: money(l.credit || 0, 'Credit', { allowZero: true }),
      description: text(l.description),
    }))
    .filter((l) => l.debit > 0 || l.credit > 0);
  if (clean.length < 2) throw new Error('An entry needs at least two lines');
  if (clean.some((l) => l.debit > 0 && l.credit > 0)) throw new Error('A line cannot have both a debit and a credit');
  const dr = clean.reduce((s, l) => s + l.debit, 0);
  const cr = clean.reduce((s, l) => s + l.credit, 0);
  if (Math.abs(dr - cr) > 0.004) throw new Error(`Entry does not balance (Dr ${dr.toFixed(2)} / Cr ${cr.toFixed(2)})`);

  // All accounts must belong to the entity
  const { data: accts, error: ae } = await db.from('accounts').select('id').eq('entity_id', entityId).in('id', clean.map((l) => l.account_id));
  if (ae) throw ae;
  if ((accts ?? []).length !== new Set(clean.map((l) => l.account_id)).size) throw new Error('Account does not belong to this entity');

  const { data: entry, error: e1 } = await db.from('journal_entries').insert({
    entity_id: entityId, entry_date: entryDate, description: description.slice(0, 500),
    reference: reference?.slice(0, 100) ?? null, source, is_reconciled: reconciled,
  }).select('id').single();
  if (e1 || !entry) throw e1 ?? new Error('Could not create the entry');

  const { error: e2 } = await db.from('journal_lines').insert(clean.map((l) => ({ ...l, entry_id: entry.id })));
  if (e2) {
    await db.from('journal_entries').delete().eq('id', entry.id); // keep the ledger balanced
    throw e2;
  }
  return entry.id as string;
}

export async function createJournalEntry(input: {
  entityId: string; date: string; description: string; reference?: string | null; lines: LineInput[];
}) {
  return run(async () => {
    const desc = text(input.description);
    if (!desc) throw new Error('Enter a description');
    return insertJournal(id(input.entityId, 'entity'), date(input.date), desc, text(input.reference, 100), 'manual', input.lines);
  });
}

export async function importBankRows(input: {
  entityId: string; bankAccountId: string;
  rows: { date: string; description: string; reference?: string | null; amount: number; accountId: string }[];
}) {
  return run(async () => {
    const entityId = id(input.entityId, 'entity');
    const bank = id(input.bankAccountId, 'bank account');
    if (!Array.isArray(input.rows) || input.rows.length === 0 || input.rows.length > 1000) throw new Error('Nothing to import');
    let posted = 0;
    for (const r of input.rows) {
      const amt = Number(r.amount);
      if (!Number.isFinite(amt) || amt === 0) continue;
      const abs = Math.abs(amt);
      const isIn = amt > 0;
      await insertJournal(entityId, date(r.date), text(r.description) ?? 'Bank transaction', text(r.reference, 100), 'import', [
        { accountId: bank, debit: isIn ? abs : 0, credit: isIn ? 0 : abs },
        { accountId: r.accountId, debit: isIn ? 0 : abs, credit: isIn ? abs : 0 },
      ]);
      posted++;
    }
    return posted;
  });
}

// ── tenbucks-mobile expense claims ─────────────────────────────────────

const CLAIM_CODES = new Set(['5000', '5050', '5060', '5070', '5080', '5090', '5410']);

async function accountIdByCode(entityId: string, code: string) {
  const { data, error } = await adminClient().from('accounts').select('id').eq('entity_id', entityId).eq('code', code).single();
  if (error || !data) throw new Error(`Account ${code} not found — run the restatement SQL first`);
  return data.id as string;
}

export async function postExpenseClaim(input: {
  companyId: string; date: string; supplier: string; description?: string; code: string; amount: number;
}) {
  return run(async () => {
    const companyId = id(input.companyId, 'company');
    const d = date(input.date);
    const supplier = text(input.supplier, 120);
    if (!supplier) throw new Error('Enter the supplier');
    if (!CLAIM_CODES.has(input.code)) throw new Error('Choose a category');
    const amount = money(input.amount, 'Amount');
    const extra = text(input.description);
    const [expense, claims] = await Promise.all([accountIdByCode(companyId, input.code), accountIdByCode(companyId, '2010')]);
    const ref = `EC-${d.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return insertJournal(companyId, d, `Expense claim — ${supplier} (paid personally by M. Bonthuys)`, ref, 'manual', [
      { accountId: expense, debit: amount, credit: 0, description: `${d} ${supplier}${extra ? ` — ${extra}` : ''}` },
      { accountId: claims, debit: 0, credit: amount, description: 'Expense claim — M. Bonthuys' },
    ]);
  });
}

export async function postReimbursement(input: { companyId: string; date: string; amount: number; note?: string }) {
  return run(async () => {
    const companyId = id(input.companyId, 'company');
    const d = date(input.date);
    const amount = money(input.amount, 'Amount');
    const [claims, bank] = await Promise.all([accountIdByCode(companyId, '2010'), accountIdByCode(companyId, '1000')]);
    const ref = `RB-${d.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return insertJournal(companyId, d, 'Reimbursement of expense claims — M. Bonthuys', ref, 'manual', [
      { accountId: claims, debit: amount, credit: 0, description: text(input.note) ?? 'Reimbursement — FNB payment to M. Bonthuys' },
      { accountId: bank, debit: 0, credit: amount, description: 'FNB payment to M. Bonthuys' },
    ]);
  });
}

// ── Provisional tax ────────────────────────────────────────────────────

export async function recordProvisionalReturn(input: {
  periodId: string;
  submittedDate: string;          // date the IRP6 was submitted on eFiling
  reference?: string;             // SARS / eFiling reference
  estimatedTaxable: number;       // taxable income estimate on the return (0 for a loss)
  estimatedTax: number;
  amountPaid: number;             // 0 for a nil return
  paymentDate?: string | null;
}) {
  return run(async () => {
    const paid = money(input.amountPaid, 'Amount paid', { allowZero: true });
    const { error } = await adminClient().from('provisional_tax').update({
      submitted_date: date(input.submittedDate, 'Submission date'),
      submission_reference: text(input.reference, 100),
      estimated_taxable_income: money(input.estimatedTaxable, 'Estimated taxable income', { allowZero: true }),
      estimated_tax: money(input.estimatedTax, 'Estimated tax', { allowZero: true }),
      amount_paid: paid,
      payment_date: paid > 0 ? date(input.paymentDate, 'Payment date') : null,
    }).eq('id', id(input.periodId, 'period'));
    if (error) {
      if (/submitted_date|submission_reference/.test(error.message)) {
        throw new Error('Run supabase/migrations/010_provisional_tax_submission.sql first');
      }
      throw error;
    }
  });
}

export async function recordTaxAssessment(input: {
  entityId: string; taxYear: number; assessedTaxableIncome: number; normalTax?: number | null;
  assessmentDate: string; reference?: string; notes?: string;
}) {
  return run(async () => {
    const year = Number(input.taxYear);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) throw new Error('Invalid tax year');
    const income = Math.round(Number(input.assessedTaxableIncome) * 100) / 100;
    if (!Number.isFinite(income)) throw new Error('Assessed taxable income: enter a number (negative for a loss)');
    const { error } = await adminClient().from('tax_assessments').upsert({
      entity_id: id(input.entityId, 'entity'),
      tax_year: year,
      assessed_taxable_income: income,
      normal_tax: input.normalTax == null || String(input.normalTax) === '' ? null : money(input.normalTax, 'Normal tax', { allowZero: true }),
      assessment_date: date(input.assessmentDate, 'Assessment date'),
      reference: text(input.reference, 100),
      notes: text(input.notes),
    }, { onConflict: 'entity_id,tax_year' });
    if (error) {
      if (/tax_assessments/.test(error.message)) throw new Error('Run supabase/migrations/011_tax_assessments.sql first');
      throw error;
    }
  });
}

// ── Wealth Builder: loans ──────────────────────────────────────────────

export async function createLoan(input: {
  entityId: string; borrower: string; principal: number; ratePct: number; startDate: string; notes?: string;
}) {
  return run(async () => {
    const rate = num(input.ratePct, 'Interest rate');
    if (rate > 100) throw new Error('Interest rate looks wrong');
    const { data, error } = await adminClient().from('loans').insert({
      entity_id: id(input.entityId, 'entity'),
      borrower_name: text(input.borrower, 120) ?? 'Borrower',
      principal: money(input.principal, 'Capital'),
      annual_rate: rate / 100,
      interest_type: 'simple',
      start_date: date(input.startDate, 'Start date'),
      notes: text(input.notes),
    }).select('id').single();
    if (error) throw error;
    return data.id as string;
  });
}

export async function addLoanRepayment(input: { loanId: string; date: string; amount: number; notes?: string }) {
  return run(async () => {
    const { error } = await adminClient().from('loan_repayments').insert({
      loan_id: id(input.loanId, 'loan'),
      payment_date: date(input.date),
      amount: money(input.amount, 'Amount'),
      notes: text(input.notes),
    });
    if (error) throw error;
  });
}

// ── Asset register ─────────────────────────────────────────────────────

const ASSET_TYPES = new Set(['property', 'shares', 'cash', 'other']);      // matches the assets.type CHECK
const PROPERTY_TYPES = new Set(['residential', 'commercial', 'vacant_land']); // matches asset_property_details CHECK

export async function createAsset(input: {
  entityId: string; name: string; type: string; description?: string; acquisitionDate: string;
  costBase: number; currentValue?: number | null; notes?: string;
  property?: {
    address?: string; erfNumber?: string; propertyType: string; transferDuty?: number; conveyancing?: number;
    buildingCost?: number; s13Rate?: number; s13StartDate?: string | null;
  } | null;
}) {
  return run(async () => {
    const db = adminClient();
    const name = text(input.name, 200);
    if (!name) throw new Error('Enter a name');
    if (!ASSET_TYPES.has(input.type)) throw new Error('Choose an asset type');
    const acq = date(input.acquisitionDate, 'Acquisition date');
    const hasValue = input.currentValue != null && String(input.currentValue) !== '';
    const { data: asset, error } = await db.from('assets').insert({
      entity_id: id(input.entityId, 'entity'), name, type: input.type,
      description: text(input.description),
      acquisition_date: acq,
      cost_base_zar: money(input.costBase, 'Cost base', { allowZero: true }),
      current_value_zar: hasValue ? money(input.currentValue, 'Current value', { allowZero: true }) : null,
      current_value_date: hasValue ? acq : null,
      notes: text(input.notes),
    }).select('id').single();
    if (error || !asset) throw error ?? new Error('Could not create the asset');

    if (input.type === 'property' && input.property) {
      const p = input.property;
      if (!PROPERTY_TYPES.has(p.propertyType)) throw new Error('Choose a property type');
      const { error: pe } = await db.from('asset_property_details').insert({
        asset_id: asset.id,
        address: text(p.address),
        erf_number: text(p.erfNumber, 50),
        property_type: p.propertyType,
        transfer_duty_paid: money(p.transferDuty ?? 0, 'Transfer duty', { allowZero: true }),
        conveyancing_fees: money(p.conveyancing ?? 0, 'Conveyancing', { allowZero: true }),
        building_cost_zar: money(p.buildingCost ?? 0, 'Building cost', { allowZero: true }),
        s13_rate: num(p.s13Rate ?? 2, 'S13 rate'),
        s13_start_date: p.s13StartDate ? date(p.s13StartDate, 'S13 start date') : null,
      });
      if (pe) throw pe;
    }
    return asset.id as string;
  });
}

export async function addAssetImprovement(input: { assetId: string; description: string; amount: number; date: string }) {
  return run(async () => {
    const desc = text(input.description);
    if (!desc) throw new Error('Enter a description');
    const { error } = await adminClient().from('asset_improvements').insert({
      asset_id: id(input.assetId, 'asset'), description: desc, amount_zar: money(input.amount, 'Amount'), date: date(input.date),
    });
    if (error) throw error;
  });
}

export async function addShareLot(input: {
  assetId: string; date: string; quantity: number; costPerUnitZar: number; currency: string;
  costPerUnitForeign: number | null; exchangeRate: number; brokerFees: number; notes?: string;
}) {
  return run(async () => {
    const currency = String(input.currency ?? 'ZAR').toUpperCase().slice(0, 5);
    const { error } = await adminClient().from('asset_share_lots').insert({
      asset_id: id(input.assetId, 'asset'),
      purchase_date: date(input.date, 'Purchase date'),
      quantity: num(input.quantity, 'Quantity'),
      cost_per_unit_zar: num(input.costPerUnitZar, 'Price'),
      currency,
      cost_per_unit_foreign: input.costPerUnitForeign == null ? null : num(input.costPerUnitForeign, 'Foreign price'),
      exchange_rate_at_buy: num(input.exchangeRate || 1, 'Exchange rate'),
      broker_fees_zar: money(input.brokerFees ?? 0, 'Fees', { allowZero: true }),
      notes: text(input.notes),
    });
    if (error) throw error;
  });
}

export async function updateAssetValue(input: { assetId: string; value: number; date: string }) {
  return run(async () => {
    const { error } = await adminClient().from('assets').update({
      current_value_zar: money(input.value, 'Value', { allowZero: true }),
      current_value_date: date(input.date),
      updated_at: new Date().toISOString(),
    }).eq('id', id(input.assetId, 'asset'));
    if (error) throw error;
  });
}

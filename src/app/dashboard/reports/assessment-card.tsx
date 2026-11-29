'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { recordTaxAssessment } from '@/app/actions';
import { fmtZAR } from '@/lib/tax';
import { FileCheck } from 'lucide-react';

interface Assessment {
  tax_year: number; assessed_taxable_income: number; normal_tax: number | null;
  assessment_date: string; reference: string | null;
}

interface Props {
  entityId: string;
  taxYear: number;
  ready: boolean;                                   // migration 011 has been run
  assessment: Assessment | null;
  books: { taxable: number; taxPayable: number };   // per the ledger, for comparison
}

const today = () => new Date().toISOString().slice(0, 10);
const money = (n: number) => (n < 0 ? `(${fmtZAR(-n, 2)})` : fmtZAR(n, 2));

export function AssessmentCard({ entityId, taxYear, ready, assessment, books }: Props) {
  const [open, setOpen] = useState(false);
  const [income, setIncome] = useState('');
  const [tax, setTax] = useState('');
  const [issued, setIssued] = useState(today());
  const [ref, setRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const label = `${taxYear - 1}/${String(taxYear).slice(2)}`;

  const start = () => {
    setIncome(String(assessment?.assessed_taxable_income ?? Math.round(books.taxable * 100) / 100));
    setTax(assessment?.normal_tax == null ? '' : String(assessment.normal_tax));
    setIssued(assessment?.assessment_date ?? today());
    setRef(assessment?.reference ?? '');
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    const value = parseFloat(income);
    if (!Number.isFinite(value)) { setError('Enter the assessed taxable income (negative for an assessed loss).'); return; }
    setSaving(true); setError(null);
    const res = await recordTaxAssessment({
      entityId, taxYear, assessedTaxableIncome: value, normalTax: tax === '' ? null : parseFloat(tax),
      assessmentDate: issued, reference: ref,
    });
    setSaving(false);
    if (!res.ok) { setError(res.error); return; }
    setOpen(false);
    router.refresh();
  };

  const diff = assessment ? assessment.assessed_taxable_income - books.taxable : 0;

  return (
    <>
      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <FileCheck className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">SARS assessment (ITR14) — {label}</CardTitle>
          </div>
          {ready && (
            <Button variant="outline" size="sm" onClick={start}>
              {assessment ? 'Update assessment' : 'Record assessment'}
            </Button>
          )}
        </CardHeader>
        <CardContent className="text-sm">
          {!ready ? (
            <p className="text-muted-foreground">Run <code>supabase/migrations/011_tax_assessments.sql</code> to record assessments.</p>
          ) : assessment ? (
            <div className="grid grid-cols-2 gap-x-8 gap-y-1 md:grid-cols-4">
              <div><p className="text-xs text-muted-foreground">Assessed taxable income</p><p className="font-semibold tabular-nums">{money(assessment.assessed_taxable_income)}</p></div>
              <div><p className="text-xs text-muted-foreground">Normal tax</p><p className="font-semibold tabular-nums">{assessment.normal_tax == null ? '—' : money(assessment.normal_tax)}</p></div>
              <div><p className="text-xs text-muted-foreground">Issued</p><p className="font-semibold">{assessment.assessment_date}</p></div>
              <div><p className="text-xs text-muted-foreground">Reference</p><p className="font-semibold">{assessment.reference ?? '—'}</p></div>
              {Math.abs(diff) > 0.5 && (
                <p className="col-span-full text-xs text-amber-700 mt-2">
                  Differs from the books by {money(diff)} — check the assessment against the return as filed.
                </p>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">
              Not assessed yet. Once SARS issues the {label} ITR14 assessment, record it here — it becomes the
              <strong> basic amount</strong> for the following years&apos; provisional tax.
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>SARS assessment — {label}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Assessed taxable income (ZAR) — negative for an assessed loss</Label>
              <Input type="number" step="0.01" value={income} onChange={(e) => setIncome(e.target.value)} className="mt-1" />
              <p className="text-xs text-muted-foreground mt-1">Per the books: {money(books.taxable)}</p>
            </div>
            <div><Label>Normal tax assessed (optional)</Label><Input type="number" step="0.01" min="0" value={tax} onChange={(e) => setTax(e.target.value)} className="mt-1" /></div>
            <div><Label>Date the assessment was issued</Label><Input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} className="mt-1" /></div>
            <div><Label>Reference (optional)</Label><Input value={ref} onChange={(e) => setRef(e.target.value)} className="mt-1" placeholder="Notice of assessment reference" /></div>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

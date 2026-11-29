'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { recordProvisionalReturn } from '@/app/actions';
import { Calculator, AlertTriangle, CheckCircle, FileText } from 'lucide-react';
import { fmtZAR } from '@/lib/tax';

interface Period {
  id: string; period: number; due_date: string; amount_paid: number; payment_date: string | null;
  estimated_tax: number | null; estimated_taxable_income: number | null;
  submitted_date?: string | null; submission_reference?: string | null; notes: string | null;
}

interface Props {
  p1: Period | null; p2: Period | null;
  annualisedTax: number; totalPaid: number;
  penalty: { ok: boolean; rule: string; detail: string };
  basic: Record<1 | 2, { amount: number; explanation: string }>;
  taxYear: number; companyId: string; p2TargetAmount: number; estimatedTaxable: number;
}

type Status = 'missing' | 'submitted' | 'payment-due' | 'overdue' | 'pending';

const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });

export function IrpTracker({ p1, p2, annualisedTax, totalPaid, penalty, basic, taxYear, p2TargetAmount, estimatedTaxable }: Props) {
  const [edit, setEdit] = useState<Period | null>(null);
  const [submitted, setSubmitted] = useState(today());
  const [reference, setReference] = useState('');
  const [paid, setPaid] = useState('0');
  const [payDate, setPayDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const p1Recommended = annualisedTax * 0.5;
  const p2Recommended = p2TargetAmount;
  const recommendedFor = (n: number) => (n === 1 ? p1Recommended : p2Recommended);

  const status = (p: Period | null): Status => {
    if (!p) return 'missing';
    const due = recommendedFor(p.period);
    if (p.submitted_date) return Number(p.amount_paid ?? 0) + 0.005 >= due ? 'submitted' : 'payment-due';
    return p.due_date < today() ? 'overdue' : 'pending';
  };

  const LABEL: Record<Status, string> = {
    missing: 'Not set up', submitted: 'Submitted', 'payment-due': 'Submitted — payment due', overdue: 'Overdue', pending: 'Pending',
  };

  const open = (p: Period) => {
    setEdit(p);
    setSubmitted(p.submitted_date ?? today());
    setReference(p.submission_reference ?? '');
    setPaid(String(Number(p.amount_paid ?? 0) || Math.round(recommendedFor(p.period) * 100) / 100));
    setPayDate(p.payment_date ?? today());
    setError(null);
  };

  const save = async () => {
    if (!edit) return;
    setSaving(true); setError(null);
    const amount = parseFloat(paid) || 0;
    const res = await recordProvisionalReturn({
      periodId: edit.id, submittedDate: submitted, reference,
      estimatedTaxable, estimatedTax: annualisedTax, amountPaid: amount, paymentDate: amount > 0 ? payDate : null,
    });
    setSaving(false);
    if (!res.ok) { setError(res.error); return; }
    setEdit(null);
    router.refresh();
  };

  return (
    <>
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">IRP6 — Provisional Tax (Tax Year {taxYear - 1}/{String(taxYear).slice(2)})</CardTitle>
            </div>
            <Badge variant={penalty.ok ? 'default' : 'destructive'} className="text-xs">
              {annualisedTax === 0 ? 'Nil — no tax expected' : penalty.ok ? '✓ No underestimation penalty' : '⚠ Underestimation penalty risk'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4 mb-5">
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground mb-1">Projected company tax</p>
              <p className="text-xl font-bold">{fmtZAR(annualisedTax)}</p>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground mb-1">Estimated taxable income for IRP6</p>
              <p className="text-xl font-bold">{fmtZAR(estimatedTaxable)}</p>
            </div>
            <div className="rounded-lg bg-green-50 p-3">
              <p className="text-xs text-muted-foreground mb-1">Total paid to date</p>
              <p className="text-xl font-bold text-green-700">{fmtZAR(totalPaid)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {[p1, p2].map((period, i) => {
              const num = i + 1;
              const st = status(period);
              const tone = st === 'overdue' ? 'border-red-300 bg-red-50/30'
                : st === 'submitted' ? 'border-green-300 bg-green-50/30'
                : 'border-amber-200 bg-amber-50/20';
              return (
                <div key={num} className={`border rounded-lg p-4 ${tone}`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {st === 'submitted' ? <CheckCircle className="h-4 w-4 text-green-500" />
                        : st === 'overdue' ? <AlertTriangle className="h-4 w-4 text-red-500" />
                        : <Calculator className="h-4 w-4 text-amber-500" />}
                      <span className="font-semibold">P{num} — Period {num}</span>
                    </div>
                    <Badge variant={st === 'submitted' ? 'default' : st === 'overdue' ? 'destructive' : 'outline'} className="text-xs">
                      {LABEL[st]}
                    </Badge>
                  </div>
                  <div className="space-y-1 text-sm mb-3">
                    <div className="flex justify-between"><span className="text-muted-foreground">Due date</span>
                      <span className="font-medium">{period ? fmtDate(period.due_date) : '—'}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Basic amount</span>
                      <span className="font-medium text-right" title={basic[num as 1 | 2].explanation}>
                        {fmtZAR(basic[num as 1 | 2].amount)} <span className="block text-[10px] text-muted-foreground font-normal">{basic[num as 1 | 2].explanation}</span>
                      </span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Payment due with return</span>
                      <span className="font-bold text-amber-700">{fmtZAR(recommendedFor(num))}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Submitted</span>
                      <span className="font-medium">{period?.submitted_date ? fmtDate(period.submitted_date) : '—'}</span></div>
                    {period?.submission_reference && (
                      <div className="flex justify-between"><span className="text-muted-foreground">SARS reference</span>
                        <span className="font-medium">{period.submission_reference}</span></div>
                    )}
                    <div className="flex justify-between"><span className="text-muted-foreground">Amount paid</span>
                      <span className="font-medium">{fmtZAR(Number(period?.amount_paid ?? 0))}</span></div>
                  </div>
                  {period && (
                    <div className="flex gap-4">
                      <button onClick={() => open(period)} className="text-xs text-primary hover:underline">
                        {period.submitted_date ? 'Update submission →' : 'Record submission →'}
                      </button>
                      <a href={`/api/reports/irp6?year=${taxYear}&period=${num}`} target="_blank" rel="noreferrer"
                        className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                        <FileText className="h-3 w-3" /> Working paper
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
            <strong>IRP6 rules:</strong> P1 is due 6 months into the year of assessment (31 Aug), P2 at year end (end Feb).
            Both must be <strong>submitted</strong> even when no tax is payable — file a nil estimate for a loss year.
            <br /><strong>Penalty test ({penalty.rule}):</strong> {penalty.detail}
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record P{edit?.period} submission</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="p-3 bg-muted/30 rounded text-sm space-y-1">
              <p>Estimated taxable income on the return: <strong>{fmtZAR(estimatedTaxable)}</strong></p>
              <p>Tax payable with this return: <strong>{fmtZAR(edit ? recommendedFor(edit.period) : 0)}</strong></p>
              <p className="text-xs text-muted-foreground">Submit on SARS eFiling → Returns → Provisional Tax (IRP6), then record it here.</p>
            </div>
            <div><Label>Date submitted on eFiling</Label><Input type="date" value={submitted} onChange={(e) => setSubmitted(e.target.value)} className="mt-1" /></div>
            <div><Label>SARS / eFiling reference (optional)</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1" placeholder="From the submission acknowledgement" /></div>
            <div><Label>Amount paid (ZAR) — 0 for a nil return</Label><Input type="number" step="0.01" min="0" value={paid} onChange={(e) => setPaid(e.target.value)} className="mt-1" /></div>
            {parseFloat(paid) > 0 && (
              <div><Label>Payment date</Label><Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="mt-1" /></div>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

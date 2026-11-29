'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import { Banknote, PlusCircle } from 'lucide-react';

type Props =
  | { mode: 'repay'; loanId: string }
  | { mode: 'setup'; entityId: string };

const today = () => new Date().toISOString().slice(0, 10);

export function LoanActions(props: Props) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [borrower, setBorrower] = useState('Marius Bonthuys');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const setup = props.mode === 'setup';

  const close = () => { setOpen(false); setAmount(''); setRate(''); setNotes(''); setDate(today()); setError(null); };

  const save = async () => {
    const value = Math.round(parseFloat(amount) * 100) / 100;
    if (!date || !(value > 0)) { setError('Enter a date and an amount above zero.'); return; }
    const ratePct = parseFloat(rate);
    if (setup && !(ratePct >= 0)) { setError('Enter the interest rate.'); return; }
    setSaving(true); setError(null);
    const supabase = createClient();
    const { error: e } = setup
      ? await supabase.from('loans').insert({
          entity_id: props.entityId, borrower_name: borrower.trim() || 'Borrower', principal: value,
          annual_rate: ratePct / 100, interest_type: 'simple', start_date: date, notes: notes.trim() || null,
        })
      : await supabase.from('loan_repayments').insert({
          loan_id: props.loanId, payment_date: date, amount: value, notes: notes.trim() || null,
        });
    setSaving(false);
    if (e) { setError(e.message); return; }
    close();
    router.refresh();
  };

  return (
    <>
      <Button size="sm" variant={setup ? 'default' : 'outline'} className="gap-2 shrink-0" onClick={() => setOpen(true)}>
        {setup ? <PlusCircle className="h-4 w-4" /> : <Banknote className="h-4 w-4" />}
        {setup ? 'Set up loan' : 'Record repayment'}
      </Button>

      <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{setup ? 'Set up loan' : 'Record repayment'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {setup && (
              <div>
                <Label>Borrower</Label>
                <Input value={borrower} onChange={(e) => setBorrower(e.target.value)} className="mt-1" />
              </div>
            )}
            <div>
              <Label>{setup ? 'Loan start date (interest runs from)' : 'Date received'}</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>{setup ? 'Capital lent (ZAR)' : 'Amount received (ZAR)'}</Label>
              <Input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1" />
            </div>
            {setup && (
              <div>
                <Label>Simple interest rate (% per year)</Label>
                <Input type="number" step="0.001" min="0" value={rate} onChange={(e) => setRate(e.target.value)} className="mt-1" />
              </div>
            )}
            <div>
              <Label>Note (optional)</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" placeholder={setup ? 'e.g. loan agreement reference' : 'e.g. EFT reference'} />
            </div>
            {!setup && <p className="text-xs text-muted-foreground">Applied to unpaid interest first, then to capital.</p>}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

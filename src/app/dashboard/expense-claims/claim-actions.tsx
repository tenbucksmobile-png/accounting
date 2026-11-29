'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import { PlusCircle, Banknote } from 'lucide-react';

interface Props {
  companyId: string;
  accounts: { code: string; name: string }[];
}

type Mode = 'claim' | 'reimburse' | null;

const today = () => new Date().toISOString().slice(0, 10);

export function ClaimActions({ companyId, accounts }: Props) {
  const [mode, setMode] = useState<Mode>(null);
  const [date, setDate] = useState(today());
  const [supplier, setSupplier] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState(accounts[0]?.code ?? '');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const reset = () => {
    setMode(null); setDate(today()); setSupplier(''); setDescription(''); setAmount(''); setError(null);
  };

  const accountId = async (supabase: ReturnType<typeof createClient>, c: string) => {
    const { data } = await supabase.from('accounts').select('id').eq('entity_id', companyId).eq('code', c).single();
    return (data as { id: string } | null)?.id ?? null;
  };

  const save = async () => {
    const value = Math.round(parseFloat(amount) * 100) / 100;
    if (!date || !(value > 0)) { setError('Enter a date and an amount above zero.'); return; }
    if (mode === 'claim' && !supplier.trim()) { setError('Enter the supplier.'); return; }
    setSaving(true); setError(null);
    const supabase = createClient();

    const claimsId = await accountId(supabase, '2010');
    const otherId = await accountId(supabase, mode === 'claim' ? code : '1000');
    if (!claimsId || !otherId) { setSaving(false); setError('Account 2010 or the selected account is missing — run the restatement SQL first.'); return; }

    const stamp = date.replace(/-/g, '');
    const isClaim = mode === 'claim';
    const { data: entry, error: e1 } = await supabase
      .from('journal_entries')
      .insert({
        entity_id: companyId,
        entry_date: date,
        description: isClaim
          ? `Expense claim — ${supplier.trim()} (paid personally by M. Bonthuys)`
          : 'Reimbursement of expense claims — M. Bonthuys',
        reference: `${isClaim ? 'EC' : 'RB'}-${stamp}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        source: 'manual',
        is_reconciled: false,
      })
      .select('id')
      .single();

    if (e1 || !entry) { setSaving(false); setError(e1?.message ?? 'Could not save the entry.'); return; }

    const lineText = isClaim
      ? `${date} ${supplier.trim()}${description.trim() ? ` — ${description.trim()}` : ''}`
      : description.trim() || 'Reimbursement — FNB payment to M. Bonthuys';
    const lines = isClaim
      ? [
          { entry_id: (entry as any).id, account_id: otherId, debit: value, credit: 0, description: lineText },
          { entry_id: (entry as any).id, account_id: claimsId, debit: 0, credit: value, description: 'Expense claim — M. Bonthuys' },
        ]
      : [
          { entry_id: (entry as any).id, account_id: claimsId, debit: value, credit: 0, description: lineText },
          { entry_id: (entry as any).id, account_id: otherId, debit: 0, credit: value, description: 'FNB payment to M. Bonthuys' },
        ];
    const { error: e2 } = await supabase.from('journal_lines').insert(lines);
    if (e2) {
      await supabase.from('journal_entries').delete().eq('id', (entry as any).id); // keep the ledger balanced
      setSaving(false); setError(e2.message); return;
    }

    setSaving(false);
    reset();
    router.refresh();
  };

  return (
    <div className="flex gap-2 shrink-0">
      <Button variant="outline" size="sm" className="gap-2" onClick={() => setMode('reimburse')}>
        <Banknote className="h-4 w-4" /> Record reimbursement
      </Button>
      <Button size="sm" className="gap-2" onClick={() => setMode('claim')}>
        <PlusCircle className="h-4 w-4" /> Add claim
      </Button>

      <Dialog open={mode !== null} onOpenChange={(o) => { if (!o) reset(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === 'claim' ? 'Add expense claim' : 'Record reimbursement to Marius'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{mode === 'claim' ? 'Date paid' : 'Payment date'}</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
            </div>
            {mode === 'claim' && (
              <>
                <div>
                  <Label>Supplier</Label>
                  <Input placeholder="e.g. Kling AI, Hetzner, Domains.co.za" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Category</Label>
                  <select
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="mt-1 w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                  >
                    {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
                  </select>
                </div>
              </>
            )}
            <div>
              <Label>Amount (ZAR, as charged on the card)</Label>
              <Input type="number" step="0.01" min="0" placeholder="e.g. 406.02" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>{mode === 'claim' ? 'Description (optional)' : 'Note (optional)'}</Label>
              <Input
                placeholder={mode === 'claim' ? 'e.g. Claude Pro — November' : 'e.g. FNB App Payment To Consultingfees Nov26'}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {mode === 'claim'
                ? 'Posts Dr expense / Cr 2010 Expense Claims Payable. Keep the receipt.'
                : 'Posts Dr 2010 Expense Claims Payable / Cr 1000 Bank. Use for the monthly transfer to Marius.'}
            </p>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={reset}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

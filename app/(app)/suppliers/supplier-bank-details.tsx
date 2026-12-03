'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { Supplier } from '@/types';
import { formatDate } from '@/lib/format';
import { maskAccount } from '@/lib/supplier-profile';
import { Button } from '@/components/ui/button';

/** Where Fudfarmer pays the supplier, masked until shown, with every change and who made it. */
export function SupplierBankDetails({ supplier: s }: Readonly<{ supplier: Supplier }>) {
  const [shown, setShown] = useState(false);
  const history = [...(s.bankHistory ?? [])].reverse();
  return (
    <section aria-labelledby="supplier-bank" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="supplier-bank" className="text-sm font-semibold">Bank details</h3>
        {s.bank && (
          <Button variant="ghost" size="sm" onClick={() => setShown((v) => !v)} aria-pressed={shown}>
            {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {shown ? 'Hide' : 'Show'} account number
          </Button>
        )}
      </div>
      {s.bank ? (
        <dl className="divide-y text-sm">
          <div className="grid grid-cols-3 gap-2 py-2"><dt className="text-muted-foreground">Bank</dt><dd className="col-span-2">{s.bank.bankName}</dd></div>
          <div className="grid grid-cols-3 gap-2 py-2"><dt className="text-muted-foreground">Account number</dt><dd className="col-span-2 font-mono">{shown ? s.bank.accountNumber : maskAccount(s.bank.accountNumber)}</dd></div>
          <div className="grid grid-cols-3 gap-2 py-2"><dt className="text-muted-foreground">Account name</dt><dd className="col-span-2">{s.bank.accountName}</dd></div>
          {s.bank.updatedAt && <div className="grid grid-cols-3 gap-2 py-2"><dt className="text-muted-foreground">Last changed</dt><dd className="col-span-2">{formatDate(s.bank.updatedAt)}{s.bank.updatedBy ? ` by ${s.bank.updatedBy}` : ''}</dd></div>}
        </dl>
      ) : (
        <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">No bank details yet. The supplier adds them when they complete their profile in the portal.</p>
      )}
      {history.length > 0 && (
        <details className="rounded-xl border px-3 py-2 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Change history ({history.length})</summary>
          <ul className="mt-2 divide-y">
            {history.map((h) => (
              <li key={h.changedAt} className="py-1.5 text-xs">
                <span className="font-medium">{formatDate(h.changedAt)}</span>
                <span className="text-muted-foreground">
                  {' '}· {h.oldLast4 ? `•••• ${h.oldLast4} to ` : ''}{h.bankName} •••• {h.newLast4} · by {h.changedBy}{h.byKind === 'supplier' ? ' (supplier, in the portal)' : ' (Fudfarmer staff)'}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

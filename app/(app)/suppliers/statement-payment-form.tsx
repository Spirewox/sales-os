'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useRecordStatementPayment, type PartnerStatement } from '@/hooks/use-queries';
import type { Supplier } from '@/types';
import { formatDate, formatMoney } from '@/lib/format';
import { recentBankChange } from '@/lib/supplier-profile';
import { lagosDay } from '@/lib/period';
import { statementMonthLabel } from '@/lib/exports/statements';
import { DateField, FormField, FormSection, FormSheet } from '@/components/app';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

/** Record a payment to a partner against one month's statement; part payments leave the rest owed. */
export function StatementPaymentForm({ supplier, statement, onClose }: Readonly<{ supplier: Supplier; statement: PartnerStatement; onClose: () => void }>) {
  const record = useRecordStatementPayment();
  const [amount, setAmount] = useState(String(statement.balance));
  const [paidOn, setPaidOn] = useState(lagosDay());
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const value = Math.round((Number(amount) || 0) * 100) / 100;
  const tooMuch = value > statement.balance;
  const disabledReason = !(value > 0) ? 'Enter the amount paid' : tooMuch ? `More than the ${formatMoney(statement.balance)} still owed` : !reference.trim() ? 'Enter the payment reference' : null;

  const submit = () => {
    if (disabledReason) return;
    record.mutate(
      { supplierId: supplier.id, month: statement.month, amount: value, paid_on: paidOn, reference: reference.trim(), note: note.trim() || undefined },
      {
        onSuccess: () => { toast.success(`${formatMoney(value)} payment to ${supplier.name} recorded.`); onClose(); },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <FormSheet
      title="Record payment"
      description={`${supplier.name}, ${statementMonthLabel(statement.month)}: ${formatMoney(statement.balance)} still owed.`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Record payment"
      submitting={record.isPending}
      disabledReason={disabledReason}
    >
      <FormSection title="Pay into">
        {supplier.bank ? (
          <dl className="grid grid-cols-3 gap-x-3 gap-y-1 rounded-xl border bg-muted/20 p-3 text-sm">
            <dt className="text-muted-foreground">Bank</dt><dd className="col-span-2">{supplier.bank.bankName}</dd>
            <dt className="text-muted-foreground">Account</dt><dd className="col-span-2 font-mono">{supplier.bank.accountNumber}</dd>
            <dt className="text-muted-foreground">Name</dt><dd className="col-span-2">{supplier.bank.accountName}</dd>
            {supplier.bank.updatedAt && <dd className="col-span-3 text-xs text-muted-foreground">Last changed {formatDate(supplier.bank.updatedAt)}{supplier.bank.updatedBy ? ` by ${supplier.bank.updatedBy}` : ''}</dd>}
          </dl>
        ) : null}
        {/* Changes apply straight away, so a recent one is called out here, the last point before money moves. */}
        {supplier.bank && recentBankChange(supplier.bank.updatedAt, new Date()) && (
          <p role="alert" className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm text-warning">
            These bank details changed on {formatDate(supplier.bank.updatedAt!)}{supplier.bank.updatedBy ? ` (by ${supplier.bank.updatedBy})` : ''}. Before paying, confirm them with {supplier.name} on a phone number you already had.
          </p>
        )}
        {!supplier.bank && (
          <p role="alert" className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm text-warning">{supplier.name} has no bank details yet. Ask them to complete their profile in the supplier portal before you pay.</p>
        )}
      </FormSection>
      <FormSection title="Payment">
        <FormField label="Amount paid (₦)" htmlFor="statement-pay-amount" required hint="Less than the balance records a part payment." error={tooMuch ? `More than the ${formatMoney(statement.balance)} still owed.` : null}>
          <Input id="statement-pay-amount" type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={tooMuch || undefined} data-autofocus />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Paid on" htmlFor="statement-pay-date" required>
            <DateField id="statement-pay-date" value={paidOn} max={lagosDay()} onChange={setPaidOn} />
          </FormField>
          <FormField label="Reference" htmlFor="statement-pay-ref" required hint="The transfer or receipt number.">
            <Input id="statement-pay-ref" type="text" value={reference} onChange={(e) => setReference(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Note" htmlFor="statement-pay-note">
          <Textarea id="statement-pay-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}

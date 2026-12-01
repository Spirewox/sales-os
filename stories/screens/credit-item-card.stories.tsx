import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs';
import { CreditItemCard } from '@/components/credits/credit-item-card';
import { ConfirmDialog } from '@/components/app';
import { fmtExact } from '@/components/credits/credit-utils';
import type { SaleCreditRecord } from '@/types/credits';

/** One credit item in the customer credits drawer, with the write-off confirm the drawer opens. */
function Card({ credit, canRecordPayment = true, startExpanded = false }: Readonly<{ credit: SaleCreditRecord; canRecordPayment?: boolean; startExpanded?: boolean }>) {
  const [expanded, setExpanded] = useState(startExpanded);
  const [confirming, setConfirming] = useState(false);
  return (
    <ul className="max-w-2xl">
      <CreditItemCard
        credit={credit}
        expanded={expanded}
        onToggle={() => setExpanded((v) => !v)}
        canRecordPayment={canRecordPayment}
        canExtend
        onRecordPayment={() => {}}
        onExtend={() => {}}
        onFlag={() => {}}
        onWriteOff={() => setConfirming(true)}
      />
      {confirming && (
        <ConfirmDialog
          title={`Write off ${fmtExact(credit.amountOwed)}?`}
          message={`This clears the ${fmtExact(credit.amountOwed)} left on Turkey Wings without a payment and marks it cleared. The write-off is saved in the item's history and the audit trail under your name.`}
          confirmLabel="Write off balance"
          tone="default"
          onCancel={() => setConfirming(false)}
          onConfirm={() => setConfirming(false)}
        />
      )}
    </ul>
  );
}

const meta: Meta<typeof Card> = {
  title: 'Screens/Credit item card',
  component: Card,
};
export default meta;
type Story = StoryObj<typeof Card>;

const base: SaleCreditRecord = {
  id: 'cr1',
  customerId: 'cust1',
  customerName: 'Damiloa Fakeye',
  sale: { id: 's1', date: '2026-09-25', amount: 50019.1, paymentMode: 'Partial Credit', productName: 'Turkey Wings', quantity: 5, unit: 'Kg' },
  originalAmount: 50019.1,
  amountOwed: 0.1,
  dateIssued: '2026-09-25',
  dueDate: '2026-09-30',
  status: 'Overdue',
  extensionCount: 0,
  payments: [
    { id: 'p1', date: '2026-10-02', amount: 50000, method: 'Transfer', recordedByName: 'Grace', balanceAfter: 19.1 },
    { id: 'p2', date: '2026-10-10', amount: 19, method: 'Cash', recordedByName: 'Grace', balanceAfter: 0.1 },
  ],
  dueDateExtensions: [],
};

/** Owes ₦0.10: Write off shows beside Pay, and the amount keeps its kobo. */
export const UnderOneNaira: Story = { args: { credit: base } };

/** ₦1 or more: no Write off, only the usual Pay / Extend / Flag. */
export const OneNairaOrMore: Story = { args: { credit: { ...base, amountOwed: 50.35 } } };

/** Without the record payment permission nothing is offered. */
export const NoPaymentPermission: Story = { args: { credit: base, canRecordPayment: false } };

/** After the write-off: cleared, with the write-off in the history. */
export const WrittenOff: Story = {
  args: {
    startExpanded: true,
    credit: {
      ...base,
      amountOwed: 0,
      status: 'Clear',
      payments: [
        ...base.payments,
        { id: 'p3', date: '2026-12-01', amount: 0.1, method: 'Write-off', kind: 'write_off', recordedByName: 'Grace', note: 'Balance under ₦1 written off', balanceAfter: 0 },
      ],
    },
  },
};

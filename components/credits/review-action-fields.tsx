'use client';

import { useEffect, useMemo, useState } from 'react';
import { DateField, FormField } from '@/components/app';
import { Input } from '@/components/ui/input';
import { FilterSelect } from '@/components/filter-select';
import { SearchableCustomerSelect } from '@/components/searchable-customer-select';
import { useCustomers } from '@/hooks/use-queries';
import { REVIEW_ACTIONS, saleDateRange, type ReviewActionInput, type ReviewActionKind } from '@/lib/credit-reviews';
import type { Customer } from '@/types';
import { NAIRA } from './credit-utils';

/**
 * Pick an action and fill in what it needs: the right customer, the right amount, the right sale date or the new due date.
 * Used when flagging (the advised action) and when a reviewer applies a different one.
 */
export function ReviewActionFields({
  idPrefix, label, value, onChange, currentCustomerId, minDueDate, flaggedAt, kinds,
}: Readonly<{
  idPrefix: string;
  label: string;
  value: ReviewActionInput;
  onChange: (next: ReviewActionInput) => void;
  /** The sale's customer now, so it can't be picked as the "right" one. */
  currentCustomerId?: string;
  /** The current due date: a new one must be after it. */
  minDueDate?: string;
  /** When the sale was flagged; its date can move up to 2 weeks before that. Leave out when flagging it now. */
  flaggedAt?: string;
  /** Only these actions (a sale with no credit has no write-off or due date). Defaults to all. */
  kinds?: ReviewActionKind[];
}>) {
  const saleDates = saleDateRange(flaggedAt);
  const hint = REVIEW_ACTIONS.find((a) => a.value === value.kind)?.hint;
  return (
    <>
      <FormField label={label} htmlFor={`${idPrefix}-action`} required hint={hint}>
        <FilterSelect
          id={`${idPrefix}-action`}
          value={value.kind}
          onChange={(kind) => onChange({ kind: kind as ReviewActionKind })}
          options={REVIEW_ACTIONS.filter((a) => !kinds || kinds.includes(a.value)).map((a) => ({ value: a.value, label: a.label }))}
        />
      </FormField>
      {value.kind === 'move_to_customer' && (
        <CustomerField idPrefix={idPrefix} value={value.customer_id ?? ''} exclude={currentCustomerId} onChange={(customer_id) => onChange({ ...value, customer_id })} />
      )}
      {value.kind === 'correct_amount' && (
        <FormField label="Right amount" htmlFor={`${idPrefix}-amount`} required hint="The sale's correct total. The credit and the customer's total follow it.">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>{NAIRA}</span>
            <Input
              id={`${idPrefix}-amount`}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={value.amount ?? ''}
              onChange={(e) => onChange({ ...value, amount: e.target.value === '' ? undefined : Number(e.target.value) })}
              className="pl-7 tabular-nums"
              placeholder="0.00"
            />
          </div>
        </FormField>
      )}
      {value.kind === 'change_date' && (
        <FormField label="Right sale date" htmlFor={`${idPrefix}-sale-date`} required>
          <DateField id={`${idPrefix}-sale-date`} value={value.sale_date ?? ''} min={saleDates.min} max={saleDates.max} onChange={(sale_date) => onChange({ ...value, sale_date: sale_date || undefined })} />
        </FormField>
      )}
      {value.kind === 'extend_due_date' && (
        <FormField label="New due date" htmlFor={`${idPrefix}-due`} required>
          <DateField id={`${idPrefix}-due`} value={value.due_date ?? ''} min={minDueDate} onChange={(due_date) => onChange({ ...value, due_date: due_date || undefined })} />
        </FormField>
      )}
    </>
  );
}

/** Search customers on the server, as the feedback form does. */
function CustomerField({ idPrefix, value, exclude, onChange }: Readonly<{ idPrefix: string; value: string; exclude?: string; onChange: (id: string) => void }>) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [picked, setPicked] = useState<Customer | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, isFetching } = useCustomers({ search: debounced || undefined, limit: 50 });
  const options = useMemo(() => {
    const items = (data?.items ?? []).filter((c) => c.id !== exclude);
    return picked && !items.some((c) => c.id === picked.id) ? [picked, ...items] : items;
  }, [data, exclude, picked]);
  return (
    <FormField label="Right customer" htmlFor={`${idPrefix}-customer`} required hint={isFetching ? 'Searching customers…' : 'The customer this sale should be under.'}>
      <SearchableCustomerSelect
        id={`${idPrefix}-customer`}
        customers={options}
        value={value}
        serverSearch
        onSearchChange={setSearch}
        onChange={(id) => {
          setPicked(options.find((c) => c.id === id) ?? null);
          onChange(id);
        }}
      />
    </FormField>
  );
}

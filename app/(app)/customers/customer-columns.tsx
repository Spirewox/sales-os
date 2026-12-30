'use client';

import type { useRouter } from 'next/navigation';
import { MessageSquare, ShoppingCart } from 'lucide-react';
import type { Customer } from '@/types';
import type { CreditCustomerSummary } from '@/types/credits';
import { formatDate, formatMoney, formatCount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { OverflowMenu, type Column } from '@/components/app';
import { customerTypeLabel } from './customer-form';
import { customerStatus } from './customer-grades';
import { SegmentChips, prioritizeCustomerSegments } from './customer-segments';
import { customerTitle, hasPhone, logFeedbackHref, recordSaleHref } from './customer-links';

type Router = ReturnType<typeof useRouter>;

function Outstanding({ credit }: Readonly<{ credit?: CreditCustomerSummary }>) {
  if (!credit || credit.totalOutstanding <= 0) return <span className="text-muted-foreground max-md:hidden">-</span>;
  const overdue = credit.overdueCount > 0;
  return (
    <span className={cn('font-medium tabular-nums', overdue && 'text-destructive')}>
      <span className="md:hidden">Owes </span>
      {formatMoney(credit.totalOutstanding)}
      {overdue && <span className="sr-only"> (overdue)</span>}
    </span>
  );
}

/**
 * Columns for the customer list. `credits` is keyed by customer id; omit when it isn't loaded.
 * `prioritySegments` (the segments being filtered by) are listed first in the Segments column.
 */
export function customerColumns(
  credits: Map<string, CreditCustomerSummary> | null,
  prioritySegments: string[] = [],
  outletScoped = false,
): Column<Customer>[] {
  // Someone without every outlet sees figures from their outlets only; say so on the columns.
  const atYours = outletScoped ? ' at your outlets' : '';
  return [
    {
      id: 'customer',
      header: 'Customer',
      mobile: 'title',
      cell: (c) => {
        const { primary, secondary } = customerTitle(c);
        return (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{primary}</span>
            {secondary && <span className="truncate text-xs font-normal text-muted-foreground">{secondary}</span>}
            {c.atYourOutlets === false && (
              <span className="text-xs font-normal text-muted-foreground">Other outlet, not yet bought at yours</span>
            )}
          </span>
        );
      },
    },
    {
      id: 'contact',
      header: 'Contact',
      mobile: 'subtitle',
      cell: (c) => (
        <span className="flex min-w-0 flex-col">
          {hasPhone(c.phone) ? <span className="whitespace-nowrap tabular-nums">{c.phone}</span> : <span className="text-muted-foreground">-</span>}
          {!!c.otherPhones?.length && <span className="text-xs whitespace-nowrap text-muted-foreground" title={c.otherPhones.join(', ')}>+{c.otherPhones.length} more</span>}
          {c.email && <span className="max-w-32 truncate text-xs text-muted-foreground max-md:hidden" title={c.email}>{c.email}</span>}
        </span>
      ),
    },
    {
      id: 'hub',
      header: 'Hub and type',
      mobile: 'meta',
      hideBelow: 'lg',
      cell: (c) => (
        <span className="flex flex-col">
          <span>{c.location || '-'}</span>
          <span className="text-xs text-muted-foreground max-md:hidden">{customerTypeLabel(c.type)}</span>
        </span>
      ),
    },
    {
      id: 'segments',
      header: 'Segments',
      hideBelow: 'xl',
      cell: (c) => {
        const segs = prioritizeCustomerSegments(c.segments ?? [], prioritySegments);
        return segs.length ? <span className="block max-w-56"><SegmentChips segments={segs} max={3} /></span> : <span className="text-muted-foreground">-</span>;
      },
    },
    {
      id: 'last',
      header: `Last purchase${atYours}`,
      mobile: 'meta',
      hideBelow: 'xl',
      cell: (c) => (c.lastPurchaseDate ? <span className="whitespace-nowrap">{formatDate(c.lastPurchaseDate)}</span> : <span className="text-muted-foreground">-</span>),
    },
    { id: 'orders', header: `Orders${atYours}`, align: 'right', sortable: true, mobile: 'meta', cell: (c) => (
        <span className="md:font-normal">
          {formatCount(c.totalOrders)}<span className="md:hidden"> orders</span>
          <span className="block text-xs text-muted-foreground max-md:ml-1 max-md:inline">{customerStatus(c)}</span>
        </span>
      ),
    },
    { id: 'revenue', header: `Revenue${atYours}`, align: 'right', sortable: true, mobile: 'value', cell: (c) => <span className="font-medium">{formatMoney(c.totalSpent)}</span> },
    ...(credits
      ? [{ id: 'outstanding', header: `Outstanding${atYours}`, align: 'right' as const, mobile: 'meta' as const, cell: (c: Customer) => <Outstanding credit={credits.get(c.id)} /> }]
      : []),
  ];
}

/** Row `⋯`: Record sale and Log feedback, each behind its permission. */
export function CustomerRowActions({ customer, router, canSell, canLog }: Readonly<{ customer: Customer; router: Router; canSell: boolean; canLog: boolean }>) {
  return (
    <OverflowMenu
      size="sm"
      label={`Actions for ${customer.name}`}
      items={[
        { label: 'Record sale', icon: <ShoppingCart />, onSelect: () => router.push(recordSaleHref(customer.id)), hidden: !canSell },
        { label: 'Log feedback', icon: <MessageSquare />, onSelect: () => router.push(logFeedbackHref(customer.id)), hidden: !canLog },
      ]}
    />
  );
}

'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchCustomers, useCustomer } from '@/hooks/use-queries';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Customer } from '@/types';
import { customerTitle, hasPhone } from '../customers/customer-links';

const PAGE_SIZE = 50;

/** One customer, picked by scrolling or searching. Customers load a page at a time as the list is scrolled. */
export function CustomerFilterList({ value, onChange }: Readonly<{ value: string; onChange: (customerId: string) => void }>) {
  const group = useId();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const { data, isPending, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ['customers', 'sales-filter', term],
    queryFn: ({ pageParam }) => fetchCustomers({ search: term || undefined, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined),
  });
  const { data: picked } = useCustomer(value || null);

  const found = [...new Map((data?.pages ?? []).flatMap((p) => p.items).map((c) => [c.id, c])).values()];
  // The chosen customer stays at the top, however far down the list they are.
  const listed = picked ? found.filter((c) => c.id !== value) : found;

  const listRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const more = moreRef.current;
    if (!more || !hasNextPage || isFetchingNextPage) return;
    const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void fetchNextPage(); }, { root: listRef.current, rootMargin: '80px' });
    seen.observe(more);
    return () => seen.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, found.length]);

  const option = (id: string, label: string, hint?: string) => (
    <label key={id || 'all'} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
      <input type="radio" name={group} checked={value === id} onChange={() => onChange(id)} className="size-4 shrink-0 accent-[var(--primary)]" />
      <span className="min-w-0 flex-1 truncate" title={label}>{label}</span>
      {hint && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{hint}</span>}
    </label>
  );
  const customer = (c: Customer) => option(c.id, customerTitle(c).primary, hasPhone(c.phone) ? c.phone : undefined);

  return (
    <fieldset className="space-y-1">
      <legend className="text-xs font-medium text-muted-foreground">Customer</legend>
      <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers" aria-label="Search customers" />
      <div ref={listRef} className="h-36 overflow-y-auto rounded-md border p-1">
        {option('', 'All customers')}
        {value && picked && customer(picked)}
        {listed.map(customer)}
        {isPending && <p role="status" className="px-2 py-1.5 text-xs text-muted-foreground">Loading customers…</p>}
        {isError && <p role="alert" className="px-2 py-1.5 text-xs text-muted-foreground">Customers did not load. <Button type="button" variant="link" size="xs" onClick={() => void refetch()}>Try again</Button></p>}
        {!isPending && !isError && found.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">Nothing matches.</p>}
        {hasNextPage && (
          <Button ref={moreRef} type="button" variant="ghost" size="xs" loading={isFetchingNextPage} onClick={() => void fetchNextPage()} className="w-full">Load more</Button>
        )}
      </div>
    </fieldset>
  );
}

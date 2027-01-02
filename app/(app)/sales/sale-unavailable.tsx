'use client';

import { Receipt } from 'lucide-react';
import { EmptyState, EntityDrawer } from '@/components/app';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';

function reason(error: Error | null) {
  const status = error instanceof ApiError ? error.status : error ? undefined : 404;
  if (status === 404) return 'This sale was not found. It may have been deleted.';
  if (status === 403) return 'This sale is at a location you do not have access to.';
  return null;
}

/** The sale drawer while a linked sale loads, and what it says when the sale can't be shown. */
export function SaleUnavailable({ loading, error, onRetry, onClose }: Readonly<{
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  onClose: () => void;
}>) {
  const known = reason(error);
  return (
    <EntityDrawer onClose={onClose} width="lg" title={loading ? 'Loading sale…' : 'Sale unavailable'} loading={loading}>
      <EmptyState
        size="compact"
        icon={<Receipt />}
        title="No sale to show"
        description={known ?? 'The sale did not load. Check your connection and try again.'}
        action={known ? undefined : <Button type="button" variant="link" onClick={onRetry}>Try again</Button>}
      />
    </EntityDrawer>
  );
}

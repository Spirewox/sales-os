'use client';

import { ClipboardList } from 'lucide-react';
import { usePortalIssues } from '@/hooks/use-portal';
import { formatDate } from '@/lib/format';
import type { PortalIssue } from '@/lib/portal';
import { DataTable, EmptyState, StatusBadge, type Column, type Tone } from '@/components/app';

const SEVERITY: Record<string, Tone> = { High: 'danger', Medium: 'warning', Low: 'neutral' };

/** Issues Fudfarmer logged against the supplier, with only the note written for them. */
export function IssuesSection() {
  const { data = [], isPending } = usePortalIssues();
  const columns: Column<PortalIssue>[] = [
    { id: 'date', header: 'Date', mobile: 'meta', sortValue: (i) => i.date, cell: (i) => formatDate(i.date, { day: 'numeric', month: 'short', year: '2-digit' }) },
    {
      id: 'issue', header: 'Issue', mobile: 'title', sortValue: (i) => i.type,
      cell: (i) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="inline-flex flex-wrap items-center gap-1.5">{i.type}<StatusBadge tone={SEVERITY[i.severity] ?? 'neutral'}>{i.severity}</StatusBadge>{i.productName && <span className="text-xs text-muted-foreground">{i.productName}</span>}</span>
          <span className="text-xs text-muted-foreground">{i.note ?? 'No note from Fudfarmer yet.'}</span>
        </span>
      ),
    },
    { id: 'status', header: 'Status', mobile: 'value', cell: (i) => <StatusBadge domain="work" status={i.status} /> },
  ];
  return (
    <DataTable
      label="Issues" columns={columns} rows={data} getRowId={(i) => i.id} loading={isPending} defaultSort={{ id: 'date', dir: 'desc' }} pageSize={25}
      empty={<EmptyState size="compact" icon={<ClipboardList />} title="No issues logged" description="Quality, delivery or invoice problems Fudfarmer raises with you show here." />}
    />
  );
}

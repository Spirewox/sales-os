'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { PageHeader, StatusBadge } from '@/components/app';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/contexts/auth-context';
import {
  bulkJobFailure, bulkJobStatus, downloadBulkExport, downloadNotImportedRows, getBulkJob, retryBulkJob,
  salesImportRowsLeft, type BulkJob, type SalesImportJobRow,
} from '@/lib/bulk-jobs';
import { formatDateTime } from '@/lib/format';
import { ImportRowsTable, type ImportRow } from '@/app/(app)/sales/import-rows-table';

const titles = { 'sales-import': 'Sales import', 'inventory-import': 'Inventory import', 'sales-export': 'Sales export' };

function SalesImportOutcome({ job }: Readonly<{ job: BulkJob }>) {
  const queryClient = useQueryClient();
  const status = bulkJobStatus[job.status];
  const active = job.status === 'queued' || job.status === 'running';
  const archived = job.salesImport?.rows;
  const skipped = archived?.filter(row => !row.valid).length;
  const results = new Map(job.result?.results.map(row => [row.lineNo, row]));
  const rowsLeft = salesImportRowsLeft(job);
  const notSaved = rowsLeft + (skipped ?? 0);
  const imported = job.result?.imported ?? 0;
  const retry = useMutation({
    mutationFn: () => retryBulkJob(job.id),
    // Refetching shows the job as queued again, which restarts the page's polling.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bulkJob'] }),
  });
  const download = useMutation({ mutationFn: () => downloadNotImportedRows(job) });
  const rows: ImportRow[] = (archived ?? [...results.keys()].map((lineNo): SalesImportJobRow => ({
    lineNo, product: null, customer: null, hub: null, date: null, quantity: null, amount: null, valid: true, errors: [],
  }))).map(row => {
    const result = results.get(row.lineNo);
    if (!row.valid) return { ...row, status: 'Skipped', message: row.errors.join('; ') || 'This row did not pass validation.' };
    if (result?.success) return { ...row, status: 'Imported' };
    if (result) return { ...row, status: 'Failed', message: result.error ?? 'This row could not be saved.' };
    if (job.status === 'failed' && row.lineNo === job.failure?.lineNo) {
      return { ...row, status: 'Failed', message: job.failure.reason ?? 'This row could not be saved.' };
    }
    return { ...row, status: 'Not imported' };
  });
  const actions = !active && (rowsLeft > 0 || notSaved > 0) && (
    <div className="flex flex-wrap gap-2">
      {rowsLeft > 0 && <Button size="control" loading={retry.isPending} onClick={() => retry.mutate()}>
        {job.status === 'failed' ? 'Continue import' : `Retry ${rowsLeft === 1 ? 'failed row' : 'failed rows'}`}
      </Button>}
      {notSaved > 0 && archived != null && <Button size="control" variant="outline" loading={download.isPending} onClick={() => download.mutate()}>
        Download rows not imported
      </Button>}
    </div>
  );

  return (
    <div className="max-w-job-detail space-y-6">
      <PageHeader
        title="Sales import"
        description={job.salesImport?.fileName && <span className="break-all">{job.salesImport.fileName}</span>}
        actions={<Link href="/sales?importHistory=1" className={buttonVariants({ variant: 'outline' })}>Back to import history</Link>}
      />
      <section aria-label="Import status" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div role="status" className="space-y-2">
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          {job.status === 'queued' && <p className="text-sm">Your import will start in a moment. You can leave this page; you will get a notification when it finishes.</p>}
          {job.status === 'running' && <p className="text-sm">Saving sales in the background{job.total !== null ? `. ${job.processed} of ${job.total} submitted rows processed` : ''}.</p>}
          {job.status === 'complete' && job.result && <p className="text-sm">
            {imported} {imported === 1 ? 'sale was' : 'sales were'} added to Sales OS.
            {rowsLeft > 0 && ` ${rowsLeft} ${rowsLeft === 1 ? 'row' : 'rows'} could not be saved. See why in the table below.`}
          </p>}
        </div>
        {job.status === 'failed' && <div role="alert" className="space-y-1 text-sm">
          {!imported && <p className="font-medium text-destructive">No sales from this import were saved.</p>}
          <p>{bulkJobFailure(job)}</p>
        </div>}
        {notSaved > 0 && !active && <p className="text-sm text-muted-foreground">
          Retry when the cause is fixed in Sales OS, such as a SKU price. Otherwise download the rows not imported, fix them in Excel and upload that file. It holds only rows that were not saved, so no sale is added twice.
        </p>}
        {actions}
        {retry.isError && <p role="alert" className="text-sm text-destructive">The import could not be restarted. Refresh the page and try again.</p>}
        {download.isError && <p role="alert" className="text-sm text-destructive">The rows could not be downloaded. Try again.</p>}
        <dl className="grid grid-cols-2 gap-3 text-sm sm:flex sm:flex-wrap sm:gap-x-8">
          <div><dt className="text-muted-foreground">Submitted at</dt><dd>{formatDateTime(job.createdAt)}</dd></div>
          {job.total !== null && <div><dt className="text-muted-foreground">Submitted rows</dt><dd className="tabular-nums">{job.total}</dd></div>}
          {skipped !== undefined && <div><dt className="text-muted-foreground">Skipped rows</dt><dd className="tabular-nums">{skipped}</dd></div>}
          {!active && <div><dt className="text-muted-foreground">Finished at</dt><dd>{formatDateTime(job.updatedAt)}</dd></div>}
        </dl>
      </section>
      {!active && rows.length > 0 && (
        <section aria-labelledby="sales-import-results-title" className="space-y-3">
          <h2 id="sales-import-results-title" className="text-base font-semibold">Workbook rows</h2>
          <ImportRowsTable rows={rows} label="Sales import row results" />
        </section>
      )}
      {!active && archived == null && <p className="text-sm text-muted-foreground">The original workbook details are unavailable for this import.</p>}
    </div>
  );
}

export default function BulkJobPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const status = useQuery({
    queryKey: ['bulkJob', user?.id, id],
    queryFn: () => getBulkJob(id),
    refetchInterval: ({ state }) => ['queued', 'running'].includes(state.data?.status ?? '') ? 1500 : false,
    retry: false,
  });
  const download = useMutation({ mutationFn: downloadBulkExport });
  const job = status.data;
  // Read the clock once per mount so render stays pure.
  const [now] = useState(() => Date.now());

  if (job?.kind === 'sales-import') return <SalesImportOutcome job={job} />;

  return <section className="max-w-xl space-y-4 rounded-xl border bg-card p-6" aria-live="polite">
    <h1 className="text-xl font-semibold">{job ? titles[job.kind] : 'Job status'}</h1>
    {status.isPending && <p className="text-sm text-muted-foreground">Loading job…</p>}
    {status.isError && <p role="alert" className="text-sm text-destructive">This job is unavailable or you no longer have access.</p>}
    {job && <>
      <StatusBadge tone={bulkJobStatus[job.status].tone}>{bulkJobStatus[job.status].label}</StatusBadge>
      {job.total !== null && <p className="text-sm tabular-nums text-muted-foreground">{job.processed} of {job.total} rows processed</p>}
      {job.status === 'complete' && job.kind !== 'sales-export' && job.result &&
        <p className="text-sm tabular-nums text-muted-foreground">{job.result.imported} rows imported{job.result.failed > 0 ? ` · ${job.result.failed} failed` : ''}</p>}
      {job.status === 'failed' && <p role="alert" className="text-sm text-destructive">{bulkJobFailure(job)}</p>}
      {job.status === 'complete' && job.kind === 'sales-export' && (
        job.downloadExpiresAt && Date.parse(job.downloadExpiresAt) > now ?
          <button className="inline-flex h-9 items-center rounded-md border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50" type="button" disabled={download.isPending} onClick={() => download.mutate(job)}>
            {download.isPending ? 'Downloading…' : 'Download workbook'}
          </button> : <p className="text-sm text-muted-foreground">The download has expired. Request a new export from Sales.</p>
      )}
      {download.isError && <p role="alert" className="text-sm text-destructive">The workbook could not be downloaded.</p>}
    </>}
  </section>;
}

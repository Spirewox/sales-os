import { toast } from 'sonner';
import { axiosGet, axiosGetBlob, axiosPost } from '@/lib/api';

export type BulkJobKind = 'sales-import' | 'inventory-import' | 'sales-export';
export type SalesImportJobRow = {
  lineNo: number;
  product: string | null;
  customer: string | null;
  hub: string | null;
  date: string | null;
  quantity: number | null;
  amount: number | null;
  valid: boolean;
  errors: string[];
};
export type BulkJob = {
  id: string; kind: BulkJobKind; status: 'queued' | 'running' | 'complete' | 'failed';
  total: number | null; processed: number;
  result: { imported: number; failed: number; results: { lineNo: number; success: boolean; error?: string }[] } | null;
  failure: { code: string; lineNo?: number; reason?: string } | null;
  downloadExpiresAt: string | null; createdAt: string; updatedAt: string;
  salesImport?: { fileName: string | null; rows: SalesImportJobRow[] | null };
};

export const salesImportHistoryKey = ['sales-import-history'] as const;
export type SalesImportHistoryEntry = Pick<BulkJob, 'id' | 'status' | 'total' | 'createdAt'> & {
  fileName: string | null;
  imported: number | null;
};

export const bulkJobStatus = {
  queued: { label: 'Queued', tone: 'neutral' },
  running: { label: 'Processing', tone: 'info' },
  complete: { label: 'Completed', tone: 'good' },
  failed: { label: 'Failed', tone: 'danger' },
} as const;

export async function getSalesImportHistory() {
  const response = await axiosGet('bulk-jobs/sales-import/history', true) as { data: SalesImportHistoryEntry[] };
  return response.data;
}

/** Rows of a finished sales import that were not saved: failed to save, or not reached when it stopped. */
export function salesImportRowsLeft(job: BulkJob) {
  if (job.kind !== 'sales-import' || (job.status !== 'complete' && job.status !== 'failed')) return 0;
  const failed = job.result?.failed ?? 0;
  if (job.status === 'complete') return failed;
  return Math.max((job.total ?? 0) - (job.result?.imported ?? 0), failed);
}

/** Tries again the rows of a sales import that are not saved yet. Saved rows are never saved twice. */
export async function retryBulkJob(id: string) {
  const response = await axiosPost(`bulk-jobs/${encodeURIComponent(id)}/retry`, {}, true) as { data: BulkJob };
  return response.data;
}

/** Downloads the rows of a sales import that were not saved, with why, to fix and upload again. */
export async function downloadNotImportedRows(job: BulkJob) {
  const buffer = await axiosGetBlob(`bulk-jobs/${encodeURIComponent(job.id)}/not-imported`, true);
  const name = (job.salesImport?.fileName ?? 'sales-import').replace(/\.xlsx$/i, '');
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name} - not imported.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bulkJobFailure(job: BulkJob) {
  if (job.failure?.code === 'access_changed') {
    const saved = job.result?.imported ? ` ${job.result.imported} of ${job.total ?? job.result.imported} rows were saved before it stopped.` : '';
    return job.kind === 'sales-import'
      ? `Your access changed, so this import stopped.${saved} Once an admin gives the access back, you can try again.`
      : 'Your access changed, so this job stopped. Submit a new request with your current access.';
  }
  // A sales import that stopped keeps the rows it saved before it stopped.
  if (job.kind === 'sales-import' && job.result?.imported) {
    return `The import stopped after saving ${job.result.imported} of ${job.total ?? job.result.imported} rows. Try again to carry on from where it stopped.`;
  }
  const lineNo = job.failure?.lineNo;
  if (lineNo != null) return job.failure?.reason
    ? `Import rolled back. Line ${lineNo}: ${job.failure.reason}`
    : `Import rolled back. Line ${lineNo} could not be imported. Refresh the preview before retrying.`;
  if (job.failure?.code === 'request_unavailable') return 'The request could not be processed. Check the preview or narrow the export filters.';
  if (job.kind === 'sales-import') return 'The import stopped before it saved any rows. Try again to carry on.';
  return 'The job failed. Submit a new request if you still need it.';
}

export async function submitBulkJob(kind: BulkJobKind, body: object) {
  const response = await axiosPost(`bulk-jobs/${kind}`, body, true) as { enabled: false } | { enabled: true; job: BulkJob };
  if (response.enabled === false) return null;
  if (!response.job?.id) throw new Error('No job reference was returned.');
  return response.job;
}

export async function getBulkJob(id: string) {
  const response = await axiosGet(`bulk-jobs/${encodeURIComponent(id)}`, true) as { data: BulkJob };
  return response.data;
}

export async function waitForBulkJob(initial: BulkJob, onProgress?: (job: BulkJob) => void) {
  let job = initial;
  if (job.status === 'queued' || job.status === 'running') {
    toast.info('Request queued', { action: { label: 'View job', onClick: () => window.location.assign(`/jobs/${job.id}`) } });
  }
  const deadline = Date.now() + 10 * 60_000;
  while (job.status === 'queued' || job.status === 'running') {
    onProgress?.(job);
    if (Date.now() >= deadline) throw new Error(`The job is still running. Check job ${job.id} for its result.`);
    await new Promise(resolve => setTimeout(resolve, 1500));
    job = await getBulkJob(job.id);
  }
  onProgress?.(job);
  if (job.status === 'failed') throw new Error(bulkJobFailure(job));
  return job;
}

export async function downloadBulkExport(job: BulkJob) {
  const buffer = await axiosGetBlob(`bulk-jobs/${encodeURIComponent(job.id)}/download`, true);
  saveSalesWorkbook(buffer, job.createdAt.slice(0, 10));
}

export function saveSalesWorkbook(buffer: BlobPart, date = new Date().toISOString().slice(0, 10)) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `fudfarmer-sales-${date}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bulkJobReference(reference?: string) {
  return /^bulk-job:[a-f\d]{24}$/i.test(reference ?? '') ? reference?.slice('bulk-job:'.length) : undefined;
}

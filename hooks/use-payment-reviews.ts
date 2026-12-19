'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosGet, axiosGetFile, axiosPost } from '@/lib/api';
import { HAS_API, requireApi } from '@/lib/require-api';
import {
  mapPaymentReview,
  mapPaymentReviewRow,
  paymentReviewPhotoPath,
  type ApiPaymentReview,
  type ApiPaymentReviewRow,
  type PaymentReviewAction,
  type PaymentReviewFilter,
} from '@/lib/payment-reviews';
import { mapGiveBackRow, type ApiGiveBackRow, type GiveBackFilter } from '@/lib/cash-to-give-back';
import { mapUnfinishedRow, type ApiUnfinishedRow } from '@/lib/unfinished-checkouts';

export const PAYMENT_REVIEWS_KEY = ['paymentReviews'] as const;

/** While a decision is being applied by the POS worker (about a second), check back often. */
const APPLYING_POLL_MS = 1_500;

export type PaymentReviewListFilters = { state: PaymentReviewFilter; hubId?: string; q?: string; page: number; limit: number };

/** Till payments sent for review at the person's locations (needs review_payments). */
export function usePaymentReviews(filters: PaymentReviewListFilters, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...PAYMENT_REVIEWS_KEY, 'list', filters],
    enabled: HAS_API && (options.enabled ?? true),
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const params = new URLSearchParams({ state: filters.state, page: String(filters.page), limit: String(filters.limit) });
      if (filters.hubId) params.set('hub_id', filters.hubId);
      if (filters.q?.trim()) params.set('q', filters.q.trim());
      const res = await axiosGet(`payment-reviews?${params}`, true) as {
        data?: ApiPaymentReviewRow[]; meta?: { page: number; limit: number; total: number; total_pages: number };
      };
      return {
        rows: (res.data ?? []).map(mapPaymentReviewRow),
        meta: { page: res.meta?.page ?? filters.page, total: res.meta?.total ?? 0, totalPages: res.meta?.total_pages ?? 1 },
      };
    },
    refetchInterval: (query) => (query.state.data?.rows.some((r) => r.state === 'deciding') ? APPLYING_POLL_MS : false),
  });
}

export function usePaymentReview(id: string | null) {
  return useQuery({
    queryKey: [...PAYMENT_REVIEWS_KEY, 'one', id],
    enabled: HAS_API && !!id,
    queryFn: async () => {
      const res = await axiosGet(`payment-reviews/${encodeURIComponent(id!)}`, true) as { data: ApiPaymentReview };
      return mapPaymentReview(res.data);
    },
    refetchInterval: (query) => (query.state.data?.state === 'deciding' ? APPLYING_POLL_MS : false),
  });
}

/** Reads a blob as a data URL, so the image needs no object URL to revoke. */
function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('The receipt photo could not be read.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * A submission's receipt photo, read through the API with the session (never a bucket URL), as a
 * data URL. Dropped from the cache a minute after nothing shows it.
 */
export function usePaymentReviewPhoto(reviewId: string, submissionId: string | null) {
  const query = useQuery({
    queryKey: [...PAYMENT_REVIEWS_KEY, 'photo', reviewId, submissionId],
    enabled: HAS_API && !!submissionId,
    staleTime: 5 * 60_000,
    gcTime: 60_000,
    queryFn: async () => toDataUrl(await axiosGetFile(paymentReviewPhotoPath(reviewId, submissionId!), true)),
  });
  return { url: query.data ?? null, isLoading: query.isLoading, isError: query.isError, error: query.error, refetch: query.refetch };
}

export function useDecidePaymentReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; action: PaymentReviewAction; submissionId: string; reason?: string }) => {
      requireApi();
      const res = await axiosPost(
        `payment-reviews/${encodeURIComponent(input.id)}/decision`,
        { action: input.action, submissionId: input.submissionId, reason: input.reason || undefined },
        true,
      ) as { message?: string; data: ApiPaymentReview };
      return { review: mapPaymentReview(res.data), message: res.message };
    },
    onSuccess: ({ review }) => qc.setQueryData([...PAYMENT_REVIEWS_KEY, 'one', review.id], review),
    // An approval records a sale once the POS worker has applied it, so sales lists refresh too.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: PAYMENT_REVIEWS_KEY });
      void qc.invalidateQueries({ queryKey: ['sales'] });
    },
  });
}

export const CASH_TO_GIVE_BACK_KEY = [...PAYMENT_REVIEWS_KEY, 'giveBack'] as const;

/** Split sales a reviewer cancelled after part of the money was taken: money owed back to the customer. */
export function useCashToGiveBack(filters: { state: GiveBackFilter; hubId?: string; page: number; limit: number }, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...CASH_TO_GIVE_BACK_KEY, filters],
    enabled: HAS_API && (options.enabled ?? true),
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const params = new URLSearchParams({ state: filters.state, page: String(filters.page), limit: String(filters.limit) });
      if (filters.hubId) params.set('hub_id', filters.hubId);
      const res = await axiosGet(`payment-reviews/cash-to-give-back?${params}`, true) as {
        data?: ApiGiveBackRow[]; meta?: { page: number; total: number; total_pages: number };
        open?: { count: number; amount_kobo: number }; can_mark?: boolean;
      };
      return {
        rows: (res.data ?? []).map(mapGiveBackRow),
        meta: { page: res.meta?.page ?? filters.page, total: res.meta?.total ?? 0, totalPages: res.meta?.total_pages ?? 1 },
        open: { count: res.open?.count ?? 0, amountKobo: res.open?.amount_kobo ?? 0 },
        canMark: !!res.can_mark,
      };
    },
  });
}

export function useMarkGivenBack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; note?: string; outcome?: 'given_back' | 'kept' }) => {
      requireApi();
      const res = await axiosPost(`payment-reviews/cash-to-give-back/${encodeURIComponent(input.id)}/given-back`, { note: input.note || undefined, outcome: input.outcome }, true) as {
        message?: string; data: ApiGiveBackRow;
      };
      return { row: mapGiveBackRow(res.data), message: res.message };
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: CASH_TO_GIVE_BACK_KEY }),
  });
}

export const UNFINISHED_CHECKOUTS_KEY = [...PAYMENT_REVIEWS_KEY, 'unfinished'] as const;

/** Till sales the customer paid part of and nobody finished (crm-pos-be docs/payment-review.md). */
export function useUnfinishedCheckouts(hubId?: string, options: { enabled?: boolean } = {}) {
  const qc = useQueryClient();
  const queryKey = [...UNFINISHED_CHECKOUTS_KEY, hubId ?? null];
  return useQuery({
    queryKey,
    enabled: HAS_API && (options.enabled ?? true),
    placeholderData: (prev) => prev,
    // A cancel is applied by the POS worker within seconds; check back often while one is pending.
    refetchInterval: (q) => (q.state.data?.rows.some((r) => r.cancelRequested) ? APPLYING_POLL_MS : 60_000),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (hubId) params.set('hub_id', hubId);
      const res = await axiosGet(`payment-reviews/unfinished${params.size ? `?${params}` : ''}`, true) as {
        data?: ApiUnfinishedRow[]; stale_count?: number; can_cancel?: boolean;
      };
      const rows = (res.data ?? []).map(mapUnfinishedRow);
      // A cancel the POS worker has now applied puts its money on Money to give back.
      const before = qc.getQueryData<{ rows: { id: string; cancelRequested: boolean }[] }>(queryKey);
      if (before?.rows.some((r) => r.cancelRequested && !rows.some((n) => n.id === r.id && n.cancelRequested))) void qc.invalidateQueries({ queryKey: CASH_TO_GIVE_BACK_KEY });
      return { rows, staleCount: res.stale_count ?? 0, canCancel: !!res.can_cancel };
    },
  });
}

export function useCancelUnfinished() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; reason: string }) => {
      requireApi();
      const res = await axiosPost(`payment-reviews/unfinished/${encodeURIComponent(input.id)}/cancel`, { reason: input.reason.trim() }, true) as { message?: string };
      return { message: res.message };
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: UNFINISHED_CHECKOUTS_KEY });
      void qc.invalidateQueries({ queryKey: CASH_TO_GIVE_BACK_KEY });
    },
  });
}

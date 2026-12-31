'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosGet, axiosPost } from '@/lib/api';
import { HAS_API, requireApi } from '@/lib/require-api';
import { mapCreditReview, type ApiCreditReview, type ReviewActionInput, type ReviewReason, type SaleDuplicates } from '@/lib/credit-reviews';

export const CREDIT_REVIEWS_KEY = ['creditReviews'] as const;

/** A decision can move or void a sale, so refresh everything that shows credits, sales, stock, customers or kitchen jobs. */
function invalidateAfterReview(qc: ReturnType<typeof useQueryClient>) {
  for (const key of ['creditReviews', 'saleReview', 'saleCredits', 'creditSummary', 'creditMetrics', 'credits', 'sales', 'sales-summary', 'customers', 'customer', 'inventory', 'inventory-sales-metrics', 'product-batches', 'stockLogs', 'dashboardMetrics', 'analyticsOverview', 'kitchen']) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

/**
 * Reviews at the person's locations: open ones by default, or one credit's history.
 * kind 'credit' (the Credits page) or 'sale' (the Sales page, read with sales access).
 * hubId keeps only reviews of sales recorded at that outlet.
 */
export function useCreditReviews(filters: { status?: 'open' | 'approved' | 'rejected' | 'cancelled' | 'all'; creditId?: string; kind?: 'credit' | 'sale'; hubId?: string } = {}, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...CREDIT_REVIEWS_KEY, filters],
    enabled: HAS_API && (options.enabled ?? true),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.creditId) params.set('credit_id', filters.creditId);
      if (filters.kind === 'credit') params.set('kind', 'credit');
      if (filters.hubId) params.set('hub_id', filters.hubId);
      const qs = params.toString();
      const path = filters.kind === 'sale' ? 'credit-reviews/sales' : 'credit-reviews';
      const res = await axiosGet(`${path}${qs ? `?${qs}` : ''}`, true) as { data?: ApiCreditReview[]; can_review?: boolean };
      return { reviews: (res.data ?? []).map(mapCreditReview), canReview: !!res.can_review };
    },
  });
}

export function useCreditReview(id: string | null) {
  return useQuery({
    queryKey: [...CREDIT_REVIEWS_KEY, 'one', id],
    enabled: HAS_API && !!id,
    queryFn: async () => {
      const res = await axiosGet(`credit-reviews/${encodeURIComponent(id!)}`, true) as { data: ApiCreditReview };
      return mapCreditReview(res.data);
    },
  });
}

/** A sale's latest review (open or decided), read with sales access. Null when never flagged. */
export function useSaleReview(saleId: string | null) {
  return useQuery({
    queryKey: ['saleReview', saleId],
    enabled: HAS_API && !!saleId,
    queryFn: async () => {
      const res = await axiosGet(`credit-reviews/sale/${encodeURIComponent(saleId!)}`, true) as { data: ApiCreditReview | null; can_review?: boolean };
      return { review: res.data ? mapCreditReview(res.data) : null, canReview: !!res.can_review };
    },
  });
}

/** The sales a paid till sale may have been entered twice as, for voiding it. Asked only when a void is picked. */
export function useSaleDuplicates(saleId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['saleReview', saleId, 'duplicates'],
    enabled: HAS_API && !!saleId && enabled,
    queryFn: async () => await axiosGet(`credit-reviews/sale/${encodeURIComponent(saleId!)}/duplicates`, true) as SaleDuplicates,
  });
}

/** Flag a sale. A sale with a credit is flagged as that credit, so it has one review. */
export function useRaiseSaleReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { saleId: string; reason: ReviewReason; note: string; advised: ReviewActionInput }) => {
      requireApi();
      const res = await axiosPost('credit-reviews/sale', { sale_id: input.saleId, reason: input.reason, note: input.note, advised: input.advised }, true) as { message?: string; data: ApiCreditReview };
      return { review: mapCreditReview(res.data), message: res.message };
    },
    onSuccess: () => invalidateAfterReview(qc),
  });
}

/** Withdraw a sale's open review, with sales access. */
export function useCancelSaleReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (saleId: string) => {
      requireApi();
      await axiosPost(`credit-reviews/sale/${encodeURIComponent(saleId)}/cancel`, {}, true);
    },
    onSuccess: () => invalidateAfterReview(qc),
  });
}

export function useRaiseCreditReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { creditId: string; reason: ReviewReason; note: string; advised: ReviewActionInput }) => {
      requireApi();
      const res = await axiosPost('credit-reviews', { credit_id: input.creditId, reason: input.reason, note: input.note, advised: input.advised }, true) as { data: ApiCreditReview };
      return mapCreditReview(res.data);
    },
    onSuccess: () => invalidateAfterReview(qc),
  });
}

export function useDecideCreditReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; decision: 'approve' | 'reject'; action?: ReviewActionInput; note?: string }) => {
      requireApi();
      const res = await axiosPost(`credit-reviews/${encodeURIComponent(input.id)}/decide`, { decision: input.decision, action: input.action, note: input.note || undefined }, true) as { message?: string; data: ApiCreditReview };
      return { review: mapCreditReview(res.data), message: res.message };
    },
    onSuccess: () => invalidateAfterReview(qc),
  });
}

export function useCancelCreditReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      requireApi();
      await axiosPost(`credit-reviews/${encodeURIComponent(id)}/cancel`, {}, true);
    },
    onSuccess: () => invalidateAfterReview(qc),
  });
}

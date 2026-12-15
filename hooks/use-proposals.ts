'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosGet, axiosPost } from '@/lib/api';
import { HAS_API } from '@/lib/require-api';
import type { AcceptForm, ProductProposal, StaffProposal } from '@/lib/product-proposals';

/** Every product suppliers have offered, oldest first. Screens filter this one list, so counts and rows always agree. */
export function useProductProposals() {
  return useQuery({
    queryKey: ['product-proposals'],
    // Suppliers edit while staff review, so look again on return to the tab.
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<StaffProposal[]> => {
      if (!HAS_API) return [];
      return ((await axiosGet('product-proposals', true)) as { data?: StaffProposal[] }).data ?? [];
    },
  });
}

/** The offer as the last refresh left it, to show what changed after a decision is refused as out of date. */
export function useLatestProposal() {
  const qc = useQueryClient();
  return (id: string) => qc.getQueryData<StaffProposal[]>(['product-proposals'])?.find((p) => p.id === id);
}

/**
 * Every decision names the version it was made on. After any answer, refresh and wait for it: an error usually means
 * the offer changed, and the form then needs the new one.
 */
function useDecision<V extends { id: string; version: number }>(action: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: V) => ((await axiosPost(`product-proposals/${id}/${action}`, body, true)) as { data: ProductProposal }).data,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      return qc.invalidateQueries({ queryKey: ['product-proposals'] });
    },
  });
}

/** `imageUrl: null` drops the supplier's photo; `imageUploadToken` replaces it with an uploaded file. */
export type AcceptBody = AcceptForm & {
  id: string; version: number; name?: string; category?: string; minStock?: number; compareWithSku?: string; imageUrl?: string | null; imageUploadToken?: string;
};
export const useAcceptProposal = () => useDecision<AcceptBody>('accept');
export const useRequestProposalChanges = () => useDecision<{ id: string; version: number; note: string; suggestedCommission?: number }>('request-changes');
export const useRejectProposal = () => useDecision<{ id: string; version: number; reason: string }>('reject');

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosGet, axiosPost, axiosPut } from '@/lib/api';
import { periodRange, type Period } from '@/lib/period';
import type { PortalDelivery, PortalIssue, PortalMe, PortalOverview, PortalPerformance, PortalProduct, PortalProfile } from '@/lib/portal';
import type { Statement } from '@/lib/partner-suppliers';
import type { PortalProposal, ProposalDetails, ProposalStatus } from '@/lib/product-proposals';
import { portalSessionEnded } from '@/lib/portal-session';

/** A portal statement: payments say `paid`, and lines carry a short sale reference. */
export type PortalStatement = Statement & { payments: { id: string; paid: number; paidOn: string; reference: string; note?: string }[] };

const unwrap = <T,>(raw: unknown): T => ((raw as { data?: T })?.data ?? raw) as T;
/** The period as Lagos days, `date_from` and `date_to`; nothing for all time. */
const periodQuery = (p: Period) => {
  const { from, to } = periodRange(p);
  const q = new URLSearchParams();
  if (from) q.set('date_from', from);
  if (to) q.set('date_to', to);
  return q.toString();
};

/** The signed-in portal person and their supplier, or null when nobody is signed in. */
export function usePortalMe() {
  return useQuery({
    queryKey: ['portal', 'me'],
    retry: false,
    // Checked again on return to the tab, so a removed person is signed out without a reload.
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<PortalMe | null> => {
      try {
        return unwrap<PortalMe>(await axiosGet('portal/me', true));
      } catch {
        return null;
      }
    },
  });
}

export function usePortalLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => axiosPost('portal/auth/login', { identifier: email, password }, true),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portal'] }),
  });
}

export function usePortalLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => axiosPost('portal/auth/logout', {}, true),
    onSettled: () => { qc.removeQueries({ queryKey: ['portal'] }); },
  });
}

export type InviteInfo = { state: 'valid' | 'expired' | 'used' | 'removed' | 'invalid'; name?: string; supplier?: string };

export function useInviteInfo(token: string | null) {
  return useQuery({
    queryKey: ['portal-invite', token],
    enabled: !!token,
    retry: false,
    queryFn: async (): Promise<InviteInfo> => {
      try {
        return unwrap<InviteInfo>(await axiosGet(`portal/auth/invite?token=${encodeURIComponent(token!)}`, false));
      } catch {
        return { state: 'invalid' };
      }
    },
  });
}

export function useAcceptInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ token, password }: { token: string; password: string }) => axiosPost('portal/auth/accept-invite', { token, password }, true),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portal'] }),
  });
}

export function usePortalForgotPassword() {
  return useMutation({ mutationFn: async (email: string) => axiosPost('portal/auth/forgot-password', { email }, false) });
}

export function usePortalResetPassword() {
  return useMutation({ mutationFn: async (b: { token: string; password: string }) => axiosPost('portal/auth/reset-password', b, false) });
}

const portalQuery = <T,>(key: unknown[], path: string, enabled = true) => ({
  queryKey: ['portal', ...key],
  enabled,
  // A 401 means signed out: don't retry it.
  retry: (count: number, err: unknown) => !portalSessionEnded(err) && count < 2,
  queryFn: async (): Promise<T> => unwrap<T>(await axiosGet(path, true)),
});

export const usePortalOverview = (p: Period) => useQuery(portalQuery<PortalOverview>(['overview', p], `portal/overview?${periodQuery(p)}`));
export const usePortalDeliveries = (p: Period) => useQuery(portalQuery<PortalDelivery[]>(['deliveries', p], `portal/deliveries?${periodQuery(p)}`));
export const usePortalProducts = () => useQuery(portalQuery<PortalProduct[]>(['products'], 'portal/products'));
export const usePortalPerformance = (p: Period) => useQuery(portalQuery<PortalPerformance>(['performance', p], `portal/performance?${periodQuery(p)}`));
export const usePortalIssues = () => useQuery(portalQuery<PortalIssue[]>(['issues'], 'portal/issues'));
export const usePortalStatements = (enabled: boolean) => useQuery(portalQuery<Omit<PortalStatement, 'lines'>[]>(['statements'], 'portal/statements', enabled));
export const usePortalStatement = (month: string | null) => useQuery(portalQuery<PortalStatement>(['statement', month], `portal/statements/${month}`, !!month));

/** The supplier's own profile: business, main contact and bank details. */
export const usePortalProfile = () => useQuery(portalQuery<PortalProfile>(['profile'], 'portal/profile'));

export type PortalProfileBody = {
  business_name: string; business_type?: string; address: string; registration_number?: string; tin?: string;
  contact_person: string; phone: string; email: string; bank: { bank_name: string; account_number: string; account_name: string };
};

/** Save the profile. Changes apply straight away; a bank change is emailed to the supplier. */
export function useSavePortalProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: PortalProfileBody) => unwrap<PortalProfile>(await axiosPut('portal/profile', body, true)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portal'] }),
  });
}

/** Products this supplier has offered: open, rejected, and accepted ones still waiting for a first delivery. */
export const usePortalOffers = () => useQuery(portalQuery<PortalProposal[]>(['offers'], 'portal/product-proposals'));

/** `imageUploadToken` replaces `imageUrl` when a photo file was uploaded. */
export type OfferDetailsBody = ProposalDetails & { imageUploadToken?: string };

/** The offer as the last refresh left it, to carry on from after a save is refused as out of date. */
export function useLatestOffer() {
  const qc = useQueryClient();
  return (id: string) => qc.getQueryData<PortalProposal[]>(['portal', 'offers'])?.find((o) => o.id === id);
}

/** After any answer, refresh and wait for it: an error usually means the offer changed while it was open. */
function useOfferMutation<V, R = PortalProposal>(send: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: V) => unwrap<R>(await send(v)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['portal'] }),
  });
}

/** Offer a product, or save a new version of one (which answers a change request). */
export const useSaveOffer = () => useOfferMutation((v: { details: OfferDetailsBody; existing?: { id: string; version: number; status: ProposalStatus } }) =>
  (v.existing
    ? axiosPut(`portal/product-proposals/${v.existing.id}`, { version: v.existing.version, status: v.existing.status, details: v.details }, true)
    : axiosPost('portal/product-proposals', v.details, true)));

/** Agree to the commission rate Fudfarmer suggested and send the product back, changing nothing else. */
export const useAcceptSuggestedRate = () => useOfferMutation((v: { id: string; version: number }) => axiosPost(`portal/product-proposals/${v.id}/accept-rate`, { version: v.version }, true));

export const useWithdrawOffer = () => useOfferMutation<{ id: string; version: number }, { id: string }>((v) => axiosPost(`portal/product-proposals/${v.id}/withdraw`, { version: v.version }, true));

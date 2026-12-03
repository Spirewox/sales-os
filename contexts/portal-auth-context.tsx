'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { portalSessionEnded } from '@/lib/portal-session';
import { useRouter } from 'next/navigation';
import { usePortalLogin, usePortalLogout, usePortalMe } from '@/hooks/use-portal';
import type { PortalMe } from '@/lib/portal';

type PortalAuth = {
  me: PortalMe | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const PortalAuthContext = createContext<PortalAuth | undefined>(undefined);

/**
 * The supplier portal's own sign-in, apart from the staff session: it reads `portal/me` only, and signing in or out
 * here never touches Sales OS.
 */
export function PortalAuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const { data: me, isPending, refetch } = usePortalMe();
  const loginMutation = usePortalLogin();
  const logoutMutation = usePortalLogout();
  const queryClient = useQueryClient();

  // Any portal call answering 401 (removed, supplier deactivated, session over) signs the person out of this tab:
  // the signed-in layout then sends them to the portal's sign-in.
  useEffect(() => queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.query.queryKey[0] !== 'portal') return;
    if (portalSessionEnded(event.query.state.error)) {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'portal' && q.queryKey[1] !== 'me' });
      queryClient.setQueryData(['portal', 'me'], null);
    }
  }), [queryClient]);
  const value: PortalAuth = {
    me: me ?? null,
    loading: isPending,
    login: async (email, password) => {
      await loginMutation.mutateAsync({ email, password });
      await refetch();
      router.replace('/portal');
    },
    logout: async () => {
      try { await logoutMutation.mutateAsync(); } finally { router.replace('/portal/login'); }
    },
  };
  return <PortalAuthContext.Provider value={value}>{children}</PortalAuthContext.Provider>;
}

export function usePortalAuth(): PortalAuth {
  const ctx = useContext(PortalAuthContext);
  if (!ctx) throw new Error('usePortalAuth must be used inside PortalAuthProvider');
  return ctx;
}

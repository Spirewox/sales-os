'use client';

import { createContext, useContext, type ReactNode } from 'react';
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

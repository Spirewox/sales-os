'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePortalAuth } from '@/contexts/portal-auth-context';
import { BrandLoader } from '@/components/brand';
import { PortalHeader } from '@/components/portal/portal-header';

/** Signed-in portal pages: back to the portal's sign-in without a portal session (a staff session doesn't count). */
export default function PortalAppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { me, loading, logout } = usePortalAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!loading && !me) router.replace('/portal/login');
  }, [loading, me, router]);

  if (!me) return <BrandLoader />;
  return (
    <div className="min-h-dvh bg-background">
      <PortalHeader me={me} signingOut={signingOut} onSignOut={() => { setSigningOut(true); void logout(); }} />
      <main className="mx-auto max-w-6xl p-4 md:p-8">{children}</main>
    </div>
  );
}

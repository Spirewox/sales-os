'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePortalAuth } from '@/contexts/portal-auth-context';
import { BrandLoader } from '@/components/brand';
import { PortalHeader } from '@/components/portal/portal-header';
import { ProfileSetup } from './profile-setup';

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
      {/* Until the profile is complete (bank details included), the portal shows only that form. */}
      <main className="mx-auto max-w-6xl p-4 md:p-8">{me.supplier.profileComplete ? children : <ProfileSetup supplier={me.supplier.name} />}</main>
    </div>
  );
}

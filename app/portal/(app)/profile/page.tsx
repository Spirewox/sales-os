'use client';

import { usePortalProfile } from '@/hooks/use-portal';
import { PageHeader } from '@/components/app';
import { Skeleton } from '@/components/ui/skeleton';
import { ProfileForm } from '../profile-form';

/** My profile: the supplier keeps their business, contact and bank details up to date. */
export default function PortalProfilePage() {
  const { data: profile, isPending } = usePortalProfile();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="My profile" description="Your business, main contact and bank details. Changes apply straight away; a bank change is emailed to everyone with access." />
      {isPending || !profile ? <Skeleton className="h-96 w-full" /> : <ProfileForm profile={profile} />}
    </div>
  );
}

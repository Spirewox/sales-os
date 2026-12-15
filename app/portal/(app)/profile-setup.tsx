'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePortalProfile } from '@/hooks/use-portal';
import { PageHeader } from '@/components/app';
import { Skeleton } from '@/components/ui/skeleton';
import { ProfileForm } from './profile-form';

/** Shown instead of the portal until the supplier has completed their profile, bank details included. */
export function ProfileSetup({ supplier }: Readonly<{ supplier: string }>) {
  const qc = useQueryClient();
  const { data: profile, isPending } = usePortalProfile();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Complete your profile"
        description={`Before you use the portal, check ${supplier}'s details and add the bank account Fudfarmer pays into. You can change them later from My profile.`}
      />
      {isPending || !profile
        ? <Skeleton className="h-96 w-full" />
        : <ProfileForm profile={profile} setup onSaved={() => { void qc.invalidateQueries({ queryKey: ['portal', 'me'] }); }} />}
    </div>
  );
}

'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { useAcceptInvite, useInviteInfo } from '@/hooks/use-portal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BrandLoader } from '@/components/brand';
import { AuthShell } from '@/components/auth/auth-shell';

const STATE_MESSAGE = {
  expired: 'This link has expired. Ask Fudfarmer to send a new one.',
  used: 'This link has already been used. Sign in with your password.',
  removed: 'This access was removed. Ask Fudfarmer if you still need it.',
  invalid: 'This link is not valid. Ask Fudfarmer to send a new one.',
} as const;

function AcceptInvite() {
  const token = useSearchParams().get('token');
  const router = useRouter();
  const { data: info, isPending } = useInviteInfo(token);
  const accept = useAcceptInvite();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  if (token && isPending) return <BrandLoader />;
  const state = !token ? 'invalid' : info?.state ?? 'invalid';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Choose a password of at least 8 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    accept.mutate({ token: token!, password }, {
      onSuccess: () => router.replace('/portal'),
      onError: (err) => setError(err.message),
    });
  };

  return (
    <AuthShell variant="portal">
      {state === 'valid' ? (
        <>
          <div className="mb-8 space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">Set a password</h1>
            <p className="text-sm text-muted-foreground">{info?.name ? `${info.name}, you` : 'You'} have been given access to {info?.supplier || 'your'} supplier portal at Fudfarmer.</p>
          </div>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="invite-password">Password</Label>
              <Input id="invite-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" aria-describedby="invite-password-hint" />
              <p id="invite-password-hint" className="text-xs text-muted-foreground">At least 8 characters.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-confirm">Confirm password</Label>
              <Input id="invite-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-10" />
            </div>
            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
                <AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{error}</span>
              </p>
            )}
            <Button type="submit" size="control" loading={accept.isPending} className="h-10 w-full">Set password and sign in</Button>
          </form>
        </>
      ) : (
        <div className="space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight">Invite link</h1>
          <p role="alert" className="text-sm text-muted-foreground">{STATE_MESSAGE[state]}</p>
          <Link href="/portal/login" className="text-sm font-medium text-primary hover:underline">Go to sign in</Link>
        </div>
      )}
    </AuthShell>
  );
}

export default function AcceptInvitePage() {
  return <Suspense fallback={<BrandLoader />}><AcceptInvite /></Suspense>;
}

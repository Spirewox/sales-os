'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePortalForgotPassword } from '@/hooks/use-portal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthShell } from '@/components/auth/auth-shell';

/** Ask for a password reset link for the supplier portal. */
export default function PortalForgotPasswordPage() {
  const forgot = usePortalForgotPassword();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <AuthShell variant="portal">
      <div className="mb-8 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Reset your password</h1>
        <p className="text-sm text-muted-foreground">Enter the email you sign in to the supplier portal with.</p>
      </div>
      {sent ? (
        <p role="status" className="text-sm">If {email} has portal access, a reset link is on its way.</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); forgot.mutate(email, { onSettled: () => setSent(true) }); }} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="portal-forgot-email">Email</Label>
            <Input id="portal-forgot-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-10" />
          </div>
          <Button type="submit" size="control" loading={forgot.isPending} className="h-10 w-full">Send reset link</Button>
        </form>
      )}
      <Link href="/portal/login" className="mt-8 inline-block text-sm font-medium text-primary hover:underline">Back to sign in</Link>
    </AuthShell>
  );
}

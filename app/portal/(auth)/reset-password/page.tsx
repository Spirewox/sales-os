'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { usePortalResetPassword } from '@/hooks/use-portal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BrandLoader } from '@/components/brand';
import { AuthShell } from '@/components/auth/auth-shell';

function ResetPassword() {
  const token = useSearchParams().get('token') ?? '';
  const reset = usePortalResetPassword();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Choose a password of at least 8 characters.');
    reset.mutate({ token, password }, { onSuccess: () => setDone(true), onError: (err) => setError(err.message) });
  };
  return (
    <AuthShell variant="portal">
      <div className="mb-8 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Choose a new password</h1>
      </div>
      {done ? (
        <p role="status" className="text-sm">Your password is changed. <Link href="/portal/login" className="font-medium text-primary hover:underline">Sign in</Link></p>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="portal-reset-password">New password</Label>
            <Input id="portal-reset-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" />
          </div>
          {error && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />{error}</p>}
          <Button type="submit" size="control" loading={reset.isPending} className="h-10 w-full">Save password</Button>
        </form>
      )}
    </AuthShell>
  );
}

export default function PortalResetPasswordPage() {
  return <Suspense fallback={<BrandLoader />}><ResetPassword /></Suspense>;
}

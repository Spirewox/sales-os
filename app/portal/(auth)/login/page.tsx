'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Lock, Mail } from 'lucide-react';
import { usePortalAuth } from '@/contexts/portal-auth-context';
import { MOCK_AUTH } from '@/lib/mock-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BrandLoader } from '@/components/brand';
import { AuthShell } from '@/components/auth/auth-shell';

/** Sign in to the supplier portal: a supplier's own login, apart from Sales OS. */
export default function PortalLoginPage() {
  const { me, loading, login } = usePortalAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && me) router.replace('/portal');
  }, [me, loading, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That email and password did not match.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <BrandLoader />;

  return (
    <AuthShell variant="portal">
      <div className="mb-8 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Supplier portal</h1>
        <p className="text-sm text-muted-foreground">Sign in to see how your products are doing at Fudfarmer.</p>
      </div>
      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="portal-email">Email</Label>
          <div className="relative">
            <Mail size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input id="portal-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourcompany.com" required aria-invalid={!!error || undefined} aria-describedby={error ? 'portal-login-error' : undefined} className="h-10 pl-10" />
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="portal-password">Password</Label>
            <Link href="/portal/forgot-password" className="text-sm font-medium text-primary hover:underline">Forgot password?</Link>
          </div>
          <div className="relative">
            <Lock size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input id="portal-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" required aria-invalid={!!error || undefined} aria-describedby={error ? 'portal-login-error' : undefined} className="h-10 pl-10" />
          </div>
        </div>
        {error && (
          <p id="portal-login-error" role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
        <Button type="submit" size="control" loading={submitting} className="h-10 w-full">Sign in</Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">No access yet? Ask your contact at Fudfarmer to invite you.</p>
      {MOCK_AUTH && (
        <p className="mt-6 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
          Local demo: partner@… signs in as Ade Farms (a partner), supplier@… as Atlantic Cold Stores (pay up front). Any password.
        </p>
      )}
    </AuthShell>
  );
}

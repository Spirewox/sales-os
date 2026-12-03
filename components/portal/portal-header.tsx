'use client';

import { LogOut } from 'lucide-react';
import { BrandLogo } from '@/components/brand';
import { Button } from '@/components/ui/button';
import type { PortalMe } from '@/lib/portal';

/** The supplier portal's only chrome: whose portal this is, who is signed in, and Sign out. No Sales OS navigation. */
export function PortalHeader({ me, onSignOut, signingOut }: Readonly<{ me: PortalMe; onSignOut: () => void; signingOut?: boolean }>) {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:px-8">
        <BrandLogo variant="color" width={104} className="shrink-0 dark:hidden" />
        <BrandLogo variant="white" width={104} className="hidden shrink-0 dark:block" />
        <div className="min-w-0 flex-1 border-l pl-3">
          <p className="truncate text-sm font-semibold">{me.supplier.name}</p>
          <p className="truncate text-xs text-muted-foreground">Supplier portal · {me.user.name}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onSignOut} loading={signingOut}>
          <LogOut aria-hidden /> Sign out
        </Button>
      </div>
    </header>
  );
}

import type { Metadata } from 'next';
import { PortalAuthProvider } from '@/contexts/portal-auth-context';

export const metadata: Metadata = { title: { absolute: 'Supplier portal · Fudfarmer' } };

/** The supplier portal: its own sign-in and session, apart from Sales OS. */
export default function PortalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <PortalAuthProvider>{children}</PortalAuthProvider>;
}

/**
 * The supplier portal's own session in mock mode, kept apart from the staff session (lib/mock-auth.ts) so signing in
 * or out of one never touches the other. With a real API the session is the portal's own httpOnly cookie.
 */
const PORTAL_SESSION_KEY = 'fudfarmer_portal_session';

/** Mock sign-in personas: partner@… is Ade Farms (a partner), supplier@… is Atlantic Cold Stores (pay up front). */
export function portalPersonaForEmail(email: string): 'partner' | 'supplier' | null {
  const e = email.trim().toLowerCase();
  if (e.startsWith('partner@')) return 'partner';
  if (e.startsWith('supplier@')) return 'supplier';
  return null;
}

/** The sample portal user each persona signs in as. */
export const PORTAL_PERSONA_USER: Record<'partner' | 'supplier', string> = { partner: 'pu_1', supplier: 'pu_2' };

/** A stored portal session is a portal user id ("pu_…"); anything else, the staff session's values included, is none. */
export function parsePortalSession(value: string | null): string | null {
  return value && /^pu_[a-z0-9]+$/i.test(value) ? value : null;
}

export function getPortalSession(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return parsePortalSession(localStorage.getItem(PORTAL_SESSION_KEY));
  } catch {
    return null;
  }
}

export function setPortalSession(userId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) localStorage.setItem(PORTAL_SESSION_KEY, userId);
    else localStorage.removeItem(PORTAL_SESSION_KEY);
  } catch {
    // Ignore storage failures
  }
}

/** A portal call answered 401: the person was removed, their supplier deactivated, or the session ended. */
export function portalSessionEnded(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { status?: number }).status === 401;
}

/**
 * Till sign-in details a new hub manager gets when they are created. The backend keeps only a
 * hash of the PIN, so the create response is the one time the admin can see it.
 */
export type TillLogin = {
  fullName: string;
  email: string;
  username: string | null;
  location: string | null;
  pin: string;
};

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The till details in a `users/create` response, or null when the new user has no till PIN. */
export function readTillLogin(res: unknown): TillLogin | null {
  const raw = (res as { till_login?: unknown } | null)?.till_login as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') return null;
  const pin = text(raw.pin);
  const email = text(raw.email);
  if (!pin || !/^\d{4}$/.test(pin) || !email) return null;
  return {
    fullName: text(raw.full_name) ?? email,
    email,
    username: text(raw.username),
    location: text(raw.location),
    pin,
  };
}

/** What "Copy details" puts on the clipboard: one field per line. */
export function tillLoginText(t: TillLogin): string {
  return [
    `Name: ${t.fullName}`,
    `Email: ${t.email}`,
    t.username ? `Username: ${t.username}` : null,
    t.location ? `Location: ${t.location}` : null,
    `Till PIN: ${t.pin}`,
  ].filter(Boolean).join('\n');
}

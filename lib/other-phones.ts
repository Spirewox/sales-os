import { normalisePhone } from '@/lib/customer-contacts';

export const MAX_OTHER_PHONES = 10;

const isPhone = (value: string) => /^\+?\d{7,15}$/.test(value.replace(/[\s()-]/g, ''));

/** What stops a person's other numbers from being saved, or null. Empty rows are ignored. */
export function otherPhonesProblem(list: string[], mainPhone?: string): string | null {
  const seen = new Set(mainPhone?.trim() ? [normalisePhone(mainPhone)] : []);
  for (const phone of list.map((p) => p.trim()).filter(Boolean)) {
    if (!isPhone(phone)) return `${phone} is not a valid phone number.`;
    const key = normalisePhone(phone);
    if (seen.has(key)) return `${phone} is listed twice.`;
    seen.add(key);
  }
  return null;
}

/** The numbers to save: trimmed, without empty rows. */
export const otherPhonesForApi = (list: string[]) => list.map((p) => p.trim()).filter(Boolean);

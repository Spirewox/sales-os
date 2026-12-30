'use client';

import { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormField, fieldClass } from '@/components/app';
import { MAX_OTHER_PHONES } from '@/lib/other-phones';

/** More numbers for the same person. Other people go under Other contacts. */
export function OtherPhonesEditor({ phones, onChange, idPrefix }: Readonly<{
  phones: string[];
  onChange: (next: string[]) => void;
  idPrefix: string;
}>) {
  const addRef = useRef<HTMLButtonElement>(null);
  const add = () => { onChange([...phones, '']); requestAnimationFrame(() => document.getElementById(`${idPrefix}-other-phone-${phones.length}`)?.focus()); };
  // Removing a row takes its button away: move focus to Add so keyboard users keep their place.
  const remove = (index: number) => { onChange(phones.filter((_, i) => i !== index)); requestAnimationFrame(() => addRef.current?.focus()); };
  return (
    <div className="space-y-3">
      <div className="space-y-3 empty:hidden">
        {phones.map((phone, i) => {
          const id = `${idPrefix}-other-phone-${i}`;
          return (
            // Rows have no identity of their own; the inputs are controlled, so the position is a safe key.
            <FormField key={i} label={phones.length > 1 ? `Other phone ${i + 1}` : 'Other phone'} htmlFor={id}>
              <span className="flex items-center gap-2">
                <input id={id} type="tel" inputMode="tel" autoComplete="off" placeholder="e.g. 0803 123 4567" value={phone} onChange={(e) => onChange(phones.map((p, j) => (j === i ? e.target.value : p)))} className={fieldClass} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${phone.trim() || 'this number'}`} onClick={() => remove(i)}><Trash2 aria-hidden /></Button>
              </span>
            </FormField>
          );
        })}
      </div>
      <Button ref={addRef} type="button" variant="ghost" size="sm" disabled={phones.length >= MAX_OTHER_PHONES} onClick={add}><Plus aria-hidden /> Add another number</Button>
    </div>
  );
}

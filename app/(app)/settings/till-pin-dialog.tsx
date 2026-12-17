'use client';

import { useId, useState } from 'react';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { tillLoginText, type TillLogin } from '@/lib/till-login';

/**
 * Shown once, right after a hub manager is created: their till sign-in details with the PIN.
 * Only a hash of the PIN is stored, so it cannot be shown again. The dialog closes only from
 * its own button, so a stray click or Escape does not lose the PIN.
 */
export function TillPinDialog({ login, onClose }: Readonly<{ login: TillLogin; onClose: () => void }>) {
  const titleId = useId();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tillLoginText(login));
      setCopied(true);
    } catch {
      toast.error('Could not copy. Select the details and copy them by hand.');
    }
  };

  const rows: [string, string | null][] = [
    ['Name', login.fullName],
    ['Email', login.email],
    ['Username', login.username],
    ['Location', login.location],
  ];

  return (
    <ModalDialog onClose={onClose} labelledBy={titleId} dismissible={false}>
      <div className="relative z-10 max-h-full w-full max-w-md overflow-y-auto rounded-xl border bg-card p-6 shadow-lg">
        <h2 id={titleId} className="text-base font-semibold">{login.fullName} can now sign in on the till</h2>
        <p className="mt-1 text-sm text-muted-foreground">They use their email or username and this PIN on the POS till.</p>

        <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
          {rows.filter(([, v]) => v).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="col-span-2 min-w-0 break-words">{value}</dd>
            </div>
          ))}
          <dt className="self-center text-muted-foreground">Till PIN</dt>
          <dd className="col-span-2 font-mono text-2xl font-semibold tracking-widest tabular-nums select-all">{login.pin}</dd>
        </dl>

        <div role="note" className="mt-4 flex gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0 text-warning" />
          <p>
            Copy these details somewhere safe now. This PIN will not be shown again.
            It was also emailed to them. If it is lost, use Regenerate till PIN on their row.
          </p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => void copy()} data-autofocus>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? 'Copied' : 'Copy details'}
          </Button>
          <Button type="button" onClick={onClose}>Close</Button>
        </div>
        <p className="sr-only" aria-live="polite">{copied ? 'Details copied' : ''}</p>
      </div>
    </ModalDialog>
  );
}

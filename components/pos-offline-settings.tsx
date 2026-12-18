'use client';

import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { axiosGet, axiosPatch } from '@/lib/api';
import { Switch } from '@/components/ui/switch';

/**
 * Per-location POS setting (offline mode phase 3): let this location's tills sell for cash while
 * offline. On unless turned off. Tills pick the change up on their next location refresh. Saves on toggle.
 */
export function PosOfflineSettings({ hubId }: Readonly<{ hubId: string }>) {
  const id = useId();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setEnabled(null); setError('');
    axiosGet(`hub/${hubId}`, true).then(result => {
      if (active) setEnabled(result.data?.pos_offline_sales !== false);
    }).catch(() => { if (active) setError('Could not load offline selling.'); });
    return () => { active = false; };
  }, [hubId, retry]);

  const save = async (next: boolean) => {
    setSaving(true);
    try {
      await axiosPatch(`hub/${hubId}/pos-offline-settings`, { offlineSalesEnabled: next }, true);
      setEnabled(next);
      toast.success(next ? 'Offline selling turned on' : 'Offline selling turned off');
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not save offline selling');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-medium">Offline cash sales</p>
        <p id={`${id}-hint`} className="mt-0.5 text-xs leading-5 text-muted-foreground">Tills here can keep selling for cash when the network is down. Those sales sync later, and any that don’t match prices, stock or approvals are flagged for review.</p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error} <button type="button" className="font-medium underline" onClick={() => setRetry(value => value + 1)}>Retry</button>
          </p>
        )}
        {!error && enabled === null && <p role="status" className="mt-2 text-xs text-muted-foreground">Loading…</p>}
      </div>
      {!error && enabled !== null && (
        <Switch checked={enabled} disabled={saving} onCheckedChange={(v) => void save(v)} aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`} />
      )}
    </div>
  );
}

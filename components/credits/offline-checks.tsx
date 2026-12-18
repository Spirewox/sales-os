import type { OfflineCheck } from '@/lib/credit-reviews';

/**
 * The checks the POS API ran on a sale a till made offline, and what failed each: the till's
 * figure against the server's. The sale is already recorded; the reviewer decides what to do.
 */
export function OfflineChecks({ checks }: Readonly<{ checks: OfflineCheck[] }>) {
  if (!checks.length) return null;
  return (
    <ul className="space-y-3" aria-label="Offline sale checks">
      {checks.map((check) => (
        <li key={check.reason} className="space-y-1">
          <p><span className="font-medium">{check.label}.</span> {check.summary}</p>
          {check.items.length > 0 && (
            <table className="w-full text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-1 pr-2 text-left font-medium">Item</th>
                  <th scope="col" className="py-1 pr-2 text-right font-medium">Till</th>
                  <th scope="col" className="py-1 text-right font-medium">Server</th>
                </tr>
              </thead>
              <tbody>
                {check.items.map((item, i) => (
                  <tr key={`${item.label}-${i}`} className="border-t">
                    <td className="py-1 pr-2">{item.label}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{item.till}</td>
                    <td className="py-1 text-right tabular-nums">{item.server}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </li>
      ))}
    </ul>
  );
}

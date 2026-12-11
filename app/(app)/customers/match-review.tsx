'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Check, CircleHelp, Flame, GitMerge, Trophy, Undo2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, KpiStrip, SectionErrorBoundary } from '@/components/app';
import { formatCount, formatDate, formatMoney, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  useAnswerMatch, useMatchQueue, useMatchStats, useUndoMatch,
  type MatchCustomer, type MatchPair, type MatchVerdict,
} from '@/hooks/use-customer-matches';

const SKIP_STORAGE = 'customer-match-skip';

/** Pairs answered Not sure on this device; they come back once the rest are done. */
const skipListeners = new Set<() => void>();
const NO_SKIPS: string[] = [];
let skipCache: { raw: string | null; list: string[] } = { raw: null, list: NO_SKIPS };

function readSkips(): string[] {
  const raw = window.localStorage.getItem(SKIP_STORAGE);
  if (raw === skipCache.raw) return skipCache.list;
  let list = NO_SKIPS;
  try {
    const saved = JSON.parse(raw ?? '[]');
    if (Array.isArray(saved)) list = saved.filter((k): k is string => typeof k === 'string');
  } catch { /* a bad value just starts a fresh list */ }
  skipCache = { raw, list };
  return list;
}

function subscribeSkips(fn: () => void) {
  skipListeners.add(fn);
  window.addEventListener('storage', fn);
  return () => { skipListeners.delete(fn); window.removeEventListener('storage', fn); };
}

function useSkipList() {
  const skip = useSyncExternalStore(subscribeSkips, readSkips, () => NO_SKIPS);
  const save = useCallback((next: string[]) => {
    window.localStorage.setItem(SKIP_STORAGE, JSON.stringify(next));
    skipListeners.forEach((fn) => fn());
  }, []);
  return { skip, add: (key: string) => save([...skip.filter((k) => k !== key), key].slice(-200)), clear: () => save([]) };
}

function likelihood(score: number): string {
  if (score >= 80) return 'Very likely the same person';
  if (score >= 60) return 'Likely the same person';
  if (score >= 40) return 'Possibly the same person';
  return 'Unlikely, but worth a look';
}

function Field({ label, value }: Readonly<{ label: string; value: React.ReactNode }>) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b py-1.5 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function CustomerSide({ c, label }: Readonly<{ c: MatchCustomer; label: string }>) {
  const active = c.firstSale ? `${formatDate(c.firstSale)} to ${formatDate(c.lastSale)}` : 'No sales yet';
  return (
    <section aria-label={label} className="min-w-0 rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <h3 className="mt-0.5 truncate text-base font-semibold" title={c.name}>{c.name}</h3>
      <dl className="mt-3">
        <Field label="Location" value={c.hubName || 'Not set'} />
        <Field label="Phone" value={c.phone?.trim() || 'None'} />
        <Field label="Sales" value={`${formatCount(c.sales)} for ${formatMoney(c.amount)}`} />
        <Field label="Buying" value={active} />
        <Field label="Open credit" value={c.openCredits ? `${formatMoney(c.owed)} on ${plural(c.openCredits, 'credit')}` : 'None'} />
        <Field label="Added" value={formatDate(c.createdAt)} />
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">Buys most</p>
      <p className="mt-0.5 text-sm">{c.topProducts.length ? c.topProducts.slice(0, 3).join(', ') : 'Nothing yet'}</p>
    </section>
  );
}

function PairCard({ pair, busy, onAnswer, onSkip }: Readonly<{ pair: MatchPair; busy: boolean; onAnswer: (v: MatchVerdict) => void; onSkip: () => void }>) {
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-base font-semibold">Are these the same customer?</p>
          <p className="text-sm text-muted-foreground">{likelihood(pair.score)} ({pair.score}%)</p>
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label="Why they were suggested">
          {pair.reasons.map((r) => (
            <li key={r} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{r}</li>
          ))}
        </ul>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <CustomerSide c={pair.a} label="Customer 1" />
        <CustomerSide c={pair.b} label="Customer 2" />
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={onSkip}>
          <CircleHelp aria-hidden /> Not sure
        </Button>
        <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => onAnswer('not_match')}>
          <X aria-hidden /> Not a match
        </Button>
        <Button type="button" size="lg" disabled={busy} onClick={() => onAnswer('match')}>
          <Check aria-hidden /> Match
        </Button>
      </div>
      <p className="hidden text-right text-xs text-muted-foreground sm:block">Keys: M match, N not a match, S not sure, U undo</p>
    </div>
  );
}

/**
 * The temporary Match review tab: one suggested pair at a time, answered Match, Not a match
 * or Not sure. Answers are only collected; nothing is merged until a reviewed merge is run.
 */
export function MatchReview() {
  const { skip, add: addSkip, clear: clearSkips } = useSkipList();
  const queue = useMatchQueue(skip);
  const stats = useMatchStats();
  const answer = useAnswerMatch();
  const undo = useUndoMatch();
  const [streak, setStreak] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  /** The last pair answered here, so it can be taken back. */
  const [last, setLast] = useState<MatchPair | null>(null);
  /** A pair just taken back shows again straight away. */
  const [returned, setReturned] = useState<MatchPair | null>(null);

  const pair = returned ?? queue.data?.pairs.find((p) => !hidden.includes(p.key) && !skip.includes(p.key));
  const progress = stats.data?.progress ?? queue.data?.progress;
  const busy = answer.isPending || undo.isPending;

  const respond = useCallback((verdict: MatchVerdict) => {
    if (!pair || busy) return;
    setHidden((h) => [...h, pair.key]);
    setReturned(null);
    answer.mutate({ a: pair.a.id, b: pair.b.id, verdict }, {
      onSuccess: () => {
        setStreak((s) => s + 1);
        setLast(pair);
        toast.success(verdict === 'match' ? 'Saved as a match' : 'Saved as not a match');
      },
      onError: (err) => {
        setHidden((h) => h.filter((k) => k !== pair.key));
        toast.error(err instanceof Error ? err.message : 'Could not save the answer');
      },
    });
  }, [pair, busy, answer]);

  const takeBack = useCallback(() => {
    if (!last || busy) return;
    const back = last;
    undo.mutate(back.key, {
      onSuccess: () => {
        setHidden((h) => h.filter((k) => k !== back.key));
        setReturned(back);
        setLast(null);
        setStreak((s) => Math.max(0, s - 1));
        toast.success('Answer taken back');
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not take the answer back'),
    });
  }, [last, busy, undo]);

  const notSure = useCallback(() => {
    if (!pair || busy) return;
    setReturned(null);
    addSkip(pair.key);
  }, [pair, busy, addSkip]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'm') respond('match');
      else if (k === 'n') respond('not_match');
      else if (k === 's') notSure();
      else if (k === 'u') takeBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [respond, notSure, takeBack]);

  const pct = progress && progress.total ? Math.round((progress.answered / progress.total) * 100) : 0;
  const board = stats.data?.leaderboard ?? [];

  return (
    <div className="space-y-5">
      <KpiStrip
        label="Match review progress"
        loading={!progress}
        cells={[
          { label: 'Pairs answered', value: progress ? `${formatCount(progress.answered)} of ${formatCount(progress.total)}` : '', detail: `${pct}% done` },
          { label: 'You today', value: formatCount(stats.data?.mine.today ?? 0), detail: `${formatCount(stats.data?.mine.total ?? 0)} in all` },
          { label: 'Streak', value: formatCount(streak), detail: 'Answers in a row this visit' },
          { label: 'Not sure', value: formatCount(skip.length), detail: skip.length ? 'Shown again at the end' : 'None set aside' },
        ]}
      />
      <div
        role="progressbar"
        aria-label="Pairs answered"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
      </div>
      {last && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p className="min-w-0 truncate">Last answered: {last.a.name} and {last.b.name}</p>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={takeBack}>
            <Undo2 aria-hidden /> Undo last answer
          </Button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionErrorBoundary label="Match review" resetKey={pair?.key}>
            {queue.isLoading ? (
              <Skeleton className="h-96" />
            ) : queue.isError ? (
              <EmptyState icon={<GitMerge />} title="Pairs could not load" description="Check your connection, then open this tab again." />
            ) : pair ? (
              <PairCard pair={pair} busy={busy} onAnswer={respond} onSkip={notSure} />
            ) : skip.length ? (
              <EmptyState
                icon={<CircleHelp />}
                title="Only Not sure pairs are left"
                description={`You set aside ${plural(skip.length, 'pair')}. Bring them back for another look, or leave them for someone else.`}
                action={<Button type="button" variant="outline" onClick={clearSkips}>Show not sure pairs</Button>}
              />
            ) : (
              <EmptyState icon={<Check />} title="Every pair has an answer" description="New pairs appear here when more customers look alike. Nothing is merged until the answers are checked and the merge is run." />
            )}
          </SectionErrorBoundary>
        </div>

        <section aria-label="Leaderboard" className="h-fit rounded-xl border bg-card p-4">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-muted-foreground" aria-hidden />
            <h3 className="text-sm font-semibold">Leaderboard</h3>
          </div>
          {board.length ? (
            <ol className="mt-3 space-y-1">
              {board.map((r, i) => (
                <li key={r.id} className={cn('flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm', r.me && 'bg-muted')}>
                  <span className="min-w-0 truncate">
                    <span className="mr-2 tabular-nums text-muted-foreground">{i + 1}</span>
                    {r.name || 'Someone'}{r.me ? ' (you)' : ''}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{formatCount(r.answered)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No answers yet. The first answer puts you at the top.</p>
          )}
          {streak >= 5 && (
            <p className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Flame className="size-4" aria-hidden /> {streak} in a row
            </p>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            Answers are only collected here. Matched customers are merged later, after the list is checked.
          </p>
        </section>
      </div>
    </div>
  );
}

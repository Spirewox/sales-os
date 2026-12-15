'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Check, CircleHelp, Flame, GitMerge, Link2, MapPin, Trophy, Undo2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, KpiStrip, SectionErrorBoundary } from '@/components/app';
import { formatCount, formatDate, formatMoneyShort, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  isTakenAnswer, useAnswerMatch, useMatchQueue, useMatchStats, useUndoMatch,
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

/** How the pair leaves when answered: Match pulls the two cards together, Not a match pushes them apart. */
type Leaving = MatchVerdict | 'skip' | null;
const EXIT_MS = 200;

const initials = (name: string) =>
  name.replace(/^(mr|mrs|miss|ms|mama|mum|iya|baba|alhaji|alhaja|dr|chief)\.?\s+/i, '')
    .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

function CustomerChip({ c, side, leaving }: Readonly<{ c: MatchCustomer; side: 'a' | 'b'; leaving: Leaving }>) {
  const toward = side === 'a' ? 'translate-x-6' : '-translate-x-6';
  const away = side === 'a' ? '-translate-x-6' : 'translate-x-6';
  return (
    <section
      aria-label={c.name}
      className={cn(
        'min-w-0 flex-1 rounded-xl border bg-background p-3 transition-[transform,opacity] duration-200 ease-in motion-reduce:transition-none sm:p-4',
        'animate-in fade-in motion-reduce:animate-none',
        side === 'a' ? 'slide-in-from-left-4' : 'slide-in-from-right-4',
        leaving === 'match' && `${toward} scale-95 opacity-0`,
        leaving === 'not_match' && `${away} opacity-0`,
        leaving === 'skip' && 'translate-y-2 opacity-0',
      )}
    >
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
          {initials(c.name)}
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold" title={c.name}>{c.name}</h3>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" aria-hidden /> {c.hubName || 'No location'}
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm font-medium tabular-nums">
        {plural(c.sales, 'sale')} <span className="text-muted-foreground">· {formatMoneyShort(c.amount)}</span>
      </p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">
        {c.lastSale ? `Last bought ${formatDate(c.lastSale, { day: 'numeric', month: 'short' })}` : 'No purchases yet'}
        {c.phone ? ` · ${c.phone}` : ''}
      </p>
      {c.openCredits > 0 && <p className="mt-0.5 text-xs text-muted-foreground">Owes {formatMoneyShort(c.owed)}</p>}
    </section>
  );
}

const said = (v: MatchVerdict) => (v === 'match' ? 'match' : 'not a match');

/** Where the pair stands. A second reviewer is not told the first answer, so each answers on their own. */
function PairStatusNote({ pair }: Readonly<{ pair: MatchPair }>) {
  if (pair.status === 'disputed') {
    const votes = (pair.votes ?? []).map((v) => `${v.name || 'Someone'} said ${said(v.verdict)}`).join(', ');
    return (
      <p className="rounded-md bg-muted px-3 py-2 text-sm">
        <span className="font-medium">Reviewers disagree.</span> {votes}. Your answer decides it.
      </p>
    );
  }
  if (pair.status === 'needs_second') {
    return <p className="text-sm text-muted-foreground">Someone has answered this pair. Yours is the second answer.</p>;
  }
  return null;
}

function PairCard({ pair, busy, leaving, onAnswer, onSkip }: Readonly<{
  pair: MatchPair; busy: boolean; leaving: Leaving; onAnswer: (v: MatchVerdict) => void; onSkip: () => void;
}>) {
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold">Same customer?</p>
        <p className="text-sm text-muted-foreground tabular-nums">{likelihood(pair.score)} · {pair.score}%</p>
      </div>
      <PairStatusNote pair={pair} />
      <div className="flex items-stretch gap-2 sm:gap-3">
        <CustomerChip c={pair.a} side="a" leaving={leaving} />
        <span
          aria-hidden
          className={cn(
            'grid size-8 shrink-0 self-center place-items-center rounded-full border bg-card text-muted-foreground transition-[transform,opacity] duration-200 ease-in motion-reduce:transition-none',
            leaving && 'scale-75 opacity-0',
          )}
        >
          <Link2 className="size-4" />
        </span>
        <CustomerChip c={pair.b} side="b" leaving={leaving} />
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Why they were suggested">
        {pair.reasons.map((r) => (
          <li key={r} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{r}</li>
        ))}
      </ul>
      <div className="grid grid-cols-3 gap-2 sm:flex sm:justify-end">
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
 * or Not sure. Two agreeing answers decide a pair and an admin settles a disagreement. Answers are
 * only collected; nothing is merged until a reviewed merge is run.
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

  /** The answered pair plays its exit before the next one comes in. */
  const [leaving, setLeaving] = useState<Leaving>(null);

  const pair = returned ?? queue.data?.pairs.find((p) => !hidden.includes(p.key) && !skip.includes(p.key));
  const progress = stats.data?.progress ?? queue.data?.progress;
  const busy = answer.isPending || undo.isPending || leaving !== null;

  const playExit = useCallback((kind: Exclude<Leaving, null>, then: () => void) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { then(); return; }
    setLeaving(kind);
    window.setTimeout(() => { setLeaving(null); then(); }, EXIT_MS);
  }, []);

  const respond = useCallback((verdict: MatchVerdict) => {
    if (!pair || busy) return;
    const current = pair;
    playExit(verdict, () => {
      setHidden((h) => [...h, current.key]);
      setReturned(null);
      answer.mutate({ a: current.a.id, b: current.b.id, verdict }, {
        onSuccess: () => {
          setStreak((s) => s + 1);
          setLast(current);
          const saved = verdict === 'match' ? 'Saved as a match' : 'Saved as not a match';
          toast.success(current.status === 'new' ? `${saved}. One more person will check it.` : saved);
        },
        onError: (err) => {
          const message = err instanceof Error ? err.message : '';
          // Someone else got there first: keep it out of the way and go straight to the next pair.
          if (isTakenAnswer(message)) {
            toast.info('Someone else just answered that pair, so here is the next one');
            return;
          }
          setHidden((h) => h.filter((k) => k !== current.key));
          toast.error(message || 'Could not save the answer');
        },
      });
    });
  }, [pair, busy, answer, playExit]);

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
    const key = pair.key;
    playExit('skip', () => {
      setReturned(null);
      addSkip(key);
    });
  }, [pair, busy, addSkip, playExit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : null;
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

  const pct = progress && progress.total ? Math.round((progress.decided / progress.total) * 100) : 0;
  const open = progress ? progress.waiting + progress.disputed : 0;
  const board = stats.data?.leaderboard ?? [];

  return (
    <div className="space-y-5">
      <KpiStrip
        label="Match review progress"
        loading={!progress}
        cells={[
          {
            label: 'Pairs decided',
            value: progress ? `${formatCount(progress.decided)} of ${formatCount(progress.total)}` : '',
            detail: open ? `${pct}% done · ${formatCount(open)} in progress` : `${pct}% done`,
          },
          { label: 'You today', value: formatCount(stats.data?.mine.today ?? 0), detail: `${formatCount(stats.data?.mine.total ?? 0)} in all` },
          { label: 'Streak', value: formatCount(streak), detail: 'Answers in a row this visit' },
          { label: 'Not sure', value: formatCount(skip.length), detail: skip.length ? 'Shown again at the end' : 'None set aside' },
        ]}
      />
      <div
        role="progressbar"
        aria-label="Pairs decided"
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
        <div className="min-w-0 lg:col-span-2">
          <SectionErrorBoundary label="Match review" resetKey={pair?.key}>
            {queue.isLoading ? (
              <Skeleton className="h-96" />
            ) : queue.isError ? (
              <EmptyState icon={<GitMerge />} title="Pairs could not load" description="Check your connection, then open this tab again." />
            ) : pair ? (
              <PairCard key={pair.key} pair={pair} busy={busy} leaving={leaving} onAnswer={respond} onSkip={notSure} />
            ) : skip.length ? (
              <EmptyState
                icon={<CircleHelp />}
                title="Only Not sure pairs are left"
                description={`You set aside ${plural(skip.length, 'pair')}. Bring them back for another look, or leave them for someone else.`}
                action={<Button type="button" variant="outline" onClick={clearSkips}>Show not sure pairs</Button>}
              />
            ) : (
              <EmptyState
                icon={<Check />}
                title="Nothing left for you to answer"
                description={open
                  ? `${plural(open, 'pair')} ${open === 1 ? 'is' : 'are'} waiting for another person or an admin. New pairs appear here when more customers look alike.`
                  : 'Every pair is decided. New pairs appear here when more customers look alike. Nothing is merged until the merge is run.'}
              />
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
            Each pair needs two people to agree, and an admin decides when they do not. Answers are only collected here; matched customers are merged later.
          </p>
        </section>
      </div>
    </div>
  );
}
